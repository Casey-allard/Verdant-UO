import test from 'node:test';
import assert from 'node:assert/strict';
import { SETTLEMENTS } from '../src/map.js';
import { passages } from '../src/commerce.js';
import { itinerary, itineraryLine } from '../src/itinerary.js';
test('all 132 city pairs have a priced itinerary using real bookable connections and charted roads or sea lanes', () => {
  for (const from of SETTLEMENTS)
    for (const to of SETTLEMENTS) {
      if (from.id === to.id) continue;
      const legs = itinerary(from.id, to.id);
      let city = from;
      const seen = new Set([from.id]);
      for (const leg of legs) {
        const ticket = passages(city).options.find((p) => p.id === leg.id);
        assert.equal(leg.from, city.id);
        assert.equal(ticket.fare, leg.fare);
        assert.ok(!seen.has(leg.id));
        seen.add(leg.id);
        assert.ok(itineraryLine([leg]).length >= 2);
        city = SETTLEMENTS.find((t) => t.id === leg.id);
      }
      assert.equal(city.id, to.id);
      if (to.id === 'starfall') assert.equal(legs.at(-1).mode, 'ferry');
    }
});
