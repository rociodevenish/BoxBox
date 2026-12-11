namespace Game.Application;
public sealed record TeamDecisionSource(string TeamId,string Source);
public sealed record DueTransitionInput(string CommandId,int Phase,long WindowRevision);
public sealed partial class SessionCoordinator
{
    private readonly TimeProvider clock=timeProvider??TimeProvider.System;
    private void InitializeDecisionWindow(Session session,Lobby lobby)
    {
        ApplyControlBoundary(session);
        session.RequiredTeams=session.RequiredTeams.Where(team=>ExpectedCommandDrivers(session,team).Length>0).ToArray();
        session.FrozenOpponents=OpponentScript.Freeze(session.Engine,session.Drivers.Select(driver=>driver.Team).Distinct().Where(team=>!session.RequiredTeams.Contains(team)),session.Configuration.Laps,session.ScriptVersion,session.Configuration.WetTyres is not null);
        if(session.WindowKind=="SafetyCar")
        {
            session.RequiredTeams=session.RequiredTeams.Where(team=>ExpectedCommandDrivers(session,team).Length>0).ToArray();
            session.FrozenOpponents=FreezeSafetyCar(session,session.Drivers.Select(driver=>driver.Team).Distinct().Where(team=>!session.RequiredTeams.Contains(team)));
        }
        session.FrozenTimeoutDecisions=OpponentScript.Freeze(session.Engine,session.RequiredTeams,session.Configuration.Laps,session.ScriptVersion,session.Configuration.WetTyres is not null).ToDictionary();
        if(session.WindowKind=="SafetyCar")session.FrozenTimeoutDecisions=FreezeSafetyCar(session,session.RequiredTeams).ToDictionary();
        if(session.WindowKind=="Weather")
        {
            session.FrozenOpponents=FreezeWeather(session,session.Drivers.Select(driver=>driver.Team).Distinct().Where(team=>!session.RequiredTeams.Contains(team)));
            session.FrozenTimeoutDecisions=FreezeWeather(session,session.RequiredTeams).ToDictionary();
        }
        session.TimeoutSources=session.RequiredTeams.ToDictionary(team=>team,_=>"timeout-ai");
        foreach(var team in session.RequiredTeams)
        {
            var decisions=ExpectedCommandDrivers(session,team).ToDictionary(id=>id,id=>session.FrozenTimeoutDecisions[id]);
            var source=session.TimeoutSources[team];if(session.WindowKind=="SafetyCar")ConfigureSafetyCarAdvice(session,team,ref source);else ConfigureTimeoutPlan(session,team,ref decisions,ref source);
            foreach(var pair in decisions)session.FrozenTimeoutDecisions[pair.Key]=pair.Value;session.TimeoutSources[team]=source;
        }
        WindowOpened(session);
    }
    private Dictionary<string,Game.Domain.DriverDecision> PrepareAiFinishPlan(Session session)
    {
        Dictionary<string,Game.Domain.DriverDecision> complete;
            complete=session.FrozenOpponents.Concat(session.HumanDecisions).ToDictionary();
            var sources=new List<TeamDecisionSource>();
            foreach(var team in session.RequiredTeams)
            {
                if(session.Locks.ContainsKey(team)){sources.Add(new(team,"human"));continue;}
                var plan=ExpectedCommandDrivers(session,team).ToDictionary(id=>id,id=>session.FrozenTimeoutDecisions[id]);
                foreach(var decision in plan)complete.Add(decision.Key,decision.Value);
                var source=session.TimeoutSources[team];sources.Add(new(team,source));
                session.AutomaticPlans.Add(new(session.Phase,session.ModuleState.GetValueOrDefault("automatic-policy:"+team,session.ScriptVersion),source,plan));
            }
            session.LastDecisionSources=sources;session.PendingPlan=complete;session.PendingCommand=null;session.PendingFingerprint=null;
            session.Lifecycle="resolving";session.Revision++;Persist(session.Id);
        return complete;
    }
    // Additive hooks: control04 owns boundary membership, assistance05 owns frozen timeout choices,
    // progression06 owns saved presentation/due intent and scheduling after durable commit.
    partial void ApplyControlBoundary(Session session);
    partial void ConfigureTimeoutPlan(Session session,string teamId,ref Dictionary<string,Game.Domain.DriverDecision> decisions,ref string source);
    partial void PhaseCommitted(Session session);
    partial void WindowOpened(Session session);
}
