# Player trade

Two living travelers within two tiles open Trade on the shared shard. One sends an invitation and the other opens the exchange. Each reserves one item type or gold, reviews both offers and accepts. Revising an offer returns the previous reservation to the owner and clears both acceptances. The trade window shows each side’s latest terms, consent and receipt. The character journal records reservations, cancellations and settlement.

## Settlement

The inviting character serves as steward for that exchange. Each packet is addressed to the exact pair of authenticated PRISM identities and character IDs over the existing Stitch data channel. Each participant owns its own durable inventory and escrow journal. The game writes the reservation, balance and trade phase in one localStorage character record before sending the next protocol message.

1. Each side numbers its own offer revisions. Acceptance names the ordered pair of revisions.
2. The steward asks the guest to prepare after seeing two matching acceptances. The guest validates both offers and saves the frozen reservation before replying that it is ready.
3. The steward checks that both characters are still nearby and alive. It saves the final decision and settles its inventory, then sends the decision to the guest.
4. The guest processes a matching commit only for the reservation it prepared. It credits the incoming offer and saves a receipt together. Duplicate decisions return the receipt without crediting the item twice. The steward records the acknowledgment.
5. The steward may abort before committing. The guest may cancel before preparation and immediately recover its goods. Once prepared, it requests a decision from the steward. This prevents one side from unilaterally reclaiming goods already committed to the other.

On reconnect, characters replay their current protocol phase and unacknowledged decisions to the same peer. Both may reload between commitment and delivery. A prepared guest still needs the original steward’s character and storage to return. The browser hosts no independent adjudicator that can discharge that obligation if the steward’s save disappears. A traveler can continue ordinary play with the unreserved contents of the backpack. A persistent-storage failure rolls back the attempted edit and suppresses its outgoing message.

## Archive and trust

The export screen requires completed, acknowledged exchanges. Restore on an existing device rejects snapshots that would roll back a local pending exchange or erase a known settled receipt. Each character retains up to 4,096 exchange records. At the limit it refuses a new exchange and preserves existing receipts.

The system assumes cooperating clients and retained local saves. A user who edits a save or runs an earlier copy on a new device can fork the character's inventory. An always-available shared ledger with authoritative ownership would be needed for an economy resilient to that behavior and to permanently lost stewards.

Run `node --test tests/trade.test.js` to replay negotiated revisions, cancellation, loss of the commit message, both browsers reloading, duplicate delivery, quota refusal, replay checks and attempted restore over a settlement.
