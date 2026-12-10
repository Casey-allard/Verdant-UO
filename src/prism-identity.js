import { createPrism, isKappa, mergeLogs } from '../vendor/stitch/src/prism-id.js';

function openProfiles() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('shards-of-verdant-identity', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('devices');
      request.result.createObjectStore('settings');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transact(mode, work) {
  const db = await openProfiles();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(['devices', 'settings'], mode);
      let result;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error || new Error('Identity storage was interrupted.'));
      work(tx.objectStore('devices'), tx.objectStore('settings'), (value) => {
        result = value;
      });
    });
  } finally {
    db.close();
  }
}

export function listProfiles() {
  return transact('readonly', (devices, settings, done) => {
    const ids = devices.getAllKeys();
    const selection = settings.get('active');
    selection.onsuccess = () => done({ ids: ids.result, active: selection.result });
  });
}

export function activeSession() {
  return transact('readonly', (devices, settings, done) => {
    const selection = settings.get('active');
    selection.onsuccess = () => {
      if (!selection.result) return done(null);
      const session = devices.get(selection.result);
      session.onsuccess = () => done(session.result);
    };
  });
}

export function selectProfile(id) {
  return transact('readwrite', (devices, settings, done) => {
    const session = devices.get(id);
    session.onsuccess = () => {
      if (session.result) settings.put(id, 'active');
      done(Boolean(session.result));
    };
  });
}

// Profiles are keyed by the public genesis digest. A linked device can be
// selected without deleting the previous device or its local character roster.
export function saveSession(session, { select = false, initial = false } = {}) {
  if (!isKappa(session?.prism)) throw new Error('Invalid Prism identity.');
  return transact('readwrite', (devices, settings, done) => {
    const selection = settings.get('active');
    selection.onsuccess = () => {
      if (initial && selection.result) {
        const held = devices.get(selection.result);
        held.onsuccess = () => done(held.result);
        return;
      }
      const prior = devices.get(session.prism);
      prior.onsuccess = () => {
        let next = session;
        if (prior.result) {
          // Joining an already held profile concurrently must retain its
          // nonextractable device key. Preserve other tabs’ signed bindings.
          const sameDevice = prior.result.device.id === session.device.id;
          next = {
            ...(sameDevice ? session : prior.result),
            log: mergeLogs(prior.result.log, session.log),
          };
        }
        devices.put(next, next.prism);
        if (select || !selection.result) settings.put(next.prism, 'active');
        done(next);
      };
    };
  });
}

export async function loadOrCreateSession() {
  const held = await activeSession();
  if (held) return held;
  // The final read/write transaction also checks for concurrent first-use in a
  // second tab after generating the nonextractable keys outside a transaction.
  return saveSession(await createPrism(), { initial: true });
}
