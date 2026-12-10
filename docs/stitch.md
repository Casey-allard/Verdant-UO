# Playing together in Greyhaven

Choose **Join shared shard** to find other travellers. Each browser exchanges its character’s name, position, public Prism identity and visible condition with authenticated peers. Ordinary speech reaches travellers within twelve tiles. Private party speech reaches your companion across the map. Open **Party** to invite one traveller, speak privately, mark a rally tile, walk to your partner’s marker, or use a bandage on an adjacent living companion. Both travellers confirm membership before party actions are accepted. A used bandage is spent on the sender even if the recipient subsequently moves away or disconnects.

## Prism ID and characters

Creating a character creates a Stitch Prism ID if this browser has no active identity. The first device signs the genesis record. The ID is the SHA-256 kappa of its canonical genesis body. IndexedDB retains the device’s nonextractable keys. Character records, inventories and vaults are scoped to the chosen ID in this browser.

On a device that already holds your ID, open its Prism account panel and generate a five-minute device link. Open **Prism ID → Manage or link a Prism ID** in Verdant, paste the link and enter the displayed six-digit code on the offering device. Both Verdant pages implement the upstream offer, HMAC request, device binding and wrapped response over the Stitch relay rendezvous topic. The same page can offer the current ID to another device and switch between IDs already held by this browser. Link secrets travel only in the manually copied link. Linking carries the identity between devices. Character saves stay on their original browser. [Stitch identity protocol](https://github.com/afflom/stitch/blob/1607d53dfc5a34324f8102123d166d727cc66634/docs/prism-id.md)

## How the network works

| Component | Runtime behavior |
| --- | --- |
| Discovery | Stitch’s native `WebRtcTransportNode` opens its `syntra-sig-verdant-uo-greyhaven-v1` topic on ntfy.sh and same-origin BroadcastChannel discovery. Announcements, routing identities, SDP and ICE use upstream signed signaling and relay framing. |
| Transport | Authenticated routes negotiate a reliable ordered WebRTC data channel with protocol `stitch.channel/1`. Positions, speech and gameplay use that data channel. Greyhaven never enables Stitch’s public warm object relay for these packets. |
| Peer identity | Each participant supplies a fresh upstream Prism action signed by an authorized device. The signed payload binds the peer’s random one-time challenge, both ephemeral transport identities and session start. The receiver checks the log, current action audience, time window and the signed payload before admitting gameplay. |
| Shared world | The earliest reported live session stewards resources in the connected peer set, with the Prism digest breaking ties. Guests send node intents. The steward evaluates range, current depletion and occupancy, then broadcasts a snapshot. Rewards are committed on the claiming character only after a matching receipt. The same ordered channel carries cooperative encounter strikes, short-lived travel gates, frontier combat and character-bound barter packets. Both traders reserve and approve their offers before settlement. [Trade protocol](player-trade.md) |
| Limits | The application admits up to 16 remote sessions, bounds inbound messages and log sizes, and reserves bandwidth and compute through upstream admission. Shared cooldowns are temporary. The steward’s browser and reported clock are trusted. Partitions can run separate worlds. Personal creatures and character saves run locally. |
| Identity evidence | Verification uses the signed log presented by the peer. The game cannot learn a revocation withheld from that log. An origin’s storage can be cleared, and operating a peer does not establish the player’s real-world identity. |

The implementation imports unchanged source files at `afflom/stitch@1607d53dfc5a34324f8102123d166d727cc66634`. File-level SHA-256 values and the upstream MIT declaration are in `vendor/stitch/upstream.json`. The cs1.618 precedent combines signed Stitch directory listings with PeerJS signaling. Greyhaven uses Stitch directly for both signaling and WebRTC channel management. [Stitch transport](https://github.com/afflom/stitch/blob/1607d53dfc5a34324f8102123d166d727cc66634/src/layer5-transport/index.js) · [cs1.618 multiplayer design](https://github.com/R4-Laboratories/uor-cs1.618/blob/main/docs/BROWSER-MULTIPLAYER.md)

## Connectivity

GitHub Pages serves the static game. Public peer discovery requires a reachable ntfy.sh service and WebRTC between the two clients. Upstream public Google and Cloudflare STUN servers help discover routes. Networks that block direct ICE candidates may need TURN. Under **Manage or link a Prism ID → Connection settings**, each participant can enter an operator-provided TURN URL and credentials. They are kept in this tab’s session storage until cleared. Rejoin the shared shard after changing the setting. When public discovery is unavailable, the journal reports the failure and local play remains available.

## Reproduce the checks

`node --test tests/stitch.test.mjs` checks vendored digests, a party’s consent boundary, recipient routing and replay handling. With Chromium and Python Playwright installed, run:

```sh
python tests/stitch_browser.py
```

The browser test starts a static server on loopback and opens two isolated Chromium storage profiles. Their real Stitch modules exchange signed frames, negotiate WebRTC, verify identities, send movement and chat, resolve a resource claim, form a party, rally, deliver aid, replicate an expiring portal and hand over stewardship. Two players take seven alternating strikes against the same Sentinel, observe its health on both clients and receive the encounter reward in their respective banks. A separate two-player scenario exercises the ordinary character forms and HUD controls for early input while scripts load, invitations, party speech, walking to a rally, a negotiated gold-for-bandage trade, frontier enrollment, harbor guard intervention and opting out. It checks each trader’s persisted balances after both receipts appear. It also exercises Prism persistence, wrong-code refusal, successful device linking and returning to a previous ID. Only the external ntfy HTTP and WebSocket boundaries are represented by a test fixture. The test neither joins the live public topic nor measures wide-area latency.

For a test browser that requires TCP TURN, the same check can start a private loopback relay using an installed `turn-server` module. Its credential is randomly generated for the run.

```sh
npm install --prefix /tmp/verdant-turn --ignore-scripts turn-server@0.10.0
STITCH_TEST_TURN_MODULE=/tmp/verdant-turn/node_modules/turn-server/index.js python tests/stitch_browser.py
```
