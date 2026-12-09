using System.Diagnostics;
using System.Text.Json;
using System.Text.Json.Serialization;
using Game.Domain;
namespace Game.Application;
public sealed partial class SessionCoordinator
{
    private readonly ISessionStore persistence = store ?? new VolatileSessionStore();
    private readonly Dictionary<string,string> storageVersions=[];
    private readonly Dictionary<string,StoredSession> durableRecords=[];
    private readonly Dictionary<string,string> recoveryLimitations=[];
    private const string RecoverySchema="session-recovery-v1";
    private const string ContentVersion="synthetic-dry-presets-v1";
    private sealed record SavedCommand(Guid Id,string Fingerprint,SubmissionAck Ack);
    // Older saves carry a decision clock. Recovery JSON rejects unknown members, so those fields still load and are then ignored.
    private sealed record SavedWindow(Dictionary<string,DriverDecision> FrozenTimeoutDecisions,Dictionary<string,string> TimeoutSources,TeamDecisionSource[] LastDecisionSources,bool DeferNextWindow,Dictionary<string,string> ModuleState,
        [property:JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)] JsonElement? Deadline=null,
        [property:JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)] JsonElement? PausedRemaining=null,
        [property:JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)] JsonElement? TimingPolicy=null);
    private sealed record SavedRace(string Id,string Player,string Device,byte[] GrantHash,
        CreateSessionInput Input,RaceConfiguration Configuration,Driver[] Drivers,
        int Phase,long Revision,long WindowRevision,string Lifecycle,bool Paused,
        string[] RequiredTeams,Dictionary<string,TeamCommand> Locks,
        Dictionary<string,DriverDecision> HumanDecisions,Dictionary<string,DriverDecision> FrozenOpponents,
        Dictionary<string,DriverDecision>[] Plans,RecordedReplayPhase[] Outcomes,
        SavedCommand[] Commands,TeamCommand? ConfirmedPlan,PublicEvent[] Events,PublicPresentation? Presentation,
        int EngineEventCursor,Dictionary<string,int> PresentationPhases,
        Dictionary<string,DriverDecision>? PendingPlan,TeamCommand? PendingCommand,string? PendingFingerprint,RecordedAutomaticPlan[]? AutomaticPlans=null,string AutomaticSource="unclaimed-ai",SavedWindow? Window=null,AutomaticStartReplay? Opening=null,string? WindowKind=null,string[]? OperationKinds=null,string? OperationVersion=null);
    private sealed record SavedLobby(string Id,string Code,string Host,CreateLobbyInput Input,long Revision,
        Player[] Players,Device[] Devices,Dictionary<string,Assignment> Assignments,string Lifecycle,
        string[] RequiredTeams,string[] ScriptedTeams,SavedRace? Race,Dictionary<string,string>? ModuleState=null,WeekendPreset[]? CampaignPresets=null,RaceConfiguration? CampaignConditions=null);
    private sealed record RecoveryRecord(string Schema,string Model,string Randomness,string Content,string Policy,
        SavedLobby? Lobby,SavedRace? Race);
    private static SavedRace CaptureRace(Session session)=>new(session.Id,session.Player,session.Device,session.GrantHash,
        session.Input,session.Configuration,session.Drivers,session.Phase,session.Revision,session.WindowRevision,session.Lifecycle,
        session.Paused,session.RequiredTeams,session.Locks,session.HumanDecisions,session.FrozenOpponents.ToDictionary(),
        session.AcceptedPlans.Select(p=>p.ToDictionary()).ToArray(),session.RecordedPhases.ToArray(),
        session.AcceptedCommands.Select(p=>new SavedCommand(p.Key,p.Value.Fingerprint,p.Value.Ack)).ToArray(),
        session.ConfirmedPlan,session.Events.ToArray(),session.Presentation,session.EngineEventCursor,session.PresentationPhases,
        session.PendingPlan,session.PendingCommand,session.PendingFingerprint,session.AutomaticPlans.ToArray(),Window:new(session.FrozenTimeoutDecisions,session.TimeoutSources,session.LastDecisionSources.ToArray(),session.DeferNextWindow,session.ModuleState),Opening:session.OpeningReplay,WindowKind:session.WindowKind,OperationKinds:session.OperationKinds.ToArray(),OperationVersion:"race-operations-v2");
    private string Capture(string id)
    {
        var lobby=lobbies.GetValueOrDefault(id);var race=lobby?.Race ?? (active?.Id==id?active:null);
        var savedLobby=lobby is null?null:new SavedLobby(lobby.Id,lobby.Code,lobby.Host,lobby.Input,lobby.Revision,
            lobby.Players.ToArray(),lobby.Devices.ToArray(),lobby.Assignments,lobby.Lifecycle,lobby.RequiredTeams,lobby.ScriptedTeams,
            race is null?null:CaptureRace(race),lobby.ModuleState,lobby.CampaignPresets,lobby.CampaignConditions);
        return BoundedRecoveryJson.Encode(new RecoveryRecord(RecoverySchema,SimulationVersions.SegmentedModel,
            SimulationVersions.SegmentedRandomness,ContentVersion,race?.ScriptVersion??OpponentScript.Version,savedLobby,lobby is null&&race is not null?CaptureRace(race):null),"session-brotli-json-v1",()=>new SessionFault(SessionFailure.InvalidInput,"Session recovery exceeds supported storage bounds. No saved data was changed. Preserve the current session for diagnostics and restore a compatible deployment with a reviewed larger storage format."));
    }
    // Called while holding gate; no acknowledgement or notification precedes this conditional write.
    private void Persist(string id)
    {
        try
        {
            var payload=Capture(id);
            var session=lobbies.GetValueOrDefault(id)?.Race ?? (active?.Id==id?active:null);
            storageVersions[id]=persistence.Write(id,storageVersions.GetValueOrDefault(id),payload,lobbies.GetValueOrDefault(id)?.Code,session is null?QualifyingWakeup(id):session.Paused?null:Progress(session).Wakeup);
            durableRecords[id]=new(storageVersions[id],payload);
            if(lobbies.GetValueOrDefault(id)?.Race is {} race)race.StorageError=false;
            if(active?.Id==id)active.StorageError=false;
        }
        catch(Exception error)
        {
            Trace.TraceError("Durable save failed for session {0}: {1}",id,error.GetType().Name);
            // Discard speculative memory, including command acknowledgements and advanced engine state.
            StoredSession? saved;try{saved=persistence.Read(id);}catch(Exception){saved=durableRecords.GetValueOrDefault(id);}
            lobbies.Remove(id);if(active?.Id==id)active=null;
            if(saved is not null){Restore(id,saved);var recovered=lobbies.GetValueOrDefault(id)?.Race ?? active;if(recovered is not null)recovered.StorageError=true;}
            if(error is SessionFault)throw;
            throw new SessionFault(SessionFailure.StorageUnavailable,"The save failed. Progression is paused; retry the same command after storage recovers.");
        }
        DispatchSavedWakeup(id);
    }
    private void EnsureRecovered(string id,bool scheduled=false)
    {
        if(recoveryLimitations.TryGetValue(id,out var limitation))throw new SessionFault(SessionFailure.Conflict,limitation);
        if(lobbies.ContainsKey(id)||active?.Id==id)
        {
            var loaded=lobbies.GetValueOrDefault(id)?.Race ?? active;
            if(loaded is not null)RecoverLegacySafetyCar(loaded);
            if(loaded?.ScheduledRecovery==true&&!scheduled){loaded.ScheduledRecovery=false;if(loaded.PendingPlan is not null)RecoverPending(loaded);else RecoverPresentation(loaded);}
            else if(loaded?.StorageError==true&&loaded.PendingPlan is not null&&!scheduled)RecoverPending(loaded);
            else if(loaded?.StorageError==true&&!scheduled&&loaded.ModuleState.Remove("retry-legacy-migration-save"))Persist(id);
            return;
        }
        StoredSession? record;try{record=persistence.Read(id);}catch(Exception error) when(error is not SessionFault){throw new SessionFault(SessionFailure.StorageUnavailable,"Saved session is temporarily unavailable. Retry recovery when storage returns.");}if(record is null)return;
        Restore(id,record);
        var session=lobbies.GetValueOrDefault(id)?.Race ?? (active?.Id==id?active:null);
        if(session is not null)RecoverLegacySafetyCar(session);
        if(scheduled){if(session is not null)session.ScheduledRecovery=true;return;}
        if(session?.PendingPlan is not null)RecoverPending(session);
        else if(session is not null)RecoverPresentation(session);
    }
    private void RecoverLegacySafetyCar(Session session)
    {
        if(!session.ModuleState.Remove("legacy-safety-car-staging"))return;
        // V1 already committed its pit choices at zero time. Continue those commitments through
        // one real neutralised operation; free cars explicitly stay out, never choose again.
        session.WindowKind="SafetyCar";
        var continuation=session.Engine.GetSafetyCarOptions().Where(option=>option.Status=="available")
            .ToDictionary(option=>option.DriverId,_=>new DriverDecision());
        try{CompleteResolution(session,continuation,0);CommitResolvedPhase(session,null,null,resumeStandalone:true);}
        catch{var recovered=lobbies.GetValueOrDefault(session.Id)?.Race??active;if(recovered?.Id==session.Id)recovered.ModuleState["retry-legacy-migration-save"]="true";throw;}
    }
    private void RecoverPending(Session session)
    {
        CompleteResolution(session,session.PendingPlan!,0);
        session.Paused=true;
        CommitResolvedPhase(session,session.PendingCommand,session.PendingFingerprint);
    }
    private SubmissionAck? CommitResolvedPhase(Session session,TeamCommand? command,string? fingerprint,bool resumeStandalone=false)
    {
        SubmissionAck? acknowledgement=null;
        if(command is not null)
        {
            acknowledgement=new(command.CommandId,session.Id,command.Phase!.Value,session.Revision,session.Lifecycle);
            session.AcceptedCommands[Guid.Parse(command.CommandId)]=(fingerprint!,acknowledgement);
        }
        session.PendingPlan=null;session.PendingCommand=null;session.PendingFingerprint=null;
        PhaseCommitted(session);
        if(session.WindowKind is "SafetyCar" or "Weather"&&!lobbies.ContainsKey(session.Id))session.DeferNextWindow=false;
        if((session.Engine.GetState().WeatherReaction is not null || session.WindowKind!="SafetyCar"&&session.Engine.GetState().Interruption is not null)&&session.Lifecycle!="finished")
        {
            OpenHouseholdWindow(session);session.DeferNextWindow=true;
            if(session.Lifecycle=="awaiting-decisions"&&session.RequiredTeams.Length==0)
            {
                CompleteResolution(session,session.FrozenOpponents,0);
                CommitResolvedPhase(session,null,null);
            }
        }
        if(resumeStandalone&&!lobbies.ContainsKey(session.Id)&&!session.Paused&&session.Lifecycle=="phase-result")OpenHouseholdWindow(session);
        Persist(session.Id);
        return acknowledgement;
    }
    private static RecoveryRecord DecodeRecovery(string payload)
    {
        RecoveryRecord saved;
        try{saved=BoundedRecoveryJson.Decode<RecoveryRecord>(payload,"session-brotli-json-v1")??throw new InvalidDataException("Missing recovery record.");}
        catch(Exception error) when(error is JsonException or ArgumentException or InvalidOperationException or NullReferenceException or KeyNotFoundException or InvalidDataException or FormatException)
        {throw new SessionFault(SessionFailure.Conflict,"Saved session recovery is incompatible or damaged. Preserve its last saved data and deploy its compatible version.");}
        return saved;
    }
    private void Restore(string id,StoredSession record)
    {
        var saved=DecodeRecovery(record.Payload);
        if(saved.Schema!=RecoverySchema||saved.Model!=SimulationVersions.SegmentedModel||saved.Randomness!=SimulationVersions.SegmentedRandomness||saved.Content!=ContentVersion||!OpponentScript.Supports(saved.Policy))
        {
            var limitation="Saved race uses an incompatible schema, simulation, randomness, content or decision policy version. Deploy its compatible version to resume; saved inputs are preserved.";
            recoveryLimitations[id]=limitation;throw new SessionFault(SessionFailure.Conflict,limitation);
        }
        var watch=Stopwatch.StartNew();
        Session? RestoreRace(SavedRace? race)
        {
            if(race is null)return null;
            if(race.OperationVersion is not (null or "race-operations-v2"))throw new SessionFault(SessionFailure.Conflict,"Saved race uses an incompatible operation version. Preserve its recovery record.");
            if(race.Plans.Length!=race.Outcomes.Length||race.OperationKinds is not null&&race.OperationKinds.Length!=race.Plans.Length)throw new SessionFault(SessionFailure.Conflict,"Saved race is missing a committed replay outcome. Preserve its recovery record.");
            var replayWatch=Stopwatch.StartNew();
            Game.Simulation.RaceEngine? restoredEngine;
            try{restoredEngine=race.Opening is null?null:Game.Simulation.SimulationReplay.CreateEngine(new(Game.Simulation.SimulationReplay.Model(race.Configuration),Game.Simulation.SimulationReplay.Randomness(race.Configuration),race.Configuration,race.Drivers,new([],[]),race.Input.Seed!.Value,race.Opening));}
            catch(ArgumentException){throw new SessionFault(SessionFailure.Conflict,"Saved opening inputs or outcome are incompatible. Preserve the frozen preparation and deploy its compatible version.");}
            var session=new Session(race.Id,race.Player,race.Device,race.GrantHash,race.Configuration,race.Drivers,race.Input.Seed!.Value,race.Input,restoredEngine){OpeningReplay=race.Opening};
            foreach(var (plan,index) in race.Plans.Select((plan,index)=>(plan,index)))
            {
                var kind=race.OperationKinds is null?"Normal":race.OperationKinds[index];
                if(race.OperationVersion is null&&kind=="SafetyCar")kind="SafetyCarStaging";
                var outcome=ResolveOperation(session.Engine,kind,plan);
                session.OperationKinds.Add(kind);
                if(index>=race.Outcomes.Length||BrowserReplay.OutcomeHash(outcome)!=race.Outcomes[index].OutcomeHash)
                    throw new SessionFault(SessionFailure.Conflict,"Saved replay does not match its recorded outcome. Preserve this race for recovery diagnostics.");
                session.AcceptedPlans.Add(plan);session.RecordedPhases.Add(race.Outcomes[index]);
            }
            session.RecoveryReplayMilliseconds=replayWatch.Elapsed.TotalMilliseconds;
            session.WindowKind=race.WindowKind;
            session.Phase=race.Phase;session.Revision=race.Revision;session.WindowRevision=race.WindowRevision;session.Lifecycle=race.Lifecycle;
            session.Paused=race.Paused;session.RequiredTeams=race.RequiredTeams;session.ConfirmedPlan=race.ConfirmedPlan;
            foreach(var pair in race.Locks)session.Locks.Add(pair.Key,pair.Value);
            foreach(var pair in race.HumanDecisions)session.HumanDecisions.Add(pair.Key,pair.Value);
            session.FrozenOpponents=race.FrozenOpponents;session.ScriptVersion=saved.Policy;
            if(race.AutomaticPlans is not null)session.AutomaticPlans.AddRange(race.AutomaticPlans);
            foreach(var command in race.Commands)session.AcceptedCommands.Add(command.Id,(command.Fingerprint,command.Ack));
            session.Events=race.Events;session.Presentation=race.Presentation;session.EngineEventCursor=race.EngineEventCursor;
            foreach(var pair in race.PresentationPhases)session.PresentationPhases.Add(pair.Key,pair.Value);
            session.PendingPlan=race.PendingPlan;session.PendingCommand=race.PendingCommand;session.PendingFingerprint=race.PendingFingerprint;
            if(race.Window is {} window){session.FrozenTimeoutDecisions=window.FrozenTimeoutDecisions;session.TimeoutSources=window.TimeoutSources;session.LastDecisionSources=window.LastDecisionSources;session.DeferNextWindow=window.DeferNextWindow;session.ModuleState=window.ModuleState;}
            if(Progress(session).Wakeup is {Kind:"decision"})SaveProgress(session,Progress(session) with{Wakeup=null});
            // Only the historical lifecycle identifies a staging continuation. An incompatible
            // travel hash is rejected above rather than guessed from plan counts or replay results.
            if(race.OperationVersion is null&&race.Lifecycle=="safety-car-ready")session.ModuleState["legacy-safety-car-staging"]="v1";
            if(race.Opening is not null&&race.Lifecycle=="phase-result"&&race.Presentation?.ResolvedPhase==0&&race.Presentation.Summary.StartsWith("Automatic standing start",StringComparison.Ordinal)
                &&!session.ModuleState.ContainsKey("opening-presentation"))session.ModuleState["opening-presentation"]=race.Presentation.Cursor;
            session.WindowTimestamp=Stopwatch.GetTimestamp();return session;
        }
        if(saved.Lobby is {} lobby)
        {
            var restored=new Lobby(lobby.Id,lobby.Code,lobby.Host,lobby.Input){Revision=lobby.Revision,Lifecycle=lobby.Lifecycle,RequiredTeams=lobby.RequiredTeams,ScriptedTeams=lobby.ScriptedTeams,Race=RestoreRace(lobby.Race)};
            restored.Players.AddRange(lobby.Players);restored.Devices.AddRange(lobby.Devices);
            restored.ModuleState=lobby.ModuleState??[];
            restored.CampaignPresets=lobby.CampaignPresets;
            restored.CampaignConditions=lobby.CampaignConditions;
            foreach(var pair in lobby.Assignments)restored.Assignments.Add(pair.Key,pair.Value);
            lobbies[id]=restored;
        }
        else active=RestoreRace(saved.Race);
        storageVersions[id]=record.Version;durableRecords[id]=record;
        Trace.WriteLine($"Recovery {id}: replay {watch.Elapsed.TotalMilliseconds:F2}ms");
    }
}
