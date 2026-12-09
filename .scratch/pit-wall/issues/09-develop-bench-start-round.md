# 09: Develop bench and Start Round N gate

> GitHub issue: [#129](https://github.com/rociodevenish/BoxBox/issues/129) — canonical ticket. This file is a local snapshot; track status and discussion on GitHub.

Status: ready-for-agent

Spec: [S21 Pit Wall](../spec.md)

## What to build

After Close round the Pit Wall enters Develop in Paddock mode. The header leaves the circuit and shows "Between rounds" with the season calendar (rounds done, Develop, rounds to come; country names on hover). The board shows a preview of the next round's circuit.

One Develop bench holds credits, Development Opportunities, Development Projects, personnel and construction. The player can fund, hire or skip each opportunity with cost and effect shown. Done for this round maps to the existing development commit. The paddock board shows who is still developing.

Host gate Start Round N is inactive until every human team is done, says how many it waits on, and has the "Start now · AI finishes …" bailout.

## Acceptance criteria

- [ ] Develop shows the between-rounds header with the season calendar and a next-circuit preview.
- [ ] All between-round work is on one bench; each opportunity shows cost and effect.
- [ ] Done for this round commits development and updates the paddock board.
- [ ] Start Round N is inactive until all human teams are done and states how many it waits on.
- [ ] The AI bailout completes remaining teams' development and starts the next round.
- [ ] API tests cover gate enablement and bailout; Playwright covers Develop → Start Round N.

## Blocked by

- #128
