import { EXPEDITIONS, expeditionById } from './adventures.js';
import { canAct } from './kernel.js';
import { canWalk } from './map.js';

const MAX_PARTICIPANTS = 17,
  RECOVERY = 800,
  REOPEN = 180000;
const token = (s) => typeof s === 'string' && /^[a-zA-Z0-9:-]{1,96}$/.test(s);
const int = (n, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= 0 && n <= max;
const close = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= 1;
const own = (row, owner, c) => row.owner === owner && row.character === c.id;
const mirrors = ['west', 'north', 'east'],
  notes = ['low', 'middle', 'high'],
  stops = ['beacon', 'rope', 'camp'];
const directions = ['dawn', 'zenith', 'dusk'];
function seed(wave) {
  let n = 0;
  for (const c of wave) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return n;
}
function score(wave) {
  const s = seed(wave) % 3;
  return [s, (s + 2) % 3, (s + 1) % 3, s].map((i) => notes[i]);
}
function alignment(wave) {
  const s = seed(wave) % 3;
  return [1 + s, 3 + s, 2 + s].map((i) => i % 3);
}
function clean(id, newId) {
  return {
    id,
    wave: newId(),
    stage: 'prelude',
    progress: [0, 0, 0],
    until: 0,
    revision: 0,
    note: '',
    fighters: [],
    spoils: [],
  };
}
export const freshExpeditions = (newId) => EXPEDITIONS.map((d) => clean(d.id, newId));
export function expeditionHint(run, time = Date.now()) {
  const [a, b, c] = run.progress;
  if (run.stage === 'complete') return 'The expedition is complete. The chambers reopen after three minutes.';
  switch (run.id) {
    case 'rootbound-barrow':
      return run.stage === 'prelude'
        ? 'Sunroot ' +
            (a & 1 ? 'awake' : 'asleep') +
            ' · Rainroot ' +
            (a & 2 ? 'awake' : 'asleep') +
            '. Wake both within 32 seconds.'
        : 'Antler King: ' +
            b +
            '/42 health. ' +
            (run.until > time
              ? 'The king is bound. Strike his antler crown.'
              : 'Work the Winding Cairn to bind the king for six seconds.');
    case 'cinder-vault':
      return (
        'Furnace heat ' +
        a +
        '/4. ' +
        (run.stage === 'prelude'
          ? 'Pour the mold at three heat.'
          : 'Hammer the anvil at three heat. Plates tempered: ' + b + '/2.') +
        ' Bellows +2, sluice −1.'
      );
    case 'drowned-abbey':
      return run.stage === 'prelude'
        ? 'The salt hymn reads ' + score(run.wave).join(' · ') + '. Notes sung: ' + a + '/4.'
        : 'The water has fallen. Lift the relic from the reliquary before the tide returns.';
    case 'glassdeep':
      return run.stage === 'prelude'
        ? 'Lenses read ' +
            [a, b, c].map((n) => directions[n]).join(' / ') +
            '. Aim west, north, east at ' +
            alignment(run.wave)
              .map((n) => directions[n])
              .join(' / ') +
            '.'
        : 'Cassian: ' +
            a +
            '/3 armor plates. ' +
            (c
              ? 'His guard is open! Strike at the dais.'
              : 'Turn the ' + mirrors[b] + ' lens to bend his guard.');
    case 'frostwound':
      return run.stage === 'prelude'
        ? 'Find Edda at the west wall and free her from the ice.'
        : (b
            ? 'The next stretch is prepared. Return to Edda to lead her forward.'
            : 'Prepare the ' + stops[a] + ' ahead, then guide Edda there.') +
            ' Safe crossings: ' +
            a +
            '/3.';
  }
}
export function expeditionCards(runs, c, time) {
  return runs.map((run) => {
    const d = expeditionById.get(run.id),
      q = c?.expeditionQuests?.[run.id];
    return {
      id: d.id,
      name: d.name,
      title: d.title,
      stage: run.stage,
      hint: expeditionHint(run, time),
      patron: d.patron,
      town: d.town,
      accepted: !!q?.accepted,
      completed: q?.completed || 0,
      due: !!q?.due,
    };
  });
}
export function adventureEntities(runs) {
  return runs.flatMap((run) => {
    const d = expeditionById.get(run.id);
    const stations = d.stations.map((s) => {
      const e = { ...s };
      if (d.id === 'frostwound' && s.key === 'guide' && run.stage === 'climax' && run.progress[0] > 0) {
        const point = d.stations[run.progress[0]];
        Object.assign(e, { x: point.x, y: point.y, name: 'Edda, Surveyor' });
      }
      if (s.key === 'king' && run.stage === 'climax') Object.assign(e, { hp: run.progress[1], maxHp: 42 });
      if (s.key === 'rival' && run.stage === 'climax') Object.assign(e, { hp: run.progress[0], maxHp: 3 });
      return e;
    });
    return [d.giver, ...stations];
  });
}

function root(run, key, t) {
  const p = run.progress;
  if (run.stage === 'prelude') {
    if (!['sun', 'rain'].includes(key)) return { refusal: 'The Antler King sleeps. Wake both roots.' };
    if (run.until <= t) {
      p[0] = 0;
      run.until = t + 32000;
    }
    const bit = key === 'sun' ? 1 : 2;
    if (p[0] & bit) return { refusal: 'That root is already awake. Find its twin.' };
    p[0] |= bit;
    if (p[0] === 3) {
      run.stage = 'climax';
      p[1] = 42;
      run.until = 0;
      return { note: 'Roots split the burial mound. The Antler King rises.' };
    }
    return { note: 'The ' + key + ' seal wakes. A pulse travels to the other chamber.' };
  }
  if (key === 'bind') {
    run.until = t + 6000;
    return { note: 'The cairn winds a root snare around the king.' };
  }
  if (key !== 'king') return { refusal: 'The seals are open. Bind and confront the Antler King.' };
  const snared = run.until > t;
  p[1] = Math.max(0, p[1] - (snared ? 15 : 6));
  return {
    won: p[1] === 0,
    hurt: snared ? 0 : 3,
    note: snared
      ? 'The bound king staggers under your blow.'
      : 'The king strikes back through a wall of thorns.',
  };
}
function forge(run, key) {
  const p = run.progress;
  if (key === 'bellows') {
    if (p[0] + 2 > 4) {
      p[0] = 1;
      return { hurt: 2, effort: false, note: 'The firebox spits sparks. Heat falls to one.' };
    }
    p[0] += 2;
    return { note: 'The bellows drive fresh air through the coals.' };
  }
  if (key === 'sluice') {
    if (!p[0]) return { refusal: 'The furnace is cold. Work the bellows.' };
    p[0]--;
    return { note: 'The sluice hisses. The furnace loses one measure of heat.' };
  }
  if (run.stage === 'prelude' && key !== 'mold')
    return { refusal: 'Pour the casting mold before working the finishing anvil.' };
  if (run.stage === 'climax' && key !== 'anvil')
    return { refusal: 'The mold is ready. Return to the finishing anvil.' };
  if (p[0] !== 3) return { refusal: 'The metal will only take a temper at three heat.' };
  p[0] = 2;
  if (run.stage === 'prelude') {
    run.stage = 'climax';
    return { note: 'The master’s mold releases two glowing plates.' };
  }
  p[1]++;
  return { won: p[1] === 2, note: 'The hammer folds a seam of cindersteel.' };
}
function abbey(run, key, t) {
  if (run.stage === 'climax') {
    if (key !== 'relic') return { refusal: 'The tide is low. Seek the Choir Reliquary.' };
    return { won: true, note: 'The choir’s last pearl shines above the floodwater.' };
  }
  if (key === 'relic') return { refusal: 'Sea water covers the reliquary. Read the salt hymn.' };
  const melody = score(run.wave);
  if (key !== melody[run.progress[0]]) {
    run.progress[0] = 0;
    return {
      hurt: 1,
      effort: false,
      note: 'A dissonant bell brings a rush of cold water. Begin the hymn again.',
    };
  }
  run.progress[0]++;
  if (run.progress[0] === 4) {
    run.stage = 'climax';
    run.until = t + 18000;
    return { note: 'The sea pulls back. Reach the reliquary within eighteen seconds.' };
  }
  return { note: 'The ' + key + ' bell sounds. Its note hangs over the nave.' };
}
function glass(run, key) {
  const p = run.progress,
    mirror = mirrors.indexOf(key);
  if (run.stage === 'prelude') {
    if (mirror < 0) return { refusal: 'Align the three lenses to break the ward around the dais.' };
    p[mirror] = (p[mirror] + 1) % 3;
    if (alignment(run.wave).every((n, i) => n === p[i])) {
      run.stage = 'climax';
      run.progress = [3, seed(run.wave) % 3, 0];
      return { note: 'The lenses align. Cassian draws his glass sabre on the dais.' };
    }
    return { note: 'The ' + key + ' lens turns toward ' + directions[p[mirror]] + '.' };
  }
  if (mirror >= 0) {
    if (mirror !== p[1])
      return { hurt: 1, effort: false, note: 'A stray shaft of sunlight grazes your hand.' };
    if (p[2]) return { refusal: 'His guard is already broken. Strike on the dais.' };
    p[2] = 1;
    return { note: 'The beam cuts across Cassian’s guard. Strike now.' };
  }
  if (!p[2])
    return { hurt: 2, effort: false, note: 'Cassian turns your blow aside. Read the glint on his armor.' };
  p[0]--;
  p[1] = (p[1] + 1) % 3;
  p[2] = 0;
  return { won: p[0] === 0, note: 'A plate falls from the rival’s mirrored cuirass.' };
}
function frost(run, key, t) {
  const p = run.progress;
  if (run.stage === 'prelude') {
    if (key !== 'guide') return { refusal: 'Find the missing surveyor at the west wall first.' };
    run.stage = 'climax';
    return { note: 'Edda is free. Her injured leg needs a prepared route to the refuge.' };
  }
  if (key === stops[p[0]]) {
    if (p[1]) return { refusal: 'The way ahead is ready. Lead Edda to it.' };
    p[1] = 1;
    run.until = t + 30000;
    return { note: 'The ' + key + ' is ready. Lead Edda onward before the trail ices over.' };
  }
  if (key !== 'guide' || !p[1]) return { refusal: 'Prepare the next crossing and return to Edda.' };
  p[0]++;
  p[1] = 0;
  run.until = 0;
  return {
    won: p[0] === 3,
    note:
      p[0] === 3
        ? 'Edda reaches the refuge with the survey intact.'
        : 'Edda follows your footsteps to the next shelter.',
  };
}
const scripts = {
  'rootbound-barrow': root,
  'cinder-vault': forge,
  'drowned-abbey': abbey,
  glassdeep: glass,
  frostwound: frost,
};
export function refreshExpeditions(runs, time, newId) {
  let changed = false;
  for (const r of runs) {
    if (
      r.stage !== 'complete' &&
      r.fighters.length &&
      r.fighters.every((f) => time - f.at > 30 * 60 * 1000)
    ) {
      Object.assign(r, clean(r.id, newId), { spoils: r.spoils });
      changed = true;
      continue;
    }
    if (!r.until || time < r.until) continue;
    if (r.stage === 'complete') {
      Object.assign(r, clean(r.id, newId), { spoils: r.spoils });
      changed = true;
      continue;
    }
    r.until = 0;
    if (r.id === 'drowned-abbey') {
      r.stage = 'prelude';
      r.progress = [0, 0, 0];
      r.note = 'The tide reclaims the reliquary.';
    }
    if (r.id === 'rootbound-barrow') {
      if (r.stage === 'prelude') {
        r.progress[0] = 0;
        r.note = 'The roots fall asleep again.';
      } else r.note = 'The Antler King breaks free of its snare.';
    }
    if (r.id === 'frostwound') {
      r.progress[1] = 0;
      r.note = 'The wind seals the crossing. Prepare it again.';
    }
    r.revision++;
    changed = true;
  }
  return changed;
}
export function nextExpeditionIntent(run, station, owner, newId) {
  const fighter = run.fighters.find((f) => f.owner === owner);
  return {
    kind: 'expedition',
    id: station.id,
    wave: run.wave,
    beat: (fighter?.beat || 0) + 1,
    requestId: newId(),
  };
}
export function advanceExpedition(runs, intent, owner, actor, time) {
  const fail = (text) => ({ ok: false, text });
  if (
    intent?.kind !== 'expedition' ||
    typeof intent.id !== 'string' ||
    !token(intent.requestId) ||
    !token(owner) ||
    !token(actor?.characterId) ||
    !canWalk(actor.x, actor.y)
  )
    return fail('Invalid expedition action.');
  const station = adventureEntities(runs).find((e) => e.kind === 'expedition' && e.id === intent.id);
  if (!station) return fail('Unknown station.');
  const run = runs.find((r) => r.id === station.dungeon);
  if (
    run.wave !== intent.wave ||
    !canAct(actor.dead === false, close(actor, station), run.stage !== 'complete')
  )
    return fail('Approach the active station while alive.');
  let fighter = run.fighters.find((f) => f.owner === owner);
  if (fighter && (fighter.character !== actor.characterId || time - fighter.at < RECOVERY))
    return fail('Let the chamber settle before acting again.');
  if (
    !int(intent.beat, 128) ||
    intent.beat !== (fighter?.beat || 0) + 1 ||
    (!fighter && run.fighters.length >= MAX_PARTICIPANTS)
  )
    return fail('Wait for the current expedition turn.');
  const verdict = scripts[run.id](run, station.key, time);
  if (verdict.refusal) return fail(verdict.refusal);
  if (!fighter) {
    fighter = { owner, character: actor.characterId, beat: 0, at: 0, backlash: 0, effort: false };
    run.fighters.push(fighter);
  }
  fighter.at = time;
  fighter.beat++;
  fighter.backlash += verdict.hurt || 0;
  if (verdict.effort !== false) fighter.effort = true;
  run.note = verdict.note;
  run.revision++;
  if (verdict.won) {
    run.stage = 'complete';
    run.until = time + REOPEN;
    run.spoils.push({
      wave: run.wave,
      shares: run.fighters
        .filter((f) => f.effort)
        .map(({ owner, character, backlash }) => ({ owner, character, backlash })),
    });
    run.spoils = run.spoils.slice(-2);
  }
  return { ok: true, text: run.note, dungeon: run.id };
}

const uniqueOwners = (rows) => new Set(rows.map((r) => r.owner)).size === rows.length;
function share(p) {
  return p && token(p.owner) && token(p.character) && int(p.backlash, 10000);
}
export function readExpeditions(value) {
  if (!Array.isArray(value) || value.length !== EXPEDITIONS.length) return null;
  const output = [];
  for (const d of EXPEDITIONS) {
    const r = value.find((v) => v?.id === d.id);
    if (
      !r ||
      !token(r.wave) ||
      !['prelude', 'climax', 'complete'].includes(r.stage) ||
      !Array.isArray(r.progress) ||
      r.progress.length !== 3 ||
      !r.progress.every((v) => int(v, 42)) ||
      !int(r.until) ||
      !int(r.revision) ||
      typeof r.note !== 'string' ||
      r.note.length > 180 ||
      /[\u0000-\u001f]/u.test(r.note) ||
      !Array.isArray(r.fighters) ||
      r.fighters.length > MAX_PARTICIPANTS ||
      !Array.isArray(r.spoils) ||
      r.spoils.length > 2
    )
      return null;
    const limits = {
      'rootbound-barrow': [3, 42, 0],
      'cinder-vault': [4, 2, 0],
      'drowned-abbey': [4, 0, 0],
      glassdeep: r.stage === 'prelude' ? [2, 2, 2] : [3, 2, 1],
      frostwound: [3, 1, 0],
    }[r.id];
    if (
      r.progress.some((n, i) => n > limits[i]) ||
      (r.id === 'frostwound' && r.stage === 'climax' && r.progress[0] === 3)
    )
      return null;
    if (
      !r.fighters.every(
        (f) => share(f) && int(f.beat, 128) && f.beat > 0 && int(f.at) && typeof f.effort === 'boolean',
      ) ||
      !uniqueOwners(r.fighters)
    )
      return null;
    if (
      !r.spoils.every(
        (s) =>
          s &&
          token(s.wave) &&
          Array.isArray(s.shares) &&
          s.shares.length > 0 &&
          s.shares.length <= MAX_PARTICIPANTS &&
          s.shares.every(share) &&
          uniqueOwners(s.shares),
      )
    )
      return null;
    const pick = ({ owner, character, backlash }) => ({ owner, character, backlash });
    output.push({
      id: d.id,
      wave: r.wave,
      stage: r.stage,
      progress: r.progress.slice(),
      until: r.until,
      revision: r.revision,
      note: r.note,
      fighters: r.fighters.map((f) => ({ ...pick(f), beat: f.beat, at: f.at, effort: f.effort })),
      spoils: r.spoils.map((s) => ({ wave: s.wave, shares: s.shares.map(pick) })),
    });
  }
  return output;
}
export function validAdventureJournal(c) {
  const ledger = c.expeditionLedger,
    quests = c.expeditionQuests;
  if (
    ledger !== undefined &&
    (!Array.isArray(ledger) ||
      ledger.length > 50000 ||
      !ledger.every(
        (r) =>
          r &&
          Object.keys(r).every((k) => ['wave', 'paid', 'backlash'].includes(k)) &&
          token(r.wave) &&
          typeof r.paid === 'boolean' &&
          int(r.backlash, 10000),
      ) ||
      new Set(ledger.map((r) => r.wave)).size !== ledger.length)
  )
    return false;
  return (
    quests === undefined ||
    (quests &&
      Object.getPrototypeOf(quests) === Object.prototype &&
      Object.entries(quests).every(
        ([id, q]) =>
          expeditionById.has(id) &&
          q &&
          Object.keys(q).every((k) => ['accepted', 'due', 'completed'].includes(k)) &&
          typeof q.accepted === 'boolean' &&
          typeof q.due === 'boolean' &&
          int(q.completed),
      ))
  );
}
function contract(c, id) {
  c.expeditionQuests ??= {};
  return (c.expeditionQuests[id] ??= { accepted: false, completed: 0, due: false });
}
export function talkToPatron(c, id) {
  const d = expeditionById.get(id),
    q = contract(c, id);
  if (q.due) {
    q.due = false;
    q.accepted = false;
    c.gold += 20;
    return d.patron + ' receives your report and pays the promised 20 gold.';
  }
  if (!q.accepted) {
    q.accepted = true;
    return d.patron + ' commissions “' + d.title + '.” Return with your report for 20 gold. ' + d.brief;
  }
  return d.patron + ': ' + d.brief;
}
export function settleExpeditions(runs, owner, c) {
  const messages = [];
  let harm = 0,
    changed = false;
  function receipt(run, wave, share, victory) {
    if (!share) return;
    const ledger = (c.expeditionLedger ??= []);
    let row = ledger.find((r) => r.wave === wave);
    if (!row) {
      row = { wave, backlash: 0, paid: false };
      ledger.push(row);
      changed = true;
    }
    if (share.backlash > row.backlash) {
      harm += share.backlash - row.backlash;
      row.backlash = share.backlash;
      changed = true;
    }
    if (!victory || row.paid) return;
    const d = expeditionById.get(run.id),
      q = contract(c, d.id);
    row.paid = true;
    q.completed++;
    if (q.accepted) q.due = true;
    c.bank.gold += d.gold;
    c.bank.items[d.prize] = (c.bank.items[d.prize] || 0) + 1;
    messages.push(
      d.name +
        ' is complete. Your bank received ' +
        d.gold +
        ' gold and its expedition treasure.' +
        (q.due ? ' Report to ' + d.patron + ' in ' + d.town + '.' : ''),
    );
    changed = true;
  }
  for (const r of runs) {
    for (const s of r.spoils)
      receipt(
        r,
        s.wave,
        s.shares.find((f) => own(f, owner, c)),
        true,
      );
    receipt(
      r,
      r.wave,
      r.fighters.find((f) => own(f, owner, c)),
      false,
    );
  }
  return { changed, harm, messages };
}
