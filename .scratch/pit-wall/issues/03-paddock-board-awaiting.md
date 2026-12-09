# 03: Paddock board and Awaiting decisions status

> GitHub issue: [#123](https://github.com/rociodevenish/BoxBox/issues/123) — canonical ticket. This file is a local snapshot; track status and discussion on GitHub.

Status: ready-for-agent

Spec: [S21 Pit Wall](../spec.md)

## What to build

The server publishes a status for each human team: Locked, Deciding or Idle, plus idle duration. It never includes any choice. The Pit Wall shows it in two places:

- **Awaiting decisions block** at the top of the stage, with a headline naming who the game waits on (for example "Waiting on Halden and Kestrel") and one row per human constructor. The player's own row links back to their dock once the dock exists.
- **Paddock board** in the side column: all 11 constructors led by team name. Human teams show step, status and idle time. AI teams sit underneath, shown as ready from the start.

## Acceptance criteria

- [ ] API publishes per-team status (Locked, Deciding, Idle) and idle duration for human teams.
- [ ] API status payload contains no decision values; a test proves this.
- [ ] The Awaiting decisions headline names the teams the game waits on and updates live.
- [ ] The paddock board lists all 11 constructors; AI teams show as ready and never hold the game.
- [ ] Status changes are announced to screen readers and do not rely on colour alone.
- [ ] Playwright with several players covers statuses and headline changing as players progress.

## Blocked by

- #121
