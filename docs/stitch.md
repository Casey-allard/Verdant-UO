# Playing together in Greyhaven

Choose **Join shared shard** to find other travellers. Each browser exchanges its character’s name, position, public Prism identity and visible condition with authenticated peers. Ordinary speech reaches travellers within twelve tiles. Private party speech reaches the accepted adventurers in your party across the map. Party members can see one another’s movement across districts. A bandage is spent by the sender even if the recipient moves or disconnects before receiving it.

## Traveling with a party

Open **Party**, choose a connected traveler and ask them to join. They must accept from their own character. The leader can fill four companion seats for a total of five adventurers. The roster lists each member, profession and reported position. **Send privately** reaches the enrolled party across districts. **Rally here** marks the sender's tile. An atlas rendezvous points every member at a named town or dungeon.

Select a traveler in **Party member** to walk to their last known position or apply a bandage. To heal, stand adjacent to a living, wounded party member with a clean bandage. Paid transit must finish before aid can be given or received. Admission tokens and per-recipient sequence numbers bind healing to the chosen character. Another member cannot redeem the same treatment.

The leader distributes membership revisions over verified PRISM data channels and relays party speech and rally notices. When the leader departs, the earliest remaining member takes leadership if at least two adventurers remain. A disconnected member needs a new invitation. Parties last for the connected expedition. Guilds provide the longer-lived roster. [Three-profile browser test](../tests/party_group_browser.py)


## Prism ID and characters

Creating a character creates a Stitch Prism ID if this browser has no active identity. The first device signs the genesis record. The ID is the SHA-256 kappa of its canonical genesis body. IndexedDB retains the device’s nonextractable keys. Character records, inventories and vaults are scoped to the chosen ID in this browser.

On a device that already holds your ID, open its Prism account panel and generate a five-minute device link. Open **Prism ID → Manage or link a Prism ID** in Verdant, paste the link and enter the displayed six-digit code on the offering device. Both Verdant pages implement the upstream offer, HMAC request, device binding and wrapped response over the Stitch relay rendezvous topic. The same page can offer the current ID to another device and switch between IDs already held by this browser. Link secrets travel only in the manually copied link. Linking carries the identity between devices. Character saves stay on their original browser. [Stitch identity protocol](https://github.com/afflom/stitch/blob/1607d53dfc5a34324f8102123d166d727cc66634/docs/prism-id.md)

## How the network works

| Component | Runtime behavior |
| --- | --- |
| Discovery | Stitch’s native `WebRtcTransportNode` opens its `syntra-sig-verdant-uo-greyhaven-v2` topic on ntfy.sh and same-origin BroadcastChannel discovery. Announcements, routing identities, SDP and ICE use upstream signed signaling and relay framing. |
| Transport | Authenticated routes negotiate a reliable ordered WebRTC data channel with protocol `stitch.channel/1`. Positions, speech and gameplay use that data channel. Greyhaven never enables Stitch’s public warm object relay for these packets. |
| Peer identity | Each participant supplies a fresh upstream Prism action signed by an authorized device. The signed payload binds the peer’s random one-time challenge, both ephemeral transport identities, session start, operator role and realm pin. The receiver checks the log, current action audience, time window and the signed payload before admitting gameplay. |
| Shared world | On the public shard the earliest reported live session stewards resources in the connected peer set, with the Prism digest breaking ties. On an operator’s pinned realm the named steward holds authority and writes each accepted change before publishing it. [Hosting a realm](steward.md) Guests send node intents. The steward evaluates range, current depletion and occupancy, then broadcasts a snapshot. Rewards are committed on the claiming character only after a matching receipt. The same ordered channel carries cooperative encounter strikes, short-lived travel gates, frontier combat and character-bound barter packets. Both traders reserve and approve their offers before settlement. [Trade protocol](player-trade.md) |
| Regional interest | The renderer receives players in the current district and its eight neighboring 64×64 districts. Nearby players, party companions and the steward receive regular movement updates. Other authenticated players receive district changes and a five-second social roster refresh. Public speech uses a twelve-tile radius. |
| Limits | The application admits up to 16 remote sessions, bounds inbound messages and log sizes, and reserves bandwidth and compute through upstream admission. On the public shard, shared cooldowns last for the life of the connected peer group. Partitions can run separate worlds. Pinned realms retain active cooldowns, dungeon outcomes and a lasting district chronicle on the operator’s disk. Both modes trust the steward and reported avatar positions. Personal creatures and character saves run locally. |
| Identity evidence | Verification uses the signed log presented by the peer. The game cannot learn a revocation withheld from that log. An origin’s storage can be cleared, and operating a peer does not establish the player’s real-world identity. |

The implementation imports unchanged source files at `afflom/stitch@1607d53dfc5a34324f8102123d166d727cc66634`. File-level SHA-256 values and the upstream MIT declaration are in `vendor/stitch/upstream.json`. The cs1.618 precedent combines signed Stitch directory listings with PeerJS signaling. Greyhaven uses Stitch directly for both signaling and WebRTC channel management. [Stitch transport](https://github.com/afflom/stitch/blob/1607d53dfc5a34324f8102123d166d727cc66634/src/layer5-transport/index.js) · [cs1.618 multiplayer design](https://github.com/R4-Laboratories/uor-cs1.618/blob/main/docs/BROWSER-MULTIPLAYER.md)

## Connectivity

GitHub Pages serves the static game. Public peer discovery requires a reachable ntfy.sh service and WebRTC between the two clients. Upstream public Google and Cloudflare STUN servers help discover routes. Networks that block direct ICE candidates may need TURN. Under **Manage or link a Prism ID → Connection settings**, each participant can enter an operator-provided TURN URL and credentials. They are kept in this tab’s session storage until cleared. Rejoin the shared shard after changing the setting. When public discovery is unavailable, the journal reports the failure and local play remains available.

### Choose another discovery server

When public discovery is unavailable, an operator can provide an ntfy-compatible HTTPS endpoint. In **Manage or link a Prism ID → Connection settings**, enter its base URL under **Shard discovery server** and save. Everyone in the group uses the same setting, including a dedicated steward when one is present. Rejoin the shared shard. Save an empty box to restore the default. The choice lives in this browser tab. Game data and party speech continue on native WebRTC data channels. Linking another Prism device uses the upstream public device-link service.

The repository includes a lightweight rendezvous server for operators who want to run the whole discovery path. It accepts bounded, transient Stitch signaling frames, retains no message history, and needs no hosted account. On the operator’s machine install Python 3.10+ and aiohttp, then start it behind an existing HTTPS reverse proxy.

```sh
python3 -m venv ~/.local/share/verdant-relay-venv
~/.local/share/verdant-relay-venv/bin/pip install 'aiohttp>=3.12,<4'
~/.local/share/verdant-relay-venv/bin/python ops/rendezvous.py \
  --origin https://casey-allard.github.io --origin http://127.0.0.1:5176
```

The server binds to `127.0.0.1:2586` by default. Route both HTTP POST and WebSocket upgrades to it. An operator with a browser-trusted certificate can instead pass `--bind 0.0.0.0 --port 8443 --cert /path/to/fullchain.pem --key /path/to/key.pem` to serve TLS directly. Set each player’s discovery base, e.g. `https://rendezvous.example.org`, and pass the same URL as `--discovery-url` when running a dedicated realm. Supply the exact site origin (scheme, host and port) permitted to open the relay; include the loopback origin of the steward when running one. Remote players need a reachable address with HTTPS/WSS. A loopback URL serves browsers on the operator’s own computer. An operator on a private LAN can use a reachable HTTPS name and a certificate trusted by member devices. TURN remains a separate setting for connecting difficult networks. [Persistent realm setup](steward.md)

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

The same suite launches a characterless operator and two independent, signed player profiles. Both players walk past the original Greyhaven boundary, set a distant party rendezvous, contend for a continental resource and cooperate at the Drowned Abbey. The operator goes offline, one archive replica is corrupted, and both live players reconnect to the same recovered world and progress it further.

`tests/discovery_browser.py` runs the actual operator-provided HTTP/WebSocket rendezvous server and two independent browser processes without intercepting browser requests. They authenticate, accept a party invitation and preserve their WebRTC channels across a signaling-server restart. A third player then discovers the two existing party members. Install aiohttp for this check and use the same optional TURN module setting as above.

The manually dispatched **Probe public Stitch discovery** GitHub Actions workflow runs two browsers through the default ntfy.sh endpoint on a new random topic. Its pass/fail result applies to that runner, endpoint and time. It never enters the public game topic. From a permitted network, run the same probe with `python tests/discovery_browser.py --public`.

On December 10, 2026, the public probe passed on a GitHub-hosted runner. Two independent Chromium processes discovered each other through a unique live ntfy.sh topic, authenticated different Prism IDs and accepted a party invitation. ICE used a private TCP TURN service on the runner. The published Pages game also passed its browser checks. In the development cloud, the outbound proxy returned HTTP 403 for CONNECT to ntfy.sh, and both browsers reported unavailable public discovery. These checks establish reachability from the GitHub runner; they do not measure connectivity or latency between two residential networks. [Public Stitch probe](https://github.com/Casey-allard/Verdant-UO/actions/runs/48538015945/job/149122431362) · [Published Pages checks](https://github.com/Casey-allard/Verdant-UO/actions/runs/48538069388)
