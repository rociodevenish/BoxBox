using System.Net.Http.Json;
using System.Text.Json;
using Game.Application;
namespace Game.Api.Tests;
/// <summary>
/// Campaign qualifying and race windows have no clock, so a test that sweeps time forward plays the host's "AI finishes the rest" to move past an open window, and presses Lights out on a held grid.
/// </summary>
public static class QualifyingBailout
{
 public static async Task FinishOpenWindow(HttpClient host,string lobby)
 {
  using var race=await host.GetAsync($"/api/sessions/{lobby}");
  if(race.IsSuccessStatusCode)
  {
   var current=await race.Content.ReadFromJsonAsync<JsonElement>();
   if(current.GetProperty("lifecycle").GetString()=="awaiting-decisions"&&!current.GetProperty("paused").GetBoolean()&&current.GetProperty("decisionDeadlineUtc").ValueKind==JsonValueKind.Null)
    (await host.PostAsJsonAsync($"/api/lobbies/{lobby}/race/finish",new DueTransitionInput(Guid.NewGuid().ToString(),current.GetProperty("phase").GetInt32(),current.GetProperty("windowRevision").GetInt64()))).EnsureSuccessStatusCode();
   return;
  }
  using var response=await host.GetAsync($"/api/lobbies/{lobby}/qualifying");
  if(!response.IsSuccessStatusCode)return;
  var state=await response.Content.ReadFromJsonAsync<JsonElement>();
  if(state.GetProperty("lifecycle").GetString()=="grid-ready"){(await host.PostAsJsonAsync($"/api/lobbies/{lobby}/qualifying/lights-out",new{})).EnsureSuccessStatusCode();return;}
  if(state.GetProperty("lifecycle").GetString()!="awaiting-decisions"||state.GetProperty("paused").GetBoolean())return;
  var phase=int.Parse(state.GetProperty("session").GetString()![1..],System.Globalization.CultureInfo.InvariantCulture);
  (await host.PostAsJsonAsync($"/api/lobbies/{lobby}/qualifying/finish",new DueTransitionInput(Guid.NewGuid().ToString(),phase,state.GetProperty("windowRevision").GetInt64()))).EnsureSuccessStatusCode();
 }
 public static async Task FinishOpenWindow(SessionCoordinator sessions,AuthIdentity host,string lobby)
 {
  if(sessions.LobbyPublic(lobby).Lifecycle=="started")
  {
   var current=sessions.Public(lobby);
   if(current.Lifecycle=="awaiting-decisions"&&!current.Paused&&current.DecisionDeadlineUtc is null)await sessions.FinishRaceWindow(lobby,host,new(Guid.NewGuid().ToString(),current.Phase,current.WindowRevision));
   return;
  }
  if(!sessions.HasQualifying(lobby))return;var state=sessions.QualifyingPublic(lobby);
  if(state.Lifecycle=="grid-ready"){await sessions.LightsOut(lobby,host);return;}
  if(state.Lifecycle!="awaiting-decisions"||state.Paused)return;
  await sessions.FinishQualifyingWindow(lobby,host,new(Guid.NewGuid().ToString(),int.Parse(state.Session[1..],System.Globalization.CultureInfo.InvariantCulture),state.WindowRevision));
 }
}
