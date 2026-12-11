using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Game.Application;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Xunit;
namespace Game.Api.Tests;

public sealed class LobbyOwnershipTests
{
 private static WebApplicationFactory<Program> Server()=>LobbyTests.Server().WithWebHostBuilder(b=>b.ConfigureServices(s=>s.Replace(ServiceDescriptor.Singleton<ISessionStore>(new VolatileSessionStore()))));
 private static HubConnection Hub(WebApplicationFactory<Program> server,string token)=>new HubConnectionBuilder().WithUrl("http://localhost/hubs/race",options=>{options.Transports=Microsoft.AspNetCore.Http.Connections.HttpTransportType.LongPolling;options.HttpMessageHandlerFactory=_=>server.Server.CreateHandler();options.AccessTokenProvider=()=>Task.FromResult<string?>(token);}).Build();
 private static async Task<JsonElement> Post(HttpClient client,string path,object input){var response=await client.PostAsJsonAsync(path,input);Assert.True(response.IsSuccessStatusCode,await response.Content.ReadAsStringAsync());return await response.Content.ReadFromJsonAsync<JsonElement>();}
 private static HttpClient Client(WebApplicationFactory<Program> server,string token){var client=server.CreateClient();client.DefaultRequestHeaders.Authorization=new("Bearer",token);return client;}
 private static WebApplicationFactory<Program> PersistentServer(string path)=>LobbyTests.Server().WithWebHostBuilder(b=>b.UseSetting("Persistence:Mode","local").UseSetting("Persistence:LocalPath",path));
 [Fact]
 public async Task Account_owner_can_revoke_their_selection_but_not_another_players_or_a_frozen_selection()
 {
  await using var server=Server();using var host=Client(server,await LobbyTests.Identity(false));using var other=Client(server,await LobbyTests.Identity(false));
  var created=await Post(host,"/api/lobbies",new{preset="open-equal",laps=6,seed=123,mode="Competitive",name="Alex"});var lobby=created.GetProperty("lobby");var id=lobby.GetProperty("sessionId").GetString();var device=created.GetProperty("membership").GetProperty("deviceId").GetString();
  var joined=await Post(other,"/api/lobbies/join",new{code=lobby.GetProperty("joinCode").GetString(),name="Taylor"});var otherDevice=joined.GetProperty("membership").GetProperty("deviceId").GetString();
  var claimed=await Post(host,$"/api/lobbies/{id}/claims",new{teamId="team-01",deviceId=device});var revision=claimed.GetProperty("teams")[0].GetProperty("assignmentRevision").GetInt64();
  Assert.Equal(HttpStatusCode.Forbidden,(await other.PostAsJsonAsync($"/api/lobbies/{id}/claims/release",new{teamId="team-01",deviceId=otherDevice,assignmentRevision=revision})).StatusCode);
  var released=await Post(host,$"/api/lobbies/{id}/claims/release",new{teamId="team-01",deviceId=device,assignmentRevision=revision});Assert.Equal(JsonValueKind.Null,released.GetProperty("teams")[0].GetProperty("playerId").ValueKind);
  Assert.Empty((await host.GetFromJsonAsync<JsonElement[]>($"/api/lobbies/{id}/controllers?deviceId={device}"))!);
  await Post(host,$"/api/lobbies/{id}/claims/release",new{teamId="team-01",deviceId=device,assignmentRevision=revision});
  claimed=await Post(host,$"/api/lobbies/{id}/claims",new{teamId="team-01",deviceId=device});
  Assert.Equal(HttpStatusCode.Conflict,(await host.PostAsJsonAsync($"/api/lobbies/{id}/claims/release",new{teamId="team-01",deviceId=device,assignmentRevision=revision})).StatusCode);
  await Post(host,$"/api/lobbies/{id}/start",new{});revision=claimed.GetProperty("teams")[0].GetProperty("assignmentRevision").GetInt64();
  Assert.Equal(HttpStatusCode.Conflict,(await host.PostAsJsonAsync($"/api/lobbies/{id}/claims/release",new{teamId="team-01",deviceId=device,assignmentRevision=revision})).StatusCode);
 }
 [Fact]
 public async Task Authenticated_preparation_connections_are_present_without_a_lobby_subscription()
 {
  await using var server=Server();var token=await LobbyTests.Identity(false);using var client=Client(server,token);
  var created=await Post(client,"/api/campaigns",new{commandId=Guid.NewGuid().ToString(),name="Preparing Alex"});var campaign=created.GetProperty("campaign").GetProperty("campaignId").GetString();var id=created.GetProperty("weekend").GetProperty("lobby").GetProperty("sessionId").GetString();var device=created.GetProperty("weekend").GetProperty("membership").GetProperty("deviceId").GetString();
  await Post(client,$"/api/lobbies/{id}/claims",new{teamId="team-01",deviceId=device});await Post(client,$"/api/campaigns/{campaign}/prepare",new{});
  await using var hub=Hub(server,token);await hub.StartAsync();await hub.InvokeAsync<JsonElement>("SubscribeHouseholdPreparation",id,device,"team-01");
  var connected=await client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{id}/presence");Assert.Equal("Preparing Alex",Assert.Single(connected.GetProperty("players").EnumerateArray()).GetProperty("name").GetString());
 }
 [Fact]
 public async Task Account_constructor_survives_application_restart_and_a_new_device_without_restoring_presence()
 {
  var directory=Path.Combine(Path.GetTempPath(),"boxbox-ownership-"+Guid.NewGuid().ToString("N"));var token=await LobbyTests.Identity(false);string campaign,id,device;
  await using(var server=PersistentServer(directory)){
   using var client=Client(server,token);var created=await Post(client,"/api/campaigns",new{commandId=Guid.NewGuid().ToString(),name="Alex",campaignName="Persistent campaign"});
   campaign=created.GetProperty("campaign").GetProperty("campaignId").GetString()!;id=created.GetProperty("weekend").GetProperty("lobby").GetProperty("sessionId").GetString()!;device=created.GetProperty("weekend").GetProperty("membership").GetProperty("deviceId").GetString()!;
   await Post(client,$"/api/lobbies/{id}/claims",new{teamId="team-01",deviceId=device});
  }
  await using(var restarted=PersistentServer(directory)){
   using var client=Client(restarted,token);var summaries=await client.GetFromJsonAsync<JsonElement[]>("/api/campaigns");Assert.Equal(campaign,Assert.Single(summaries!).GetProperty("campaignId").GetString());
   var returned=await Post(client,$"/api/campaigns/{campaign}/return",new{});var newDevice=returned.GetProperty("membership").GetProperty("deviceId").GetString();Assert.NotEqual(device,newDevice);
   var teams=await client.GetFromJsonAsync<JsonElement[]>($"/api/lobbies/{id}/controllers?deviceId={newDevice}");Assert.Equal("team-01",Assert.Single(teams!).GetProperty("teamId").GetString());
   Assert.Equal("Alex",teams![0].GetProperty("claimantName").GetString());Assert.False(teams[0].GetProperty("guestClaim").GetBoolean());
   var presence=await client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{id}/presence");Assert.Empty(presence.GetProperty("players").EnumerateArray());
  }
 }
 [Fact]
 public async Task Guests_hold_exclusive_claims_until_they_relinquish_and_last_use_is_historical()
 {
  await using var server=Server();using var host=Client(server,await LobbyTests.Identity(false));using var guest=Client(server,await LobbyTests.Identity(true));using var entrant=Client(server,await LobbyTests.Identity(true));
  var created=await Post(host,"/api/lobbies",new{preset="open-equal",laps=6,seed=123,mode="Competitive",name="Host"});var lobby=created.GetProperty("lobby");var id=lobby.GetProperty("sessionId").GetString();var code=lobby.GetProperty("joinCode").GetString();
  var first=await Post(guest,"/api/lobbies/join",new{code,name="Sam"});var device=first.GetProperty("membership").GetProperty("deviceId").GetString();
  var second=await Post(entrant,"/api/lobbies/join",new{code,name="Taylor"});var otherDevice=second.GetProperty("membership").GetProperty("deviceId").GetString();
  var claimed=await Post(guest,$"/api/lobbies/{id}/claims",new{teamId="team-02",deviceId=device});var team=claimed.GetProperty("teams")[1];
  Assert.Equal("Sam",team.GetProperty("claimantName").GetString());Assert.True(team.GetProperty("guestClaim").GetBoolean());
  Assert.Equal(HttpStatusCode.Conflict,(await entrant.PostAsJsonAsync($"/api/lobbies/{id}/claims",new{teamId="team-02",deviceId=otherDevice})).StatusCode);
  Assert.Equal(HttpStatusCode.Conflict,(await host.PostAsJsonAsync($"/api/lobbies/{id}/assignments",new{teamId="team-03",playerId=first.GetProperty("membership").GetProperty("playerId").GetString(),deviceId=(string?)null,control="Private"})).StatusCode);
  var revision=team.GetProperty("assignmentRevision").GetInt64();
  Assert.Equal(HttpStatusCode.Forbidden,(await entrant.PostAsJsonAsync($"/api/lobbies/{id}/claims/release",new{teamId="team-02",deviceId=otherDevice,assignmentRevision=revision})).StatusCode);
  var released=await Post(guest,$"/api/lobbies/{id}/claims/release",new{teamId="team-02",deviceId=device,assignmentRevision=revision});
  Assert.Equal(JsonValueKind.Null,released.GetProperty("teams")[1].GetProperty("playerId").ValueKind);Assert.Equal("Sam",released.GetProperty("teams")[1].GetProperty("lastUsedBy").GetString());
  await Post(guest,$"/api/lobbies/{id}/claims/release",new{teamId="team-02",deviceId=device,assignmentRevision=revision});
  await Post(entrant,$"/api/lobbies/{id}/claims",new{teamId="team-02",deviceId=otherDevice});
  Assert.Equal(HttpStatusCode.Forbidden,(await guest.PostAsJsonAsync($"/api/lobbies/{id}/claims/release",new{teamId="team-02",deviceId=device,assignmentRevision=revision})).StatusCode);
 }
 [Fact]
 public async Task Live_presence_counts_a_player_once_and_disconnect_does_not_erase_their_claim()
 {
  await using var server=Server();var token=await LobbyTests.Identity(false);using var client=Client(server,token);
  var created=await Post(client,"/api/lobbies",new{preset="open-equal",laps=6,seed=123,mode="Competitive",name="Alex"});
  var id=created.GetProperty("lobby").GetProperty("sessionId").GetString();var device=created.GetProperty("membership").GetProperty("deviceId").GetString();
  await Post(client,$"/api/lobbies/{id}/claims",new{teamId="team-01",deviceId=device});
  var initial=await client.GetAsync($"/api/lobbies/{id}/presence");Assert.Equal(HttpStatusCode.OK,initial.StatusCode);
  Assert.Empty((await initial.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("players").EnumerateArray());
  await using var first=Hub(server,token);await using var second=Hub(server,token);
  await first.StartAsync();await first.InvokeAsync<JsonElement>("SubscribeLobby",id,device);
  await second.StartAsync();await second.InvokeAsync<JsonElement>("SubscribeLobby",id,device);
  var present=await client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{id}/presence");Assert.Single(present.GetProperty("players").EnumerateArray());
  await first.StopAsync();present=await client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{id}/presence");Assert.Single(present.GetProperty("players").EnumerateArray());
  await second.StopAsync();
  for(var attempt=0;attempt<100;attempt++){present=await client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{id}/presence");if(present.GetProperty("players").GetArrayLength()==0)break;await Task.Delay(20);}
  Assert.Empty(present.GetProperty("players").EnumerateArray());
  var lobby=await client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{id}");Assert.Equal(created.GetProperty("membership").GetProperty("playerId").GetString(),lobby.GetProperty("teams")[0].GetProperty("playerId").GetString());
 }
 [Fact]
 public async Task Leaving_a_lobby_stream_removes_presence_and_stops_its_snapshots_while_the_connection_stays_open()
 {
  await using var server=Server();var token=await LobbyTests.Identity(false);using var client=Client(server,token);
  var created=await Post(client,"/api/lobbies",new{preset="open-equal",laps=6,seed=123,mode="Competitive",name="Alex"});
  var id=created.GetProperty("lobby").GetProperty("sessionId").GetString();var device=created.GetProperty("membership").GetProperty("deviceId").GetString();
  await using var leaving=Hub(server,token);await using var staying=Hub(server,token);
  var leftSnapshots=0;leaving.On<JsonElement>("lobbySnapshot",_=>Interlocked.Increment(ref leftSnapshots));
  var received=new TaskCompletionSource();staying.On<JsonElement>("lobbySnapshot",_=>received.TrySetResult());
  await leaving.StartAsync();await leaving.InvokeAsync<JsonElement>("SubscribeLobby",id,device);
  Assert.Single((await client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{id}/presence")).GetProperty("players").EnumerateArray());
  await leaving.InvokeAsync("UnsubscribeLobby",id);
  Assert.Empty((await client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{id}/presence")).GetProperty("players").EnumerateArray());
  await staying.StartAsync();await staying.InvokeAsync<JsonElement>("SubscribeLobbyDisplay",id);
  await Post(client,$"/api/lobbies/{id}/claims",new{teamId="team-01",deviceId=device});
  await received.Task.WaitAsync(TimeSpan.FromSeconds(10));await Task.Delay(100);
  Assert.Equal(0,leftSnapshots);Assert.Equal(HubConnectionState.Connected,leaving.State);
  foreach(var stream in new[]{"UnsubscribePreparation","UnsubscribeQualifying","UnsubscribePublic"})await leaving.InvokeAsync(stream,id);
 }
}
