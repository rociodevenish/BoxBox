# S17 05: Race presentation on household devices

Measured 2026-12-31 on branch `feature/s17-05-presentation-evidence` (base `feature/s17-race-presentation` 3b4e8a2).
Raw numbers: [05/measurements.json](05/measurements.json). Screenshots: [05/](05/).

> **Read this first.** Every number and screenshot here comes from **headless Chromium on one development laptop**.
> Headless Chromium draws WebGL with **SwiftShader (software)**, not the laptop GPU. Real phones, tablets and TVs
> have not been checked. See [Pending human checks](#pending-human-checks).

## Machine

| Item | Value |
| --- | --- |
| Model | Lenovo 83DG laptop |
| CPU | Intel Core i9-14900HX, 24 cores / 32 threads |
| RAM | 63.7 GB |
| GPU (not used by the test) | NVIDIA GeForce RTX 4070 Laptop GPU (driver 32.0.16.1742); Intel UHD Graphics; DisplayLink adapters |
| OS | Windows 11 Pro 10.0.26300 |
| Browser | Playwright headless Chromium 151.0.7922.34 |
| WebGL renderer seen by the page | ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver) |
| Build | `ng serve --configuration production` (inline source maps and the vite client removed from sizes) |

## Screen sizes

| Name | Viewport (CSS px) | Use |
| --- | --- | --- |
| phone | 360 x 800 | phone controller `/campaigns/{id}` and a phone opening the TV view |
| tablet | 1180 x 820 | tablet as a shared screen |
| display | 1920 x 1080 | TV / laptop on HDMI |

A fourth display context used `prefers-reduced-motion: reduce` ("calm").

## Load size

| Page | Scripts | Raw | Gzip |
| --- | ---: | ---: | ---: |
| Phone controller | 7 | 776,810 B | 215,715 B |
| TV display | 21 | 2,021,588 B | 513,639 B |
| TV only (not on controller) | 16 | 1,334,757 B | 324,340 B |
| - board-renderer chunk (Babylon scene) | 1 | 845,613 B | 200,361 B |
| - Babylon engine chunk (`Babylon.js v` marker) | 1 | 137,873 B | 33,855 B |

- The phone controller downloads **no** renderer code (asserted in the test).
- `ng build`: initial total 478.24 kB (114.39 kB transfer). This is over the 300 kB warning budget. It was already over before this slice.

## Frame time and memory

rAF intervals sampled for 3 s per screen. Medians snap to the 60 Hz (16.7 ms) or 30 Hz (33.3 ms) frame.

| Scene | Screen | Median | p95 | Max | JS heap used | Tier |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| Representative (cars on grid, Monza) | display | 16.7 ms | 33.4 | 33.4 | 19.2 MB | full |
| Representative | tablet | 16.7 ms | 33.4 | 33.4 | 19.1 MB | full |
| Representative | phone | 16.7 ms | 33.4 | 33.4 | 19.8 MB | full |
| Dense (busy phase playback) | display | 16.7 ms | 33.4 | 50.0 | 20.6 MB | full |
| Replay after reload | display | 16.7 ms | 33.4 | 33.5 | 27.0 MB | full |
| CPU throttle x4 | display | 16.7 ms* | 33.4 | 50.0 | 20.9 MB | reduced |
| CPU throttle x6 | display | 16.7 ms* | 16.8 | 383.3 | 21.3 MB | fallback |
| CPU throttle x8 | display | 16.7 ms* | 216.7 | 1516.7 | 18.5 MB | fallback |

\* Sampled **after** the governor stepped down, so the medians show the lighter tier, not the load that caused the step.

The display median varies between runs: an earlier run held 33.3 ms (30 fps) at 1920x1080 and stayed full. Heap stays under 30 MB in every scene. No growth seen across skip, replay and reload.

## Quality tiers

Code: `src/frontend/src/app/race-board/quality.ts` (`qualityLimits`). The board exposes the tier as `data-quality` on the race board element.

| Tier | Enter when | What changes |
| --- | --- | --- |
| full | start | Full resolution, eased car movement |
| reduced | median frame interval > 45 ms in a window | Half render resolution (`setHardwareScalingLevel(2)`), cars snap instead of ease, status adds "reduced graphics" |
| fallback | median > 100 ms in a window, or WebGL fails / context lost | Canvas removed; car list and timing tower show the race; status "Race board graphics unavailable · the car list and timing tower show the race" |

Rules: ignore the first 1 s (warm-up). Judge 2 s windows with at least 8 frames. Use the median, so a single long frame does not trigger a step. Step down only, never up, so the screen does not flicker between tiers. 30 fps (33 ms) stays full, because headless software rendering at 1080p holds that rate and still looks smooth.

Tier choice is automatic. There is no user setting.

## Bounded presentation time

| Phase | Laps | Timeline events | Supported moments | Shown | Duration |
| --- | --- | ---: | ---: | --- | ---: |
| Race phase 0 | 2-6 | 15 | 8 | 5-6 highlights + busy summary ("2 more moments over laps 2–6 in the phase feed") | 10.5 s |

Total highlight time for this race phase: **10.5 s**.

What sets the bound:

- `maxHighlights = 6` (`src/frontend/src/app/race-board/highlights.model.ts`) caps only how many highlights the board shows. It does not cap time.
- The phase duration is the backend timeline's `durationMs`. `PhaseTimelines.Build` (`src/backend/Game.Application/PhaseTimeline.cs`) adds `FeedGapMs = 700` ms for each feed event and `SpotlightHoldMs = 3000` ms for each spotlight (an incident, retirement or overtake that involves a player car). So the bound is `700 × feed events + 3000 × spotlights`. It grows with the number of public moments in the phase; no fixed ceiling applies.
- The race-start highlight is a fixed `openingMs = 4000` ms (same model file).

Skip ends a run at once. Replay repeats the same run.

## What the test checks

`src/frontend/tests/presentation-evidence/presentation.spec.ts` (config `playwright.presentation-evidence.config.ts`), using real committed events from the fixture API:

- Phone controller loads no renderer. Full → Push → Simple → Full keeps the draft.
- Highlights play on all screens. Reduced-motion screen shows the same final order.
- Reload, Replay and Skip all end on the exact timing-tower order.
- WebGL context loss gives the fallback text plus the car list and tower.
- Tablet offline 6 s, then online: recovers to exact order and complete status.
- CPU throttle steps the tier down. The TV makes no writes.

`tests/pit-wall/board.spec.ts` checks the tiers deterministically (rAF stalled 40 ms → reduced, 150 ms → fallback).

**Not in `tools/verify.mjs`:** the evidence run takes about 2 min, needs a production build serve, and its numbers depend on the machine, so it is not a gate. The tier behaviour is gated by `board.spec.ts` in the pit-wall step.

Reproduce:

```
cd src/frontend
node node_modules/@playwright/test/cli.js test --config playwright.presentation-evidence.config.ts
# output: .tools/reports/gallery/s17-05/
```

## Findings

1. **At 1920x1080 the race board is below the fold.** On the TV route the Awaiting decisions and Phase feed panels sit above the board, which starts at about y=610 (lower during playback). A TV viewer must scroll to see the race. See [representative-tv-display.png](05/representative-tv-display.png), [dense-playing-tv-display.png](05/dense-playing-tv-display.png). Recommend a follow-up to put the board first on the TV layout.
2. **Cars pile up at grid and finish.** On the start line the 22 cars overlap and cannot be told apart ([dense-playing-board-display.png](05/dense-playing-board-display.png)). The car list and tower stay exact, so no information is lost.
3. **Car list hidden on narrow live screens.** At 360 px the visual car list is hidden while the board is live; it shows in fallback and after highlights.
4. **Paddock board shows "Q3 · Locked" during the race.** Unrelated to this slice. Checked, not fixed:
   - The label is `step · status` from the awaiting snapshot (`paddockStatus` in `campaign-page.ts`). The server builds it in `AwaitingStatus.Progress` (`src/backend/Game.Api/AwaitingStatus.cs`).
   - A GET of `/api/lobbies/{id}/awaiting` at a race window returns `Race window 0`, so the server projection is correct once the lobby is `started`.
   - Likely cause: the screen keeps the last pushed snapshot. Pushes come right after a `/api` POST, or from `AwaitingSweep` every 5 s. Qualifying moves to the race inside a scheduled wakeup (`/internal/wakeups`, or the fixture's clock jump), which is not a `/api` POST. So the board can show the qualifying label until the next sweep.
   - Not proven in a browser, and no small fix is clearly right. A follow-up should reproduce it and decide whether wakeups should publish awaiting changes at once.
5. **Initial bundle over budget** (478 kB vs 300 kB warning). Pre-existing.
6. Fixture race has one phase only, so the "dense" scene is one busy phase (8 moments), not a long multi-phase race.

## Pending human checks

> **NOT DONE. For Sean to fill in.** Nothing below has been checked. Agents must not tick these.

| Check | Device / model | Browser | Result | Notes |
| --- | --- | --- | --- | --- |
| Phone controller loads and stays usable while TV plays | | | ☐ | |
| Phone opening TV view: readable, tier seen (`data-quality`) | | | ☐ | |
| Tablet as shared screen: readable, tier seen | | | ☐ | |
| TV / HDMI at 1920x1080: board visible without scrolling? | | | ☐ | |
| TV frame rate looks smooth (no stutter) | | | ☐ | |
| Viewing distance: car labels and highlight text readable from the sofa (record distance in m) | | | ☐ | |
| Reduced motion on a real device | | | ☐ | |
| Wi-Fi drop and recover on a real device | | | ☐ | |

Sign-off: ______ Date: ______
