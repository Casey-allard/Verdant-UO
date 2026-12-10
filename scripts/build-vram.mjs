// Extract just VerdantUI's public generic extent readers. Node 24+ is needed to reproduce the JavaScript.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
const revision = 'b1bd7ff14859259d047a73c16d3de03c4421fa20';
const url = `https://raw.githubusercontent.com/afflom/VerdantUI/${revision}/src/engine/vramBackingStore.ts`;
const source = process.argv[2]
  ? await readFile(process.argv[2], 'utf8')
  : await fetch(url).then((r) => {
      if (!r.ok) throw new Error(`Fetch failed (${r.status})`);
      return r.text();
    });
if (
  createHash('sha256').update(source).digest('hex') !==
  '1a2f70c7d38de56383fec1aa2dd0442df1f952d1123308e662b45226f0436d17'
)
  throw new Error('VerdantUI vRAM source digest mismatch');
const limit = source.match(/^export const OPFS_MAX_SYNC_IO_BYTES = [^\n]+/m)?.[0];
const readers = ['MemoryBackingStore', 'OpfsSyncBackingStore'].map((name) => {
  const declaration = source.match(
    new RegExp(`^export class ${name} implements VramBackingStore \\{[\\s\\S]+?^\\}`, 'm'),
  )?.[0];
  if (!declaration) throw new Error(`Missing ${name}`);
  return declaration;
});
if (!limit) throw new Error('Missing bounded I/O constant');
const banner = `// Generated from afflom/VerdantUI ${revision}. Apache-2.0.\n// Distribution change: selected generic extent readers, with TypeScript types removed.\n`;
await writeFile(
  new URL('../vendor/verdant-ui/vram-backing.js', import.meta.url),
  banner + stripTypeScriptTypes([limit, ...readers].join('\n\n'), { mode: 'transform' }),
);
