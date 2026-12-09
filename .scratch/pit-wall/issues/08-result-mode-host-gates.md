# 08: Result mode: Grid with Lights out, Classification with Close round

> GitHub issue: [#128](https://github.com/rociodevenish/BoxBox/issues/128) — canonical ticket. This file is a local snapshot; track status and discussion on GitHub.

Status: ready-for-agent

Spec: [S21 Pit Wall](../spec.md)

## What to build

Result is its own mode that holds the final state of a session before the next one starts.

- **Grid** (after qualifying): pole, the player's starting positions and revealed calls. Host gate Lights out is active at once and starts the race.
- **Classification** (after the race): points, constructors' movement, strategies and a recap. Host gate Close round is active at once and moves the campaign to Develop.

Completed campaigns show their final results without progression controls.

## Acceptance criteria

- [ ] After qualifying the Pit Wall holds the Grid in Result mode until the host presses Lights out.
- [ ] Lights out is active as soon as the Grid shows.
- [ ] After the race the Pit Wall holds the Classification until the host presses Close round.
- [ ] Close round is active as soon as the Classification shows.
- [ ] A completed campaign shows final results with no host gates or progression controls.
- [ ] Playwright covers Grid → Lights out and Classification → Close round as host and player.

## Blocked by

- #124
- #127
