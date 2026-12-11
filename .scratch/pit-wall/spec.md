# S21 — Pit Wall: one campaign screen

Status: ready-for-agent

GitHub issue: https://github.com/rociodevenish/BoxBox/issues/120

Design reference: the interactive Pit Wall sketch (Version 13, https://claude.ai/artifact/1VQ1LeRojm4fLWjRo3hDeB). The sketch is the visual source of truth for layout, modes and copy.

## Problem Statement

A Campaign Event is spread across seven routes: the campaign hub, preparation, qualifying, the race controller, the race display, the campaign TV view and shared-session host management. Players are moved between pages as the weekend progresses and each page looks and behaves differently. The campaign hub is a long page that mixes lobby claims, construction, preparation status, Development, economy, results and host buttons.

In a room of up to five players with a shared TV, nobody can see at a glance what is happening now or whether the game is waiting on them. The host has to manage the weekend from a separate page. Race playback runs on each device independently, with a per-device delay slider and Skip, so the TV and phones can show different laps. Other players' calls can be visible while a decision window is still open.

## Solution

One screen, the Pit Wall, for the whole Campaign. It answers two questions for everyone in the room: what is happening right now, and is anything waiting on me?

- **Three labelled modes.** Paddock: everyone works at their own pace. Live: qualifying or the race plays out on one shared timeline. Result: the final state of a session, held before the next one starts.
- **Circuit header on every weekend view.** The circuit photo carries the round, the circuit name, one line on what matters now, the circuit traits, the mode badge and the weekend tracker (Prep, Q1, Q2, Q3, Tyres, Grid, Race, Result). Develop happens between rounds, so it uses a driver-card-stripe header with "Between rounds" and the season calendar instead.
- **Actions come to the player.** Preparation opens inline as a workbench in Paddock mode. Live decisions open in a "Your call" dock holding the player's two drivers as full-width driver cards with only the decisions that apply. Nothing moves the player to another page.
- **Awaiting decisions block.** One block at the top of the stage names who the game is waiting on and lists each player's constructor as Locked, Deciding or Idle. It never shows what anyone chose. It turns yellow under a safety car. It also shows on the TV.
- **Paddock board.** All 11 constructors, led by team name. Human teams show progress, status and idle time. The AI teams sit underneath, ready from the start.
- **Race Control strip.** Host only, on whichever device the host uses, phone included. It holds the next host gate and the "AI finishes the rest" bailout. On a phone it collapses to one button plus More. It is hidden on the TV.
- **The game waits for people.** No clocks anywhere. Inside a session, a decision window closes the moment the last player locks and playback starts. Between sessions the host opens four gates: Start qualifying, Lights out, Close round and Start Round N. Start qualifying and Start Round N stay inactive until every player is ready; Lights out and Close round are active at once. Skipping a wait is always the explicit AI bailout.
- **One shared timeline.** When a phase resolves, the server publishes it as a timeline with a start time and every event's offset. Every screen renders what is due at now − start, so the TV and every phone show the same lap. Spotlights (incidents and overtakes involving a player's car) hold the banner; everything else flows into the feed. Calls are revealed in the result card only after playback ends.
- **TV view.** The same Pit Wall without the dock, the host strip or personal emphasis.

## User Stories

### Orientation and layout

1. As a player, I want one screen for the whole Campaign, so that I never have to find the next page myself.
2. As a player, I want the current mode (Paddock, Live, Result) labelled at all times, so that I know whether I am working at my own pace or watching a shared session.
3. As a player, I want the circuit photo at the top of every weekend view, so that preparation, qualifying, race and result read as one place.
4. As a player, I want the header to name the round and circuit once, so that I am not shown the same fact twice.
5. As a player, I want one line in the header on what matters now (laps, weather risk, current lap), so that I get the key context without reading the stage.
6. As a player, I want the circuit traits (cornering, tyres, speed) in the header, so that I can relate my setup to the track.
7. As a player, I want a weekend tracker that marks done, current and future steps, so that I know where we are in the weekend.
8. As a player, I want the tracker's current step to carry the detail (for example Race 5/9), so that progress is not repeated elsewhere.
9. As a player in Develop, I want the header to leave the circuit and show "Between rounds" with the season calendar, so that I can see Develop sits outside an event.
10. As a player in Develop, I want a preview of the next round's circuit on the board, so that I can plan development for it.
11. As a player, I want selected options shown with the green outline and actions shown as red buttons, so that a choice never reads as an action.

### Paddock: preparation

12. As a player, I want preparation as a checklist on the Pit Wall (Race Package, Weekend Setup, Practice, Final-Ready), so that I can prepare without leaving the screen.
13. As a player, I want my Weekend Setup to save as I edit, so that I cannot lose changes.
14. As a player, I want Practice Assessment feedback to appear in the Practice step that produced it, so that I can relate feedback to my setup.
15. As a player, I want a suggested setup change after practice, so that I know what to try next.
16. As a player who is Final-Ready, I want my workbench to collapse to a summary with Reopen, so that the paddock board can take focus.
17. As a player, I want to see the constructors' standings while I wait, so that waiting has useful context.
18. As a player, I want the paddock board to show each human team's step, status and how long they have been idle, so that I know who is still working.
19. As a player, I want the AI teams on the board shown as ready, so that I know they never hold the game.

### Live: decisions

20. As a player, I want the "Your call" dock to be the first thing on screen when the game is waiting on me, so that I never scroll to find it.
21. As a phone player, I want the order to be dock then stage, so that my decision comes before the timing.
22. As a player, I want my row in the Awaiting decisions block to jump back to my dock, so that I can return to an open decision.
23. As a player, I want each of my two drivers as a full-width driver card with portrait, name and number, so that I can tell my cars apart at a glance.
24. As a player, I want only the decisions that apply to each car, so that I am not asked for a battle call when no car is within range.
25. As a player, I want each qualifying option to show its likely finish range and mistake risk, so that I can weigh the call.
26. As a player, I want warnings next to risky options (for example "Safe probably ends his weekend in Q2"), so that I understand the consequence.
27. As a player, I want one Lock calls action for both cars, so that I commit my team's decisions together.
28. As a player who has locked, I want the dock to shrink to one line with "Change until it plays out", so that I can still correct a mistake.
29. As a player, I want the window to close and playback to start the moment the last player locks, so that nobody waits on a timer.
30. As a player, I want the Awaiting decisions headline to name who we are waiting on, so that the room can see who is holding things up.
31. As a player, I want the Awaiting decisions block never to show anyone's choices, so that decisions stay simultaneous and private.
32. As a player, I want the Awaiting decisions block to turn yellow under a safety car, so that the changed situation is clear.
33. As a player, I want safety car and weather calls to arrive in the same dock, so that every live decision works the same way.
34. As a player, I want the previous classification to stay visible while a new window is open, so that I can decide with the current order in front of me.

### Live: playback

35. As a player, I want the TV and every phone to show the same lap at the same moment, so that the room reacts together.
36. As a player, I want spotlights for incidents and overtakes involving a player's car to hold the banner, so that the big moments land.
37. As a player, I want pit stops, pace notes and AI-only events in the feed without stopping play, so that playback keeps moving.
38. As a player, I want at most one pace note per player car per phase, so that the feed stays readable with five players.
39. As a player, I want my own cars highlighted on my device (including my pit stops), so that I can follow them, while every device runs the same beats.
40. As a player, I want a result card after each window with my position changes and every player's calls revealed, so that I can learn from other strategies.
41. As a player, I want calls never revealed while a window is open, so that no one can copy another player's decision.
42. As a player, I want to replay a phase locally and jump back to live, so that I can review a moment without leaving the room behind.
43. As a player who reconnects, I want my device to seek to the current point of playback with the earlier feed already present, so that I catch up at once.
44. As a player, I want the per-device delay slider and Skip removed, so that no device runs ahead of the room.

### Result mode

45. As a player, I want the Grid to hold qualifying's final state with pole, my starting positions and revealed calls, so that the room can take it in before the race.
46. As a player, I want the race Classification to hold with points, constructors' movement, strategies and a recap, so that the podium moment is not rushed.
47. As a player, I want completed campaigns to show their final results without progression controls, so that a finished campaign is read-only.

### Develop

48. As a player, I want one Develop bench for credits, Development Opportunities, Development Projects, personnel and construction, so that between-round work is in one place.
49. As a player, I want to fund, hire or skip each opportunity with its cost and effect shown, so that I can decide how to spend.
50. As a player, I want a Done for this round action, so that the host knows I am finished.
51. As a player, I want the paddock board to show who is still developing, so that I know why the next round has not started.

### Host

52. As a host, I want Race Control on the same Pit Wall, so that I can play and host from one device.
53. As a host on a phone, I want Race Control to collapse to the next gate plus a More menu, so that hosting works on a small screen.
54. As a host, I want Start qualifying to stay inactive until every player is Final-Ready, so that nobody is rushed.
55. As a host, I want Start Round N to stay inactive until every player is done developing, so that nobody is rushed.
56. As a host, I want the inactive gate to say how many players it is waiting on, so that I know why it is inactive.
57. As a host, I want "Start now · AI finishes …" beside each waiting gate, so that I can move on deliberately when someone stalls.
58. As a host, I want "AI finishes the rest" during live windows, so that I can complete a stalled player's decisions.
59. As a host, I want Nudge, so that I can prompt an idle player without taking over.
60. As a host, I want Lights out active as soon as the Grid shows, so that I can give the room its "look at the TV" moment.
61. As a host, I want Close round active as soon as the Classification shows, so that the room decides when the podium moment ends.
62. As a host, I want invite links reachable from Race Control during preparation, so that late players can join.
63. As a host, I want to pause playback for everyone, so that the room can stop together.

### TV and accessibility

64. As a room, we want a TV view showing the same stage and timeline without the dock, host strip or personal emphasis, so that the shared screen is neutral.
65. As a room, we want the Awaiting decisions block on the TV, so that everyone can see who the game is waiting on.
66. As a phone player, I want the tracker to show only the current step, so that the header fits a small screen.
67. As a keyboard or screen-reader user, I want labelled modes, landmarks, buttons and status changes, so that I can play without sight of colour.
68. As a player sensitive to motion, I want spotlights and live pulses to respect reduced motion, so that playback is comfortable.
69. As a player, I want 44 px touch targets and the app's focus ring throughout, so that the screen is usable on any device.

## Implementation Decisions

- **One Pit Wall page replaces seven routes.** The campaign hub route becomes the Pit Wall. Preparation, qualifying, race controller, race display, campaign TV and shared host management routes redirect to the Pit Wall (TV routes to its TV view) so existing links and invitations keep working. The Pit Wall's TV view replaces both TV routes.
- **Mode is derived from server state, not navigation.** The page shows Paddock during preparation and Develop, Live during qualifying windows and race phases, and Result for Grid and Classification. The current campaign stage logic that already exists for the hub is the starting point.
- **Page composition.** Circuit header, Race Control strip (host only), then a stage with a main column and a side column, plus the dock when live. Each scene supplies: header line, tracker position, host gate actions, stage content and dock content. Phone puts dock before stage; TV hides dock and host strip.
- **Circuit header content.** Round and country, circuit name, one "now" line, circuit traits, mode badge, tracker. The "now" line is a server-derived or client-derived summary per step (for example laps and weather risk in prep, current lap and weather during the race, "53 laps complete" at the result). Develop uses the between-rounds header with the season calendar (rounds done, Develop, rounds to come; country names on hover).
- **One live connection per screen.** Today preparation, qualifying and race each open their own hub connection. The Pit Wall holds one connection and subscribes to the lobby, preparation, qualifying, public and team streams it needs for the current stage, keeping the existing revision ordering and command ids.
- **Reuse existing components.** Driver card (full-width, with the red diagonal stripes; portrait framed to show the torso), timing tower, phase result, compound badge, two-car controller logic, circuit and portrait assets, design tokens.
- **Auto-advance inside a session.** The server closes a qualifying or race decision window and resolves it as soon as every human team has locked. The existing host "continue/advance" commands remain only as the bailout path.
- **Host gates.** Four gates between sessions: Start qualifying, Lights out, Close round, Start Round N. Start qualifying and Start Round N are enabled only when every human team is ready; each has a paired "Start now · AI finishes …" bailout that applies AI decisions for the remaining teams, then proceeds. Lights out and Close round are enabled immediately. During live windows the host has "AI finishes the rest" and Nudge.
- **Phase timeline contract.** When a phase resolves the server publishes a timeline to every subscriber. Shape from the prototype (trimmed):

  ```
  {
    phase: 5, laps: [25, 30],
    startsAtUtc: "…",             // clients render events where atMs <= now − startsAt
    events: [ { atMs, lap, kind, cars, text, spotlight?, holdMs? }, … ],
    result: { classification: [...], revealedCalls: [...] }   // pinned once playback ends
  }
  ```

  The server spaces spotlights so they never overlap. Spotlights are incidents and overtakes involving a player's car, with no count cap for now. Pace notes are limited to the most dramatic one per player car per phase; AI-only cars get none unless they affect a player car.
- **Revealed calls.** Every human team's calls for a window are published only with that window's result, after playback ends, and never during the open window.
- **Awaiting decisions status.** Per human team: Locked, Deciding or Idle, plus idle duration for the paddock board. Status only, never choices. The same block drives the headline ("Waiting on Halden and Kestrel") on all devices including TV.
- **One player, one constructor.** The dock only ever holds the player's own two cars. No team switcher or device handoff screen.
- **Personal emphasis is local.** A device highlights its own player's cars; this replaces the race feed's hard-coded player highlight. Timing and beats are identical across devices.
- **Playback controls.** Remove the per-device delay slider and Skip. Add host pause for everyone and per-device local replay with jump back to live. A reconnecting device seeks to the current offset; the feed is a persistent log.
- **Reference drawer.** Calendar, standings, credits and settings from the current hub move to a drawer on the Pit Wall rather than the main stage.
- **Develop bench.** Development Opportunities, Development Projects, personnel acquisition and construction become one bench in Paddock mode after Close round, with a Done for this round action mapped to the existing development commit.
- **Visual rules.** Selected options use the green (mint) outline; actions use red buttons. Each fact appears once: the header names the round, the tracker pill is the step, the dock just says "Your call". No lock counts or repeated step names. Eyebrows, helper hints and team names in the tower are removed where the layout already says it.

## Testing Decisions

- Test external behaviour only: what a player, host or TV sees and can do, and what the API publishes and accepts. Do not test component internals or CSS.
- **Playwright (highest seam).** Extend the shared-session suite to drive the Pit Wall as several players, a host, a phone-width host and a TV view against the real API and emulators. Cover: mode and header per step; dock first when waiting on the player; lock and change-until-playback; auto-advance on last lock; Awaiting decisions headline and statuses (and no choices shown); host gates inactive until ready and the AI bailout; Lights out and Close round; calls revealed only after playback; TV hides dock and host strip; old routes redirect to the Pit Wall; Develop between-rounds header and Done for this round.
- **API tests (Game.Api.Tests).** Cover the server rules: window auto-closes when the last human team locks; gate enablement and AI bailout completion; phase timeline shape, ordering and spotlight spacing; pace-note limit; revealed calls absent before playback ends and present after; Awaiting decisions status never exposes choices; reconnect returns the current timeline offset and the persisted feed.
- **Prior art.** Playwright: shared-session readiness, host controls, preparation, qualifying and campaign TV specs; campaign results and development commit specs; the complete browser race spec. API: campaign, next event, results, host controls, integrated screens, qualifying and multi-team tests.
- No new frontend unit-test seam.

## Out of Scope

- Transferring the host role between players (later).
- More than one player per constructor, team switching or device handoff.
- Any clocks, timers or automatic timeouts on decisions.
- A cap on the number of spotlights.
- Changes to the race simulation, qualifying model or Development economy beyond publishing their results in the new shape.
- New circuit, portrait or constructor artwork.

## Further Notes

- Constructor names in the sketch (Halden, Meridian, Corsa Nera, Kestrel, Brightline) are placeholders; real campaigns use their own constructors.
- "Host" and "Pit Wall" are not yet in the glossary. Add Pit Wall, Host Gate, AI Bailout, Phase Timeline and Spotlight when this is implemented.
- Recent commits on this branch already move toward this: completed campaigns show final results without progression controls, team claiming from campaign status, the Status card at the end of the campaign page, and returning to the campaign after preparation.
