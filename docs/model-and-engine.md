# How Greyhaven runs its models

A character trying to gather wood supplies three observations to the shard rule guest. The actor must be alive, close enough and able to use the resource. The game asks the same guest whether a successful use may raise a skill. A separate transfer rule checks quantities for reagents, recipes, merchants and the bank. The frontier steward asks the guest whether an attack is permitted, declined or intercepted by the harbor guards. The target's browser independently asks again before losing health. The continental map and Stitch visibility check sector addresses through the same guest. Regional commissions ask it to authorize turn-in before paying or consuming a delivery.

## Model and runtime boundaries

| Part | Executed behavior | Evidence |
| --- | --- | --- |
| Verdant Studio | Its certified admission command produces the project's requirement, construct and register-lock files. Its certified checker validates the resulting workspace. | [Admission input](../studio/design.jsonl), [generated registers](../studio/model), [reproducer](../scripts/verify-studio.mjs) |
| Studio catalog | The game imports Studio's original LexLean skill-atom type. Its action constructor selects the targeted-action rule and its simulation constructor selects the skill-gain rule. | [Pinned catalog source](../prism/app/src/Catalog/SkillAtom.lex.tex), [authority and checksum](../prism/model/authorities.toml) |
| Prism and LexLean | The claim register binds each rule to a scenario and a Lean theorem. Prism builds a sealed Holo containing the source, proof record, model, evaluator guest and vectors. The static game loads the exact Wasm object extracted from that Holo. | [Model source](../prism/app/src/App.lex.tex), [conformance](../prism/CONFORMANCE.md), [scenarios](../prism/features/suites/shard.feature), [archive](../vendor/prism/shards-rules.holo) |
| Verdant Engine 2.22.4 | The terrain renderer samples the upstream engine's continuous, seed-dependent terrain elevation and uses the result for ground variation. The project's map determines collision and navigable tiles. Verdant's Euler–Bernoulli modal-bar ratios tune the partials of the harbor chime. | [Engine adapter](../src/engine.js), [upstream and digest](../prism/upstreams.json) |

The use roll, game clock, inventory mutation, enemy behavior, renderer, networking and browser storage are implemented outside the Lean kernel. The formal results cover its registered decision functions. [Registered guarantees](../prism/CONFORMANCE.md)

## Release requirements

Verdant Studio admits 28 requirements and 67 constructs for this release. Twenty-three refinements bind a feature to its executable entry points and acceptance evidence. The local Studio reproducer resolves these references after it regenerates the registers. [Admission input](../studio/design.jsonl) · [Generated requirements](../studio/model/requirements.json)

| Studio construct | Game behavior | Acceptance evidence |
| --- | --- | --- |
| `SkiffNavigation` | Board at the fishing pier, steer through navigable water, land on Lantern Isle and bring its cargo home. | [Navigation and persistence](../tests/world.test.js) |
| `SentinelTurnResolution` | The steward resolves turns against the 90-HP Tideglass Sentinel. Alternating travelers earn resonance damage, and each participant has a durable reward receipt. | [Encounter rules](../src/encounter.js) · [Two-browser fight](../tests/encounter_browser.py) |
| `FrontierConsentAndGuards` | The steward and target apply the same compiled consent and jurisdiction rule. Token, distance, health, freshness and cooldown checks surround this decision. | [Formal rules](../prism/CONFORMANCE.md) · [Frontier tests](../tests/frontier.test.js) |
| `PeerExchangeEscrow` | Two travelers reserve goods or gold, review offers, and accept the same revision. A durable commit or abort can be replayed after disconnects. | [Trade state machine](../src/trade.js) · [Inventory and recovery tests](../tests/trade.test.js) |
| `EquipmentPaperdoll` | The visual equipment slots and loose backpack refer to one inventory. Removing a worn sword returns one copy to the bag, and equipping it updates the figure. | [Paperdoll](../src/paperdoll.js) · [Pages browser test](../tests/pages_smoke.py) |
| `MarkedRuneTravel` and `TimedMageryEffects` | Fifteen implemented spells span eight circles. The spell model includes marked destinations, two-way gates, poison pulses, temporary wards and delayed explosion damage. | [Spell and travel tests](../tests/magery.test.js) · [Archive round trip](../tests/backup.test.mjs) |
| `PrivateCharacterRestore` | Linked member devices can exchange an encrypted character file and explicitly confirm replacement. | [Backup tests](../tests/backup.test.mjs) |
| `WorldGeometryBacking` | Each district’s 4,096 tiles use VerdantUI tensor projection and Verdant Engine terrain. VerdantUI's backing store supplies the district geometry slabs, checking cached bytes before reuse. | [Geometry cache tests](../tests/world-geometry.test.js) · [World tests](../tests/world.test.js) |

## Open Marches expansion

| Construct | Observable game rule | Acceptance evidence |
| --- | --- | --- |
| Continental sector address and page caches | At tile 63 the address is sector 0. Tile 64 is in sector 1, and tile 1023 is in sector 15. On each axis, a candidate sector has to pass the guest’s interval check. Collision data regenerates after eviction. Rendering verifies and projects 4,096 positions for each requested district. | [Proved model](../prism/CONFORMANCE.md) · [Full-map and geometry tests](../tests/continental-model.test.js) |
| Settlement arrival and save migration | The eleven new settlement courts have distinct civic landmarks, paving and routes into their outer neighborhoods. A new traveler may select a starting settlement. A Greyhaven traveler saved before the continent opened can resume at their former coordinates with their original bank, equipment and skills. | [Court and route checks](../tests/world.test.js) · [Legacy export and distant restore](../tests/continental-model.test.js) |
| Regional markets and contracts | Townsfolk respond to names, occupations and local rumors. Spoken service requests can open an appropriate nearby counter. Local prices reflect town imports and exports. An active delivery or bounty pays once upon successful hand-in at its destination. Completion updates gold and standing together. | [Town conversations](../tests/townsfolk.test.js) · [Commerce](../src/commerce.js) · [Commission proof and scenarios](../prism/features/suites/shard.feature) |
| Coach and ferry passage | A provisioner books a destination and debits its fare. The character’s receipt records the passage until arrival or cancellation. | [Passage and commission tests](../tests/continent-game.test.js) |
| Atlas and treasure survey | The atlas displays settlements, dungeons and routes. The travel journal tracks visits and local charts. A surveyor uses the bearing and proximity to dig the cache, then records the recovery. | [Exploration tests](../tests/exploration.test.js) |
| Expedition stations and waves | Five regional expeditions use different station objectives, shared stages and a reward for a completed wave. | [Expedition tests](../tests/expeditions.test.js) |
| Signed guild charter and membership | An applicant accepts a signed invitation. The founder issues updated membership, and recipients verify the signature before acting on a charter. | [Guild tests](../tests/guild.test.js) |
| District interest and pinned realms | Sector checks select neighboring districts for presence. A realm invitation identifies the steward with its public Prism ID. | [Stitch transport](../src/network.js) · [Two-browser transport tests](../tests/stitch_browser.py) |
| Steward world archive and chronicle | The operator commits a revised shared-world snapshot before publishing its effects. Its chronicle counts actions and clears by district. | [Steward implementation](../src/steward.js) · [Process restart test](../tests/steward_browser.py) |

The wilderness register covers regional encounter generation and four shared field hunts. Prepared hunters contribute to the same health pool and receive individual bank rewards once per victory. Regional weather and lighting follow a shared 24-minute sky cycle. The itinerary model covers fares and connections for every ordered pair of the twelve cities. A meeting link retains the town and pinned steward. Five-person parties track invitations, private speech and leadership succession. Operators can supply their own discovery endpoint. [Wilderness tests](../tests/wilds.test.js) · [Field hunts](../tests/hunts.test.js) · [Sky and weather](../tests/world-atmosphere.test.js) · [Itineraries](../tests/itinerary.test.js) · [Meeting links](../tests/atlas_browser.py) · [Parties](../tests/party-group.test.js) · [Discovery](../tests/discovery_browser.py)

### Cottage visits

Owners can register a deeded cottage from the tile immediately south of its door. Other players see its building, owner and doorstep coordinates. Standing at the door, an owner may grant access to four Prism identities. An invited traveler can step inside. Revocation returns an occupant to the threshold. A player standing at the door can open the normal adjacent, two-sided trade workflow. The personal lockbox stays in the owner’s character save. [Cottage authority](../src/housing.js) · [Door UI](../src/cottage-panel.js) · [State and privacy tests](../tests/housing.test.js)

The register accepts up to 24 plots per realm and one title per Prism identity. The steward obtains the owner from the authenticated connection, verifies the character and doorway position, keeps footprints and entrances disjoint, and checks the current title revision before changing permissions. The dedicated operator commits the register in its world archive. An unregistered cottage remains in its existing personal save. The deed and inventory use the existing character-save trust model. [Steward archive](../src/steward.js) · [Two-browser registration and recovery](../tests/housing_browser.py)

The address test sweeps all 1,048,576 tiles. It counts 1,024 Wasm instances to warm all possible axis values, and zero additional instances while reading the whole grid. A separate test visits all 256 map districts, verifies a maximum of twelve resident collision pages, then requests sixteen eastern geometry districts concurrently and checks the nine-entry geometry cache bound. These checks concern local simulation and projection resources. [Continental regression suite](../tests/continental-model.test.js)

## Character archives

Players can download a versioned character file and restore it on a member device linked to the same Prism ID. The file contains a public owner digest, the version, and authenticated ciphertext from Stitch's private-boundary seal. The encrypted record covers the character, equipment, skills and locks, bank, cottage, companion, frontier convictions, completed exchange receipts, marked runes, spell effects, personal corpses, log and saved local creature/resource observations. The boundary key remains in the browser identity database. The world encounter and other travelers belong to their shard. [Stitch adapter](../src/backups.js)

Restoring first validates the archive version, owner, integrity address, AES-GCM seal and game schema. The preview names the traveler and the date. Replacing existing progress requires a separate confirmation and an unchanged local snapshot. A currently played character must return to the hall before replacement. The primary character and its holdings commit in one local-storage write. [Validation](../src/backup-record.js) · [Restore tests](../tests/backup.test.mjs)

Original release v1 profiles retain their position and original skills. Import adds the newly introduced Cartography skill at zero. The migration test starts with a 64×64-era ranger exported by commit `c2da588`, restores the file, and re-seals the traveler with a marked rune in distant Sunspire. [Compatibility test](../tests/continental-model.test.js)

The Tideglass Sentinel is a steward-owned cooperative encounter and a Studio construct. Its health, alternating attackers, recovery deadlines, backlash and one-time rewards are defined once in the executable encounter rules. [Encounter source](../src/encounter.js)

An active exchange must settle or abort before the character is archived. Importing a backup into an existing character also checks the destination’s completed exchange receipts, and refuses a snapshot that would erase an existing trade decision. Copies on independent devices can diverge. The file transfer is a point-in-time copy. [Exchange ledger](../src/trade-record.js)

## Wire contract

The guest implements the import-free `hologram:guest/core-wasm@1` ABI. The adapter passes ASCII bytes, bounds-checks the returned memory slice and obtains a one-byte decision. A fresh instance per distinct invocation avoids retaining allocations. Targeted actions, frontier verdicts and contract turn-ins each have eight possible observations. The browser caches their answers. During sector lookup the host proposes an index, and Wasm certifies its interval. Each verified axis coordinate occupies one byte in a fixed 1,024-byte cache. [Browser adapter](../src/kernel.js)

| Request | Encoding | Example |
| --- | --- | --- |
| Sector address | `D`, four decimal digits for the axis coordinate and two for the proposed sector | `D006400` declines sector 0 at tile 64. `D006401` accepts sector 1. `D102416` declines the first tile outside the continent. |
| Commission turn-in | `C` followed by three binary digits for destination, contribution and an active unpaid receipt | `C111` permits fulfillment. `C110` declines a claim lacking an active unpaid receipt. |
| Frontier ruling | `F` followed by three binary digits for attacker enrollment, target enrollment and either participant on guarded ground | `F100` declines, `F110` permits a wilderness strike, and `F111` orders interception. |
| Targeted action | `A` followed by three binary digits for alive, near and ready | `A111` allows the action. `A101` declines it. |
| Skill growth | `S` followed by two four-digit decimal quantities in tenths, current and total | `S09996999` grants one tenth. `S09997000` holds the skill at its present value. |
| Item or gold transfer | `T` followed by two sixteen-digit decimal safe integers, available and requested | A request for ten units succeeds against a balance of ten and fails against nine. |

`1` permits the action or grants a tenth. `0` declines it. The frontier guest can also return `2` to order guard interception. A malformed request answers `invalid request`. The game adapter rejects invalid JavaScript transfer inputs before encoding.

## Reproduce the checks

With Node 22 or newer installed, run from the repository root.

```sh
npm ci
npm run verify:model
```

The verifier runs Prism check, build and verify, compares the shipped Holo and its Wasm guest byte for byte with the fresh output, exercises the JS adapters at the rule boundaries, hashes the imported Studio module and engine binary, and samples the actual terrain engine. To publish a deliberate model edit, build in `prism/` first if the claim register changed, then run `node scripts/verify-model.mjs --publish` and review the source and binary diffs together.

For the Studio lifecycle gate, install Cargo and curl and run the following. A local upstream checkout can be supplied as the first argument for an offline run. The reproducer checks each Rust source file against the pinned certified export's SHA-256 before compiling.

```sh
node scripts/verify-studio.mjs
```

The gate replays admission into an empty workspace, compares all three registers byte for byte, runs Studio's checker, resolves the game and test references attached to release requirements, and confirms a second admission of the same names is refused. The application stores its own registers in this repository. [Pinned Studio sources](../studio/upstream.json)

## Negative verification

In a temporary copy, changing the allowed aggregate skill threshold from 7000 to 7001 tenths in `App.skillGain` made `prism-code check` reject `SKILL-01` with `contract.theorem-unproved` and `proof.rejected`. Changing mutual enrollment to accept either participant failed `LAW-01`. Allowing a strike on guarded ground failed `LAW-02`. Making a sector’s upper boundary inclusive caused both interval and uniqueness proofs in `ATLAS-01` to fail. Disregarding the unpaid receipt failed `CONTRACT-01`. The released model proved nine theorems and replayed all 68 acceptance vectors. [Model register](../prism/model/ids.toml)

The reference game's separation between presentation, engine Wasm and a game-specific Prism guest informed this architecture. The imported engines and toolchain retain their licenses. [Reference architecture](https://github.com/R4-Laboratories/uor-cs1.618/blob/c64f8f96495ff1578fc70e913576667b9de5d88f/docs/PRISM.md)
