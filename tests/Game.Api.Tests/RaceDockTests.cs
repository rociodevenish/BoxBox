using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Game.Api;
using Game.Application;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Xunit;
namespace Game.Api.Tests;

public sealed class RaceDockTests
{
 private sealed class Clock:TimeProvider {private DateTimeOffset now=DateTimeOffset.Parse("2026-10-25T00:00:00Z");public override DateTimeOffset GetUtcNow()=>now;public void Advance(double seconds)=>now=now.AddSeconds(seconds);}
 private static WebApplicationFactory<Program> Server(Clock clock)=>LobbyTests.Server().WithWebHostBuilder(b=>b.UseSetting("Wakeups:Mode","manual").ConfigureServices(s=>s.Replace(ServiceDescriptor.Singleton<TimeProvider>(clock))));
 private sealed record Weekend(HttpClient Client,SessionCoordinator Sessions,string Id,string Device);

 /// <summary>Plays a one-team campaign weekend up to the first open race window.</summary>
 private static async Task<Weekend> RaceWindow(WebApplicationFactory<Program> server,Clock clock)
 {
  var client=server.CreateClient();client.DefaultRequestHeaders.Authorization=new("Bearer",await LobbyTests.Identity(false));
  var created=await client.PostAsJsonAsync("/api/campaigns",new CreateCampaignInput(Guid.NewGuid().ToString(),"Host",Laps:20));created.EnsureSuccessStatusCode();
  var joined=(await created.Content.ReadFromJsonAsync<CampaignJoined>())!;var id=joined.Campaign.CampaignId;var weekend=joined.Campaign.WeekendId;var device=joined.Weekend.Membership.DeviceId;
  (await client.PostAsJsonAsync($"/api/lobbies/{weekend}/claims",new ClaimTeamInput("team-01",device))).EnsureSuccessStatusCode();
  (await client.PostAsJsonAsync($"/api/campaigns/{id}/prepare",new{})).EnsureSuccessStatusCode();
  var ownUri=$"/api/lobbies/{weekend}/preparation/teams/team-01?deviceId={device}";
  foreach(var operation in new[]{"practice","confirm"})
  {
   var own=(await client.GetFromJsonAsync<PreparationTeamSnapshot>(ownUri))!;
   (await client.PostAsJsonAsync(ownUri.Replace("?","/"+operation+"?"),new PracticeCommand(Guid.NewGuid().ToString(),own.Revision,own.AssignmentRevision))).EnsureSuccessStatusCode();
  }
  (await client.PostAsJsonAsync($"/api/campaigns/{id}/start",new CampaignStartInput(Guid.NewGuid().ToString()))).EnsureSuccessStatusCode();
  var sessions=server.Services.GetRequiredService<SessionCoordinator>();
  for(var n=0;n<40;n++)
  {
   if(sessions.LobbyPublic(weekend).Lifecycle=="started"&&sessions.Public(weekend) is {Lifecycle:"awaiting-decisions"})return new(client,sessions,weekend,device);
   if(sessions.LobbyPublic(weekend).Lifecycle=="started"&&sessions.Public(weekend) is {Lifecycle:"phase-result"} opening)
   {(await client.PostAsJsonAsync($"/api/lobbies/{weekend}/continue",new DueTransitionInput(Guid.NewGuid().ToString(),opening.Phase,opening.WindowRevision))).EnsureSuccessStatusCode();continue;}
   clock.Advance(3600);await HostGateBailout.PassOpenGate(client,weekend);await sessions.SweepWakeups();
  }
  throw new Exception("The race never opened a decision window.");
 }
 private static async Task<JsonElement> Race(Weekend weekend)=>await weekend.Client.GetFromJsonAsync<JsonElement>($"/api/sessions/{weekend.Id}");
 private static async Task<HttpResponseMessage> Lock(Weekend weekend,string pace="Push")
 {
  var team=await weekend.Client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{weekend.Id}/teams/team-01?deviceId={weekend.Device}");
  var cars=team.GetProperty("cars").EnumerateArray().Select(c=>c.GetProperty("driverId").GetString()!).ToArray();
  var kind=team.TryGetProperty("windowKind",out var k)&&k.ValueKind==JsonValueKind.String?k.GetString():null;
  var phase=team.GetProperty("phase").GetInt32();var revision=team.GetProperty("commandRevision").GetInt64();
  return kind=="SafetyCar"
   ?await weekend.Client.PostAsJsonAsync($"/api/lobbies/{weekend.Id}/teams/team-01/safety-car-plans?deviceId={weekend.Device}",new SafetyCarTeamCommand(Guid.NewGuid().ToString(),phase,revision,cars.Select(c=>new SafetyCarCarCommand(c,"Stay Out",null)).ToArray()))
   :await weekend.Client.PostAsJsonAsync($"/api/lobbies/{weekend.Id}/teams/team-01/plans?deviceId={weekend.Device}",new TeamCommand(Guid.NewGuid().ToString(),phase,revision,cars.Select(c=>new CarCommand(c,kind=="Weather"?"Conserve":pace,"Stay Out",null,"Neutral")).ToArray(),kind));
 }

 /// <summary>The saved session as plain JSON: everything the server knows, hidden values included.</summary>
 private static string Saved(WebApplicationFactory<Program> server,string id)
 {
  var json=server.Services.GetRequiredService<ISessionStore>().Read(id)!.Payload;
  // The recovery record is itself saved compressed inside the stored envelope.
  while(JsonDocument.Parse(json).RootElement is var root&&root.TryGetProperty("storageFormat",out _))
  {
   using var brotli=new System.IO.Compression.BrotliStream(new MemoryStream(Convert.FromBase64String(root.GetProperty("data").GetString()!)),System.IO.Compression.CompressionMode.Decompress);
   using var reader=new StreamReader(brotli);json=reader.ReadToEnd();
  }
  return json;
 }
 /// <summary>
 /// Simple and Full are only two presentations of the same public payloads, so a hidden value that stays out of these
 /// payloads stays out of both views.
 /// </summary>
 [Fact]
 public async Task Public_race_payloads_carry_no_exact_tyre_condition_form_draws_or_opponent_choices()
 {
  var clock=new Clock();await using var server=Server(clock);var weekend=await RaceWindow(server,clock);
  (await Lock(weekend)).EnsureSuccessStatusCode();
  var saved=JsonDocument.Parse(Saved(server,weekend.Id)).RootElement.GetProperty("lobby").GetProperty("race");
  var own=await weekend.Client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{weekend.Id}/teams/team-01?deviceId={weekend.Device}");
  // The server holds these: the race's draw seed, the AI teams' locked calls and the controller's exact tyre estimates.
  Assert.Equal(JsonValueKind.Number,saved.GetProperty("input").GetProperty("seed").ValueKind);
  Assert.Contains(saved.GetProperty("automaticPlans").EnumerateArray().SelectMany(plan=>plan.GetProperty("decisions").EnumerateObject()),decision=>!decision.Name.StartsWith("team-01"));
  var tyreEstimates=own.GetProperty("cars").EnumerateArray().Select(car=>car.GetProperty("estimatedTyreCondition").GetDouble().ToString("R",System.Globalization.CultureInfo.InvariantCulture)).ToArray();
  Assert.NotEmpty(tyreEstimates);
  var timeline=(await Race(weekend)).GetProperty("timeline");
  clock.Advance(Math.Ceiling(timeline.GetProperty("durationMs").GetInt32()/1000d));
  foreach(var uri in new[]{$"/api/sessions/{weekend.Id}",$"/api/lobbies/{weekend.Id}/phase-timeline"})
  {
   var json=await weekend.Client.GetStringAsync(uri);
   foreach(var key in new[]{"seed","randomness","raceForm","raceFormVariation","tyreCondition","estimatedTyreCondition","decisions","automaticPlans","confirmedPlan","humanDecisions","frozenOpponents","plans"})
    Assert.DoesNotContain("\""+key+"\":",json,StringComparison.OrdinalIgnoreCase);
   Assert.DoesNotContain("\"TyreCondition\"",json);
   foreach(var estimate in tyreEstimates)Assert.DoesNotContain(estimate,json);
   var revealed=JsonDocument.Parse(json).RootElement.GetProperty("timeline");
   Assert.All(revealed.GetProperty("result").GetProperty("revealedCalls").EnumerateArray(),call=>Assert.Equal("team-01",call.GetProperty("teamId").GetString()));
  }
 }
 [Fact]
 public async Task Race_window_has_no_clock_closes_on_the_last_lock_and_plays_one_shared_timeline()
 {
  var clock=new Clock();await using var server=Server(clock);var weekend=await RaceWindow(server,clock);
  var open=await Race(weekend);
  Assert.False(open.TryGetProperty("decisionDeadlineUtc",out _));
  clock.Advance(3600);await weekend.Sessions.SweepWakeups();
  Assert.Equal("awaiting-decisions",(await Race(weekend)).GetProperty("lifecycle").GetString());
  (await Lock(weekend)).EnsureSuccessStatusCode();
  var resolved=await Race(weekend);
  Assert.Equal("phase-result",resolved.GetProperty("lifecycle").GetString());
  var timeline=resolved.GetProperty("timeline");
  Assert.Equal(clock.GetUtcNow(),timeline.GetProperty("startsAtUtc").GetDateTimeOffset());
  var laps=timeline.GetProperty("laps").EnumerateArray().Select(l=>l.GetInt32()).ToArray();
  Assert.NotEmpty(laps);
  Assert.Equal(laps,timeline.GetProperty("events").EnumerateArray().Where(e=>e.GetProperty("kind").GetString()=="lap").Select(e=>e.GetProperty("lap").GetInt32()));
  Assert.Empty(timeline.GetProperty("result").GetProperty("revealedCalls").EnumerateArray());
  var position=await weekend.Client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{weekend.Id}/phase-timeline");
  Assert.Equal(timeline.GetProperty("phase").GetString(),position.GetProperty("timeline").GetProperty("phase").GetString());
  Assert.Equal(0,position.GetProperty("offsetMs").GetInt32());
  clock.Advance(Math.Ceiling(timeline.GetProperty("durationMs").GetInt32()/1000d));
  var calls=(await Race(weekend)).GetProperty("timeline").GetProperty("result").GetProperty("revealedCalls").EnumerateArray().ToArray();
  Assert.NotEmpty(calls);Assert.All(calls,c=>Assert.Equal("team-01",c.GetProperty("teamId").GetString()));
 }
 [Fact]
 public async Task Race_timeline_carries_one_pace_note_per_player_car()
 {
  var clock=new Clock();await using var server=Server(clock);var weekend=await RaceWindow(server,clock);
  var team=await weekend.Client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{weekend.Id}/teams/team-01?deviceId={weekend.Device}");
  var own=team.GetProperty("cars").EnumerateArray().Select(c=>c.GetProperty("driverId").GetString()!).ToHashSet();
  (await Lock(weekend)).EnsureSuccessStatusCode();
  var notes=(await Race(weekend)).GetProperty("timeline").GetProperty("events").EnumerateArray().Where(e=>e.GetProperty("kind").GetString()=="pace").ToArray();
  var owners=notes.Select(n=>n.GetProperty("cars").EnumerateArray().Select(c=>c.GetString()!).First(own.Contains)).ToArray();
  Assert.Equal(own,owners.ToHashSet());Assert.Equal(owners.Length,owners.Distinct().Count());
  Assert.All(notes,n=>Assert.False(string.IsNullOrWhiteSpace(n.GetProperty("text").GetString())));
 }
 [Fact]
 public async Task Next_window_waits_for_playback_to_end_before_the_presentation_hold()
 {
  var clock=new Clock();await using var server=Server(clock);var weekend=await RaceWindow(server,clock);
  (await Lock(weekend)).EnsureSuccessStatusCode();
  var resolved=await Race(weekend);var timeline=resolved.GetProperty("timeline");
  var ends=timeline.GetProperty("startsAtUtc").GetDateTimeOffset().AddMilliseconds(timeline.GetProperty("durationMs").GetInt32());
  Assert.Equal(ends.AddSeconds(8),resolved.GetProperty("presentationDeadlineUtc").GetDateTimeOffset());
 }
 [Fact]
 public async Task Host_bailout_has_ai_lock_the_open_window_and_only_the_host_can_use_it()
 {
  var clock=new Clock();await using var server=Server(clock);var weekend=await RaceWindow(server,clock);
  var open=await Race(weekend);
  var input=new DueTransitionInput(Guid.NewGuid().ToString(),open.GetProperty("phase").GetInt32(),open.GetProperty("windowRevision").GetInt64());
  using var guest=server.CreateClient();guest.DefaultRequestHeaders.Authorization=new("Bearer",await LobbyTests.Identity(true));
  Assert.Equal(HttpStatusCode.Forbidden,(await guest.PostAsJsonAsync($"/api/lobbies/{weekend.Id}/race/finish",input)).StatusCode);
  (await weekend.Client.PostAsJsonAsync($"/api/lobbies/{weekend.Id}/race/finish",input)).EnsureSuccessStatusCode();
  var closed=await Race(weekend);
  Assert.Equal("phase-result",closed.GetProperty("lifecycle").GetString());
  Assert.Contains(closed.GetProperty("decisionSources").EnumerateArray(),s=>s.GetProperty("teamId").GetString()=="team-01"&&s.GetProperty("source").GetString()!="human");
  (await weekend.Client.PostAsJsonAsync($"/api/lobbies/{weekend.Id}/race/finish",input)).EnsureSuccessStatusCode();
  Assert.Equal(closed.GetProperty("revision").GetInt64(),(await Race(weekend)).GetProperty("revision").GetInt64());
 }
 [Fact]
 public async Task Host_pause_holds_playback_on_one_offset_and_resume_continues_from_it()
 {
  var clock=new Clock();await using var server=Server(clock);var weekend=await RaceWindow(server,clock);
  (await Lock(weekend)).EnsureSuccessStatusCode();
  var timeline=(await Race(weekend)).GetProperty("timeline");Assert.True(timeline.GetProperty("durationMs").GetInt32()>2000);
  clock.Advance(1);
  (await weekend.Client.PostAsync($"/api/lobbies/{weekend.Id}/pause",null)).EnsureSuccessStatusCode();
  var paused=(await Race(weekend)).GetProperty("timeline");Assert.True(paused.TryGetProperty("pausedAtUtc",out _));
  clock.Advance(30);
  Assert.Equal(1000,(await weekend.Client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{weekend.Id}/phase-timeline")).GetProperty("offsetMs").GetInt32());
  (await weekend.Client.PostAsync($"/api/lobbies/{weekend.Id}/resume",null)).EnsureSuccessStatusCode();
  var resumed=(await Race(weekend)).GetProperty("timeline");Assert.False(resumed.TryGetProperty("pausedAtUtc",out _));
  Assert.Equal(1000,(await weekend.Client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{weekend.Id}/phase-timeline")).GetProperty("offsetMs").GetInt32());
  clock.Advance(1);
  Assert.Equal(2000,(await weekend.Client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{weekend.Id}/phase-timeline")).GetProperty("offsetMs").GetInt32());
 }


 private sealed class RetiringOpeningPolicy:IOpeningDisruptionPolicy{public OpeningDisruptionConfiguration? ForCircuit(string circuitId)=>circuitId=="track-monza"?new(new(.2,38),new(FailureRate:.01,ComponentWearPerSecond:0,InterruptMajorIncidents:true)):null;}
 [Fact]
 public async Task A_window_with_no_human_car_left_to_command_resolves_without_waiting()
 {
  var clock=new Clock();await using var server=Server(clock).WithWebHostBuilder(b=>b.ConfigureServices(s=>s.AddSingleton<IOpeningDisruptionPolicy>(new RetiringOpeningPolicy())));var weekend=await RaceWindow(server,clock);
  (await Lock(weekend)).EnsureSuccessStatusCode();
  var race=await Race(weekend);Assert.Equal("phase-result",race.GetProperty("lifecycle").GetString());
  clock.Advance(3600);
  (await weekend.Client.PostAsJsonAsync($"/api/lobbies/{weekend.Id}/continue",new DueTransitionInput(Guid.NewGuid().ToString(),race.GetProperty("phase").GetInt32(),race.GetProperty("windowRevision").GetInt64()))).EnsureSuccessStatusCode();
  var team=await weekend.Client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{weekend.Id}/teams/team-01?deviceId={weekend.Device}");
  Assert.All(team.GetProperty("cars").EnumerateArray(),car=>Assert.Equal("retired",car.GetProperty("safetyCar").GetProperty("status").GetString()));
  race=await Race(weekend);
  Assert.Empty(race.GetProperty("readiness").EnumerateArray());
  Assert.NotEqual("awaiting-decisions",race.GetProperty("lifecycle").GetString());
 }
}
