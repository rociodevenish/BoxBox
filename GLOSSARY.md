# F1 Strategy Game

A team strategy game in which players make simultaneous decisions at race phase boundaries.

## Language

**Race Phase**:
A span of race time governed by one set of simultaneous player decisions, with boundaries determined by the leader's completed laps.
_Avoid_: Turn, round

**Pace Instruction**:
A driver's Conserve, Standard or Push choice, applying throughout a Race Phase, including after a pit stop.

**Pit Instruction**:
A driver's choice to stay out or pit for a selected tyre compound. A pit choice takes effect at that driver's next lap-end after the Race Phase begins.

**Tyre Compound**:
A tyre category with distinct pace, warm-up and degradation characteristics. Dry compounds are Soft, Medium and Hard; Intermediate and Wet suit wetter conditions.

**Battle Instruction**:
A driver's Neutral, Attack or Defend choice for nearby battles during a Race Phase.

**Pit Loss**:
The time lost by making a pit stop compared with continuing on track, including pit-lane travel and stationary service.

**Classification**:
The race order ranked by laps completed, then progress within the current lap.

**Weekend Setup**:
A team's Aero, Mechanical and Tyres choices for both cars at one event. Setup redistributes performance through compromises.
_Avoid_: Upgrade, Race Package

**Practice Session**:
An optional preparation run of a team's chosen Race Package and Weekend Setup, providing feedback for both drivers.

**Practice Assessment**:
The recorded uncertain feedback from one Practice Session, tied to the Race Package and Weekend Setup tested in that session.
_Avoid_: Reroll

**Final-Ready**:
A team's confirmed preparation awaiting the start of qualifying. Its readiness is distinct from the qualifying lock.

**Qualifying Lock**:
The moment qualifying begins and every team's Weekend Setup and selected Race Package become fixed for the weekend.

**Pit Wall**:
The one campaign page every player, the host and the TV use for the whole Campaign Event. Its mode follows the weekend; it shows what is happening now and what each player must decide.
_Avoid_: Campaign hub, Dashboard

**Phase Timeline**:
The ordered playback of a resolved qualifying or race phase, published once by the server with a start time and event offsets so every screen shows the same moment.

**Race Board**:
The TV's stylised 3D view of the circuit and cars during a race. It places cars only from the published timing snapshot, so it never shows more or other than the timing tower; a car list beside it remains when graphics fail.
_Avoid_: Race scene, Track map

**Highlight**:
One supported moment the Race Board points at: the automatic start, a pass, a pit stop, a retirement, an incident, a Safety Car or a weather change, taken from the committed opening or Phase Timeline. A phase shows at most six and summarises the rest, or says when it was quiet. Car movement during a Highlight is illustrative; the board returns to the exact timing snapshot afterwards. Skip, replay and reduced motion show the same Highlight text and never change the race. Highlights from a Phase Timeline follow its shared clock, so they hold during a host pause and a reload resumes at the same moment.
_Avoid_: Animation, Replay event

**Circuit Layout**:
A hand-authored, not-to-scale outline of one circuit in its racing direction, keyed by its track id, used only to draw the Race Board. Every calendar circuit has one; any other id gets the generic layout. The simulation never reads it.

**Spotlight**:
A Phase Timeline event, an incident or overtake involving a player's car, that holds the banner during playback.

**Host Gate**:
A host decision that moves the weekend to its next session: Start qualifying, Lights out, Close round or Start Round N. It is inactive until every human team is ready, and it names how many players it waits on.

**AI Bailout**:
The host's way through a Host Gate or an open decision window before every player is ready: AI completes the remaining teams' decisions, with disclosure, and then the gate proceeds or the window closes. Accepted locks stay. Household lobbies show it as **AI finishes the rest**.
_Avoid_: Force start

**Decision window**:
A qualifying session, starting-tyre choice or race phase that waits for every required human team to lock. It has no clock: only the last lock or the AI Bailout closes it.
_Avoid_: Deadline, timeout

**Race Control**:
The host's strip on the Pit Wall that shows the open Host Gate, the AI Bailout, idle players to nudge and invitations. Only the host sees it; the TV never does.
_Avoid_: Host controls page, Management page

**Dock**:
The Pit Wall panel where a player makes and locks the calls an open decision window waits on, one driver card per car. It shows only that player's teams and never appears on the TV.
_Avoid_: Controller

**Awaiting Decisions Board**:
The public list of human teams in the current stage with each one's status: Locked, Deciding or Idle. It never shows the choices themselves.

**Develop Bench**:
The between-rounds Pit Wall view where a player funds one Development Opportunity, or skips, for each controlled team before the host starts the next round.

**Detail View**:
A device's choice of Simple or Full presentation on the Pit Wall. Simple shows headline groups; Full adds the supported detailed attributes, demand breakdowns and inactive-effect labels from the same observed state. Switching changes no draft, lock, help level or decision, and grants no hidden information.
_Avoid_: Expert mode, Advanced view

**Reference Drawer**:
The Pit Wall drawer that holds the calendar, standings, credits, settings and round reports, out of the way of the current stage.

**Driver Preference**:
A compatibility trait describing how a driver likes the car to behave. Adaptability moderates the effect of a mismatch.
_Avoid_: Rating, Aggression

**Effective Attributes**:
The supported performance inputs resulting from a car, driver and selected weekend context. Player-facing Simple groups summarize attributes separately.

**Campaign**:
A season of ordered Grand Prix weekends with continuing team ownership, driver identities and championship results.

**Lobby**:
The gathering place showing currently connected campaign players and invitations to join.
_Avoid_: Household as a separate thing a player must create.

**Lobby Presence**:
A player's current connection to the campaign. Presence ends on disconnect without ending constructor ownership or a guest claim.

**Constructor Claim**:
A player's exclusive selection of a constructor in a campaign. Account-owned selections persist across events; a guest must explicitly relinquish an active claim before another player can take it.

**Last Used By**:
The historical guest name shown on an available constructor after relinquishment. It conveys no current ownership or control permission.

**Campaign Calendar**:
The fixed ordered set of circuit events chosen for a campaign.

**Campaign Event**:
One scheduled Grand Prix weekend in a campaign, including its preparation and completed race result.

**Event Contribution**:
One completed campaign event's awarded points and eligible finishing results used in the championship standings.

**Constructors' Championship**:
The primary campaign competition, combining both drivers' awarded points for each constructor with the defined finishing-position tie-breaks.

**Drivers' Championship**:
The secondary campaign competition, accumulating awarded points and finishing-position tie-breaks for each driver across events.

**Personnel Acquisition**:
The preseason carousel in which teams hire unique people at fixed prices to fill their mandatory roster places.
_Avoid_: Auction

**Personnel Offer**:
A small reserved choice of people available to the current team for one roster place.

**Scout**:
A limited token spent to replace a Personnel Offer when alternatives are available, returning the replaced people to the pool.

**Credit Ledger**:
The record of a team's starting credits, income and spending, from which its remaining budget is determined.

**Completion Reserve**:
Credits kept available for a team's remaining mandatory personnel and minimum initial car construction.

**Base Car**:
A team's confirmed initial car, shared by both drivers, before permanent development, a Race Package and Weekend Setup are applied.
_Avoid_: Weekend Setup, Race Package

**Construction Draft**:
An editable choice of initial car options whose credits remain unspent until confirmation.

**Development Opportunity**:
A team's one between-event choice to save its credits or commit to permanent development, package creation or package refinement.

**Development Project**:
Committed paid work with a quoted cost, an uncertain outcome and an intended completion event. Delayed work remains the same project.

**Permanent Development**:
Lasting changes to a team's car capabilities, separate from its original Base Car, selected Race Package and Weekend Setup.

**Race Package**:
A coordinated specification of specialised strengths and compromises for both cars. Exactly one completed package version is selected for a Grand Prix.
_Avoid_: Weekend Setup, Component

**Package Library**:
A team's collection of Race Packages and their versions, retained as alternatives for later weekends.

**Package Refinement**:
Development work that creates a new version of an owned Race Package by strengthening it, reducing a compromise or broadening its usefulness.

**Rush**:
A higher-cost project choice that trades increased outcome risk for a better chance of reaching the intended event. Completion is not guaranteed.
