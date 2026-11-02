# S20 04: Lobby presence and constructor ownership

Canonical ticket: [#119](https://github.com/rociodevenish/BoxBox/issues/119).

## Behavior

Campaign lobby presence follows authenticated live connections, deduplicated by player across tabs/devices. Presence is not saved as campaign membership or constructor ownership. The campaign lobby shows connected players and invitations; constructor selection lives on the campaign page. Existing host, assignment and preparation controls remain reachable through Player and team settings.

Constructor cards identify account owners or guest claimants. Account selections survive authenticated device return and campaign-event transitions. Guests retain their claims through disconnects and may explicitly relinquish only while assignments are open. Release checks membership, guest identity, ownership and assignment revision, preserves the last-used guest name, and removes obsolete private subscriptions. Another entrant may then claim the constructor; stale release requests cannot remove the new claim. No automatic guest expiry or mid-race takeover was added.

Development defaults to atomic, conditional local disk saves under ignored `.tools/local-state`; configured Firestore remains supported and takes precedence. Tests explicitly request disposable memory storage or isolated local save directories. Emulator identities must also be preserved for repeat local playtesting. No running preview API was restarted as part of this implementation, and existing memory-only preview data has not been discarded or implicitly migrated.

## Verification

The agreed seams are HTTP/SignalR integration, store/application restart recovery, and focused rendered UI flows. The presence test first failed because the endpoint was missing, the guest test first failed on missing ownership labels, and the restart test first failed because the campaign disappeared. These behavior failures preceded their corresponding implementation slices.

Focused passing checks cover presence deduplication/disconnect, protected guest claims and explicit release, account constructor recovery on another device after an application restart, conditional concurrent local writes, and committed membership/join-code lookup recovery. The UI regression covers connected-player updates, owner labels, disconnect protection, release and claiming by another entrant.

Full non-browser verification is in progress. Browser execution awaits Sean's explicit approval, and independent Standards/Spec review is pending. These pending items are not represented as passing acceptance.
