using System.Text.Json;
using Game.Domain;
namespace Game.Application;

public sealed partial class SessionCoordinator
{
 private sealed record QualifyingDraft(long WindowRevision,long Revision,IReadOnlyList<QualifyingChoice> Choices);
 private sealed record AcceptedQualifyingDraft(string Fingerprint,QualifyingDraftAck Ack);
 private static QualifyingDraft? CurrentQualifyingDraft(QualifyingState state,string teamId)=>
  state.Drafts?.GetValueOrDefault(teamId) is {} draft&&draft.WindowRevision==state.WindowRevision?draft:null;

 public QualifyingDraftAck SaveQualifyingDraft(string id,AuthIdentity identity,string deviceId,string teamId,QualifyingDraftCommand command)
 {
  mutations.Wait();try{lock(gate){
   var access=AuthorisePreparationController(id,identity,deviceId,teamId);var lobby=access.Lobby;var state=ReadQualifying(lobby);
   if(command is null||command.Choices is null||command.DraftRevision is null||command.Choices.Any(choice=>choice is null))throw new SessionFault(SessionFailure.InvalidInput,"Supply current revisions and qualifying choices.");
   var key=ValidatePreparationCommand(command.CommandId,command.Revision,command.AssignmentRevision,access.Assignment.Revision);
   var choices=command.Choices.OrderBy(choice=>choice.EntryId,StringComparer.Ordinal).ToArray();
   var fingerprint=JsonSerializer.Serialize(new{Operation="qualifying-draft",id,teamId,command.Session,command.Revision,command.AssignmentRevision,command.DraftRevision,Choices=choices});
   if(state.DraftCommands?.TryGetValue(key,out var receipt)==true)return receipt.Fingerprint==fingerprint?receipt.Ack:throw new SessionFault(SessionFailure.Conflict,"Command identity was already used differently.");
   if(state.Commands.ContainsKey(key)||state.Starts.ContainsKey(key)||state.ContinueCommands?.ContainsKey(key)==true||state.StartingTyres?.Commands.ContainsKey(key)==true||ReadPreparation(lobby).Teams.Values.Any(team=>team.Commands.ContainsKey(key)))throw new SessionFault(SessionFailure.Conflict,"Command identity already belongs to another operation.");
   var eligible=QualifyingDrivers(state).Where(driver=>driver.TeamId==teamId).Select(driver=>driver.EntryId).ToHashSet(StringComparer.Ordinal);
   if(eligible.Count==0||choices.Length==0||choices.Select(choice=>choice.EntryId).Distinct(StringComparer.Ordinal).Count()!=choices.Length||choices.Any(choice=>!eligible.Contains(choice.EntryId)||choice.Approach is not ("Safe" or "Push" or "All-Out")))throw new SessionFault(SessionFailure.InvalidInput,"Choose a legal approach for an eligible driver.");
   var current=CurrentQualifyingDraft(state,teamId);
   if(command.Session!=state.Session||command.Revision!=state.WindowRevision||command.DraftRevision!=(current?.Revision??0)||state.Paused||state.StartingTyres is not null||state.Lifecycle!="awaiting-decisions"||state.Locks.ContainsKey(teamId))throw new SessionFault(SessionFailure.Conflict,"Qualifying choices changed or this team is already locked. Review the saved choices.");
   if(state.Deadline is {} deadline&&clock.GetUtcNow()>=deadline)throw new SessionFault(SessionFailure.Conflict,"The qualifying deadline has passed.");
   var draft=new QualifyingDraft(state.WindowRevision,(current?.Revision??0)+1,choices);var ack=new QualifyingDraftAck(key,id,teamId,state.Session,draft.Revision);
   var drafts=state.Drafts??[];drafts[teamId]=draft;var commands=state.DraftCommands??[];commands[key]=new(fingerprint,ack);
   state=state with{Drafts=drafts,DraftCommands=commands,Revision=state.Revision+1};lobby.Revision++;WriteQualifying(lobby,state);Persist(id);return ack;
  }}finally{mutations.Release();}
 }
}
