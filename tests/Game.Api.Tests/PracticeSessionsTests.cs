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

public sealed class PracticeSessionsTests
{
 private static WebApplicationFactory<Program> Server(string directory)=>LobbyTests.Server().WithWebHostBuilder(builder=>builder.ConfigureServices(services=>services.Replace(ServiceDescriptor.Singleton<ISessionStore>(new FileSessionStore(directory)))));
 private static HttpClient Client(WebApplicationFactory<Program> server,string token){var client=server.CreateClient();client.DefaultRequestHeaders.Authorization=new("Bearer",token);return client;}
 private static async Task<JsonElement> Post(HttpClient client,string uri,object command){var response=await client.PostAsJsonAsync(uri,command);Assert.True(response.IsSuccessStatusCode,await response.Content.ReadAsStringAsync());return await response.Content.ReadFromJsonAsync<JsonElement>();}
 private static PracticeCommand Command(JsonElement state)=>new(Guid.NewGuid().ToString(),state.GetProperty("revision").GetInt64(),state.GetProperty("assignmentRevision").GetInt64());
 private static async Task<(string Id,string Uri)> Begin(HttpClient client)
 {
  var joined=await Post(client,"/api/lobbies",new{preset="open-equal",laps=6,seed=123,mode="Competitive",name="Practice player"});var id=joined.GetProperty("lobby").GetProperty("sessionId").GetString()!;var device=joined.GetProperty("membership").GetProperty("deviceId").GetString();
  await Post(client,$"/api/lobbies/{id}/claims",new{teamId="team-01",deviceId=device});await Post(client,$"/api/lobbies/{id}/preparation",new{circuitId="track-monza"});return(id,$"/api/lobbies/{id}/preparation/teams/team-01?deviceId={device}");
 }
 [Fact]
 public async Task Three_sessions_preserve_their_context_and_limit_across_retries_concurrency_reopening_and_restart()
 {
  var directory=Path.Combine(Path.GetTempPath(),"boxbox-practice-"+Guid.NewGuid().ToString("N"));var token=await LobbyTests.Identity(false);
  try{
   await using var server=Server(directory);using var client=Client(server,token);var (id,uri)=await Begin(client);var practiceUri=uri.Replace("?","/practice?");
   var state=await client.GetFromJsonAsync<JsonElement>(uri);await Post(client,practiceUri,Command(state));state=await client.GetFromJsonAsync<JsonElement>(uri);var first=state.GetProperty("assessments")[0].GetRawText();
   await Post(client,uri.Replace("?","/setup?"),new{commandId=Guid.NewGuid().ToString(),revision=state.GetProperty("revision").GetInt64(),assignmentRevision=state.GetProperty("assignmentRevision").GetInt64(),setup=new{aero=1,mechanical=-1,tyres=0}});
   state=await client.GetFromJsonAsync<JsonElement>(uri);await Post(client,practiceUri,Command(state));state=await client.GetFromJsonAsync<JsonElement>(uri);
   var contenders=new[]{Command(state),Command(state)};var responses=await Task.WhenAll(contenders.Select(command=>client.PostAsJsonAsync(practiceUri,command)));
   Assert.Single(responses,response=>response.IsSuccessStatusCode);Assert.Single(responses,response=>response.StatusCode==HttpStatusCode.Conflict);var winner=Array.FindIndex(responses,response=>response.IsSuccessStatusCode);var ack=await responses[winner].Content.ReadAsStringAsync();
   state=await client.GetFromJsonAsync<JsonElement>(uri);Assert.Equal(3,state.GetProperty("assessments").GetArrayLength());Assert.Equal(3,state.GetProperty("practiceLimit").GetInt32());Assert.Equal(first,state.GetProperty("assessments")[0].GetRawText());Assert.Equal(1,state.GetProperty("assessments")[1].GetProperty("setup").GetProperty("aero").GetInt32());
   Assert.Equal(state.GetProperty("assessments")[2].GetRawText(),state.GetProperty("assessment").GetRawText());Assert.DoesNotContain("seed",state.GetProperty("assessments").GetRawText(),StringComparison.OrdinalIgnoreCase);
   await using var restarted=Server(directory);using var recovered=Client(restarted,token);Assert.Equal(await client.GetStringAsync(uri),await recovered.GetStringAsync(uri));
   Assert.Equal(ack,await(await recovered.PostAsJsonAsync(practiceUri,contenders[winner])).Content.ReadAsStringAsync());Assert.Equal(HttpStatusCode.Conflict,(await recovered.PostAsJsonAsync(practiceUri,Command(state))).StatusCode);
   await Post(recovered,uri.Replace("?","/confirm?"),Command(state));state=await recovered.GetFromJsonAsync<JsonElement>(uri);await Post(recovered,uri.Replace("?","/reopen?"),Command(state));state=await recovered.GetFromJsonAsync<JsonElement>(uri);
   Assert.Equal(3,state.GetProperty("assessments").GetArrayLength());Assert.Equal(HttpStatusCode.Conflict,(await recovered.PostAsJsonAsync(practiceUri,Command(state))).StatusCode);
   var progress=await recovered.GetFromJsonAsync<JsonElement>($"/api/lobbies/{id}/preparation");
   Assert.Equal(3,progress.GetProperty("readiness").EnumerateArray().Single(team=>team.GetProperty("teamId").GetString()=="team-01").GetProperty("practiceSessions").GetInt32());
   Assert.DoesNotContain("assessment",progress.GetRawText(),StringComparison.OrdinalIgnoreCase);
   Assert.DoesNotContain("setup",progress.GetRawText(),StringComparison.OrdinalIgnoreCase);
  }finally{if(Directory.Exists(directory))Directory.Delete(directory,true);}
 }
 [Fact]
 public async Task Preparation_can_complete_reopen_and_start_qualifying_without_practice()
 {
  var directory=Path.Combine(Path.GetTempPath(),"boxbox-practice-"+Guid.NewGuid().ToString("N"));var token=await LobbyTests.Identity(false);
  try{
   await using var server=Server(directory);using var client=Client(server,token);var (id,uri)=await Begin(client);var state=await client.GetFromJsonAsync<JsonElement>(uri);
   await Post(client,uri.Replace("?","/confirm?"),Command(state));state=await client.GetFromJsonAsync<JsonElement>(uri);Assert.Equal("final-ready",state.GetProperty("lifecycle").GetString());Assert.Equal(JsonValueKind.Null,state.GetProperty("assessment").ValueKind);
   await Post(client,uri.Replace("?","/reopen?"),Command(state));state=await client.GetFromJsonAsync<JsonElement>(uri);Assert.Equal("provisional",state.GetProperty("lifecycle").GetString());Assert.Empty(state.GetProperty("assessments").EnumerateArray());
   await Post(client,uri.Replace("?","/confirm?"),Command(state));var publicState=await client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{id}/preparation");await Post(client,$"/api/lobbies/{id}/qualifying",new{commandId=Guid.NewGuid().ToString(),revision=publicState.GetProperty("revision").GetInt64()});
   Assert.Equal("locked",(await client.GetFromJsonAsync<JsonElement>(uri)).GetProperty("lifecycle").GetString());
  }finally{if(Directory.Exists(directory))Directory.Delete(directory,true);}
 }
}
