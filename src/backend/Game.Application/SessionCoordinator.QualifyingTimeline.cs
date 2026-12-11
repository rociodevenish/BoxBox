using System.Globalization;
using Game.Domain;
namespace Game.Application;

public sealed partial class SessionCoordinator
{
    public PhaseTimelinePosition? CurrentPhaseTimeline(string id)
    {
        lock(gate)
        {
            var lobby=RequireLobby(id);
            if(lobby.Race is {} race)return CurrentRaceTimeline(race);
            if(!lobby.ModuleState.ContainsKey(QualifyingModule))return null;
            return ReadQualifying(lobby).Timeline is {} timeline?PhaseTimelines.Position(timeline,clock.GetUtcNow()):null;
        }
    }
    private static PhaseTimeline QualifyingTimeline(Lobby lobby,QualifyingState state,QualifyingResult result,DateTimeOffset startsAt)
    {
        var names=AllQualifyingDrivers(state).ToDictionary(d=>d.EntryId,d=>d.Name);
        var times=result.Ranking.ToDictionary(r=>r.EntryId);
        var players=state.Input.Weekends.SelectMany(w=>w.Cars).Where(c=>lobby.RequiredTeams.Contains(c.Source.TeamId)&&times.ContainsKey(c.Source.EntryId)).Select(c=>c.Source.EntryId).ToHashSet();
        var cut=Math.Max(1,result.Ranking.Count(r=>r.Advances));
        var line=cut==1?"pole":"the cut";
        var beats=new List<PhaseBeat>();var order=new List<QualifyingRank>();
        foreach(var entry in state.Input.PreSessionOrder.Where(times.ContainsKey))
        {
            var rank=times[entry];
            if(rank.TimeMilliseconds is not {} time){beats.Add(new("incident",[entry],$"{names[entry]} fails to set a time"));continue;}
            var before=order.ToList();order.Add(rank);order=order.OrderBy(r=>r.TimeMilliseconds).ThenBy(r=>r.Position).ToList();
            var position=order.IndexOf(rank)+1;
            beats.Add(new("lap",[entry],$"{names[entry]} {Lap(time)} · P{position}"));
            if(position<=cut&&before.Count>=cut&&before[cut-1] is {} displaced&&(players.Contains(entry)||players.Contains(displaced.EntryId)))
                beats.Add(new("overtake",[entry,displaced.EntryId],cut==1?$"{names[entry]} takes provisional pole from {names[displaced.EntryId]}":$"{names[entry]} moves into the top {cut} and pushes {names[displaced.EntryId]} out"));
        }
        var pole=result.Ranking.FirstOrDefault(r=>r.TimeMilliseconds is not null)?.TimeMilliseconds;
        var boundary=result.Ranking.Where(r=>r.TimeMilliseconds is not null).ToArray();
        foreach(var rank in result.Ranking.Where(r=>players.Contains(r.EntryId)))
        {
            if(rank.TimeMilliseconds is not {} time){beats.Add(new(PhaseTimelines.Pace,[rank.EntryId],$"{names[rank.EntryId]} has no time on the board",Drama:1));continue;}
            if(pole is {} best)beats.Add(new(PhaseTimelines.Pace,[rank.EntryId],time==best?$"{names[rank.EntryId]} sets the benchmark":$"{names[rank.EntryId]} is {Gap(time-best)} off the fastest lap",Drama:0.1));
            if(cut>1&&boundary.Length>cut)
            {
                var rival=rank.Advances?boundary[cut]:boundary[cut-1];
                if(rival.TimeMilliseconds is {} other)
                {
                    var margin=Math.Abs(other-time);
                    beats.Add(new(PhaseTimelines.Pace,[rank.EntryId,rival.EntryId],rank.Advances?$"{names[rank.EntryId]} clears {line} by {Gap(margin)} over {names[rival.EntryId]}":$"{names[rank.EntryId]} misses {line} by {Gap(margin)} to {names[rival.EntryId]}",Drama:1000d/(1+margin)));
                }
            }
        }
        var classification=result.Ranking.Select(r=>new PhaseClassificationRow(r.Position,r.EntryId,r.DriverId,r.TeamId,r.Status,r.TimeMilliseconds,r.Advances)).ToArray();
        var calls=state.Locks.Where(p=>lobby.RequiredTeams.Contains(p.Key)).OrderBy(p=>p.Key,StringComparer.Ordinal)
            .SelectMany(p=>p.Value.Choices.Select(c=>new RevealedCall(p.Key,c.EntryId,c.Approach))).ToArray();
        return PhaseTimelines.Build(state.Session,[],startsAt,beats,players,new(classification,calls));
    }
    private static string Lap(int ms)=>$"{ms/60000}:{ms%60000/1000:00}.{ms%1000:000}";
    private static string Gap(int ms)=>(ms/1000d).ToString("0.000",CultureInfo.InvariantCulture)+"s";
}
