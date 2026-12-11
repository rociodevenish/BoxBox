using Game.Application;
using Microsoft.AspNetCore.SignalR;
namespace Game.Api;

public sealed record AwaitingTeam(string TeamId,string ConstructorName,string Step,string Status,int IdleSeconds,DateTimeOffset? IdleSinceUtc);
public sealed record AwaitingSnapshot(string SessionId,long Revision,string Stage,IReadOnlyList<string> WaitingOn,IReadOnlyList<AwaitingTeam> Teams);

/// <summary>
/// Per-team Locked/Deciding/Idle status for human teams, built only from public projections so no decision values can leak.
/// Activity and stage-start times are transport state held in memory, like <see cref="LobbyPresence"/>.
/// </summary>
public sealed class AwaitingStatus(SessionCoordinator sessions,CampaignCoordinator campaigns,TimeProvider clock,IHubContext<RaceHub> hub,IConfiguration configuration,ILogger<AwaitingStatus> logger)
{
 private sealed class Tracked{public string Stage="";public DateTimeOffset StageStart;public long Revision;public string Published="";public readonly Dictionary<string,DateTimeOffset> Activity=[];}
 private readonly object gate=new();
 private readonly Dictionary<string,Tracked> tracked=[];
 private TimeSpan IdleAfter=>TimeSpan.FromSeconds(configuration.GetValue("Awaiting:IdleSeconds",120));

 public void Watch(string session){lock(gate)Track(session);}
 public void RecordActivity(string session,string teamId){lock(gate)Track(session).Activity[teamId]=clock.GetUtcNow();}

 public AwaitingSnapshot Snapshot(string session)
 {
  var lobby=sessions.LobbyPublic(session);var (stage,teams)=Progress(lobby);var now=clock.GetUtcNow();
  lock(gate)
  {
   var state=Track(session);
   if(state.Stage!=stage){state.Stage=stage;state.StageStart=now;}
   var required=stage=="development"?lobby.Teams.Where(t=>t.PlayerId is not null).Select(t=>t.TeamId).ToArray():lobby.RequiredTeams;
   var rows=required.Select(teamId=>
   {
    var (step,locked)=teams.GetValueOrDefault(teamId,("Ready",true));var name=lobby.Teams.FirstOrDefault(t=>t.TeamId==teamId)?.ConstructorName??teamId;
    if(locked)return new AwaitingTeam(teamId,name,step,"Locked",0,null);
    var since=state.Activity.TryGetValue(teamId,out var active)&&active>state.StageStart?active:state.StageStart;var idle=now-since;
    return new AwaitingTeam(teamId,name,step,idle>=IdleAfter?"Idle":"Deciding",Math.Max(0,(int)idle.TotalSeconds),since);
   }).ToArray();
   var content=string.Join("|",rows.Select(r=>$"{r.TeamId}:{r.Step}:{r.Status}:{r.IdleSinceUtc:O}"))+"#"+stage;
   if(content!=state.Published){state.Published=content;state.Revision++;}
   return new(session,state.Revision,StageName(stage),rows.Where(r=>r.Status!="Locked").Select(r=>r.TeamId).ToArray(),rows);
  }
 }

 /// <summary>Republishes every tracked session whose status changed; idle-second ticks alone do not count as a change.</summary>
 public async Task PublishChanged()
 {
  string[] ids;lock(gate)ids=tracked.Keys.ToArray();
  foreach(var id in ids)
  {
   try
   {
    long before;lock(gate)before=tracked[id].Revision;
    var snapshot=Snapshot(id);if(snapshot.Revision==before)continue;
    await Task.WhenAll(hub.Clients.Group("lobby:"+id).SendAsync("awaitingSnapshot",snapshot),hub.Clients.Group("preparation:"+id).SendAsync("awaitingSnapshot",snapshot),hub.Clients.Group("awaiting:"+id).SendAsync("awaitingSnapshot",snapshot));
   }
   catch(SessionFault fault)when(fault.Failure==SessionFailure.Unavailable){lock(gate)tracked.Remove(id);}
   catch(Exception exception){logger.LogWarning(exception,"Awaiting status publish failed; the snapshot remains available by GET.");}
  }
 }

 private Tracked Track(string session){if(!tracked.TryGetValue(session,out var state))tracked[session]=state=new(){StageStart=clock.GetUtcNow()};return state;}
 private static string StageName(string stage)=>stage.Split(':')[0];

 private (string Stage,Dictionary<string,(string Step,bool Locked)> Teams) Progress(LobbySnapshot lobby)
 {
  switch(lobby.Lifecycle)
  {
   case "preparing":
   {
    var preparation=sessions.PreparationPublic(lobby.SessionId);
    return("preparation",preparation.Readiness.ToDictionary(r=>r.TeamId,r=>(r.FinalReady?"Final ready":r.PracticeSessions>0?$"Practice {r.PracticeSessions}":"Setup",r.FinalReady||r.Locked)));
   }
   case "qualifying":
   {
    var qualifying=sessions.QualifyingPublic(lobby.SessionId);var open=qualifying.Lifecycle is "awaiting-decisions" or "starting-tyres";
    var step=qualifying.Lifecycle=="starting-tyres"?"Starting tyres":qualifying.Session;
    return($"qualifying:{step}:{qualifying.WindowRevision}",qualifying.Teams.ToDictionary(t=>t.TeamId,t=>(step,!open||t.Locked)));
   }
   case "started":
   {
    var race=sessions.Public(lobby.SessionId);var open=race.Lifecycle is "awaiting-decisions" or "paused-decisions";
    var step=race.Lifecycle=="finished"?"Finished":$"Race window {race.Phase}";
    return($"race:{race.Phase}:{race.WindowRevision}",(race.Readiness??[]).ToDictionary(t=>t.TeamId,t=>(step,!open||t.Locked)));
   }
   case "lobby" when lobby.CampaignId is {} campaign&&campaigns.PendingDevelopment(campaign,lobby.SessionId) is {} development:
    return("development",development.ToDictionary(r=>r.TeamId,r=>(r.Committed?"Done for this round":"Developing",r.Committed)));
   default:return(lobby.Lifecycle,[]);
  }
 }
}

/// <remarks>Resolves <see cref="AwaitingStatus"/> per tick, not at startup, so the host starts before the session store can connect.</remarks>
public sealed class AwaitingSweep(IServiceProvider services,IConfiguration configuration,ILogger<AwaitingSweep> logger):BackgroundService
{
 protected override async Task ExecuteAsync(CancellationToken stoppingToken)
 {
  var interval=TimeSpan.FromSeconds(configuration.GetValue("Awaiting:SweepSeconds",5));
  while(!stoppingToken.IsCancellationRequested)
  {
   try{await Task.Delay(interval,stoppingToken);}catch(OperationCanceledException){return;}
   try{await services.GetRequiredService<AwaitingStatus>().PublishChanged();}
   catch(Exception exception){logger.LogWarning(exception,"AwaitingSweep tick failed.");}
  }
 }
}
