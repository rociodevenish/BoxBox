using System.Net.Http.Json;
using System.Text.Json;
using Game.Application;
namespace Game.Api.Tests;
/// <summary>
/// Qualifying windows have no clock, so a test that sweeps time forward plays the host's "AI finishes the rest" to move past an open window.
/// </summary>
public static class QualifyingBailout
{
 public static async Task FinishOpenWindow(HttpClient host,string lobby)
 {
  using var response=await host.GetAsync($"/api/lobbies/{lobby}/qualifying");
  if(!response.IsSuccessStatusCode)return;
  var state=await response.Content.ReadFromJsonAsync<JsonElement>();
  if(state.GetProperty("lifecycle").GetString()!="awaiting-decisions"||state.GetProperty("paused").GetBoolean())return;
  var phase=int.Parse(state.GetProperty("session").GetString()![1..],System.Globalization.CultureInfo.InvariantCulture);
  (await host.PostAsJsonAsync($"/api/lobbies/{lobby}/qualifying/finish",new DueTransitionInput(Guid.NewGuid().ToString(),phase,state.GetProperty("windowRevision").GetInt64()))).EnsureSuccessStatusCode();
 }
 public static async Task FinishOpenWindow(SessionCoordinator sessions,AuthIdentity host,string lobby)
 {
  if(!sessions.HasQualifying(lobby))return;var state=sessions.QualifyingPublic(lobby);
  if(state.Lifecycle!="awaiting-decisions"||state.Paused)return;
  await sessions.FinishQualifyingWindow(lobby,host,new(Guid.NewGuid().ToString(),int.Parse(state.Session[1..],System.Globalization.CultureInfo.InvariantCulture),state.WindowRevision));
 }
}
