using System.Text.Json;
using Game.Application;
using Xunit;
namespace Game.Api.Tests;

public sealed class CampaignNamingTests
{
 private sealed class Notifications:ISessionNotifications
 {
  public Task Publish(PublicSnapshot display,TeamSnapshot team)=>Task.CompletedTask;
  public Task PublishHousehold(PublicSnapshot display,IReadOnlyList<TeamSnapshot> teams,IReadOnlyList<OpenTeamSnapshot> openTeams)=>Task.CompletedTask;
 }
 private static CampaignCoordinator Coordinator(VolatileSessionStore store)=>new(new SessionCoordinator(new Notifications(),new DryRacePresets(),store),new CampaignStore(store));
 private static readonly AuthIdentity Host=new("campaign-name-host",false);
 [Fact]
 public void Custom_name_is_distinct_from_player_name_and_survives_restart_and_discovery()
 {
  var store=new VolatileSessionStore();var input=new CreateCampaignInput(Guid.NewGuid().ToString(),"Alex",CampaignName:"  Friday racing  ");
  var created=Coordinator(store).Create(Host,input);
  Assert.Equal("Friday racing",created.Campaign.CampaignName);
  var restarted=Coordinator(store);var restored=restarted.Create(Host,input);
  Assert.Equal(created.Campaign.CampaignId,restored.Campaign.CampaignId);
  Assert.Equal("Friday racing",restored.Campaign.CampaignName);
  var summary=Assert.Single(restarted.Discover(Host));Assert.Equal("Friday racing",summary.CampaignName);Assert.Equal("Alex",summary.HostName);
  var conflict=Assert.Throws<SessionFault>(()=>restarted.Create(Host,input with{CampaignName="Sunday racing"}));Assert.Equal(SessionFailure.Conflict,conflict.Failure);
 }
 [Fact]
 public void Legacy_input_without_a_name_keeps_its_serialized_creation_identity_and_gets_a_fallback()
 {
  var input=new CreateCampaignInput(Guid.NewGuid().ToString(),"Alex");
  var serialized=JsonSerializer.Serialize(input);Assert.DoesNotContain("CampaignName",serialized);
  var legacy=JsonSerializer.Deserialize<CreateCampaignInput>(serialized)!;var store=new VolatileSessionStore();
  var created=Coordinator(store).Create(Host,legacy);
  var retry=Coordinator(store).Create(Host,legacy);
  Assert.Equal(created.Campaign.CampaignId,retry.Campaign.CampaignId);
  Assert.Equal("Competitive · Monza & Monaco · Preset rosters",retry.Campaign.CampaignName);
 }
 [Theory][InlineData("")][InlineData("   ")]
 public void Empty_explicit_names_are_rejected(string name)
 {
  var error=Assert.Throws<SessionFault>(()=>Coordinator(new()).Create(Host,new(Guid.NewGuid().ToString(),"Alex",CampaignName:name)));
  Assert.Equal(SessionFailure.InvalidInput,error.Failure);
 }
 [Fact]
 public void Overlong_names_are_rejected()
 {
  var error=Assert.Throws<SessionFault>(()=>Coordinator(new()).Create(Host,new(Guid.NewGuid().ToString(),"Alex",CampaignName:new string('a',81))));
  Assert.Equal(SessionFailure.InvalidInput,error.Failure);
 }
}
