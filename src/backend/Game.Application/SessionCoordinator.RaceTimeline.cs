using System.Text.Json;
using Game.Domain;
namespace Game.Application;

public sealed partial class SessionCoordinator
{
    private const string RaceTimelineKey="race-timeline";
    /// <summary>Campaign race windows wait for every lock or the host bailout instead of a decision clock.</summary>
    private bool Clockless(Session session)=>lobbies.TryGetValue(session.Id,out var lobby)&&CampaignIdFor(lobby) is not null;
    private static PhaseTimeline? RaceTimeline(Session session)=>session.ModuleState.TryGetValue(RaceTimelineKey,out var json)?JsonSerializer.Deserialize<PhaseTimeline>(json):null;
    private static void SaveRaceTimeline(Session session,PhaseTimeline timeline)=>session.ModuleState[RaceTimelineKey]=JsonSerializer.Serialize(timeline);
    public bool HasRaceTimeline(string id){lock(gate){EnsureRecovered(id,true);return lobbies.GetValueOrDefault(id)?.Race is {} race&&RaceTimeline(race) is not null;}}
    public async Task RepublishRace(string id)
    {
        Session race;PublicSnapshot display;TeamSnapshot own;
        lock(gate){race=RequireLobby(id).Race??throw new SessionFault(SessionFailure.Unavailable,"The race has not started.");display=Project(race);own=ProjectTeam(race);}
        await PublishRace(race,display,own);
    }
    public async Task<PublicSnapshot> FinishRaceWindow(string id,AuthIdentity identity,DueTransitionInput input)
    {
        if(input is null||!Guid.TryParse(input.CommandId,out _))throw new SessionFault(SessionFailure.InvalidInput,"Finishing a window needs a command identity.");
        await mutations.WaitAsync();
        try
        {
            Session session;Dictionary<string,DriverDecision> complete;PublicSnapshot display;TeamSnapshot own;
            lock(gate)
            {
                var lobby=RequireLobby(id);RequireHost(lobby,identity);
                session=lobby.Race??throw new SessionFault(SessionFailure.Conflict,"Start the race before finishing a window.");
                if(session.Paused||session.Lifecycle!="awaiting-decisions"||input.Phase!=session.Phase||input.WindowRevision!=session.WindowRevision)return Project(session);
                complete=PrepareExpiredPlan(session);display=Project(session);own=ProjectTeam(session);
            }
            await PublishRace(session,display,own);
            await ResolveCommittedPhase(session,complete,null,null,System.Diagnostics.Stopwatch.GetElapsedTime(session.WindowTimestamp).TotalMilliseconds);
            lock(gate)return Project(Require(id));
        }
        finally{mutations.Release();}
    }
    private PhaseTimelinePosition? CurrentRaceTimeline(Session session)=>RaceTimeline(session) is {} timeline?PhaseTimelines.Position(timeline,clock.GetUtcNow()):null;
    private DateTimeOffset PlaybackEnd(Session session)
    {
        var now=clock.GetUtcNow();
        return RaceTimeline(session) is {PausedAtUtc:null} timeline&&timeline.EndsAtUtc>now?timeline.EndsAtUtc:now;
    }
    private void PauseRaceTimeline(Session session,bool paused)
    {
        if(RaceTimeline(session) is {} timeline&&PauseTimeline(timeline,paused) is {} next&&next!=timeline)SaveRaceTimeline(session,next);
    }
    /// <summary>Freezes playback at the current offset, or shifts its start by the paused time so it resumes from that offset.</summary>
    private PhaseTimeline? PauseTimeline(PhaseTimeline? timeline,bool paused)
    {
        var now=clock.GetUtcNow();
        if(paused&&timeline is {PausedAtUtc:null}&&now<timeline.EndsAtUtc)return timeline with{PausedAtUtc=now};
        if(!paused&&timeline is {PausedAtUtc:{} at})return timeline with{StartsAtUtc=timeline.StartsAtUtc+(now-at),PausedAtUtc=null};
        return timeline;
    }
    /// <summary>Turns one resolved race operation into the shared lap-by-lap playback. A phase that resolves while the last one still plays is queued behind it.</summary>
    private void RecordRaceTimeline(Session session,string operation,PhaseResult before,RaceEvent[] fresh,IReadOnlyCollection<RaceEvent> selected,IReadOnlyDictionary<string,DriverDecision> complete,PhaseResult result)
    {
        if(!Clockless(session))return;
        var lobby=lobbies[session.Id];
        var teams=session.Drivers.ToDictionary(d=>d.Id,d=>d.Team);
        var players=session.Drivers.Where(d=>lobby.RequiredTeams.Contains(d.Team)).Select(d=>d.Id).ToHashSet();
        string Name(string id)=>session.OpeningReplay?.Input.Weekends.SelectMany(w=>w.Cars).FirstOrDefault(c=>c.Source.EntryId==id)?.Source.Driver.Name??"Driver "+id[^2..];
        var fromLap=before.LeaderLap;var first=Math.Min(fromLap+1,Math.Max(1,result.LeaderLap));var last=Math.Max(first,result.LeaderLap);
        var laps=Enumerable.Range(first,last-first+1).ToArray();
        var shown=fresh.Where(e=>selected.Contains(e)||players.Contains(e.DriverId)||e.OtherDriverId is {} other&&players.Contains(other)).ToArray();
        var beats=new List<PhaseBeat>();
        foreach(var lap in laps)
        {
            beats.Add(new("lap",[],$"Lap {lap}/{session.Configuration.Laps}",lap));
            foreach(var item in shown.Where(e=>Math.Clamp(e.Lap,first,last)==lap))
                if(Beat(item,Name) is {} beat)beats.Add(beat with{Lap=lap});
        }
        if(operation!="SafetyCar"&&result.Interruption is {} disruption)beats.Add(new("safety-car",[],$"Safety Car deployed: {Words(disruption.Kind.ToString())}",last));
        if(result.WeatherReaction is {} weather)beats.Add(new("weather",[],$"Conditions change: {weather.Band}",last));
        if(operation=="SafetyCar")beats.Add(new("safety-car",[],"Safety Car in. Racing resumes.",last));
        beats.AddRange(PaceNotes(before,result,players,Name,last));
        var classification=result.Classification.Select(row=>new PhaseClassificationRow(row.Position,row.DriverId,row.DriverId,teams[row.DriverId],
            row.RetirementTime is not null?"retired":row.FinishTime is not null?"finished":"running",null)).ToArray();
        var calls=session.RequiredTeams.Order(StringComparer.Ordinal).SelectMany(team=>session.Drivers.Where(d=>d.Team==team&&complete.ContainsKey(d.Id))
            .Select(d=>new RevealedCall(team,d.Id,Call(complete[d.Id],operation)))).ToArray();
        var now=clock.GetUtcNow();var label=$"Race phase {session.Phase}";
        var built=PhaseTimelines.Build(label,laps,now,beats,players,new(classification,calls));
        if(RaceTimeline(session) is {} playing&&(playing.PausedAtUtc??now)<playing.EndsAtUtc)
        {
            var shift=playing.DurationMs;
            built=new(label,playing.Laps.Concat(laps).Distinct().ToArray(),playing.StartsAtUtc,shift+built.DurationMs,
                playing.Events.Concat(built.Events.Select(e=>e with{AtMs=e.AtMs+shift})).ToArray(),built.Result,playing.PausedAtUtc);
        }
        SaveRaceTimeline(session,built);
    }
    /// <summary>Candidate notes on each player car's phase; the timeline keeps only the most dramatic one per car.</summary>
    private static IEnumerable<PhaseBeat> PaceNotes(PhaseResult before,PhaseResult result,IReadOnlySet<string> players,Func<string,string> name,int lap)
    {
        var start=before.Classification.ToDictionary(row=>row.DriverId,row=>row.Position);
        var order=result.Classification.OrderBy(row=>row.Position).ToArray();
        for(var i=0;i<order.Length;i++)
        {
            var row=order[i];if(!players.Contains(row.DriverId))continue;
            if(row.RetirementTime is not null){yield return new(PhaseTimelines.Pace,[row.DriverId],$"{name(row.DriverId)} is out of the race",lap,0.1);continue;}
            yield return new(PhaseTimelines.Pace,[row.DriverId],$"{name(row.DriverId)} runs P{row.Position}",lap,0.1);
            if(start.TryGetValue(row.DriverId,out var from)&&from!=row.Position)
                yield return new(PhaseTimelines.Pace,[row.DriverId],from>row.Position?$"{name(row.DriverId)} gains {from-row.Position} to P{row.Position}":$"{name(row.DriverId)} drops {row.Position-from} to P{row.Position}",lap,10*Math.Abs(from-row.Position));
            if(i>0&&order[i-1] is {RetirementTime:null} ahead&&ahead.GapLaps==row.GapLaps&&row.GapSeconds-ahead.GapSeconds is var gap and >=0 and <1.5)
                yield return new(PhaseTimelines.Pace,[row.DriverId,ahead.DriverId],$"{name(row.DriverId)} is {gap.ToString("0.0",System.Globalization.CultureInfo.InvariantCulture)}s behind {name(ahead.DriverId)}",lap,1/(0.1+gap));
        }
    }
    private static PhaseBeat? Beat(RaceEvent item,Func<string,string> name)=>item.Kind switch
    {
        RaceEventKind.Overtake when item.OtherDriverId is {} other=>new("overtake",[item.DriverId,other],$"{name(item.DriverId)} passes {name(other)}"),
        RaceEventKind.TyreChanged=>new("pit",[item.DriverId],$"{name(item.DriverId)} pits for {item.Compound}"),
        RaceEventKind.Spin or RaceEventKind.Contact or RaceEventKind.MechanicalFailure=>new("incident",[item.DriverId],$"{name(item.DriverId)}: {Words(item.Kind.ToString())}"),
        RaceEventKind.Retirement=>new("incident",[item.DriverId],$"{name(item.DriverId)} retires"),
        RaceEventKind.LockUp=>new("lock-up",[item.DriverId],$"{name(item.DriverId)} locks up"),
        _=>null
    };
    private static string Call(DriverDecision decision,string operation)
    {
        var tyres=decision.PitCompound is {} compound?$"Pit {compound}":"Stay out";
        return operation=="SafetyCar"?tyres:$"{decision.Pace} · {tyres} · {decision.Battle}";
    }
    private static string Words(string kind)=>string.Concat(kind.Select((c,i)=>i>0&&char.IsUpper(c)?" "+char.ToLowerInvariant(c):c.ToString()));
}
