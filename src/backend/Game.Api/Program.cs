using Game.Api;
using Game.Application;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Security.Cryptography;
var builder = WebApplication.CreateBuilder(args);
var allowedOrigins=HostedConfiguration.Validate(builder.Configuration,builder.Environment);
builder.Services.AddCors(options=>options.AddPolicy("frontend",policy=>policy.WithOrigins(allowedOrigins).WithMethods("GET","POST").WithHeaders("Authorization","Content-Type").AllowCredentials()));
builder.Logging.AddFilter("Microsoft.AspNetCore.Hosting.Diagnostics", LogLevel.Warning);
builder.Services.AddSignalR();
builder.Services.AddSingleton<FirebaseIdentity>();
builder.Services.AddSingleton<HouseholdSubscriptions>();
builder.Services.AddSingleton<LobbyPresence>();
builder.Services.AddSingleton<AwaitingStatus>();
builder.Services.AddHostedService<AwaitingSweep>();
builder.Services.AddSingleton<PlaybackReveal>();
builder.Services.AddHostedService<PlaybackRevealSweep>();
builder.Services.AddSingleton<ISessionNotifications, SessionNotifications>();
if(builder.Configuration["Weather:Policy"] is {Length:>0} weatherPolicy)
{
    if(weatherPolicy!=WeatherWeekendPresets.ContentVersion)throw new InvalidOperationException("Unknown Weather:Policy version.");
    var weatherProfile=builder.Configuration["Weather:Profile"];
    if(string.IsNullOrWhiteSpace(weatherProfile))throw new InvalidOperationException("Weather:Profile is required for the configured Weather:Policy.");
    builder.Services.AddSingleton<IRacePresets>(new WeatherWeekendPresets(weatherProfile));
}
else
{
    if(builder.Configuration["Weather:Profile"] is {Length:>0})throw new InvalidOperationException("Weather:Profile requires Weather:Policy.");
    builder.Services.AddSingleton<IRacePresets,DryRacePresets>();
}
if(builder.Configuration["Disruptions:Policy"] is {Length:>0} disruptionPolicy)
{
    if(disruptionPolicy!=AuthoredDisruptionPolicy.ContentVersion)throw new InvalidOperationException("Unknown Disruptions:Policy version.");
    builder.Services.AddSingleton<IOpeningDisruptionPolicy,AuthoredDisruptionPolicy>();
}
builder.Services.AddSingleton<ISessionStore>(_ => builder.Configuration["Persistence:ProjectId"] is { Length: > 0 } project
    ? PreparedStore(project)
    : builder.Environment.IsDevelopment()&&builder.Configuration["Persistence:Mode"]!="memory"
        ? new FileSessionStore(builder.Configuration["Persistence:LocalPath"]??Path.GetFullPath(Path.Combine(builder.Environment.ContentRootPath,"../../../.tools/local-state")))
        : new VolatileSessionStore());
FirestoreSessionStore PreparedStore(string project)
{
    var store=new FirestoreSessionStore(project,builder.Configuration["Persistence:EmulatorHost"]??Environment.GetEnvironmentVariable("FIRESTORE_EMULATOR_HOST"));
    try{store.PrepareMembershipIndex(builder.Configuration.GetValue<int?>("Persistence:MembershipMigrationLimit")??1000);return store;}
    catch{store.Dispose();throw;}
}
builder.Services.AddSingleton<TimeProvider>(TimeProvider.System);
builder.Services.AddSingleton<IGoogleWakeupTokens,GoogleWakeupTokens>();
builder.Services.AddSingleton<WakeupIdentity>();
if(builder.Configuration["Wakeups:Queue"] is {Length:>0})builder.Services.AddSingleton<IScheduledWakeups,CloudTasksWakeups>();
else if(builder.Environment.IsDevelopment()&&builder.Configuration["Wakeups:Mode"]!="manual")
{
    builder.Services.AddSingleton<LocalWakeupQueue>();
    builder.Services.AddSingleton<IScheduledWakeups>(services=>services.GetRequiredService<LocalWakeupQueue>());
    builder.Services.AddHostedService<LocalWakeupDelivery>();
}
builder.Services.AddSingleton<SessionCoordinator>();
builder.Services.AddSingleton<ICampaignStore,CampaignStore>();
builder.Services.AddSingleton<CampaignContentCatalog>(_=>new());
builder.Services.AddSingleton<CampaignCoordinator>();
builder.Services.ConfigureHttpJsonOptions(options => options.SerializerOptions.Converters.Add(new JsonStringEnumConverter()));
var app = builder.Build();
app.Use(async(context,next)=>{
    // CORS does not protect WebSocket upgrades. Check browser Origin on API and hub requests too.
    if(allowedOrigins.Length>0&&(context.Request.Path.StartsWithSegments("/api")||context.Request.Path.StartsWithSegments("/hubs"))
        &&context.Request.Headers.TryGetValue("Origin",out var origin)&&!allowedOrigins.Contains(origin.ToString(),StringComparer.Ordinal))
    {context.Response.StatusCode=403;return;}
    await next(context);
});
app.UseCors("frontend");
app.Use(async (context, next) =>
{
    // Private observations and controller authority must never enter browser/offline caches.
    if(context.Request.Path.StartsWithSegments("/api/campaigns") || context.Request.Path.StartsWithSegments("/api/lobbies") || context.Request.Path.StartsWithSegments("/hubs/race") || context.Request.Path.Value?.EndsWith("/team",StringComparison.Ordinal)==true)
        context.Response.Headers.CacheControl="no-store";
    try { await next(context); }
    catch (SessionFault fault)
    {
        context.Response.StatusCode = fault.Failure switch
        { SessionFailure.Forbidden => 403, SessionFailure.Unavailable => 404, SessionFailure.Conflict => 409, SessionFailure.StorageUnavailable => 503, _ => 400 };
        await context.Response.WriteAsJsonAsync(new { code = fault.Failure.ToString(), message = fault.Message, currentState=fault.CurrentState });
    }
});
app.Use(async(context,next)=>
{
    await next(context);
    if(!HttpMethods.IsPost(context.Request.Method)||context.Response.StatusCode>=400||!context.Request.Path.StartsWithSegments("/api"))return;
    var awaiting=context.RequestServices.GetRequiredService<AwaitingStatus>();
    if(context.Request.Path.StartsWithSegments("/api/lobbies")&&context.GetRouteValue("id") is string session)
    {
        if(context.GetRouteValue("teamId") is string teamId)awaiting.RecordActivity(session,teamId);else awaiting.Watch(session);
        context.RequestServices.GetRequiredService<PlaybackReveal>().Watch(session);
    }
    await awaiting.PublishChanged();
});
app.MapLobbyEndpoints();
app.MapGet("/api/lobbies/{id}/awaiting",(string id,AwaitingStatus awaiting)=>awaiting.Snapshot(id));
app.MapCampaignEndpoints();
app.MapPreparationEndpoints();
app.MapQualifyingEndpoints();
app.MapAssistanceEndpoints();
app.MapWakeupEndpoints();
app.MapControlEndpoints();
app.MapPost("/api/sessions", (CreateSessionInput input, SessionCoordinator sessions) => sessions.Create(input));
app.MapGet("/api/sessions/{id}", (string id, SessionCoordinator sessions) => sessions.Public(id));
app.MapGet("/api/sessions/{id}/team", (string id, HttpRequest request, SessionCoordinator sessions) => sessions.Team(id, Capability(request)));
app.MapPost("/api/sessions/{id}/safety-car-plans", (string id, SafetyCarTeamCommand command, HttpRequest request, SessionCoordinator sessions) => sessions.SubmitSafetyCar(id, Capability(request), command));
app.MapPost("/api/sessions/{id}/plans", (string id, TeamCommand command, HttpRequest request, SessionCoordinator sessions) => sessions.Submit(id, Capability(request), command));
app.MapPost("/api/sessions/{id}/restart", (string id, HttpRequest request, SessionCoordinator sessions) => sessions.Restart(id, Capability(request)));
app.MapPost("/api/sessions/{id}/presentation-timing", (string id, PresentationTimingInput input, SessionCoordinator sessions) =>
    Results.Ok(new { recorded = sessions.RecordPresentationTiming(id, input) }));
app.MapGet("/api/designer/sessions/{id}/record", (string id, HttpContext context, IConfiguration configuration, SessionCoordinator sessions) =>
{
    RequireDesigner(context, configuration);
    return sessions.DesignerRecord(id);
});
app.MapGet("/api/designer/lobbies/{id}/preparation",(string id,HttpContext context,IConfiguration configuration,SessionCoordinator sessions)=>
{
    RequireDesigner(context,configuration);
    return sessions.PreparationAutomaticRecords(id);
});
app.MapPost("/api/designer/replay/verify", (JsonElement input, HttpContext context, IConfiguration configuration) =>
{
    RequireDesigner(context, configuration);
    try { return Results.Ok(BrowserReplay.Verify(BrowserReplay.Read(input))); }
    catch (Exception error) when (error is ArgumentException or JsonException)
    { return Results.BadRequest(new { code = "InvalidReplay", message = error.Message }); }
});
app.MapHub<RaceHub>("/hubs/race");
app.MapGet("/health", () => Results.Ok(new { status = "ready" }));
app.Run();
static string? Capability(HttpRequest request) => request.Headers.Authorization.FirstOrDefault() is { } value && value.StartsWith("Bearer ", StringComparison.Ordinal) ? value[7..] : null;
static void RequireDesigner(HttpContext context, IConfiguration configuration)
{
    var expected = configuration["Designer:Key"];
    var supplied = context.Request.Headers["X-Designer-Key"].FirstOrDefault();
    var remote = context.Connection.RemoteIpAddress;
    // TestServer has no remote socket. Real diagnostics require a local request and independent configured key.
    if (string.IsNullOrWhiteSpace(expected) || supplied is null || remote is not null && !System.Net.IPAddress.IsLoopback(remote)
        || !CryptographicOperations.FixedTimeEquals(SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(expected)),
            SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(supplied))))
        throw new SessionFault(SessionFailure.Forbidden, "Designer diagnostics are disabled or not authorized on this host.");
}
public partial class Program;
