# 01: Pit Wall shell: circuit header, modes and one live connection

> GitHub issue: [#121](https://github.com/rociodevenish/BoxBox/issues/121) — canonical ticket. This file is a local snapshot; track status and discussion on GitHub.

Status: ready-for-agent

Spec: [S21 Pit Wall](../spec.md)

## What to build

The campaign hub route becomes the Pit Wall: one screen for the whole Campaign. It shows the circuit header on every weekend view (round and country, circuit name, one "now" line, circuit traits, mode badge, weekend tracker Prep, Q1, Q2, Q3, Tyres, Grid, Race, Result). The page derives its mode (Paddock, Live, Result) from server state, not from navigation, starting from the existing hub stage logic. Below the header is a stage with a main column and a side column. Current hub content moves into the stage for now; later tickets replace it.

The page holds one live hub connection and subscribes to the lobby, preparation, qualifying, public and team streams that the current stage needs. It keeps the existing revision ordering and command ids. This is the prefactor that later tickets build on.

See the spec and sketch (Version 13) for layout and copy.

## Acceptance criteria

- [ ] The campaign hub route renders the Pit Wall with the circuit header, using the app's real circuit assets.
- [ ] The header names the round and circuit once and shows a "now" line and circuit traits for the current step.
- [ ] The mode badge shows Paddock, Live or Result from server state and is a labelled status for screen readers.
- [ ] The tracker marks done, current and future steps; the current step carries its detail (for example Race 5/9). On phone width it shows only the current step.
- [ ] The page opens one hub connection for its lifetime and changes subscriptions when the stage changes.
- [ ] Layout works at phone width with no horizontal scroll and 44 px touch targets.
- [ ] Playwright covers header and mode at preparation, qualifying, race and result steps.

## Blocked by

None (can start immediately)
