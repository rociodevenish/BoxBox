# S20 04: Lobby presence and constructor ownership

Canonical ticket: [#119](https://github.com/rociodevenish/BoxBox/issues/119).

## Behavior

Campaign lobby presence follows authenticated live connections, deduplicated by player across tabs/devices. Presence is not saved as campaign membership or constructor ownership. The campaign lobby shows connected players and invitations; constructor selection lives on the campaign page. Existing host, assignment and preparation controls remain reachable through Player and team settings.

Constructor cards identify account owners or guest claimants. Account selections survive authenticated device return and campaign-event transitions. Guests retain their claims through disconnects and may explicitly relinquish only while assignments are open. Release checks membership, guest identity, ownership and assignment revision, preserves the last-used guest name, and removes obsolete private subscriptions. Another entrant may then claim the constructor; stale release requests cannot remove the new claim. No automatic guest expiry or mid-race takeover was added.

Development defaults to atomic, conditional local disk saves under ignored `.tools/local-state`; configured Firestore remains supported and takes precedence. Tests explicitly request disposable memory storage or isolated local save directories. Emulator identities must also be preserved for repeat local playtesting. No running preview API was restarted as part of this implementation, and existing memory-only preview data has not been discarded or implicitly migrated.

## Verification

The agreed seams are HTTP/SignalR integration, store/application restart recovery, and focused rendered UI flows. The presence test first failed because the endpoint was missing, the guest test first failed on missing ownership labels, and the restart test first failed because the campaign disappeared. These behavior failures preceded their corresponding implementation slices.

Focused passing checks cover presence deduplication/disconnect, protected guest claims and explicit release, account constructor recovery on another device after an application restart, conditional concurrent local writes, and committed membership/join-code lookup recovery. The UI regression covers connected-player updates, owner labels, disconnect protection, release and claiming by another entrant.

Non-browser results:

- Tooling: 3 passing cases. Frontend type checking and production build pass; the existing initial-bundle and QR CommonJS warnings remain.
- Simulation: 369/369 pass, retained in `.tools/reports/s20-04/simulation.trx`.
- API: the corrected complete run passed 313/314 cases. Its remaining deliberately damaged-envelope storage test passed after a focused correction; combining results by stable test ID, including the additional migration regression, gives 315/315 passing cases with no unresolved failures. Retained records are `api-corrected.trx`, `storage-corrected.trx`, `migration-corrected.trx` and `verified-summary.json` under `.tools/reports/s20-04/`. This is not a claim that the initial full run was green.
- The full pass exposed compressed campaign/session indexing compatibility failures. The index now distinguishes formats and treats unreadable lookup metadata as empty, leaving authoritative recovery validation to its existing reader. Initialization migration explicitly uses strict envelope validation and fails without publishing empty lookup metadata for damaged legacy records. Recovery tests also unwrap supported transport envelopes before intentionally modifying fixtures.

Independent Standards and Spec reviews both identified an indirect host-reassignment bypass of guest protection; this now rejects moving a guest who still holds another constructor. The management-route refresh regression is fixed, the constructor claim type is shared, and campaign ID parsing is named and validated. Authenticated preparation, qualifying and race controller subscriptions also register presence. Both independent review follow-ups found no outstanding findings at `88c4e13`.

The portable Java 21 runtime on this Windows host required its built-in TCP selector fallback for the Firestore emulator; the isolated check and subsequent tests succeeded with a nonexistent test-only `jdk.net.unixdomain.tmpdir`. No application transport or production JVM configuration changed.

Sean approved one browser verification attempt at 88c4e13. Development passed 2 cases, development-delay passed 1 with 1 declared skip, and development-guidance passed 1. The package stage exposed a stale next-event route and a synthetic fixture missing the new lobby lookup; the run was stopped after those confirmed failures. The route now opens management controls instead of the presence-only lobby, and the fixture supplies the public lobby contract. Type checking passes after these fixes. A fresh browser approval is pending for the corrected package stage and remaining suites; acceptance is not complete.

Inspected current local captures: s14-05-phone-flow-360.png (360 × 11277, complete campaign flow) and s15-02-preparation-public-1920.png (1920 × 1080, public preparation display). Headings and controls wrap within the phone width; no horizontal clipping or overlap was visible. The phone flow remains long. The public display shows circuit/readiness information without private team choices. This does not establish the new lobby's final rendered acceptance, which remains in the pending UI regression.
