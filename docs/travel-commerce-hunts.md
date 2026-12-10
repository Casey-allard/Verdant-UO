# Travel, markets and field hunts

## Crossing the continent

The realm shares one 1,024 × 1,024 coordinate system. A mainland character can walk over the previous 64-tile boundary along the Alder Road. Every mainland settlement connects by foot. Starfall lies offshore. Skiffs can follow water and river bridges between named ports. A boat boards and lands at a marked berth. Coordinate-bearing rune IDs from the original Greyhaven release keep their destinations. The inventory resolves a carried rune on demand and rejects malformed or out-of-range coordinates. The town rebuild covered 282 formerly walkable cells with structures or canals. Characters, companions, corpses and marked runes saved there use nearby safe ground after the upgrade, including when restoring an encrypted backup. The existing rune keeps its item ID and ownership.

An atlas course follows connected road or sea waypoints. For each leg the simulation checks a direct line or searches nearby tiles using bounded A*. Diagonal moves require both side tiles to be clear. Each frame advances one tile at a time, so travelers can stop a route or encounter a creature on the way. The character’s position persists; a foot or skiff route is reselected after a browser reload.

At town merchants and staffed coaching inns, travelers can book a fixed coach route. Starfall also has passenger ferry service. Boarding reserves the displayed fare. Arrival uses wall time and a walkable approach to the destination merchant. Canceling before arrival restores the fare and leaves the traveler at the boarding stop. Passage survives a browser reload. A traveler in transit cannot attack, gather or buy goods. Field outfitters sell supplies and have no passenger route.

## Earning a living

Town markets have different supplies and prices. Alderwick exports timber and bows. Stonecross and Ironholt work ore and ingots. Starfall exports pearls. Carriage or ferry fares count against a trader’s margin. The three job types have different completion rules.

* A workshop posts a specific item. The commission counts items produced after acceptance. Bring the required quantity from your pack to receive payment.
* A freight order names its buyer in another settlement. Gather, make or buy the goods and deliver them to that town’s noticeboard.
* A bounty names a creature and its hunting grounds. A kill near the marked quarry advances the order. Return to its issuing merchant for payment.

A character can carry four active commissions. The simulation records payment, debits delivered goods, credits gold and advances local standing in the same character record. Three completed commissions for a town unlock its longer-distance guild charter. A fulfilled order receives a new revision when reposted. Resubmitting an already paid revision cannot collect gold again. Prices and individual commissions are personal simulation systems. Player exchanges use the separate two-party settlement protocol. [Player trade](player-trade.md)

## Hunting together

Four regional lairs hold shared quarries. Cairnmaw the Toll-Taker, the Ash Regent, White-Ear and Sable of the Glass Jackals use one authoritative health record per lair. Direct attack spells, archery and melee respect their own reach. A second hunter striking the same quarry within 7.5 seconds adds damage and reduces its retaliation. Each beast has a preferred attack style to exploit. Travelers spend their own ammunition or reagents.

The steward admits one ordered strike per character recovery window. A wounded beast starts regaining health after 28 seconds without a new hit. A defeated beast returns after eight to thirteen minutes, depending on the lair. A hunter who landed a strike within the last 90 seconds of the kill receives the named quarry’s gold and materials in their bank. A character receipt records payment and retaliation. Reopening a character or receiving a duplicate snapshot does not pay the hunter again. The authority retains the last three victories per lair for reconnecting contributors. Ordinary wilderness creatures and their corpses remain in each character’s simulation.

A dedicated steward can persist the shared lairs, cottages, dungeons and harvesting cooldowns. Browser peers can also host a session. World snapshots are validated before a restored realm replaces the current state. The map and seeded wilderness populations are generated locally. Local AI uses a spatial index and updates nearby creatures. Character saves persist changed creatures alongside the four original harbor records. The shared harvesting registry admits up to 128 simultaneous active depletions. Nodes replenish on their normal timers.

## Verification

`node --test tests/continent-game.test.js tests/hunts.test.js` checks continuous land and sea routes, all twelve starting towns, legitimate workshop production, international freight, passage cancellation and offline arrival, bounty payouts, district-local actors, and shared lair combat and recovery. The network fixture also sends attacks through independent signed Chromium clients to a separate steward with a disk archive and checks both hunters’ banks. [Stitch checks](stitch.md)
