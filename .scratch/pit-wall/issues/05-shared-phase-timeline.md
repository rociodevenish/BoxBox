# 05: Shared phase timeline for qualifying playback

> GitHub issue: [#125](https://github.com/rociodevenish/BoxBox/issues/125) — canonical ticket. This file is a local snapshot; track status and discussion on GitHub.

Status: ready-for-agent

Spec: [S21 Pit Wall](../spec.md)

## What to build

When a qualifying phase resolves, the server publishes a phase timeline to every subscriber. Every Pit Wall renders the events due at now − startsAt, so the TV and every phone show the same moment. Spotlights (incidents and overtakes involving a player's car) hold the banner; everything else flows into the feed without stopping play. A reconnecting device seeks to the current offset with the earlier feed already present. The per-device delay slider and Skip are removed.

Timeline shape (trimmed, from the prototype):

```
{
  phase, laps,
  startsAtUtc,          // clients render events where atMs <= now − startsAt
  events: [ { atMs, lap, kind, cars, text, spotlight?, holdMs? } ],
  result: { classification, revealedCalls }   // pinned once playback ends
}
```

The server spaces spotlights so they never overlap (no count cap). Pace notes: at most the most dramatic one per player car per phase; AI-only cars get none unless they affect a player car.

## Acceptance criteria

- [ ] API publishes the timeline when a qualifying phase resolves, with ordered events and non-overlapping spotlights.
- [ ] API limits pace notes to one per player car per phase.
- [ ] Two devices show the same event at the same wall-clock moment (within tolerance).
- [ ] Spotlights hold the banner; other events go to the feed and play continues.
- [ ] Reconnect returns the current offset and persisted feed; the device catches up at once.
- [ ] The delay slider and Skip no longer exist.
- [ ] Spotlights and live pulses respect reduced motion.
- [ ] API tests cover shape, ordering, spacing and pace-note limit; Playwright covers two synced devices and reconnect.

## Blocked by

- #121
