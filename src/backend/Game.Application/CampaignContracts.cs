using Game.Domain;
using Game.Simulation;
using System.Collections.Immutable;
namespace Game.Application;

public record CreateCampaignInput(string CommandId,string Name,string Mode="Competitive",string Calendar="short",int Seed=123,int Laps=6,ChampionshipPoints? Points=null,string PersonnelMode="preset",string? ContentVersion=null,
    [property:System.Text.Json.Serialization.JsonIgnore(Condition=System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)] string? CampaignName=null);
public record CampaignEvent(string EventId,int Order,string TrackId,string TrackName,string TrackSlug,string TrackVersion,string SessionId,string? SourceEventId=null,string? EventName=null,string? WeekendStart=null,string? WeekendEnd=null,string? Summary=null,
 [property:System.Text.Json.Serialization.JsonIgnore(Condition=System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)] CardImage? Image=null);
/// <param name="Code">Authored on-screen code and race number; filled when a campaign is read, never saved.</param>
public record CampaignDriver(string PersonId,string Name,string Slug,string EntryId,string SourceVersion,
 [property:System.Text.Json.Serialization.JsonIgnore(Condition=System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)] string? Code=null,
 [property:System.Text.Json.Serialization.JsonIgnore(Condition=System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)] int? Number=null);
/// <param name="Colour">The constructor's team colour; filled when a campaign is read, never saved.</param>
public record CampaignTeam(string TeamId,string ConstructorId,string ConstructorName,IReadOnlyList<CampaignDriver> Drivers,
 [property:System.Text.Json.Serialization.JsonIgnore(Condition=System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)] string? Colour=null);
public record CampaignSnapshot(string CampaignId,long Revision,string Lifecycle,string ContentVersion,string CalendarVersion,
    string Mode,IReadOnlyList<CampaignEvent> Calendar,IReadOnlyList<CampaignTeam> Teams,int EventIndex,string WeekendId,
    IReadOnlyList<PreparationReadiness> Readiness,bool CanStart,bool FullCalendarAvailable=false,ChampionshipPoints? Points=null,ChampionshipTable? Standings=null,IReadOnlyList<CampaignEventContribution>? Results=null,CampaignNextPreparation? NextPreparation=null,AcquisitionPublicSnapshot? Acquisition=null,bool ConstructionRequired=false,IReadOnlyList<ConstructionReadiness>? ConstructionReadiness=null,DevelopmentPublicSnapshot? Development=null,string? CampaignName=null,HostGate? Gate=null);
/// <summary>The next host decision between sessions: start-round (Develop break open), start-qualifying, lights-out (grid held) or close-round (classification held). <see cref="WaitingOn"/> lists human teams still working; the host may proceed early only through the AI bailout.</summary>
public record HostGate(string Kind,bool Ready,IReadOnlyList<string> WaitingOn,bool NextEvent=false);
public record CampaignSummary(string CampaignId,string HostName,string Role,string Lifecycle,int EventNumber,string TrackName,string? CampaignName=null);
public record CampaignDisplaySnapshot(string CampaignId,string CampaignName,long Revision,string Lifecycle,
    IReadOnlyList<CampaignEvent> Calendar,IReadOnlyList<CampaignTeam> Teams,int EventIndex,string WeekendId,
    IReadOnlyList<PreparationReadiness> Readiness,CampaignNextPreparation? NextPreparation,
    IReadOnlyList<ConstructionReadiness>? ConstructionReadiness,DevelopmentPublicSnapshot? Development,
    bool RostersReady,ChampionshipTable? Standings,string ContentVersion,IReadOnlyList<CampaignEventContribution> Results);
public record CampaignJoined(CampaignSnapshot Campaign,JoinedLobby Weekend);
/// <param name="AiFinishes">Host bailout: AI completes preparation for every team that is not final-ready, then the gate proceeds.</param>
public record CampaignStartInput(string CommandId,bool AiFinishes=false);
public record CampaignReturnInput(bool NextEvent=false,string? DeviceId=null);
public record CampaignAbsentInput(string TeamId,bool NextEvent=false);
public record CampaignNextPreparation(string EventId,string SessionId,string TrackName,IReadOnlyList<PreparationReadiness> Readiness,bool CanStart,string MissingTeamPolicy="Unclaimed teams use the recorded automatic preparation policy; assigned teams must confirm Final-Ready.");

// Only typed application contracts cross this persistence boundary. The adapter owns serialization and namespacing.
public record CampaignRecord(string Schema,string CampaignId,string HostUid,string CreationFingerprint,CreateCampaignInput Input,
    long Revision,string Lifecycle,string ContentVersion,string CalendarVersion,CampaignEvent[] Calendar,CampaignTeam[] Teams,
    Dictionary<string,WeekendPreset[]> FrozenPresets,Dictionary<string,RaceConfiguration> EventConditions,int EventIndex=0,string? StartCommandId=null,ChampionshipPoints? Points=null,CampaignEventContribution[]? Contributions=null,int? PreparationEventIndex=null,string? AdvanceCommandId=null,CampaignVersions? Versions=null,AcquisitionState? Acquisition=null,bool AcquisitionAutomatic=false,ScheduledWakeup? AcquisitionWakeup=null,RecordedPersonnelChoice[]? PersonnelChoices=null,bool ConstructionRequired=false,ConstructionState? Construction=null,RecordedConstructionChoice[]? ConstructionChoices=null,ConstructionAutomaticReceipt[]? ConstructionAutomaticCommands=null,SeasonIncomeConfiguration? Income=null,Game.Domain.CreditEntry[]? PresetLedger=null,DevelopmentState? Development=null,Dictionary<string,WeekendPreset[]>? EffectiveEventPresets=null,DevelopmentCloseReceipt[]? DevelopmentCloses=null,RecordedDevelopmentChoice[]? DevelopmentChoices=null,DevelopmentAutomaticReceipt[]? DevelopmentAutomaticCommands=null,CampaignContentSnapshot? ContentSnapshot=null);
public record CampaignEventVersions(string Model,string Randomness);
public record EconomyTeamSnapshot(string CampaignId,string TeamId,int Balance,SeasonIncomeConfiguration Configuration,IReadOnlyList<CreditEntry> Ledger,IReadOnlyDictionary<string,string> PersonnelNames);
public record CampaignVersions(string Lifecycle,string Scoring,string Replay,string Preparation,string Practice,Dictionary<string,CampaignEventVersions> Events);
public record StoredCampaign(string Version,CampaignRecord Record);
public interface ICampaignStore
{
    IReadOnlyList<string> ListScheduled()=>[];
    IReadOnlyList<string> FindByMember(string uid)=>throw new NotSupportedException();
    StoredCampaign? Read(string id);
    string Write(string id,string? expectedVersion,CampaignRecord record);
}

public record CommittedWeekendRow(string EntryId,string PersonId,string TeamId,int Position,int Laps,double Progress,double GapSeconds,int GapLaps,double? FinishTime,double? RetirementTime,bool Eligible,string Status);
public record CommittedWeekendResult(string SessionId,string StorageVersion,long Revision,string ModelVersion,string RandomnessVersion,int RaceLaps,double CircuitLength,double? TargetDistance,CommittedWeekendRow[] Classification,string Hash);
public record CampaignEventContribution(string EventId,CommittedWeekendResult Result,string ScoringVersion,string PointsVersion,ChampionshipAward[] Awards);

public record AcquisitionPublicSnapshot(string Version,string PoolVersion,string PriceVersion,string? ActiveTeamId,string? Slot,int RequiredSlots,int FilledSlots,string ScheduleVersion,IReadOnlyList<string> InitialOrder,IReadOnlyList<PersonnelPick> Picks,int Cursor,bool AllRostersReady,bool AutomaticEnabled=false,DateTimeOffset? Deadline=null,string TimeoutPolicy="After host activation: unclaimed teams pick after 1 second; assigned teams have 120 seconds. Missing picks use the lowest priced legal actual offer. Accepted hires are preserved.");
public record PersonnelHireOption(string PersonId,bool CanHire,int ReserveAfterHire,string? Unavailable);
public record AcquisitionTeamSnapshot(string CampaignId,string TeamId,long Revision,string PoolVersion,string PriceVersion,int StartingCredit,int Balance,int MinimumCarReserve,
 string? ActiveTeamId,string? Slot,IReadOnlyList<PersonnelCard> Offers,IReadOnlyList<PersonnelAssignment> Hires,IReadOnlyList<CreditEntry> Ledger,IReadOnlyList<string> RequiredSlots,IReadOnlyList<PersonnelCard> Roster,int ScoutTokens,string? ScoutUnavailable,int Cursor,int TotalPicks,int DrawCount,string ScheduleVersion,string ScoutVersion,
 int CompletionReserve,IReadOnlyList<string> RemainingSlots,bool RosterReady,IReadOnlyList<PersonnelHireOption> HireOptions,string ReserveVersion,ConstructionCreditMapping ConstructionMapping,Game.Simulation.PersonnelRecommendation? Advice=null,IReadOnlyList<RecordedPersonnelChoice>? AutomaticChoices=null);
public record RecordedPersonnelChoice(string Source,long Revision,Game.Simulation.PersonnelPolicyObservation Observation,Game.Simulation.PersonnelRecommendation Recommendation,string CommandId);

public sealed record ConstructionTeamSnapshot(string CampaignId,string TeamId,ConstructionCatalogue Catalogue,ConstructionDraft Draft,Game.Simulation.ConstructionPreviewResult Preview,ConfirmedBaseCar? Confirmed=null,Game.Simulation.ConstructionRecommendation? Recommendation=null,IReadOnlyList<RecordedConstructionChoice>? PolicyChoices=null);
public sealed record ConstructionRecommendationRequest(string CommandId,long Revision,string TeamId,string CatalogueVersion);
public sealed record ConstructionAutomaticRequest(string CommandId);
public sealed record RecordedConstructionChoice(string TeamId,string Source,long Revision,Game.Simulation.ConstructionPolicyObservation Observation,Game.Simulation.ConstructionRecommendation Recommendation,string CommandId);
public sealed record ConstructionAutomaticReceipt(string CommandId,string Version,string[] TeamIds);
public sealed record ConstructionReadiness(string TeamId,bool Ready,string Source);

public record DevelopmentReadiness(string TeamId,bool Committed,string Source);
public record DevelopmentPublicSnapshot(string OpportunityId,string FromEventId,string TargetEventId,string Status,IReadOnlyList<DevelopmentReadiness> Readiness,bool CanClose,long Revision=0,string MissingTeamPolicy="The host must explicitly close development; absent teams receive recorded Save. Practice remains closed until outcomes are saved.");
public record DevelopmentTeamSnapshot(string CampaignId,string TeamId,string OpportunityId,long Revision,long AssignmentRevision,int Balance,IReadOnlyList<DevelopmentQuote> Options,DevelopmentDraft Draft,DevelopmentDecision? Commitment,string Timing="Projects resolve at preparation close; current-weekend and Base Car inputs remain frozen.",IReadOnlyList<DevelopmentProjectSummary>? Projects=null,IReadOnlyDictionary<string,double>? CurrentCar=null,IReadOnlyDictionary<string,double>? NextCar=null,Game.Simulation.DevelopmentRecommendation? Advice=null,IReadOnlyList<RecordedDevelopmentChoice>? PolicyChoices=null,string? CurrentEventId=null,string? NextEventId=null,DevelopmentHelpPrivileges? Help=null,IReadOnlyDictionary<string,string>? OptionSpecialties=null,IReadOnlyList<PackageDevelopmentQuote>? PackageOptions=null,IReadOnlyList<PackageDevelopmentQuote>? RefinementOptions=null);
public record CloseDevelopmentInput(string CommandId,string OpportunityId,long Revision,bool ApplyMissingSave=false);
public record DevelopmentCloseReceipt(string CommandId,string Fingerprint,string OpportunityId);
public record DevelopmentProjectSummary(string ProjectId,string Kind,string Status,string? CompletionEventId,string Explanation,string ActionKind="PermanentRefinement");

public record DevelopmentRecommendationInput(string CommandId,string OpportunityId,long Revision,long AssignmentRevision);
public record DevelopmentAutomaticInput(string CommandId,string OpportunityId,long Revision);
public record RecordedDevelopmentChoice(string TeamId,string OpportunityId,string Source,long Revision,Game.Simulation.DevelopmentPolicyObservation Observation,Game.Simulation.DevelopmentRecommendation Recommendation,string DraftCommandId,string? CommitCommandId=null);
public record DevelopmentAutomaticReceipt(string CommandId,string OpportunityId,long Revision,string[] TeamIds);

public record DevelopmentHelpPrivileges(string SessionId,string PlayerId,string HelpLevel,bool AutoAcceptRecommendation,bool CanChange);

public sealed record CampaignContentSnapshot(ConstructionCatalogue Construction,ImmutableArray<ContentSource> Sources,ImmutableArray<ContentAsset> Assets,string Provenance,
 [property:System.Text.Json.Serialization.JsonIgnore(Condition=System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingDefault)] ImmutableArray<PackageDevelopmentQuote> PaidPackageOptions=default,
 [property:System.Text.Json.Serialization.JsonIgnore(Condition=System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingDefault)] ImmutableArray<ContentPersonnelDetail> PersonnelDetails=default);
