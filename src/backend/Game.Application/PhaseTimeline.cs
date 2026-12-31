using Game.Domain;
using System.Text.Json.Serialization;
namespace Game.Application;

public sealed record PhaseTimelineEvent(int AtMs,int? Lap,string Kind,IReadOnlyList<string> Cars,string Text,
    [property:JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)] bool? Spotlight=null,
    [property:JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)] int? HoldMs=null);
public sealed record PhaseClassificationRow(int Position,string EntryId,string DriverId,string TeamId,string Status,int? TimeMilliseconds,
    [property:JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)] bool? Advances=null);
public sealed record RevealedCall(string TeamId,string EntryId,string Call);
public sealed record PhaseTimelineResult(IReadOnlyList<PhaseClassificationRow> Classification,IReadOnlyList<RevealedCall> RevealedCalls);
/// <summary>One resolved phase as every screen plays it: events are due at <see cref="StartsAtUtc"/> plus their offset.</summary>
public sealed record PhaseTimeline(string Phase,IReadOnlyList<int> Laps,DateTimeOffset StartsAtUtc,int DurationMs,IReadOnlyList<PhaseTimelineEvent> Events,PhaseTimelineResult Result,
    [property:JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)] DateTimeOffset? PausedAtUtc=null)
{
    public DateTimeOffset EndsAtUtc=>StartsAtUtc.AddMilliseconds(DurationMs);
    /// <summary>Calls stay hidden until playback ends so no screen learns them before the room sees the outcome.</summary>
    public PhaseTimeline Public(DateTimeOffset now)=>(PausedAtUtc??now)>=EndsAtUtc?this:this with{Result=Result with{RevealedCalls=[]}};
}
public sealed record PhaseTimelinePosition(DateTimeOffset ServerTimeUtc,int OffsetMs,IReadOnlyList<PhaseTimelineEvent> Feed,PhaseTimeline Timeline);
/// <summary>A candidate moment from a phase simulation; <see cref="Drama"/> ranks competing pace notes for the same car.</summary>
public sealed record PhaseBeat(string Kind,IReadOnlyList<string> Cars,string Text,int? Lap=null,double Drama=0);

public static class PhaseTimelines
{
    public const int FeedGapMs=700;
    public const int SpotlightHoldMs=3000;
    public const string Pace="pace";
    private static readonly HashSet<string> SpotlightKinds=["incident","retirement","overtake"];

    /// <summary>The public timeline moment a race event becomes, or null when the room does not see it.</summary>
    public static PhaseBeat? RaceBeat(RaceEvent item,Func<string,string> name)=>item.Kind switch
    {
        RaceEventKind.Overtake when item.OtherDriverId is {} other=>new("overtake",[item.DriverId,other],$"{name(item.DriverId)} passes {name(other)}"),
        RaceEventKind.TyreChanged=>new("pit",[item.DriverId],$"{name(item.DriverId)} pits for {item.Compound}"),
        RaceEventKind.Spin or RaceEventKind.Contact or RaceEventKind.MechanicalFailure=>new("incident",[item.DriverId],$"{name(item.DriverId)}: {Words(item.Kind.ToString())}"),
        RaceEventKind.Retirement=>new("retirement",[item.DriverId],$"{name(item.DriverId)} retires"),
        RaceEventKind.LockUp=>new("lock-up",[item.DriverId],$"{name(item.DriverId)} locks up"),
        _=>null
    };
    internal static string Words(string kind)=>string.Concat(kind.Select((c,i)=>i>0&&char.IsUpper(c)?" "+char.ToLowerInvariant(c):c.ToString()));
    public static PhaseTimeline Build(string phase,IReadOnlyList<int> laps,DateTimeOffset startsAt,IEnumerable<PhaseBeat> beats,IReadOnlySet<string> playerCars,PhaseTimelineResult result)
    {
        var all=beats.ToArray();
        var notes=all.Select((beat,index)=>(beat,index)).Where(b=>b.beat.Kind==Pace)
            .Select(b=>(b.beat,b.index,owner:b.beat.Cars.FirstOrDefault(playerCars.Contains)))
            .Where(b=>b.owner is not null).GroupBy(b=>b.owner)
            .Select(g=>g.OrderByDescending(b=>b.beat.Drama).ThenBy(b=>b.index).First().index).ToHashSet();
        var events=new List<PhaseTimelineEvent>();var cursor=0;
        for(var i=0;i<all.Length;i++)
        {
            var beat=all[i];if(beat.Kind==Pace&&!notes.Contains(i))continue;
            var spotlight=SpotlightKinds.Contains(beat.Kind)&&beat.Cars.Any(playerCars.Contains);
            events.Add(new(cursor,beat.Lap,beat.Kind,beat.Cars,beat.Text,spotlight?true:null,spotlight?SpotlightHoldMs:null));
            cursor+=spotlight?SpotlightHoldMs:FeedGapMs;
        }
        return new(phase,laps,startsAt,cursor,events,result);
    }
    public static PhaseTimelinePosition Position(PhaseTimeline timeline,DateTimeOffset now)
    {
        var offset=(int)Math.Clamp(((timeline.PausedAtUtc??now)-timeline.StartsAtUtc).TotalMilliseconds,0,timeline.DurationMs);
        return new(now,offset,timeline.Events.Where(e=>e.AtMs<=offset).ToArray(),timeline.Public(now));
    }
}
