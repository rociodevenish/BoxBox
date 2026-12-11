using Game.Application;
namespace Game.Api;

/// <summary>
/// Republishes a session once its phase playback ends, so screens receive the revealed calls without a refetch.
/// Watched sessions are transport state held in memory, like <see cref="AwaitingStatus"/>.
/// </summary>
public sealed class PlaybackReveal(SessionCoordinator sessions,TimeProvider clock,ILogger<PlaybackReveal> logger)
{
 private readonly object gate=new();
 private readonly Dictionary<string,string> revealed=[];

 public void Watch(string session){lock(gate)revealed.TryAdd(session,"");}

 public async Task PublishEnded()
 {
  string[] ids;lock(gate)ids=revealed.Keys.ToArray();
  foreach(var id in ids)
  {
   try
   {
    var race=sessions.HasRaceTimeline(id);
    if(!race&&!sessions.HasQualifying(id)){lock(gate)revealed.Remove(id);continue;}
    if(sessions.CurrentPhaseTimeline(id)?.Timeline is not {} timeline||clock.GetUtcNow()<timeline.EndsAtUtc)continue;
    var key=$"{timeline.Phase}@{timeline.StartsAtUtc:O}";
    lock(gate){if(revealed.GetValueOrDefault(id)==key)continue;revealed[id]=key;}
    if(race)await sessions.RepublishRace(id);else await sessions.PublishQualifying(id);
   }
   catch(SessionFault fault)when(fault.Failure==SessionFailure.Unavailable){lock(gate)revealed.Remove(id);}
   catch(Exception exception){logger.LogWarning(exception,"Playback reveal publish failed; the result remains available by GET.");}
  }
 }
}

/// <remarks>Resolves <see cref="PlaybackReveal"/> per tick, not at startup, so the host starts before the session store can connect.</remarks>
public sealed class PlaybackRevealSweep(IServiceProvider services,IConfiguration configuration,ILogger<PlaybackRevealSweep> logger):BackgroundService
{
 protected override async Task ExecuteAsync(CancellationToken stoppingToken)
 {
  var interval=TimeSpan.FromMilliseconds(configuration.GetValue("Playback:SweepMilliseconds",500));
  while(!stoppingToken.IsCancellationRequested)
  {
   try{await Task.Delay(interval,stoppingToken);}catch(OperationCanceledException){return;}
   try{await services.GetRequiredService<PlaybackReveal>().PublishEnded();}
   catch(Exception exception){logger.LogWarning(exception,"PlaybackRevealSweep tick failed.");}
  }
 }
}
