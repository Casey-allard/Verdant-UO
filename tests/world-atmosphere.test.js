import test from 'node:test';
import assert from 'node:assert/strict';
import { REALM_DAY_MS, realmSky, drawAtmosphere } from '../src/world-atmosphere.js';

// The realm clock must not depend on a browser's timezone, connection or join time.
test('the shared 24-minute sky clock crosses dawn and dusk and stays readable at night', () => {
  const expected = [
    [0, '00:00', 'Night'],
    [5, '05:00', 'Dawn'],
    [8, '08:00', 'Daylight'],
    [17, '17:00', 'Dusk'],
    [20, '20:00', 'Night'],
  ];
  for (const [hour, time, period] of expected) {
    const utc = REALM_DAY_MS * 900 + hour * 60_000;
    for (const climate of ['coast', 'desert', 'tundra']) {
      assert.deepEqual([realmSky(utc, climate).time, realmSky(utc, climate).period], [time, period]);
    }
    assert.equal(realmSky(utc + REALM_DAY_MS, 'coast').time, time);
  }
  for (let t = 0; t < REALM_DAY_MS; t += 1000) {
    const { shadow, gold } = realmSky(t, 'coast');
    assert.ok(shadow >= 0 && gold >= 0 && shadow + gold <= 0.25);
  }
});

test('regional fronts persist across clients and sheltered or motion-sensitive players retain a static view', () => {
  const weather = (biome) => Array.from({ length: 64 }, (_, n) => realmSky(n * 180_000, biome).weather);
  for (const [biome, condition] of [
    ['coast', 'Sea mist'],
    ['desert', 'Sand drift'],
    ['tundra', 'Snow'],
    ['volcanic', 'Ashfall'],
    ['autumn', 'Falling leaves'],
  ]) {
    assert.ok(weather(biome).includes(condition));
    for (let n = 0; n < 64; n++) {
      const firstTraveler = realmSky(n * 180_000, biome);
      const lateArrival = realmSky(n * 180_000 + 179_999, biome);
      assert.equal(firstTraveler.weather, lateArrival.weather);
    }
    assert.equal(realmSky(380_000, biome, true).weather, 'Sheltered');
  }
  const ctx = {
    save() {},
    restore() {},
    fills: 0,
    fillRect() {
      this.fills++;
    },
  };
  const sky = { shadow: 0.2, gold: 0, weather: 'Snow' };
  drawAtmosphere(ctx, sky, 400, 200, true, false, 650);
  assert.ok(ctx.fills > 20);
  ctx.fills = 0;
  drawAtmosphere(ctx, sky, 400, 200, true, true, 650);
  assert.equal(ctx.fills, 2); // Steady night lighting and snow-cloud wash only.
  ctx.fills = 0;
  drawAtmosphere(ctx, sky, 400, 200, false, false, 650);
  assert.equal(ctx.fills, 1); // Turning weather off preserves the realm clock.
});
