// Rebuild the two certified, dependency-free upstream exports and replay the local design admission.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const studio = fileURLToPath(new URL('../studio', import.meta.url));
const pins = JSON.parse(await readFile(join(studio, 'upstream.json')));
const temp = await mkdtemp(join(tmpdir(), 'greyhaven-studio-'));
const checkout = process.argv[2] ? resolve(process.argv[2]) : null;
const target = join(temp, 'target');

async function upstreamBytes(relative) {
  if (checkout) return readFile(join(checkout, relative));
  const url = `https://raw.githubusercontent.com/${pins.repository}/${pins.commit}/${relative}`;
  return execFileSync(
    'curl',
    ['--fail', '--silent', '--show-error', '--location', '--retry', '2', url],
    { maxBuffer: 2 * 1024 * 1024 },
  );
}

try {
  for (const pkg of pins.packages) {
    const crate = join(temp, pkg.name);
    for (const [path, hash] of Object.entries(pkg.files)) {
      const bytes = await upstreamBytes(`${pkg.directory}/${path}`);
      assert.equal(createHash('sha256').update(bytes).digest('hex'), hash, path);
      await mkdir(dirname(join(crate, path)), { recursive: true });
      await writeFile(join(crate, path), bytes);
    }
    execFileSync(
      'cargo',
      [
        'build',
        '--release',
        '--offline',
        '--manifest-path',
        join(crate, 'Cargo.toml'),
        '--target-dir',
        target,
      ],
      { stdio: 'inherit' },
    );
  }
  const cwd = join(temp, 'workspace');
  await mkdir(join(cwd, 'model'), { recursive: true });
  await copyFile(join(studio, 'design.jsonl'), join(cwd, 'design.jsonl'));
  const admit = join(target, 'release/verdant_admit');
  const check = join(target, 'release/verdant_studio');
  execFileSync(admit, ['admit', 'design.jsonl'], { cwd, stdio: 'inherit' });
  execFileSync(check, ['check'], { cwd, stdio: 'inherit' });
  for (const filename of ['admissions.json', 'requirements.json', 'register-lock.json']) {
    const path = join('model', filename);
    assert.deepEqual(await readFile(join(cwd, path)), await readFile(join(studio, path)), path);
  }
  // The Studio command preserves the project's release evidence beside its requirement.
  // Resolve its original references after replay so moved entry points and stale check names are visible.
  const requirements = JSON.parse(await readFile(join(cwd, 'model/requirements.json'), 'utf8'));
  const admissions = JSON.parse(await readFile(join(cwd, 'model/admissions.json'), 'utf8'));
  for (const row of requirements.filter((r) => r.implementation)) {
    assert.ok(
      admissions.some((a) => a.req === row.id),
      `${row.id} must admit a game construct`,
    );
    for (const kind of ['runtime', 'checks']) {
      const refs = row.implementation[kind];
      assert.ok(Array.isArray(refs) && refs.length > 0, `${row.id} must cite ${kind}`);
      for (const { file, anchor } of refs) {
        assert.ok(
          /^(?:src|prism|tests|assets|vendor|ops)\/[A-Za-z0-9_./-]+$/.test(file) &&
            !file.split('/').includes('..'),
          file,
        );
        const source = await readFile(join(studio, '..', file), 'utf8');
        assert.ok(
          typeof anchor === 'string' && anchor.length > 0 && source.includes(anchor),
          `${row.id} cannot resolve ${file}: ${anchor}`,
        );
      }
    }
  }
  const duplicate = spawnSync(admit, ['admit', 'design.jsonl'], { cwd, encoding: 'utf8' });
  assert.notEqual(duplicate.status, 0, 'Already admitted names must be refused');
  assert.match(duplicate.stderr + duplicate.stdout, /already|duplicate|repeated/i);
  console.log('Verdant Studio reproduced all three registers and refused re-admission.');
} finally {
  await rm(temp, { recursive: true, force: true });
}
