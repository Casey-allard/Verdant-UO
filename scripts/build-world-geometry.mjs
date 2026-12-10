import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { buildGeometry } from '../src/geometry-format.js';
const bytes = await buildGeometry(),
  sha256 = createHash('sha256').update(bytes).digest('hex');
await writeFile(new URL('../assets/world/greyhaven-geometry-v1.bin', import.meta.url), bytes);
console.log(`${bytes.length} bytes; SHA-256 ${sha256}`);
