# How Greyhaven runs its models

A character trying to gather wood supplies three observations to the shard rule guest. The actor must be alive, close enough and able to use the resource. The game asks the same guest whether a successful use may raise a skill. A separate transfer rule checks quantities for reagents, recipes, merchants and the bank. These decisions run locally in the browser.

## Model and runtime boundaries

| Part | Executed behavior | Evidence |
| --- | --- | --- |
| Verdant Studio | Its certified admission command produces the project's requirement, construct and register-lock files. Its certified checker validates the resulting workspace. | [Admission input](../studio/design.jsonl), [generated registers](../studio/model), [reproducer](../scripts/verify-studio.mjs) |
| Studio catalog | The game imports Studio's original LexLean skill-atom type. Its action constructor selects the targeted-action rule and its simulation constructor selects the skill-gain rule. | [Pinned catalog source](../prism/app/src/Catalog/SkillAtom.lex.tex), [authority and checksum](../prism/model/authorities.toml) |
| Prism and LexLean | The claim register binds each rule to a scenario and a Lean theorem. Prism builds a sealed Holo containing the source, proof record, model, evaluator guest and vectors. The static game loads the exact Wasm object extracted from that Holo. | [Model source](../prism/app/src/App.lex.tex), [conformance](../prism/CONFORMANCE.md), [scenarios](../prism/features/suites/shard.feature), [archive](../vendor/prism/shards-rules.holo) |
| Verdant Engine 2.22.4 | The terrain renderer samples the upstream engine's continuous, seed-dependent terrain elevation and uses the result for ground variation. The project's map determines collision and navigable tiles. Verdant's Euler–Bernoulli modal-bar ratios tune the partials of the harbor chime. | [Engine adapter](../src/engine.js), [upstream and digest](../prism/upstreams.json) |

The use roll, game clock, inventory mutation, enemy behavior, renderer, networking and browser storage are implemented outside the Lean kernel. The formal results cover its registered decision functions. [Registered guarantees](../prism/CONFORMANCE.md)

## Character archives

Players can download a versioned character file and restore it on a member device linked to the same Prism ID. The file contains a public owner digest, the version, and authenticated ciphertext from Stitch's private-boundary seal. The encrypted record covers the character, equipment, skills and locks, bank, cottage, companion, frontier convictions, personal corpses, log and saved local creature/resource observations. The boundary key remains in the browser identity database. The world encounter and other travelers belong to their shard. [Stitch adapter](../src/backups.js)

Restoring first validates the archive version, owner, integrity address, AES-GCM seal and game schema. The preview names the traveler and the date. Replacing existing progress requires a separate confirmation and an unchanged local snapshot. A currently played character must return to the hall before replacement. The primary character and its holdings commit in one local-storage write. [Validation](../src/backup-record.js) · [Restore tests](../tests/backup.test.mjs)

The Tideglass Sentinel is a steward-owned cooperative encounter and a Studio construct. Its health, alternating attackers, recovery deadlines, backlash and one-time rewards are defined once in the executable encounter rules. [Encounter source](../src/encounter.js)

## Wire contract

The guest implements the import-free `hologram:guest/core-wasm@1` ABI. The adapter passes ASCII bytes, bounds-checks the returned memory slice and obtains a one-byte decision. A fresh instance per distinct invocation avoids retaining allocations. Targeted-action answers are cached because their eight possible inputs exhaust the domain. [Browser adapter](../src/kernel.js)

| Request | Encoding | Example |
| --- | --- | --- |
| Targeted action | `A` followed by three binary digits for alive, near and ready | `A111` allows the action. `A101` declines it. |
| Skill growth | `S` followed by two four-digit decimal quantities in tenths, current and total | `S09996999` grants one tenth. `S09997000` holds the skill at its present value. |
| Item or gold transfer | `T` followed by two sixteen-digit decimal safe integers, available and requested | A request for ten units succeeds against a balance of ten and fails against nine. |

`1` permits the action or grants a tenth. `0` declines it. A malformed request answers `invalid request`. The game adapter rejects invalid JavaScript transfer inputs before encoding.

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

The gate replays admission into an empty workspace, compares all three registers byte for byte, runs Studio's checker and confirms a second admission of the same names is refused. The application stores its own registers in this repository. [Pinned Studio sources](../studio/upstream.json)

## Negative verification

In a temporary copy, changing the allowed aggregate skill threshold from 7000 to 7001 tenths in `App.skillGain` made `prism-code check` reject `SKILL-01` with `contract.theorem-unproved` and `proof.rejected`. The unchanged project proved four theorems and replayed all 29 acceptance vectors. [Model register](../prism/model/ids.toml)

The reference game's separation between presentation, engine Wasm and a game-specific Prism guest informed this architecture. The imported engines and toolchain retain their licenses. [Reference architecture](https://github.com/R4-Laboratories/uor-cs1.618/blob/c64f8f96495ff1578fc70e913576667b9de5d88f/docs/PRISM.md)
