# 04: Race Control strip and Start qualifying gate

> GitHub issue: [#124](https://github.com/rociodevenish/BoxBox/issues/124) — canonical ticket. This file is a local snapshot; track status and discussion on GitHub.

Status: ready-for-agent

Spec: [S21 Pit Wall](../spec.md)

## What to build

A host-only Race Control strip on the Pit Wall, on whatever device the host uses. On a phone it collapses to the next gate plus a More menu. It holds the first host gate, Start qualifying:

- Inactive until every human team is Final-Ready, and says how many players it waits on.
- Beside it, "Start now · AI finishes …" applies AI preparation for the remaining teams and then starts qualifying.
- Nudge prompts an idle player without taking over.
- Invite links are reachable from Race Control during preparation.

The shared host management route redirects to the Pit Wall.

## Acceptance criteria

- [ ] Only the host sees Race Control; other players and the TV do not.
- [ ] At phone width Race Control shows one gate button plus More.
- [ ] Start qualifying is inactive until all human teams are Final-Ready and states how many it waits on.
- [ ] "Start now · AI finishes …" completes the remaining teams with AI and starts qualifying.
- [ ] Nudge reaches the idle player's device.
- [ ] Invite links work from Race Control during preparation.
- [ ] The shared host management route redirects to the Pit Wall.
- [ ] API tests cover gate enablement and AI bailout completion; Playwright covers a phone-width host.

## Blocked by

- #122
- #123
