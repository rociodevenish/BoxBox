namespace Game.Application;
public sealed partial class SessionCoordinator
{
 /// <summary>Host-only: resolves the player behind an assigned team so a nudge can reach that player's devices. Nothing changes in the lobby.</summary>
 public string NudgeTarget(string id,AuthIdentity identity,string teamId)
 {
  lock(gate)
  {
   var lobby=RequireLobby(id);RequireHost(lobby,identity);
   return lobby.Assignments.GetValueOrDefault(teamId??"")?.PlayerId??throw new SessionFault(SessionFailure.InvalidInput,"Choose an assigned team to nudge.");
  }
 }
 public async Task<LobbySnapshot> SetHouseholdPaused(string id,AuthIdentity identity,bool paused)
 {
  await mutations.WaitAsync();try
  {
   Session session;lock(gate){var lobby=RequireLobby(id);RequireHost(lobby,identity);if(lobby.Race is null&&lobby.ModuleState.ContainsKey(QualifyingModule))return SetQualifyingPaused(lobby,paused);session=lobby.Race??throw new SessionFault(SessionFailure.Conflict,"Start the race before pausing.");}
   if(paused&&IsDecisionDue(session))await CloseExpiredSerially(session,true);
   PublicSnapshot display;TeamSnapshot own;LobbySnapshot lobbyState;
   lock(gate)
   {
    var lobby=RequireLobby(id);session=lobby.Race!;
    if(session.Paused==paused)return ProjectLobby(lobby);
    if(paused&&session.DecisionDeadlineUtc is {} deadline){session.PausedRemainingSeconds=Math.Max(0,(deadline-clock.GetUtcNow()).TotalSeconds);session.DecisionDeadlineUtc=null;}
    session.Paused=paused;lobby.Revision++;session.Revision++;PauseRaceTimeline(session,paused);
    if(paused)PauseProgression(session);
    if(paused&&session.Lifecycle=="awaiting-decisions")session.Lifecycle="paused-decisions";
    if(!paused&&session.Lifecycle=="paused-decisions")
    {
     session.Lifecycle="awaiting-decisions";
     session.DecisionDeadlineUtc=Clockless(session)?null:clock.GetUtcNow().AddSeconds(session.PausedRemainingSeconds??session.TimingPolicy?.EffectiveSeconds??90);
     session.PausedRemainingSeconds=null;WindowOpened(session);
    }
    if(!paused&&session.Lifecycle=="phase-result"&&!ResumePresentation(session))OpenHouseholdWindow(session);
    Persist(id);display=Project(session);own=ProjectTeam(session);lobbyState=ProjectLobby(lobby);
   }
   await PublishRace(session,display,own);return lobbyState;
  }finally{mutations.Release();}
 } private void OpenHouseholdWindow(Session session)
 {
  var opening=IsOpeningPresentation(session);
  session.WindowKind=session.Engine.GetState().WeatherReaction is not null?"Weather":session.Engine.GetState().Interruption is not null?"SafetyCar":null;
  if(!lobbies.ContainsKey(session.Id))session.RequiredTeams=["team-01"];
  if(!opening)session.Phase++;
  session.RequiredTeams=session.RequiredTeams.Where(team=>ExpectedCommandDrivers(session,team).Length>0).ToArray();
  session.Revision++;session.WindowRevision=session.Revision;session.Lifecycle="awaiting-decisions";
  session.ConfirmedPlan=null;session.Locks.Clear();session.HumanDecisions.Clear();
  session.FrozenOpponents=OpponentScript.Freeze(session.Engine,session.Drivers.Select(driver=>driver.Team).Distinct().Where(team=>!session.RequiredTeams.Contains(team)),session.Configuration.Laps,session.ScriptVersion,session.Configuration.WetTyres is not null);
  if(session.WindowKind=="SafetyCar")session.FrozenOpponents=FreezeSafetyCar(session,session.Drivers.Select(driver=>driver.Team).Distinct().Where(team=>!session.RequiredTeams.Contains(team)));
  if(session.WindowKind=="Weather")session.FrozenOpponents=FreezeWeather(session,session.Drivers.Select(driver=>driver.Team).Distinct().Where(team=>!session.RequiredTeams.Contains(team)));
  session.WindowTimestamp=System.Diagnostics.Stopwatch.GetTimestamp();
  if(lobbies.TryGetValue(session.Id,out var lobby))InitializeDecisionWindow(session,lobby);
  // A clockless window has no deadline to let AI fill it, so a window no human can command would wait forever.
  if(Clockless(session)&&session.RequiredTeams.Length==0){CompleteResolution(session,session.FrozenOpponents,0);CommitResolvedPhase(session,null,null);}
 }
 public async Task<LobbySnapshot> RevokeDevice(string id,AuthIdentity identity,string deviceId)
 {
  await mutations.WaitAsync();try{lock(gate){var lobby=RequireLobby(id);RequireHost(lobby,identity);
   if(!lobby.Devices.Any(device=>device.Id==deviceId))throw new SessionFault(SessionFailure.InvalidInput,"Choose a joined device.");
   var affected=lobby.Assignments.Where(pair=>pair.Value.DeviceId==deviceId||(pair.Value.AdditionalDevices?.Contains(deviceId)??false)).ToArray();
   if(affected.Length==0)return ProjectLobby(lobby);lobby.Revision++;
   foreach(var pair in affected)lobby.Assignments[pair.Key]=pair.Value with{DeviceId=pair.Value.DeviceId==deviceId?"":pair.Value.DeviceId,AdditionalDevices=pair.Value.AdditionalDevices?.Where(device=>device!=deviceId).ToArray(),Revision=lobby.Revision};
   Persist(lobby.Id);return ProjectLobby(lobby);
  }}finally{mutations.Release();}
 }
 public IReadOnlyList<ControllerDevice> ControllerDevices(string id,AuthIdentity identity)
 {lock(gate){var lobby=RequireLobby(id);RequireHost(lobby,identity);return lobby.Devices.Select(device=>new ControllerDevice(device.Id,lobby.Players.FirstOrDefault(player=>player.Uid==device.Uid)?.Name??"Household device",lobby.Assignments.Where(pair=>pair.Value.DeviceId==device.Id||(pair.Value.AdditionalDevices?.Contains(device.Id)??false)).Select(pair=>pair.Key).ToArray())).Where(device=>device.TeamIds.Count>0).ToArray();}}
}
