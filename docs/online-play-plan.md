# Online play: implementation boundary

The current APK is deliberately offline. Its `localStorage` campaign state is
not an identity or a trustworthy multiplayer account.

## Proposed build order

1. **Optional account + cloud save** — Keep guest/offline play. Add explicit
   sign-in and account recovery, a server-owned campaign record and conflict
   resolution when an offline run reconnects. Do not silently upload names or
   progress.
2. **Two-player co-op** — Invite code, lobby and ready screen; both devices
   connect to an authoritative match service. The server chooses the map and
   wave roster, validates actions, owns health and rewards, and can recover
   from a disconnect. An invited guest can join without requiring PvP ranking.
3. **PvP arena** — Separate mode, matchmaking bracket, fixed balance rules,
   server-authoritative damage/cooldowns and reconnect/forfeit rules. Campaign
   coins do not buy combat advantage in PvP.
4. **Rewards** — Add a server-side ledger for online achievements (first
   clear, no-hit boss, co-op revive), earn-only cosmetics, and claim-once
   receipts. Offline campaign coins remain local until migration is designed.

Do not add fake "online" buttons to the offline APK. Cross-device play
requires a network connection, deployment, operational budget, abuse controls
and a choice of identity/backend provider. Define the data ownership and
privacy policy before accepting sign-ups.
