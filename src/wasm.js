// Both the static Pages client and the headless shard tests load the same guest bytes.
export async function loadGuest(url) {
  if (url.protocol === 'file:' && globalThis.process?.versions?.node) {
    const { readFile } = await import('node:fs/promises');
    return WebAssembly.compile(await readFile(url));
  }
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Cannot load ${url.pathname} (HTTP ${response.status})`);
  return WebAssembly.compile(await response.arrayBuffer());
}
