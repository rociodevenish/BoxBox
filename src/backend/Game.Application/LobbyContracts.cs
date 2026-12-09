namespace Game.Application;
public record AuthIdentity(string Uid, bool Guest);
public record CreateLobbyInput(string Preset,int? Laps,int? Seed,string Mode,string Name,int DecisionSeconds=90,int HandoffSeconds=30);
public record JoinLobbyInput(string Code,string Name,string? DeviceId=null);
public record LobbyMember(string PlayerId,string DeviceId,bool IsHost);
public record LobbyPresenceSnapshot(string SessionId,long Revision,IReadOnlyList<LobbyPlayer> Players);
public record LobbyPlayer(string PlayerId,string Name,bool SharedParticipant,PlayerAssistanceSettings? Assistance=null);
public record LobbyTeam(string TeamId,string ConstructorId,string ConstructorName,string? PlayerId,string Control,bool Approved,long AssignmentRevision,string? ClaimantName=null,bool GuestClaim=false,string? LastUsedBy=null);
public record LobbySnapshot(string SessionId,string JoinCode,string JoinUrl,long Revision,string Lifecycle,string Mode,
 IReadOnlyList<LobbyPlayer> Players,IReadOnlyList<LobbyTeam> Teams,IReadOnlyList<string> RequiredTeams,IReadOnlyList<string> ScriptedTeams,string? DisplayUrl,bool Paused=false,DecisionTimingPolicy? TimingPolicy=null,string? CampaignId=null);
public record JoinedLobby(LobbySnapshot Lobby,LobbyMember Membership);
public record ClaimTeamInput(string TeamId,string DeviceId);
public record NudgeInput(string TeamId);
public record ReleaseClaimInput(string TeamId,string DeviceId,long AssignmentRevision);
public record SharedParticipantInput(string Name,string DeviceId);
public record AssignTeamInput(string TeamId,string? PlayerId,string? DeviceId,string Control);

public record ControllerGrantInput(string DeviceId);

public record ControllerDevice(string DeviceId,string PlayerName,IReadOnlyList<string> TeamIds);
