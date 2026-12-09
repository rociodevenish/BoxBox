using System.Text.Json;
using System.Text.Json.Serialization;
namespace Game.Application;
public record AuthIdentity(string Uid, bool Guest);
// Older saved lobbies carry decision clock settings. Saved JSON rejects unknown members, so they still load and are ignored.
public record CreateLobbyInput(string Preset,int? Laps,int? Seed,string Mode,string Name,
 [property:JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)] JsonElement? DecisionSeconds=null,
 [property:JsonIgnore(Condition=JsonIgnoreCondition.WhenWritingNull)] JsonElement? HandoffSeconds=null);
public record JoinLobbyInput(string Code,string Name,string? DeviceId=null);
public record LobbyMember(string PlayerId,string DeviceId,bool IsHost);
public record LobbyPresenceSnapshot(string SessionId,long Revision,IReadOnlyList<LobbyPlayer> Players);
public record LobbyPlayer(string PlayerId,string Name,bool SharedParticipant,PlayerAssistanceSettings? Assistance=null);
public record LobbyTeam(string TeamId,string ConstructorId,string ConstructorName,string? PlayerId,string Control,bool Approved,long AssignmentRevision,string? ClaimantName=null,bool GuestClaim=false,string? LastUsedBy=null);
public record LobbySnapshot(string SessionId,string JoinCode,string JoinUrl,long Revision,string Lifecycle,string Mode,
 IReadOnlyList<LobbyPlayer> Players,IReadOnlyList<LobbyTeam> Teams,IReadOnlyList<string> RequiredTeams,IReadOnlyList<string> ScriptedTeams,string? DisplayUrl,bool Paused=false,string? CampaignId=null);
public record JoinedLobby(LobbySnapshot Lobby,LobbyMember Membership);
public record ClaimTeamInput(string TeamId,string DeviceId);
public record NudgeInput(string TeamId);
public record ReleaseClaimInput(string TeamId,string DeviceId,long AssignmentRevision);
public record SharedParticipantInput(string Name,string DeviceId);
public record AssignTeamInput(string TeamId,string? PlayerId,string? DeviceId,string Control);

public record ControllerGrantInput(string DeviceId);

public record ControllerDevice(string DeviceId,string PlayerName,IReadOnlyList<string> TeamIds);
