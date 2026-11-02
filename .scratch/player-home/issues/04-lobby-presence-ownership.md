# 04: Separate live lobby presence from persistent constructor ownership

Canonical issue: https://github.com/rociodevenish/BoxBox/issues/119

Read-only snapshot; scope/status updates belong on GitHub.

Snapshot status: ready-for-agent.

## What to build

Make campaign lobby presence distinct from constructor ownership. The lobby shows currently connected players. Constructor selection shows who owns or is currently using each team, including durable account ownership and releasable guest claims. Deliver the behavior end to end, including persistence, authoritative commands, live updates, UI and focused regression coverage.

This is one combined ticket approved during application playtesting. It extends the player-home and campaign-entry work; prior S20 tickets remain historical and are not reopened or modified.

## Acceptance criteria

- [ ] The lobby player list shows currently connected campaign participants rather than all historical members. Reconnects and multiple tabs/devices do not duplicate players or falsely remove someone who still has a live connection.
- [ ] Constructor selection shows the current owner/claimant beside each constructor and updates for other entrants when ownership changes. Connection presence and constructor ownership remain separate concepts.
- [ ] A permanent-account player's constructor choice belongs to that account and campaign, survives refresh, sign-out/sign-in, another device, campaign-event transitions and server restarts, and cannot be taken by a new entrant merely because the owner is offline.
- [ ] Local playtesting uses durable campaign storage so restarting the application preserves campaigns and constructor assignments. Existing saves remain readable; presence itself is not restored as if old connections were still online.
- [ ] An active guest claim cannot be taken over by another entrant. The guest currently claiming a constructor can explicitly relinquish it.
- [ ] Once relinquished, a guest-used constructor is available to a new lobby entrant and retains a clearly historical label such as "Last used by Alex". The old name does not represent continuing ownership or permission to control the constructor.
- [ ] Only one claimant can hold a constructor at a time. Concurrent claims/relinquishment and stale clients are resolved authoritatively; successful reassignment revokes obsolete controller authority and live subscriptions.
- [ ] Ownership changes respect existing game lifecycle restrictions and committed decisions. This ticket does not silently authorize taking over a guest who still holds an active claim or rewriting already accepted race choices.
- [ ] Focused API/live-connection and UI checks cover presence, account ownership recovery, guest relinquishment and subsequent claiming, race conditions, stale permissions, and persistence through an application restart. Browser execution requires Sean's approval for each attempt under the repository instructions.

## Clarifications and implementation decisions

Sean clarified that another entrant cannot take over a guest who is currently claiming a team, but that guest can relinquish it. This supersedes the initially proposed unrestricted guest takeover.

Do not equate a transient transport disconnect with explicit relinquishment. Before implementing any automatic expiry of a guest claim or expanding changes during an active race, confirm the precise rule with Sean; no such policy was agreed in this conversation. Presence and persistent account ownership work can proceed independently of that decision.

## Blocked by

None (can start immediately).
