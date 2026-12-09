# 07: Race live on the Pit Wall with host pause and local replay

> GitHub issue: [#127](https://github.com/rociodevenish/BoxBox/issues/127) — canonical ticket. This file is a local snapshot; track status and discussion on GitHub.

Status: ready-for-agent

Spec: [S21 Pit Wall](../spec.md)

## What to build

Race phases run on the Pit Wall in Live mode with the same phase timeline and dock as qualifying. The dock carries strategy and battle calls, and safety car and weather calls arrive in the same dock. The Awaiting decisions block turns yellow under a safety car. Each device highlights its own player's cars (including pit stops), replacing the hard-coded player highlight; timing and beats stay identical across devices.

Playback controls: the host can pause playback for everyone. Each device can replay a phase locally and jump back to live without affecting the room.

The race controller and race display routes redirect to the Pit Wall.

## Acceptance criteria

- [ ] Race phases publish and play the shared timeline; all devices show the same lap.
- [ ] Strategy, battle, safety car and weather calls use the dock; battle calls appear only when a car is within range.
- [ ] Race windows auto-close on the last lock, with the host "AI finishes the rest" bailout.
- [ ] The Awaiting decisions block turns yellow under a safety car, not by colour alone.
- [ ] Each device highlights its own cars; other devices are unaffected.
- [ ] Host pause stops playback on every device; resume continues in sync.
- [ ] Local replay works on one device and jump-to-live returns it to the shared offset.
- [ ] The race controller and race display routes redirect to the Pit Wall.
- [ ] Playwright covers a full race with several players, safety car, pause and replay.

## Blocked by

- #126
