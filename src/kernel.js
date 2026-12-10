import { loadGuest } from './wasm.js';

const shardModule = await loadGuest(new URL('../vendor/prism/shards-rules.wasm', import.meta.url));
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const actionAnswers = new Map();

function guestAnswer(request) {
  // Text/1 has a monotonic allocator, so each distinct request runs in a fresh instance.
  const guest = new WebAssembly.Instance(shardModule, {}).exports;
  const message = encoder.encode(request);
  const at = guest.holo_alloc(message.length) >>> 0;
  new Uint8Array(guest.memory.buffer, at, message.length).set(message);
  const packed = BigInt.asUintN(64, guest.holo_run(at, message.length));
  const offset = Number(packed >> 32n);
  const length = Number(packed & 0xffffffffn);
  if (length > 64 || offset + length > guest.memory.buffer.byteLength) {
    throw new Error('Invalid shard rule response');
  }
  return decoder.decode(new Uint8Array(guest.memory.buffer, offset, length));
}

function verdict(request) {
  const answer = guestAnswer(request);
  if (answer === '1') return 1;
  if (answer === '0') return 0;
  throw new Error(`Shard rule refused: ${answer}`);
}

export function canAct(alive, near, targetReady) {
  const request = `A${Number(Boolean(alive))}${Number(Boolean(near))}${Number(Boolean(targetReady))}`;
  if (!actionAnswers.has(request)) actionAnswers.set(request, Boolean(verdict(request)));
  return actionAnswers.get(request);
}

export function skillAdvance(currentTenths, totalTenths) {
  for (const observation of [currentTenths, totalTenths]) {
    if (!Number.isInteger(observation) || observation < 0 || observation > 9999) {
      throw new RangeError('Skill observations must be integer tenths between 0 and 9999');
    }
  }
  const current = String(currentTenths).padStart(4, '0');
  const total = String(totalTenths).padStart(4, '0');
  return currentTenths + verdict(`S${current}${total}`);
}

// The guest accepts the entire nonnegative safe-integer range of a JS shard balance.
export function canTransfer(available, units) {
  if (!Number.isSafeInteger(available) || available < 0 || !Number.isSafeInteger(units) || units < 0)
    return false;
  const balance = String(available).padStart(16, '0');
  const quantity = String(units).padStart(16, '0');
  return Boolean(verdict(`T${balance}${quantity}`));
}

const lawAnswers = new Map();
const lawCodes = new Map([
  ['0', 'decline'],
  ['1', 'strike'],
  ['2', 'intercept'],
]);

// Identical three-bit observations always name the same immutable model answer.
export function frontierOutcome(attackerEnrolled, targetEnrolled, guarded) {
  const request = `F${Number(attackerEnrolled === true)}${Number(targetEnrolled === true)}${Number(guarded === true)}`;
  if (!lawAnswers.has(request)) {
    const code = guestAnswer(request);
    const value = lawCodes.get(code);
    if (!value) throw new Error(`Invalid frontier rule response: ${code}`);
    lawAnswers.set(request, value);
  }
  return lawAnswers.get(request);
}

const commissionAnswers = new Map();

export function canTurnIn(atDestination, hasGoodsOrKills, activeUnpaid) {
  const request = 'C' + [atDestination, hasGoodsOrKills, activeUnpaid]
    .map((value) => value === true ? '1' : '0').join('');
  if (!commissionAnswers.has(request)) commissionAnswers.set(request, Boolean(verdict(request)));
  return commissionAnswers.get(request);
}

// Each axis has 1,024 possible tile values. A zero byte means its sector has not
// been certified yet, so warming every visited tile still costs one KiB total.
const sectorCache = new Uint8Array(1024);

export function sectorOf(tile) {
  if (!Number.isInteger(tile) || tile < 0 || tile >= sectorCache.length) return -1;
  if (!sectorCache[tile]) {
    const candidate = Math.floor(tile / 64);
    const request = 'D' + String(tile).padStart(4, '0') + String(candidate).padStart(2, '0');
    if (!verdict(request)) throw new Error('The rule guest rejected the proposed sector');
    sectorCache[tile] = candidate + 1;
  }
  return sectorCache[tile] - 1;
}
