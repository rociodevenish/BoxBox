using System.Net;
using System.Net.Http.Json;
using Game.Application;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.AspNetCore.Http.Connections;
using Xunit;
namespace Game.Api.Tests;

public sealed class CampaignDisplayTests
{
 [Fact]
 public async Task Anonymous_display_exposes_public_progress_without_joining_or_returning_private_preparation()
 {
  var token=await LobbyTests.Identity(false);await using var server=LobbyTests.Server();
  using var host=server.CreateClient();host.DefaultRequestHeaders.Authorization=new("Bearer",token);
  var creation=await host.PostAsJsonAsync("/api/campaigns",new CreateCampaignInput(Guid.NewGuid().ToString(),"TV host",CampaignName:"Friday night"));creation.EnsureSuccessStatusCode();
  var joined=(await creation.Content.ReadFromJsonAsync<CampaignJoined>())!;var id=joined.Campaign.CampaignId;var session=joined.Campaign.WeekendId;var device=joined.Weekend.Membership.DeviceId;
  (await host.PostAsJsonAsync($"/api/lobbies/{session}/claims",new ClaimTeamInput("team-01",device))).EnsureSuccessStatusCode();
  using var spectator=server.CreateClient();
  var initial=(await spectator.GetFromJsonAsync<CampaignDisplaySnapshot>($"/api/campaigns/{id}/display"))!;
  Assert.Equal("Friday night",initial.CampaignName);Assert.Equal("created",initial.Lifecycle);Assert.Equal(11,initial.Teams.Count);Assert.Equal(2,initial.Calendar.Count);
  Assert.Equal("#FF8000",initial.Teams[0].Colour);Assert.Equal(("NOR",1),(initial.Teams[0].Drivers[0].Code,initial.Teams[0].Drivers[0].Number));
  Assert.Equal(22,initial.Teams.SelectMany(t=>t.Drivers).Select(d=>d.Number).Distinct().Count());
  await using var hub=new HubConnectionBuilder().WithUrl("http://localhost/hubs/race",options=>{options.Transports=HttpTransportType.LongPolling;options.HttpMessageHandlerFactory=_=>server.Server.CreateHandler();}).Build();
  await hub.StartAsync();var lobby=await hub.InvokeAsync<LobbySnapshot>("SubscribeLobbyDisplay",session);Assert.Equal(session,lobby.SessionId);
  Assert.Empty((await spectator.GetFromJsonAsync<LobbyPresenceSnapshot>($"/api/lobbies/{session}/presence"))!.Players);
  (await host.PostAsJsonAsync($"/api/campaigns/{id}/prepare",new{})).EnsureSuccessStatusCode();
  var uri=$"/api/lobbies/{session}/preparation/teams/team-01?deviceId={device}";var own=(await host.GetFromJsonAsync<PreparationTeamSnapshot>(uri))!;
  (await host.PostAsJsonAsync(uri.Replace("?","/practice?"),new PracticeCommand(Guid.NewGuid().ToString(),own.Revision,own.AssignmentRevision))).EnsureSuccessStatusCode();
  var display=(await spectator.GetFromJsonAsync<CampaignDisplaySnapshot>($"/api/campaigns/{id}/display"))!;
  Assert.Equal("event-preparation",display.Lifecycle);Assert.Equal(1,display.Readiness.Single(team=>team.TeamId=="team-01").PracticeSessions);
  var json=await spectator.GetStringAsync($"/api/campaigns/{id}/display");
  foreach(var field in new[]{"assessment","setup","recommendation","deviceId","hostUid","balance","authUid","controllerCapability"})Assert.DoesNotContain("\""+field+"\":",json,StringComparison.OrdinalIgnoreCase);
  Assert.DoesNotContain(device,json);Assert.DoesNotContain(token,json);
  Assert.Equal(HttpStatusCode.Forbidden,(await spectator.PostAsJsonAsync($"/api/campaigns/{id}/start",new CampaignStartInput(Guid.NewGuid().ToString()))).StatusCode);
  Assert.Equal(HttpStatusCode.Forbidden,(await spectator.GetAsync(uri)).StatusCode);
 }
}
