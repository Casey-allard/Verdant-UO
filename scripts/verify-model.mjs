import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArchive, resolveArchive } from 'prism-code';

const root = fileURLToPath(new URL('../', import.meta.url));
const prism = join(root, 'prism');
const compiler = join(
  dirname(fileURLToPath(import.meta.resolve('prism-code/package.json'))),
  'bin/prism-code.mjs',
);
const release = process.argv.slice(2);
assert.ok(
  release.length === 0 || (release.length === 1 && release[0] === '--publish'),
  'Only --publish writes runtime artifacts',
);

function gate(name) {
  const report = execFileSync(process.execPath, [compiler, name, '--json'], {
    cwd: prism,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const result = JSON.parse(report);
  assert.equal(result.ok, true);
  return result.summary;
}

const pins = JSON.parse(readFileSync(join(prism, 'upstreams.json')));
for (const asset of pins.artifacts) {
  const observed = createHash('sha256')
    .update(readFileSync(join(root, asset.path)))
    .digest('hex');
  assert.equal(observed, asset.sha256, asset.path);
}

gate('check');
const build = gate('build');
gate('verify');

const archive = readFileSync(join(prism, build.artifact));
const { guest } = resolveArchive(parseArchive(archive));
for (const [name, bytes] of [
  ['shards-rules.holo', archive],
  ['shards-rules.wasm', guest.content],
]) {
  const path = join(root, 'vendor/prism', name);
  if (release.includes('--publish')) writeFileSync(path, bytes);
  else assert.ok(readFileSync(path).equals(bytes), `${name} differs from the verified build`);
}

const { canAct, skillAdvance, canTransfer, frontierOutcome, canTurnIn, sectorOf } = await import('../src/kernel.js');
for (const alive of [false, true]) {
  for (const near of [false, true]) {
    for (const ready of [false, true]) assert.equal(canAct(alive, near, ready), alive && near && ready);
  }
}
for (const attacker of [false, true]) {
  for (const target of [false, true]) {
    for (const guarded of [false, true]) {
      const expected = !attacker || !target ? 'decline' : guarded ? 'intercept' : 'strike';
      assert.equal(frontierOutcome(attacker, target, guarded), expected);
    }
  }
}
for (const destination of [false, true]) {
  for (const contribution of [false, true]) {
    for (const unpaid of [false, true]) {
      assert.equal(canTurnIn(destination, contribution, unpaid), destination && contribution && unpaid);
    }
  }
}
for (let sector = 0; sector < 16; sector++) {
  for (let local = 0; local < 64; local++) assert.equal(sectorOf(sector * 64 + local), sector);
}
for (const invalid of [-1, 1024, 8192, 0.1, '63', NaN, Infinity]) {
  assert.equal(sectorOf(invalid), -1);
}
for (const skill of [0, 1, 550, 998, 999, 1000, 1001]) {
  for (const total of [skill, 6999, 7000, 7001]) {
    assert.equal(skillAdvance(skill, total), skill + Number(skill < 1000 && total < 7000));
  }
}
for (const available of [0, 1, 998, 999999, 30000000, Number.MAX_SAFE_INTEGER]) {
  for (const units of [0, 1, available, available - 1, available + 1]) {
    assert.equal(canTransfer(available, units), units > 0 && units <= available);
  }
}
for (const invalid of [NaN, -1, Infinity, 1.5, '4', null]) {
  assert.equal(canTransfer(10, invalid), false);
  assert.equal(canTransfer(invalid, 1), false);
}
const { terrainHeight, chimeRatios } = await import('../src/engine.js');
assert.deepEqual(chimeRatios, [1, 25 / 9, 49 / 9]);
const positions = [
  [0, 0],
  [5, 6],
  [26, 18],
].map(([x, y]) => terrainHeight(x, y));
assert.ok(positions.every(Number.isFinite) && new Set(positions).size > 1);
assert.equal(terrainHeight(5, 6), positions[1]);

console.log(
  `Prism proved ${build.theoremsVerified} theorems; ${build.vectorsPassed}/${build.vectorsTotal} vectors replayed. Browser Wasm and Holo match ${build.address}.`,
);
