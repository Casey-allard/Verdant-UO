import { KIND, isKappa, kappa, sealPrivate, openPrivate } from '../vendor/stitch/src/prism-id.js';
import { validateCharacterRecord } from './backup-record.js';

const FORMAT = 'shards-of-verdant/character';
const VERSION = 1;
export const MAX_FILE_BYTES = 4 * 1024 * 1024;
const MAX_RECORD_BYTES = 1024 * 1024;

export async function createBackup(session, record) {
  validateCharacterRecord(record);
  const snapshot = JSON.stringify(record);
  if (new TextEncoder().encode(snapshot).length > MAX_RECORD_BYTES)
    throw new Error('This character exceeds the backup file limit.');
  // Stitch canonical JSON accepts integer numbers; carry the game save as a string so decimal skills keep their precision.
  const { address, sealed } = await sealPrivate(session, {
    format: FORMAT,
    version: VERSION,
    at: Date.now(),
    owner: session.prism,
    snapshot,
  });
  return JSON.stringify({ format: FORMAT, version: VERSION, owner: session.prism, address, sealed });
}

export async function openBackup(session, data) {
  if (typeof data !== 'string' || data.length > MAX_FILE_BYTES)
    throw new Error('Character backup is too large.');
  let file;
  try {
    file = JSON.parse(data);
  } catch {
    throw new Error('Choose a valid Verdant character backup file.');
  }
  if (file?.format !== FORMAT || file.version !== VERSION)
    throw new Error('Unsupported character backup format or version.');
  if (!isKappa(file.owner) || file.owner !== session.prism)
    throw new Error('Link or switch to the Prism ID that created this backup.');
  const seal = file.sealed;
  if (
    !isKappa(file.address) ||
    !isKappa(seal?.key) ||
    seal.kind !== KIND.sealed ||
    seal.boundary !== 'private' ||
    typeof seal.ciphertext !== 'string' ||
    typeof seal.iv !== 'string' ||
    seal.iv.length !== 16 ||
    Object.keys(seal).some((k) => !['kind', 'boundary', 'key', 'iv', 'ciphertext'].includes(k))
  ) {
    throw new Error('The backup envelope is invalid.');
  }
  if ((await kappa(seal)) !== file.address) throw new Error('The backup file is damaged or changed.');
  let payload;
  try {
    payload = await openPrivate(session, seal);
  } catch {
    throw new Error(
      'This device could not open the backup. Use a linked member device that holds its Prism boundary key.',
    );
  }
  if (
    payload?.format !== FORMAT ||
    payload.version !== VERSION ||
    payload.owner !== session.prism ||
    !Number.isSafeInteger(payload.at) ||
    payload.at < 0 ||
    payload.at > 8640000000000000 ||
    typeof payload.snapshot !== 'string' ||
    payload.snapshot.length > MAX_RECORD_BYTES
  ) {
    throw new Error('Invalid character backup payload.');
  }
  const record = validateCharacterRecord(JSON.parse(payload.snapshot));
  return { record, at: payload.at, owner: payload.owner };
}
