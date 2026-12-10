# Shards of Verdant

[Play Shards of Verdant](https://casey-allard.github.io/Verdant-UO/) · [Open the world atlas](https://casey-allard.github.io/Verdant-UO/#atlas)

**The Open Marches** is a browser RPG inspired by the 1999 Second Age of Ultima Online. The world spans 1,024 × 1,024 tiles. Greyhaven Harbor occupies its original corner, and its roads now lead across the continent. All twelve settlements can be starting towns. Eleven have mainland approaches on foot and Starfall Quay lies across the strait.

![The Open Marches atlas with the twelve settlements, six dungeon sites, roads and sea lanes](docs/open-marches-atlas.webp)

## Play

1. Choose a settlement, starting discipline and name. You can customize three starting skills and your attributes. Your Prism ID holds five character slots in this browser. Returning characters keep their original positions.
2. Click the ground or use the arrow keys or WASD to walk. Press **M** for the world atlas, select a destination and choose **Set course**. The camera follows as you physically move across districts. You can stop, leave the road, gather or fight along the way.
3. Approach a provisioner to book a coach or ferry. The atlas lists the connections and the gold fare for each leg. For a voyage under your own control, board a skiff at a marked mooring and sail to another berth.
4. Open **Travel** for regional commissions, expedition patrons and field hunts. Buy a treasure chart and spade from a provisioner, read the clue, survey the countryside, and dig when your bearings meet. In Greyhaven a first workshop order takes you from Mara to the oak and back with eight freshly made arrows. [Play through your first commission](docs/classic-design.md#your-first-commission)
5. Leave **Join the Stitch network** checked to play together. Open **Prism ID → Copy meeting link** to send someone the same realm and starting settlement. Form a party of up to five and rally at a destination, found a guild of up to twelve, or trade items with another traveler. **Prism ID → Character backups** exports a sealed save for another device linked to your identity.

## Adventures and livelihoods

| Where | What to do |
| --- | --- |
| Greyhaven Harbor and the Hollow Crypt | Learn a trade, bank your goods, sail to Lantern Isle or break the Tideglass Sentinel’s seal with a companion. |
| Alderwick and Rootbound Barrow | Work the timber market. Find Wren, wake the twin root seals and bind the Antler King. |
| Ironholt and Cinder Vault | Trade metal and fuel. Set the furnace temperature, cast the mold and finish the master smith’s plates. |
| Saltreach and Drowned Abbey | Follow the cantor’s commission to the flooded abbey, play its changing bell sequence and recover the reliquary. |
| Sunspire and Glassdeep | Trade reagents, turn three mirrors and expose the duelist’s changing guard. |
| Frostwatch and Frostwound | Rescue a stranded surveyor. Prepare crossings and escort her between the beacons. |

Beyond the roads, 731 habitats contain 2,008 wilderness actors and resources across eleven biomes. The atlas names 28 wilderness destinations. Some are lairs with a single shared boss. Others hold flocks, quarries, camps, groves and reagent beds that travelers can find on foot. Four shared field hunts reward each eligible contributor.

In a settlement, stand beside a citizen and type **rumor**, **job** or **hunt** in the travel journal. You can address a person by name. At the counter, **vendor buy**, **bank** or **train** opens the matching service. The world runs on a shared 24-minute day with regional weather. Click its clock to toggle weather effects.

Other livelihoods include carrying freight between markets, hunting bounties, smithing, tailoring, fishing, animal taming and treasure hunting. Equipment is worn on an interactive paperdoll. Fifteen spells span eight circles, including Mark, Recall and Gate Travel.

## What is shared

Stitch authenticates travelers and carries positions, speech, party and guild actions, trades, resource claims and encounters. An elected browser coordinates the ordinary public shard while players are connected. The optional pinned **realm steward** runs the same rules and writes shared world changes to disk across player departures and operator restarts. Running a persistent realm requires an operator machine. GitHub Pages hosts the public browser client. Players can register cottages, invite guests to enter and trade at the door. The owner’s private lockbox, personal character record, inventory and bank balances are saved in the owner’s browser.

[Travel, markets and field hunts](docs/travel-commerce-hunts.md) · [World expansion plan and playable milestones](docs/world-expansion-plan.md) · [Classic design and historical references](docs/classic-design.md) · [Stitch architecture](docs/stitch.md) · [Run a persistent realm](docs/steward.md) · [Player exchange and recovery](docs/player-trade.md)

## Models and virtual hardware

- The Verdant Studio admission tooling generates and checks the project’s requirement and construct registers. [Studio input and records](studio)
- LexLean game rules compile through Prism into a sealed Holo and a WebAssembly guest. The browser executes that guest for action permissions, skill growth, quantity transfers, frontier combat consent, district addressing and regional commission payouts. [Model and verification](docs/model-and-engine.md)
- Verdant Engine supplies the terrain field and the modal frequencies for the original ambient score. The VerdantUI browser vRAM store pages 64 × 64 tile districts from origin-private storage or memory. Its WebAssembly SIMD128 guest projects 4,096 tiles per district across 256 districts. The isometric renderer draws original scenery, characters and equipment from those coordinates. [World and renderer](docs/world-rendering.md)

## Run locally

Use Node 24 or newer for the development tooling and Python 3 for the static server. Assets, fonts, rule guests and network code are served from this repository.

```sh
npm ci
npm test
npm run verify:model
npm start
```

Open `http://localhost:3000`. Run `node scripts/verify-studio.mjs` with Cargo available to reproduce the certified Studio admission and checking process. The browser network suite uses Chromium, Python Playwright and an optional loopback TURN server. [Browser test instructions](docs/stitch.md#reproduce-the-checks)

Publish from the root of `main` with GitHub Pages. This is a static ES module application. Public peer discovery uses Stitch’s ntfy signaling relay and requires working WebRTC routes. Restrictive networks can supply their own TURN service in the Prism ID connection settings.

This independent project uses original geography, artwork, audio and game content. Ultima Online is a reference for the design. Upstream engine, model, networking and font licenses are retained alongside their files.
