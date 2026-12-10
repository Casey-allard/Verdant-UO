# Shards of Verdant design brief

The commissioning request names Ultima Online as the gameplay reference, and asks for a browser game on GitHub Pages modeled through Verdant Studio and Verdant Engine.

> I want the game to be as close to possible as the old Ultimate Online was, through and through, gameplay and everything

> Lastly, the connectivity part of the game should run on the stitch network with your prism ID (you should be able to create characters and play normally beyond that)

> Please build the game and host it in browser on pages.

The historically grounded design and implementation frontier are in [the classic design notes](../docs/classic-design.md). Studio admissions express the requested design. Evidence for each implemented model guarantee is in [the Prism register](../prism/CONFORMANCE.md).

## Release traceability

The release refinements in `design.jsonl` name their parent requirement, the game entry points implementing the behavior and the checks that exercise it. The Studio admission API emits these fields into the requirement register. The repository verifier resolves every file and anchor in the requirement's implementation evidence. The game tests and formal proof checks run separately. [Generated requirement register](model/requirements.json) · [Studio reproducer](../scripts/verify-studio.mjs)


## Continental release

The Open Marches additions retain the Greyhaven save layout and specify a 1,024 by 1,024 tile world with 256 districts. Formal requirements cover tile addressing and the decision to pay an active commission. Other refinements bind the playable atlas, local markets, passage, treasure survey, five expeditions, guild charters and an operator steward to their source and acceptance evidence. The original 64 by 64 release provides the archived character used in the migration check. [Release model](../docs/model-and-engine.md) · [Original release](https://github.com/Casey-allard/Verdant-UO/commit/c2da588bd27df14c63ae83d014b38639ca4b1b9c)
