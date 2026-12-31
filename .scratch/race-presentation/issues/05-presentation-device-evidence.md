# 05: Verify race presentation on household devices

> GitHub issue: [#62](https://github.com/rociodevenish/BoxBox/issues/62) — canonical ticket. This file is a local snapshot; track status and discussion on GitHub.

**What to build:** Publish reviewed race-board clarity and measured performance across supported household surfaces.

**Blocked by:** 04: Recover playback and adopt the full circuit assets; full-calendar-content 05.

**Status:** implemented locally, not yet reviewed or merged; real phone, tablet and TV checks and viewing distance pending a human. See [evidence](../evidence/05-presentation-devices.md).

## Acceptance criteria

- [x] Exercise real committed events, skip/replay/reduced motion, view/draft preservation, graphics failure and reconnect via browser-observable state.
- [ ] Capture representative circuit/dense-event screenshots or videos with dimensions, hardware and viewing-distance findings; verify real assets and readable DOM alternatives. *(Headless screenshots, dimensions, hardware and DOM alternatives done; viewing distance and real devices pending a human.)*
- [x] Measure load size, frame time and memory to choose documented quality tiers/fallbacks; record bounded presentation duration without tight hardware unit-test assertions. *(Measured on one development machine in headless Chromium; tier limits need checking on real devices.)*
- [x] Verify this slice through the parent spec-approved public API/SignalR or public domain/simulation boundary as appropriate, with focused browser coverage for user interaction and persistence/retry checks for durable transitions.

## Spec and supplied content

[Parent spec](../spec.md). Read its implementation, testing, scope, and Data and asset references before implementation. Review the named driver/track/car/construction data as relevant; record provisional-to-runtime mappings and content versions without converting card stars silently into physics.

For presentation, inspect the current supplied asset collection, including new additions; map stable identities, preserve originals, record provenance and runtime packaging, and retain live text and readable fallbacks. Do not infer simulation geometry or rules from imagery.
