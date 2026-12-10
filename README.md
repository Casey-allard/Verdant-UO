# Shards of Verdant

[Play Shards of Verdant on GitHub Pages](https://casey-allard.github.io/Verdant-UO/)

Shards of Verdant is a playable browser RPG inspired by the 1999 Second Age of Ultima Online. Greyhaven is an original coastal region with a market town, forest, quarry, crypt and offshore island. You can earn a living as a smith, fish for a cottage deed, travel with a tamed animal, cast spells, or hunt alongside another traveler. The paperdoll shows your worn equipment and supports drag-and-drop, keyboard and touch controls. Fifteen spells span eight circles, including Mark, Recall, and Gate Travel.

![A mage in Greyhaven Harbor with her spellbook open](docs/greyhaven-gameplay.webp)

## Play

1. Choose a starting discipline or customize three skills and your attributes. Enter a name and enter the realm. Your browser creates a Prism ID and can keep five characters under that identity.
2. Click the ground or use the arrows or WASD to move. Right-click also walks to a tile. Click a person or landmark to approach. The **Nearby** panel and **World atlas** provide keyboard-accessible alternatives.
3. For a first trade, visit an oak with your starting hatchet, open **Craft** to fletch arrows, then visit Mara the Provisioner to sell them. Buy a pickaxe, mine the eastern vein, and take the ore to Ironbell Forge to smelt it.
4. Choose **Join the Stitch network** to see and speak with other players. Invite a traveler to a party, trade items for gold, bandage a companion, or alternate strikes against the Tideglass Sentinel. Join **Frontier** for voluntary player combat. The town guard intervenes inside Greyhaven Harbor.
5. Open **Prism ID** to link a device or download a sealed character backup. Restore it under the same linked identity on another browser. The character hall saves progress when you leave.

## What is shared

Stitch authenticates peers and carries movement, chat, party actions, player trades, resource claims and the shared dungeon encounter. An elected browser arbitrates actions within its connected group. Character inventory, personal monsters, corpses and cottages persist in browser storage. GitHub Pages serves the client. It does not run a permanent shard server. The historical fidelity matrix tracks differences including geography, the spell catalog, open-world rules and guilds. [Classic design and development roadmap](docs/classic-design.md) · [Stitch architecture and tests](docs/stitch.md) · [Player exchange and recovery](docs/player-trade.md)

## Models and virtual hardware

- The Verdant Studio admission tooling generates and checks the project’s requirement and construct registers. [Studio input and records](studio)
- LexLean game rules compile through Prism into a sealed Holo and a WebAssembly guest. The browser executes that guest for action permissions, skill growth, quantity transfers and frontier combat consent. [Model and verification](docs/model-and-engine.md)
- Verdant Engine supplies the terrain field and the modal frequencies for the original ambient score. The VerdantUI browser vRAM store reads a verified 96 KiB geometry block from origin-private storage or memory. Its WebAssembly SIMD128 guest projects all 4,096 tiles. The isometric renderer draws original scenery, characters and equipment from those coordinates. [World and renderer](docs/world-rendering.md)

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
