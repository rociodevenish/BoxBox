using System.Net.Http.Json;
using System.Text.Json;
using Game.Application;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Xunit;
namespace Game.Api.Tests;
public sealed class DecisionWindowTests
{
    private static TeamCommand Team01()=>new(Guid.NewGuid().ToString(),0,1,[new("driver-01","Push","Stay Out",null,"Neutral"),new("driver-02","Conserve","Pit","Hard","Neutral")]);
    [Fact]
    public async Task Race_window_has_no_clock_and_stays_open_until_the_host_bailout()
    {
        var clock=new ControlledClock();await using var server=Server(clock);using var client=server.CreateClient();
        var (id,device)=await StartShared(client);
        var opened=await client.GetFromJsonAsync<JsonElement>($"/api/sessions/{id}");
        Assert.False(opened.TryGetProperty("decisionDeadlineUtc",out _));Assert.False(opened.TryGetProperty("timingPolicy",out _));
        clock.Advance(TimeSpan.FromDays(3));
        await server.Services.GetRequiredService<SessionCoordinator>().SweepWakeups();
        var waiting=await client.GetFromJsonAsync<JsonElement>($"/api/sessions/{id}");
        Assert.Equal("awaiting-decisions",waiting.GetProperty("lifecycle").GetString());Assert.Equal(opened.GetProperty("revision").GetInt64(),waiting.GetProperty("revision").GetInt64());
        (await client.PostAsJsonAsync($"/api/lobbies/{id}/teams/team-01/plans?deviceId={device}",Team01())).EnsureSuccessStatusCode();
        var closed=await client.PostAsJsonAsync($"/api/lobbies/{id}/race/finish",new{commandId=Guid.NewGuid().ToString(),phase=0,windowRevision=1});closed.EnsureSuccessStatusCode();
        var state=await closed.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("phase-result",state.GetProperty("lifecycle").GetString());Assert.Equal(5,state.GetProperty("leaderLap").GetInt32());
        var sources=state.GetProperty("decisionSources").EnumerateArray().ToDictionary(s=>s.GetProperty("teamId").GetString()!,s=>s.GetProperty("source").GetString());
        Assert.Equal("human",sources["team-01"]);Assert.Equal("timeout-ai",sources["team-02"]);
        client.DefaultRequestHeaders.Add("X-Designer-Key","deadline-test-diagnostics");
        var record=await client.GetFromJsonAsync<JsonElement>($"/api/designer/sessions/{id}/record");
        var driver1=record.GetProperty("replay").GetProperty("plan").GetProperty("scheduled").EnumerateArray().Single(p=>p.GetProperty("driverId").GetString()=="driver-01");
        Assert.Equal("Push",driver1.GetProperty("decision").GetProperty("pace").GetString());
    }
    [Fact]
    public async Task Pause_restart_and_resume_leave_the_window_open_until_the_last_lock()
    {
        var clock=new ControlledClock();string id,device,token;
        await using(var server=Server(clock,true))
        {
            using var client=server.CreateClient();(id,device)=await StartShared(client);token=client.DefaultRequestHeaders.Authorization!.Parameter!;
            (await client.PostAsJsonAsync($"/api/lobbies/{id}/pause",new{})).EnsureSuccessStatusCode();
            Assert.False((await client.GetFromJsonAsync<JsonElement>($"/api/sessions/{id}")).TryGetProperty("pausedRemainingSeconds",out _));
        }
        clock.Advance(TimeSpan.FromDays(3));
        await using var restarted=Server(clock,true);using var host=restarted.CreateClient();host.DefaultRequestHeaders.Authorization=new("Bearer",token);
        (await host.PostAsJsonAsync($"/api/lobbies/{id}/resume",new{})).EnsureSuccessStatusCode();
        clock.Advance(TimeSpan.FromDays(3));
        await restarted.Services.GetRequiredService<SessionCoordinator>().SweepWakeups();
        var resumed=await host.GetFromJsonAsync<JsonElement>($"/api/sessions/{id}");
        Assert.Equal("awaiting-decisions",resumed.GetProperty("lifecycle").GetString());Assert.Equal(0,resumed.GetProperty("phase").GetInt32());Assert.False(resumed.GetProperty("paused").GetBoolean());
        (await host.PostAsJsonAsync($"/api/lobbies/{id}/teams/team-01/plans?deviceId={device}",Team01())).EnsureSuccessStatusCode();
        var team02=new TeamCommand(Guid.NewGuid().ToString(),0,1,[new("driver-03","Standard","Stay Out",null,"Neutral"),new("driver-04","Standard","Stay Out",null,"Neutral")]);
        (await host.PostAsJsonAsync($"/api/lobbies/{id}/teams/team-02/plans?deviceId={device}",team02)).EnsureSuccessStatusCode();
        var closed=await host.GetFromJsonAsync<JsonElement>($"/api/sessions/{id}");
        Assert.Equal("phase-result",closed.GetProperty("lifecycle").GetString());
        Assert.All(closed.GetProperty("decisionSources").EnumerateArray(),source=>Assert.Equal("human",source.GetProperty("source").GetString()));
    }
    [Fact]
    public async Task Failed_bailout_outcome_write_restarts_from_saved_complete_plan()
    {
        var clock=new ControlledClock();var store=new TimeoutFailureStore(new FirestoreSessionStore("demo-f1game",Environment.GetEnvironmentVariable("F1_RECOVERY_HOST")??"127.0.0.1:19100"));string id;
        await using(var server=Server(clock,true).WithWebHostBuilder(builder=>builder.ConfigureServices(services=>services.AddSingleton<ISessionStore>(store))))
        {
            using var host=server.CreateClient();(id,_)=await StartShared(host);store.FailOnSecondWrite=true;
            var failed=await host.PostAsJsonAsync($"/api/lobbies/{id}/race/finish",new{commandId=Guid.NewGuid().ToString(),phase=0,windowRevision=1});
            Assert.Equal(System.Net.HttpStatusCode.ServiceUnavailable,failed.StatusCode);
            var saved=JsonSerializer.Deserialize<JsonElement>(store.Read(id)!.Payload);
            Assert.Equal(JsonValueKind.Object,saved.GetProperty("lobby").GetProperty("race").GetProperty("pendingPlan").ValueKind);
        }
        await using var restarted=Server(clock,true);using var client=restarted.CreateClient();
        var state=await client.GetFromJsonAsync<JsonElement>($"/api/sessions/{id}");Assert.Equal(5,state.GetProperty("leaderLap").GetInt32());Assert.True(state.GetProperty("paused").GetBoolean());
        Assert.All(state.GetProperty("decisionSources").EnumerateArray(),source=>Assert.Equal("timeout-ai",source.GetProperty("source").GetString()));
    }
    [Fact]
    public async Task Old_save_with_a_decision_clock_loads_and_ignores_the_expired_deadline()
    {
        var clock=new ControlledClock();using var store=new FirestoreSessionStore("demo-f1game",Environment.GetEnvironmentVariable("F1_RECOVERY_HOST")??"127.0.0.1:19100");string id,device,token;
        await using(var server=Server(clock,true))
        {
            using var client=server.CreateClient();(id,device)=await StartShared(client);token=client.DefaultRequestHeaders.Authorization!.Parameter!;
        }
        var stored=store.Read(id)!;var saved=System.Text.Json.Nodes.JsonNode.Parse(stored.Payload)!;var window=saved["lobby"]!["race"]!["window"]!;
        window["deadline"]=clock.GetUtcNow().AddSeconds(90).ToString("O");window["pausedRemaining"]=null;
        window["timingPolicy"]=System.Text.Json.Nodes.JsonNode.Parse("""{"baseSeconds":90,"handoffSeconds":30,"effectiveSeconds":90}""");
        store.Write(id,stored.Version,saved.ToJsonString(),null);
        clock.Advance(TimeSpan.FromHours(1));
        await using var restarted=Server(clock,true);using var host=restarted.CreateClient();host.DefaultRequestHeaders.Authorization=new("Bearer",token);
        await restarted.Services.GetRequiredService<SessionCoordinator>().SweepWakeups();
        var loaded=await host.GetFromJsonAsync<JsonElement>($"/api/sessions/{id}");
        Assert.Equal(0,loaded.GetProperty("phase").GetInt32());Assert.False(loaded.TryGetProperty("decisionDeadlineUtc",out _));
        (await host.PostAsJsonAsync($"/api/lobbies/{id}/resume",new{})).EnsureSuccessStatusCode();
        (await host.PostAsJsonAsync($"/api/lobbies/{id}/teams/team-01/plans?deviceId={device}",Team01())).EnsureSuccessStatusCode();
        Assert.Equal("awaiting-decisions",(await host.GetFromJsonAsync<JsonElement>($"/api/sessions/{id}")).GetProperty("lifecycle").GetString());
    }
    private sealed class TimeoutFailureStore(ISessionStore inner):ISessionStore
    {
        public bool FailOnSecondWrite {get;set;}
        private int writes;
        public StoredSession? Read(string id)=>inner.Read(id);
        public IReadOnlyList<string> FindByJoinCode(string code)=>inner.FindByJoinCode(code);
        public string Write(string id,string? version,string payload,string? code){if(FailOnSecondWrite&&++writes==2)throw new IOException("Outcome save interrupted");return inner.Write(id,version,payload,code);}
    }
    internal static WebApplicationFactory<Program> Server(ControlledClock clock,bool durable=false)=>new WebApplicationFactory<Program>().WithWebHostBuilder(builder=>{
        builder.ConfigureAppConfiguration((_,config)=>config.AddInMemoryCollection(new Dictionary<string,string?>{["Wakeups:Mode"]="manual",["Persistence:ProjectId"]=durable?"demo-f1game":null,["Persistence:EmulatorHost"]=Environment.GetEnvironmentVariable("F1_RECOVERY_HOST")??"127.0.0.1:19100",["Firebase:ProjectId"]="demo-f1game",["Designer:Key"]="deadline-test-diagnostics"}));
        builder.ConfigureServices(services=>services.AddSingleton<TimeProvider>(clock));
    });
    internal static async Task<(string Id,string Device)> StartShared(HttpClient client)
    {
        client.DefaultRequestHeaders.Authorization=new("Bearer",await LobbyTests.Identity(false));
        var response=await client.PostAsJsonAsync("/api/lobbies",new{preset="open-equal",laps=6,seed=123,mode="Competitive",name="Host"});
        Assert.True(response.IsSuccessStatusCode,await response.Content.ReadAsStringAsync());
        var created=(await response.Content.ReadFromJsonAsync<JsonElement>());
        var id=created.GetProperty("lobby").GetProperty("sessionId").GetString()!;var device=created.GetProperty("membership").GetProperty("deviceId").GetString()!;
        foreach(var (name,team) in new[]{("Alex","team-01"),("Sam","team-02")})
        {
            var added=(await(await client.PostAsJsonAsync($"/api/lobbies/{id}/participants",new{name,deviceId=device})).Content.ReadFromJsonAsync<JsonElement>());
            var player=added.GetProperty("players").EnumerateArray().Single(p=>p.GetProperty("name").GetString()==name).GetProperty("playerId").GetString();
            (await client.PostAsJsonAsync($"/api/lobbies/{id}/assignments",new{teamId=team,playerId=player,deviceId=device,control="SharedTablet"})).EnsureSuccessStatusCode();
        }
        (await client.PostAsJsonAsync($"/api/lobbies/{id}/start",new{})).EnsureSuccessStatusCode();return(id,device);
    }
    internal sealed class ControlledClock:TimeProvider
    {
        private DateTimeOffset now=DateTimeOffset.Parse("2026-10-11T01:00:00Z");
        public override DateTimeOffset GetUtcNow()=>now;
        public void Advance(TimeSpan elapsed)=>now+=elapsed;
    }
}
