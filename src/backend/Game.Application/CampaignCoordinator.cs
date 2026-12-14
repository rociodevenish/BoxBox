using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Game.Domain;
using Game.Simulation;
namespace Game.Application;

/// <summary>Durable campaign orchestration over the public household weekend operations.</summary>
public sealed partial class CampaignCoordinator(SessionCoordinator weekends,ICampaignStore store,TimeProvider? timeProvider=null,IScheduledWakeups? scheduledWakeups=null,DevelopmentOutcomeControls? developmentControls=null,DevelopmentRiskControls? riskControls=null,CampaignContentCatalog? contentCatalog=null)
{
    public const string Schema="campaign-record-v1";
    public const string ContentVersion="preset-campaign-v1/provisional-2026.10.08";
    public const string CalendarVersion="authored-short-monza-monaco-v1";
    private readonly object gate=new();
    private readonly TimeProvider acquisitionClock=timeProvider??TimeProvider.System;
    private static string CampaignName(CreateCampaignInput input)=>input.CampaignName?.Trim()??$"{input.Mode} · {(input.Calendar=="full"?"2026 Championship":"Monza & Monaco")} · {(input.PersonnelMode=="acquisition"?"Build your roster":"Preset rosters")}";
    public CampaignJoined Create(AuthIdentity identity,CreateCampaignInput input)
    {
        if(identity.Guest)throw new SessionFault(SessionFailure.Forbidden,"Use a permanent account to host a campaign.");
        if(input is null||!Guid.TryParse(input.CommandId,out var command)||command==Guid.Empty||string.IsNullOrWhiteSpace(input.Name)||input.Name.Trim().Length>40
            ||input.PersonnelMode is not("preset" or "acquisition")||input.Calendar is not("short" or "full")||input.Mode is not("Competitive" or "Family" or "Mixed")||input.Laps is not(6 or 10 or 20 or 40 or 50))
            throw new SessionFault(SessionFailure.InvalidInput,"Choose a supported calendar, player name, distance and privacy mode.");
        if(input.ContentVersion is not(null or ContentVersion or ReleaseContent.PilotVersion or ReleaseContent.FullCalendarVersion or ReleaseContent.PersonnelVersion or ReleaseContent.CardVersion))
            throw new SessionFault(SessionFailure.InvalidInput,"Unsupported content version. Choose a compatible reviewed content pack.");
        if(input.CampaignName is not null&&(string.IsNullOrWhiteSpace(input.CampaignName)||input.CampaignName.Trim().Length>80))
            throw new SessionFault(SessionFailure.InvalidInput,"Choose a campaign name between 1 and 80 characters.");
        input=input with{CampaignName=input.CampaignName?.Trim()};
        if((input.Calendar=="full")!=(ReleaseContent.IsFullCalendar(input.ContentVersion)))throw new SessionFault(SessionFailure.InvalidInput,"Choose the complete validated full-calendar content pack for full mode.");
        try{_=ChampionshipScoring.Score(input.Points??ChampionshipScoring.Default,[],[]);}catch(ArgumentException){throw new SessionFault(SessionFailure.InvalidInput,"Supply a named nonnegative points table.");}
        var id=Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(identity.Uid+"/"+command.ToString("D"))))[..32].ToLowerInvariant();
        var fingerprint=JsonSerializer.Serialize(input with{CommandId=command.ToString("D"),Name=input.Name.Trim()});
        lock(gate)
        {
            var saved=ReadOptional(id);
            if(saved is null)
            {
                var pack=input.ContentVersion is null or ContentVersion?null:(contentCatalog??new()).Resolve(input.ContentVersion,input.Laps);
                var content=weekends.FreezeCampaignContent(id,input.Laps,pack);
                var record=new CampaignRecord(Schema,id,identity.Uid,fingerprint,input,1,input.PersonnelMode=="acquisition"?"acquiring":"created",pack?.Version??ContentVersion,pack?.CalendarVersion??CalendarVersion,content.Calendar,content.Teams,content.Presets,content.Conditions,Points:input.Points??ChampionshipScoring.Default,Versions:CampaignSaveIntegrity.Versions(content.Conditions),Acquisition:input.PersonnelMode=="acquisition"?PersonnelAcquisition.Open(pack?.Personnel??PersonnelCatalog.Open(),content.Teams.Select(t=>t.TeamId).ToArray(),input.Seed):null,ConstructionRequired:input.PersonnelMode=="acquisition",Development:new(PermanentDevelopment.Version,[],Convert.ToHexString(RandomNumberGenerator.GetBytes(32))),Income:SeasonIncome.Default,PresetLedger:input.PersonnelMode=="preset"?content.Teams.Select(t=>new CreditEntry("starting-credit",t.TeamId,100,"starting-credit",Version:"preset-starting-credit-v1")).ToArray():null,ContentSnapshot:pack is null?null:new(pack.Construction,pack.Sources,pack.Assets,pack.Provenance,pack.PaidPackageOptions,pack.PersonnelDetails));
                try{Write(id,null,record);}catch(SessionFault fault) when(fault.Failure==SessionFailure.Conflict){ }
                saved=Require(id);
            }
            if(saved.Record.HostUid!=identity.Uid||saved.Record.CreationFingerprint!=fingerprint&&JsonSerializer.Serialize(saved.Record.Input with{CommandId=Guid.Parse(saved.Record.Input.CommandId).ToString("D"),Name=saved.Record.Input.Name.Trim()})!=fingerprint)
                throw new SessionFault(SessionFailure.Conflict,"Creation identity already belongs to different campaign inputs.");
            var joined=EnsureWeekend(saved.Record,identity);
            return new(Project(saved.Record),joined);
        }
    }
    public CampaignSnapshot Snapshot(string id,AuthIdentity identity,string deviceId)
    {
        lock(gate){var saved=CompletePersonnel(Require(id));_=weekends.LobbyMembership(saved.Record.Calendar[saved.Record.EventIndex].SessionId,identity,deviceId);return Project(CommitFinished(saved).Record);}
    }
    public CampaignSnapshot Prepare(string id,AuthIdentity identity)
    {
        lock(gate)
        {
            var saved=CompletePersonnel(RequireHost(id,identity));var record=saved.Record;
            if(record.Lifecycle is "acquiring" or "constructing")throw new SessionFault(SessionFailure.Conflict,"Complete personnel acquisition and Base Car construction before event preparation.");
            if(record.Lifecycle=="season-complete")throw new SessionFault(SessionFailure.Conflict,"Season complete. Its results are retained; create a new campaign to race again.");
            EnsureWeekend(record,identity);
            var current=record.Calendar[record.EventIndex];
            weekends.BeginCampaignPreparation(current.SessionId,identity,EventPresets(record,current.EventId));
            if(record.Lifecycle=="created"){record=record with{Lifecycle="event-preparation",Revision=record.Revision+1};Write(id,saved.Version,record);}
            return Project(record);
        }
    }
    public CampaignSnapshot Start(string id,AuthIdentity identity,CampaignStartInput input)
    {
        if(input is null||!Guid.TryParse(input.CommandId,out var command)||command==Guid.Empty)throw new SessionFault(SessionFailure.InvalidInput,"Supply a start command identity.");
        lock(gate)
        {
            var saved=CommitFinished(RequireHost(id,identity));var record=saved.Record;if(record.Lifecycle is "acquiring" or "constructing")throw new SessionFault(SessionFailure.Conflict,"Complete personnel acquisition and Base Car construction before starting.");var current=record.Calendar[record.EventIndex];
            if((record.Contributions??[]).Any(c=>c.EventId==current.EventId))return Project(record);
            // Commit the stable operation identity before calling the weekend. A lost acknowledgement or restart retries this same operation/session.
            if(record.StartCommandId is null)
            {
                if(input.AiFinishes)FinishPreparationWithAi(current.SessionId,identity);
                var preparation=weekends.PreparationPublic(current.SessionId);
                if(!preparation.Readiness.All(t=>t.FinalReady))throw new SessionFault(SessionFailure.Conflict,"Every team must be final-ready before the host starts the weekend.");
                record=record with{StartCommandId=command.ToString("D"),Revision=record.Revision+1};
                Write(id,saved.Version,record);saved=Require(id);record=saved.Record;
            }
            var lobby=weekends.LobbyPublic(current.SessionId);
            if(lobby.Lifecycle=="preparing")weekends.StartQualifying(current.SessionId,identity,new(record.StartCommandId!,lobby.Revision));
            if(record.Lifecycle!="active-weekend") {record=record with{Lifecycle="active-weekend",Revision=record.Revision+1};Write(id,saved.Version,record);}
            return Project(record);
        }
    }
    private JoinedLobby EnsureWeekend(CampaignRecord record,AuthIdentity identity)=>weekends.EnsureCampaignLobby(record.Calendar[record.EventIndex].SessionId,identity,
        new("open-equal",record.Input.Laps,record.Input.Seed,record.Input.Mode,record.Input.Name),EventPresets(record,record.Calendar[record.EventIndex].EventId),record.EventConditions[record.Calendar[record.EventIndex].EventId],record.Lifecycle=="acquiring",record.ConstructionRequired&&record.Construction is null||record.Lifecycle=="constructing");
    public CampaignDisplaySnapshot Display(string id)
    {
        lock(gate)
        {
            // Spectating reads saved public progress; it never returns a membership or commits a result.
            var snapshot=Project(Require(id).Record);
            return new(snapshot.CampaignId,snapshot.CampaignName??"Campaign",snapshot.Revision,snapshot.Lifecycle,
                snapshot.Calendar,snapshot.Teams,snapshot.EventIndex,snapshot.WeekendId,snapshot.Readiness,
                snapshot.NextPreparation,snapshot.ConstructionReadiness,snapshot.Development,
                snapshot.Acquisition?.AllRostersReady??true,snapshot.Standings,snapshot.ContentVersion,snapshot.Results??[]);
        }
    }
    private static CampaignTeam[] Identified(IEnumerable<CampaignTeam> teams)=>teams.Select(team=>team with{Colour=RaceIdentity.TeamColour(team.ConstructorId),
        Drivers=team.Drivers.Select(driver=>{var identity=RaceIdentity.Driver(driver.PersonId);return driver with{Code=identity.Code,Number=identity.Number};}).ToArray()}).ToArray();
    private CampaignSnapshot Project(CampaignRecord record)
    {
        var current=record.Calendar[record.EventIndex];var lobby=weekends.LobbyPublic(current.SessionId);
        IReadOnlyList<PreparationReadiness> readiness=lobby.Lifecycle=="lobby"?[]:weekends.PreparationPublic(current.SessionId).Readiness;
        var lifecycle=CampaignRules.Lifecycle(record.Lifecycle,lobby.Lifecycle);var next=NextProjection(record);
        return new(record.CampaignId,record.Revision,lifecycle,record.ContentVersion,record.CalendarVersion,record.Input.Mode,record.Calendar,Identified(record.Teams),
            record.EventIndex,current.SessionId,readiness,CampaignRules.CanStart(lifecycle,readiness.Select(t=>t.FinalReady).ToArray()),FullCalendarAvailable:ReleaseContent.IsFullCalendar(record.ContentVersion),Points:record.Points??ChampionshipScoring.Default,Standings:ChampionshipScoring.Rebuild(CampaignScoringInputs.Entrants(record), (record.Contributions??[]).Select(c=>(IReadOnlyList<ChampionshipAward>)c.Awards)),Results:record.Contributions??[],NextPreparation:next,Acquisition:record.Acquisition is {} acquisition?new(acquisition.Version,acquisition.Pool.Version,acquisition.Pool.PriceVersion,acquisition.Offer?.TeamId,acquisition.Offer?.Slot,acquisition.TeamIds.Length*PersonnelAcquisition.RequiredSlots.Length,acquisition.Hires.Length,acquisition.Carousel!.Version,acquisition.Carousel.InitialOrder,acquisition.Carousel.Picks,acquisition.Carousel.Cursor,acquisition.TeamIds.All(t=>PersonnelAcquisition.RosterReady(acquisition,t)),record.AcquisitionAutomatic,record.AcquisitionWakeup?.DueUtc):null,Development:DevelopmentProjection(record),ConstructionRequired:record.ConstructionRequired,ConstructionReadiness:record.Construction is null?null:record.Teams.Select(team=>new ConstructionReadiness(team.TeamId,record.Construction.Confirmed?.ContainsKey(team.TeamId)==true,record.Construction.Confirmed?.ContainsKey(team.TeamId)!=true?"pending":(record.ConstructionChoices??[]).Any(c=>c.TeamId==team.TeamId&&c.Source=="unclaimed-ai")?"unclaimed-ai":"manual-confirmation")).ToArray(),CampaignName:CampaignName(record.Input),Gate:Gate(record,lifecycle,readiness,next));
    }
    private StoredCampaign RequireHost(string id,AuthIdentity identity){var saved=Require(id);if(saved.Record.HostUid!=identity.Uid)throw new SessionFault(SessionFailure.Forbidden,"Only this campaign's host can begin an event.");return saved;}
    private StoredCampaign Require(string id)=>ReadOptional(id)??throw new SessionFault(SessionFailure.Unavailable,"Campaign unavailable.");
    private StoredCampaign? ReadOptional(string id){try{var saved=store.Read(id);if(saved is not null)CampaignSaveIntegrity.Validate(saved.Record,id);return saved;}catch(SessionFault){throw;}catch(Exception){throw new SessionFault(SessionFailure.StorageUnavailable,"Campaign storage unavailable. Retry the same command.");}}
    private void Write(string id,string? version,CampaignRecord record){try{store.Write(id,version,record);if(record.AcquisitionWakeup is {} wakeup){try{scheduledWakeups?.Enqueue(wakeup);}catch(Exception){/* Saved wakeup remains repairable by sweep. */}}}catch(SessionFault){throw;}catch(Exception){throw new SessionFault(SessionFailure.StorageUnavailable,"Campaign save confirmation unavailable. Retry the same command.");}}
}
