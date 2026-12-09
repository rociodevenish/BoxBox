# 06: Your call dock for qualifying, auto-advance and revealed calls

> GitHub issue: [#126](https://github.com/rociodevenish/BoxBox/issues/126) — canonical ticket. This file is a local snapshot; track status and discussion on GitHub.

Status: ready-for-agent

Spec: [S21 Pit Wall](../spec.md)

## What to build

During a qualifying decision window, the "Your call" dock is the first thing on screen when the game waits on the player (on a phone: dock, then stage). It holds the player's two drivers as full-width driver cards (portrait, name, number) with only the decisions that apply. Each option shows likely finish range and mistake risk, with warnings beside risky options. One Lock calls action commits both cars. After locking, the dock shrinks to one line with "Change until it plays out".

The server closes the window and resolves it the moment the last human team locks. The host has "AI finishes the rest" for a stalled player. The previous classification stays visible while a window is open.

After playback ends, the result card shows the player's position changes and every human team's calls. The server publishes calls only with that window's result, never during the open window.

The qualifying route redirects to the Pit Wall.

## Acceptance criteria

- [ ] The dock appears first when the game waits on the player, and is absent otherwise.
- [ ] Each car shows only the decisions that apply, with range, risk and warnings.
- [ ] Lock calls commits both cars; the player can change until playback starts.
- [ ] The window auto-closes and playback starts when the last human team locks.
- [ ] "AI finishes the rest" completes stalled teams' decisions and closes the window.
- [ ] The player's Awaiting decisions row jumps to the dock.
- [ ] Calls are absent from every API payload while the window is open and present in the result after playback.
- [ ] The result card shows position changes and all players' revealed calls.
- [ ] The qualifying route redirects to the Pit Wall.
- [ ] API tests cover auto-close and call reveal timing; Playwright covers lock, change, auto-advance and reveal with several players.

## Blocked by

- #123
- #125
