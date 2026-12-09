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
}
