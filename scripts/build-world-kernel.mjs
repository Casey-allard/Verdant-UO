// Run with Node 24+. Emit the unmodified strict, single-memory VerdantUI SIMD kernel.
import { mkdtemp, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { stripTypeScriptTypes } from 'node:module';
import { createHash } from 'node:crypto';

const revision = 'b1bd7ff14859259d047a73c16d3de03c4421fa20';
const prefix = `https://raw.githubusercontent.com/afflom/VerdantUI/${revision}/src/engine/`;
const expectedInputs = {
  gguf: 'c9162e0981fb1ad284c9b59c3447a3e23b3ad8c5d11b249a695e96f2c2db7b7b',
  verdantKernels: '1146c282da128b565446c56f804f1bbb78e46d9d82323d86dfa58cb8e6180a9f',
  verdantWasmSimd: 'e7bde29ce4d8d26d3c9516763ed44130fb08fb68bce30e6586cc19aae96cf995',
};
const temp = await mkdtemp(join(tmpdir(), 'verdant-ui-kernel-'));
for (const name of ['gguf', 'verdantKernels', 'verdantWasmSimd']) {
  let source;
  if (process.argv[2]) source = await readFile(join(process.argv[2], `${name}.ts`), 'utf8');
  else {
    const response = await fetch(`${prefix}${name}.ts`);
    if (!response.ok) throw new Error(`Could not fetch ${name}: ${response.status}`);
    source = await response.text();
  }
  if (createHash('sha256').update(source).digest('hex') !== expectedInputs[name])
    throw new Error(`Unexpected source digest for ${name}`);
  // Node ESM requires extensions. Preserve the upstream generator and math unchanged.
  const js = stripTypeScriptTypes(source, { mode: 'transform' })
    .replaceAll("'./gguf'", "'./gguf.mjs'")
    .replaceAll("'./verdantKernels'", "'./verdantKernels.mjs'");
  await writeFile(join(temp, `${name}.mjs`), js);
}
const { buildVerdantSimdModuleBytes } = await import(pathToFileURL(join(temp, 'verdantWasmSimd.mjs')));
const bytes = buildVerdantSimdModuleBytes(false, false);
if (!WebAssembly.validate(bytes)) throw new Error('Invalid strict SIMD module');
await writeFile(new URL('../assets/world/verdant-simd.wasm', import.meta.url), bytes);
console.log(
  `VerdantUI ${revision}, ${bytes.length} bytes, SHA-256 ${createHash('sha256').update(bytes).digest('hex')}`,
);
