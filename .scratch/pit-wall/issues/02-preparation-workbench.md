# 02: Prepare for the weekend inside the Pit Wall

> GitHub issue: [#122](https://github.com/rociodevenish/BoxBox/issues/122) — canonical ticket. This file is a local snapshot; track status and discussion on GitHub.

Status: ready-for-agent

Spec: [S21 Pit Wall](../spec.md)

## What to build

In Paddock mode, preparation opens inline on the Pit Wall as a workbench checklist: Race Package, Weekend Setup, Practice, Final-Ready. Weekend Setup saves as the player edits. Practice Assessment feedback appears in the Practice step with a suggested setup change. When the player is Final-Ready the workbench collapses to a summary with Reopen. The side column shows the constructors' standings while the player waits. The preparation route redirects to the Pit Wall.

## Acceptance criteria

- [ ] A player completes Race Package, Weekend Setup, Practice and Final-Ready without leaving the Pit Wall.
- [ ] Weekend Setup changes persist without an explicit save; a refresh keeps them.
- [ ] Practice feedback and a suggested setup change show in the Practice step that produced them.
- [ ] Final-Ready collapses the workbench to a summary with Reopen; Reopen restores the checklist.
- [ ] Constructors' standings show in the side column during preparation.
- [ ] The old preparation route and its links redirect to the Pit Wall.
- [ ] Selected options use the green outline; actions use red buttons.
- [ ] Playwright covers the checklist end to end and the redirect.

## Blocked by

- #121
