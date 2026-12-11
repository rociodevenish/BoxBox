using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Game.Application;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Xunit;
namespace Game.Api.Tests;

public sealed class QualifyingDraftTests
{
 [Theory]
 [InlineData("Competitive")]
 [InlineData("Family")]
 public async Task Drafts_are_private_durable_retryable_and_do_not_lock_until_explicit_confirmation(string mode)
 {
  var directory=Path.Combine(Path.GetTempPath(),"boxbox-qualifying-drafts-"+Guid.NewGuid().ToString("N"));var token=await LobbyTests.Identity(false);
  try{
   await using var server=LobbyTests.Server().WithWebHostBuilder(builder=>builder.ConfigureServices(services=>services.Replace(ServiceDescriptor.Singleton<ISessionStore>(new FileSessionStore(directory)))));
   using var host=server.CreateClient();host.DefaultRequestHeaders.Authorization=new("Bearer",token);
   var creation=await host.PostAsJsonAsync("/api/campaigns",new CreateCampaignInput(Guid.NewGuid().ToString(),"Qualifying player",Mode:mode));creation.EnsureSuccessStatusCode();var joined=(await creation.Content.ReadFromJsonAsync<CampaignJoined>())!;
   var campaign=joined.Campaign.CampaignId;var session=joined.Campaign.WeekendId;var device=joined.Weekend.Membership.DeviceId;
   (await host.PostAsJsonAsync($"/api/lobbies/{session}/claims",new ClaimTeamInput("team-01",device))).EnsureSuccessStatusCode();(await host.PostAsJsonAsync($"/api/campaigns/{campaign}/prepare",new{})).EnsureSuccessStatusCode();
   var preparationUri=$"/api/lobbies/{session}/preparation/teams/team-01?deviceId={device}";var preparation=(await host.GetFromJsonAsync<PreparationTeamSnapshot>(preparationUri))!;
   (await host.PostAsJsonAsync(preparationUri.Replace("?","/confirm?"),new PracticeCommand(Guid.NewGuid().ToString(),preparation.Revision,preparation.AssignmentRevision))).EnsureSuccessStatusCode();(await host.PostAsJsonAsync($"/api/campaigns/{campaign}/start",new CampaignStartInput(Guid.NewGuid().ToString()))).EnsureSuccessStatusCode();
   var uri=$"/api/lobbies/{session}/qualifying/teams/team-01?deviceId={device}";var own=await host.GetFromJsonAsync<JsonElement>(uri);
   Assert.False(own.GetProperty("locked").GetBoolean());Assert.Equal(2,own.GetProperty("eligibleDrivers").GetArrayLength());
   var first=own.GetProperty("eligibleDrivers")[0].GetProperty("entryId").GetString()!;var second=own.GetProperty("eligibleDrivers")[1].GetProperty("entryId").GetString()!;
   var command=new{commandId=Guid.NewGuid().ToString(),session="Q1",revision=own.GetProperty("revision").GetInt64(),assignmentRevision=own.GetProperty("assignmentRevision").GetInt64(),draftRevision=0,choices=new[]{new{entryId=first,approach="Safe"}}};
   var draftUri=uri.Replace("?","/draft?");var saved=await host.PostAsJsonAsync(draftUri,command);Assert.True(saved.IsSuccessStatusCode,await saved.Content.ReadAsStringAsync());var ack=await saved.Content.ReadAsStringAsync();
   own=await host.GetFromJsonAsync<JsonElement>(uri);Assert.False(own.GetProperty("locked").GetBoolean());Assert.Equal(JsonValueKind.Null,own.GetProperty("choices").ValueKind);Assert.Equal("Safe",own.GetProperty("draftChoices")[0].GetProperty("approach").GetString());
   await using var restarted=LobbyTests.Server().WithWebHostBuilder(builder=>builder.ConfigureServices(services=>services.Replace(ServiceDescriptor.Singleton<ISessionStore>(new FileSessionStore(directory)))));
   using var recovered=restarted.CreateClient();recovered.DefaultRequestHeaders.Authorization=new("Bearer",token);Assert.Equal(ack,await(await recovered.PostAsJsonAsync(draftUri,command)).Content.ReadAsStringAsync());
   own=await recovered.GetFromJsonAsync<JsonElement>(uri);Assert.Equal(1,own.GetProperty("draftRevision").GetInt64());Assert.Equal("Safe",own.GetProperty("draftChoices")[0].GetProperty("approach").GetString());
   var choices=new[]{new{entryId=first,approach="Push"},new{entryId=second,approach="All-Out"}};
   Assert.Equal(HttpStatusCode.Conflict,(await recovered.PostAsJsonAsync(draftUri,new{commandId=Guid.NewGuid().ToString(),command.session,command.revision,command.assignmentRevision,draftRevision=0,choices})).StatusCode);
   (await recovered.PostAsJsonAsync(draftUri,new{commandId=Guid.NewGuid().ToString(),command.session,command.revision,command.assignmentRevision,draftRevision=1,choices})).EnsureSuccessStatusCode();
   using var spectator=restarted.CreateClient();if(mode=="Family"){var open=await spectator.GetStringAsync($"/api/lobbies/{session}/qualifying/open/team-01");Assert.DoesNotContain("draftChoices",open);Assert.DoesNotContain("draftRevision",open);}
   var publicState=await spectator.GetStringAsync($"/api/lobbies/{session}/qualifying");Assert.DoesNotContain("draftChoices",publicState);Assert.DoesNotContain("\"approach\":",publicState);Assert.Equal(HttpStatusCode.Forbidden,(await spectator.PostAsJsonAsync(draftUri,command)).StatusCode);
   (await recovered.PostAsJsonAsync(uri.Replace("?","/choices?"),new{commandId=Guid.NewGuid().ToString(),command.session,command.revision,command.assignmentRevision,choices})).EnsureSuccessStatusCode();
   own=await recovered.GetFromJsonAsync<JsonElement>(uri);Assert.True(own.GetProperty("locked").GetBoolean());Assert.Equal("Push",own.GetProperty("choices")[0].GetProperty("approach").GetString());
   Assert.Equal(HttpStatusCode.Conflict,(await recovered.PostAsJsonAsync(draftUri,new{commandId=Guid.NewGuid().ToString(),command.session,command.revision,command.assignmentRevision,draftRevision=2,choices})).StatusCode);
  }finally{if(Directory.Exists(directory))Directory.Delete(directory,true);}
 }
}
