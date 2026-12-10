# Host a persistent realm

A realm operator runs the same Verdant simulation and native Stitch transport as the Pages game. A dedicated Chromium profile holds the operator’s Prism identity. Travellers follow the operator’s invitation, create or select a character and choose **Join shared shard**. The signed handshake pins every connection to that realm. The operator has no character, inventory or place in the player roster.

The ordinary Pages address still opens the public, peer-hosted shard. Operators can use the same public Pages build for their own realms. GitHub Pages serves the client; keeping a dedicated realm online requires an operator’s running machine.

## Start the operator

On a Linux machine with Python 3.10 or newer, open a terminal in the game checkout. A stable local TCP port and private data directory identify the Chromium origin and its saved device. Set up a virtual environment once.

```sh
python3 -m venv ~/.local/share/verdant-steward-venv
~/.local/share/verdant-steward-venv/bin/pip install playwright==1.56.0
~/.local/share/verdant-steward-venv/bin/python -m playwright install chromium
```

Use Playwright’s `install --with-deps chromium` command on a machine that also needs browser system libraries. Then run the operator.

```sh
~/.local/share/verdant-steward-venv/bin/python ops/steward.py \
  --data-dir ~/.local/share/greyhaven-realm --port 5176
```

The process prints the Pages invitation containing its public `?steward=sha256:…` digest. Share this world address with the people who should play together. They can also paste the address or its full public ID into **Realm chronicle → Realm invitation or steward ID**. The address names the world. Anyone who obtains it can join with a Prism identity. Leave the process running. Stop it with Ctrl-C. Restart with the same port, data directory and checkout. A host can supervise this command with its normal process manager.

The port binds only to loopback. Travellers connect through Stitch, so opening the local web server to the Internet is unnecessary. Peers and the host need access to ntfy.sh and a viable WebRTC ICE route. Pass `--discovery-url` to use the same operator-selected ntfy-compatible signaling endpoint the players chose. [Host a discovery server](stitch.md#choose-another-discovery-server)

For restricted networks, pass `--ice-file /private/path/ice.json` containing an array of standard RTCIceServer records from the operator’s TURN/STUN provider. Each traveller can configure TURN in the game’s Prism connection settings. Credentials stay off the invitation and should stay outside the served checkout. Public rendezvous, STUN and TURN availability depend on their respective providers.

Use `--initialize --local-only` to create or verify the local identity and archive, print the invitation and exit without public signaling. Use `--pages-url` to invite players to a different HTTPS deployment of the matching game version. The process can use a system Chromium installation or the browser installed by Playwright. Pass `--chromium` to select a specific executable.

## World state and the chronicle

The operator validates movement range and state for resource claims, registered cottage plots and guest permissions, the Tideglass Sentinel, continental quarry hunts and five dungeon expeditions using the game’s normal authoritative rules. It serializes accepted intents and commits the result to disk before publishing a world snapshot. Its clock advances replenishment and encounter timers even with no players connected. The realm chronicle tracks accepted actions, successful harvests, dungeon victories, totals by district and the last 24 victories. The public party roster excludes the operator.

Open **Realm chronicle** while connected to inspect the recorded district totals and recent victories. If the pinned steward disconnects, connected travellers retain their most recent snapshot. No traveller is elected in its place. Authenticated party activity can continue between connected companions, and the durable simulation resumes when the same steward returns. **Enter the public shard** leaves the invitation. Local play, ordinary character saves, reserved player trades, guild membership and opt-in frontier PvP retain their respective storage and authority models. Players report their own character positions. This is a small cooperative realm with a limit of sixteen remote sessions per node.

## Recover or move the operator

The private directory contains the Chromium profile and two independently replaced copies of the same world archive. Each archive contains its revision, steward identity, SHA-256 checksum, world state and chronicle. Every write flushes the temporary file and its directory before acknowledgement. After interruption the process selects the newest valid copy. It refuses conflicting histories at the same revision, a different operator identity or two damaged copies. The next committed change repairs a missing or damaged twin. An unrecoverable write error stops the service so that the operator can inspect the disk and restart.

Stop the process and back up the entire private directory, including its Chromium profile. Keep the same local origin port when restoring. Back up any OS profile/keyring material required by the Chromium build you operate, and verify the backup on that system using `--initialize --local-only`. Archived world records alone do not contain the signing device. The two local copies cover interrupted or damaged files on one machine. Recovery from loss of that machine requires an independent backup.
