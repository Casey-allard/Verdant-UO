import { migrateTownRecord } from './town-migration.js';
import { answerSpeech, citizenName } from './townsfolk.js';
import {freshHunts,fitHunt,huntDefinition,readHunts,refreshHunts,huntIntent,acceptHuntStrike,settleHunts} from './hunts.js';
import { atDoor, cottageId, mayEnter, onCottage, ownsDoor, readCottages, updateCottages } from './housing.js';
import { expeditionById } from './adventures.js';
import { advanceExpedition, adventureEntities, expeditionCards, expeditionHint, freshExpeditions, nextExpeditionIntent, readExpeditions, refreshExpeditions, settleExpeditions, talkToPatron } from './expeditions.js';
import { observeLandmark,exploreAction } from './exploration.js';
import { contractAction,contractBoard,recordBounty,recordProduction,marketAt,passages,arrivalAt,towns } from './commerce.js';
import { findPath, canStep } from './navigation.js';
import { portableExchanges, canRestoreExchanges } from './trade-record.js';
import { frontierRecord } from './frontier.js';
import { validateCharacterRecord } from './backup-record.js';
import { customizationError, customProfession } from './creation-rules.js';
import { TEMPLATES, ITEMS, RECIPES, SPELLS, SKILLS, STOCK, GUIDES } from './catalog.js';
import { spawn, canWalk, getRegion, mapEntities, terrainAt,isGuarded } from './map.js';
import {
  carriedRunes,
  selectedRune,
  readGate,
  gateEnds,
  travel,
  poison,
  poisonDamage,
  spellProblem,
  applySpell,
} from './magery.js';
import { BERTHS, canSail, nearbyBerth } from './sailing.js';
import { canAct, skillAdvance, canTransfer } from './kernel.js';
import {
  SENTINEL,
  STRIKE_INTERVAL,
  freshEncounter,
  sentinelEntity,
  nextStrike,
  strikeSeal,
  awakenSentinel,
  readEncounter,
  settleEncounter,
} from './encounter.js';
export { TEMPLATES, ITEMS, RECIPES, SPELLS, SKILLS, STOCK, GUIDES };

const MAX_CHARACTERS = 5;
const MAX_LOG = 100;
const legacyMobIds = new Set(['grey-wolf','crypt-warden','cellar-rat','stray-sheep']);
const MAX_DEPLETIONS=128;
const REACH = 1;
const HARVEST = {
  herb:{tool:null,item:'ginseng',skill:'Camping',verb:'gather',delay:18000},
  tree: { tool: 'hatchet', item: 'log', skill: 'Lumberjacking', verb: 'cut', delay: 12000 },
  ore: { tool: 'pickaxe', item: 'ore', skill: 'Mining', verb: 'mine', delay: 16000 },
  fish: { tool: 'pole', item: 'fish', skill: 'Fishing', verb: 'catch', delay: 10000 },
  sheep: { tool: 'shears', item: 'wool', skill: 'Tailoring', verb: 'shear', delay: 18000 },
};
const CREATURES = {
  rat: { hp: 9, damage: 2, gold: 4, drop: 'hide' },
  wolf: { hp: 20, damage: 3, gold: 7, drop: 'hide' },
  skeleton: { hp: 32, damage: 4, gold: 13, drop: 'bone' },
  boar:{hp:24,damage:4,gold:11,drop:'hide'}, bandit:{hp:33,damage:5,gold:19,drop:'arrow'},
  golem:{hp:52,damage:7,gold:28,drop:'ore'}, wraith:{hp:40,damage:6,gold:25,drop:'bone'},
  harpy:{hp:30,damage:5,gold:21,drop:'arrow'}, spider:{hp:24,damage:3,gold:14,drop:'spiderSilk'},
  troll:{hp:48,damage:7,gold:24,drop:'hide'},iceWolf:{hp:36,damage:6,gold:16,drop:'hide'},
};
const nextId = () =>
  globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36);
const distance = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const cap = (value, min, max) => Math.max(min, Math.min(max, value));
const positiveInt = (n) => Number.isSafeInteger(n) && n > 0 && n <= 999999;
const hasItems = (bag, items) => Object.entries(items).every(([id, n]) => canTransfer(bag[id] || 0, n));
function transfer(bag, items, sign = 1) {
  for (const [key, n] of Object.entries(items)) {
    const value = (bag[key] || 0) + n * sign;
    if (value > 0) bag[key] = value;
    else delete bag[key];
  }
}
function defaultStorage() {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}
function freshEntities() {
  return mapEntities.map((e) => {
    if (e.kind !== 'enemy') return { ...e, name: citizenName(e), alive: true };
    const hp = (CREATURES[e.species] || CREATURES.rat).hp+(e.veteran?10:0);
    return { ...e, hp, maxHp: hp, alive: true, homeX: e.x, homeY: e.y, nextAttack: 0 };
  });
}
function makeCharacter(name, template, appearance) {
  const { str, dex, int } = template.stats;
  return {
    id: nextId(),
    name,
    template: template.id,
    appearance,
    stats: { ...template.stats },
    x: spawn.x,
    y: spawn.y,
    hp: str,
    maxHp: str,
    stamina: dex,
    maxStamina: dex,
    mana: int,
    maxMana: int,
    dead: false,
    gold: 35,
    inventory: { hatchet: 1, pole: 1, bandage: 3, bread: 2, ...template.pack },
    equipment: { weapon: template.weapon, armor: template.armor, offhand: template.offhand || null },
    skills: Object.fromEntries(SKILLS.map((skill) => [skill, template.skills[skill] || 0])),
    bank: { gold: 0, items: {} },
    pet: null,
    house: null,
    goals: {},
    kills: 0,
    createdAt: Date.now(),
  };
}
export function createGame({
  storage = defaultStorage(),
  identity = 'local',
  rng = Math.random,
  now = Date.now,
} = {}) {
  let c = null,
    entities = freshEntities(),
    corpses = [],
    log = [],
    context = null;
  let target = null,
    warMode = false,
    path = [],
    queued = null,
    attackId = null;
  let stepBank = 0,
    regenBank = 0,
    aiBank = 0,
    saveBank = 0,
    tick = 0,
    clock = 0,
    nextSwing = 0,
    nextSpell = 0,
    nextBandage = 0,
    nextAid = 0,
    nextTame = 0;
  let lastTick = now(),
    dirty = false,
    persistenceWarning = !storage,
    host = true,
    sendIntent = null,
    pendingHarvest = null;
  const memory = new Map(),
    listeners = new Set();
  let sessionOnly = !storage;
  let nodes = new Map();
  let encounter = loadEncounter(),
    receivedEncounter = false;
  function loadHunts(){return readHunts(read('hunts',null))||freshHunts(nextId,now());}
  let hunts=loadHunts(),receivedHunts=false,lastHuntRequest=-Infinity;
  let lastSealRequest = -Infinity;
  let expeditions=loadExpeditions(), receivedExpeditions=false, lastExpeditionRequest=-Infinity;
  function loadExpeditions(){return readExpeditions(read('expeditions',null))||freshExpeditions(nextId);}
  function loadEncounter() {
    return readEncounter(read('sentinel', null)) || freshEncounter(nextId(), now());
  }
  function key(suffix) {
    return 'verdant-uo:v1:' + encodeURIComponent(identity) + ':' + suffix;
  }
  function storageUnavailable() {
    // Keep playing this session without overwriting a roster we could not read.
    sessionOnly = true;
    persistenceWarning = true;
  }
  function read(suffix, fallback) {
    const id = key(suffix);
    if (!sessionOnly) {
      try {
        const raw = storage.getItem(id);
        if (raw == null) {
          memory.delete(id);
          return fallback;
        }
        const value = JSON.parse(raw);
        memory.set(id, raw);
        return value;
      } catch {
        storageUnavailable();
      }
    }
    const raw = memory.get(id);
    return raw == null ? fallback : JSON.parse(raw);
  }
  function write(suffix, value) {
    const id = key(suffix),
      text = JSON.stringify(value);
    memory.set(id, text);
    if (!sessionOnly) {
      try {
        storage.setItem(id, text);
      } catch {
        storageUnavailable();
      }
    }
  }
  function message(text, kind = 'system') {
    const entry = { id: ++tick, time: now(), text, kind };
    log.push(entry);
    if (log.length > MAX_LOG) log.shift();
    dirty = true;
    return { ok: true, message: text };
  }
  function fail(text) {
    message(text, 'notice');
    return { ok: false, message: text };
  }
  let peerGates = [];
  function setTravelGates(peers) {
    peerGates = peers
      .slice(0, 16)
      .map((p) => ({ owner: p.id, gate: readGate(p.gate, now()) }))
      .filter((p) => p.gate && typeof p.owner === 'string');
  }
  function activeGateEnds() {
    const time = now();
    return [
      ...gateEnds(c?.gate, time, identity),
      ...peerGates.flatMap((p) => gateEnds(p.gate, time, p.owner)),
    ];
  }
  let cottages = [], insideCottage = null;
  function cottageEntity(p) {
    return { id:cottageId(p), kind:'house', name:p.ownerName+'’s cottage', x:p.x, y:p.y, alive:true, door:true };
  }
  function checkVisitor() {
    if (!c || c.sailing || c.transit) return;
    if (!insideCottage) {
      const occupied = cottages.find(plot => onCottage(plot,c.x,c.y));
      if (occupied) { c.x = occupied.x; c.y = occupied.y + 1; stop(); }
      return;
    }
    const old = insideCottage, plot = cottages.find(p => cottageId(p) === cottageId(old));
    if (c.x !== old.x || c.y !== old.y) { insideCottage = null; return; }
    if (!plot || !mayEnter(plot,identity,c.id)) {
      c.y = old.y + 1; insideCottage = null; stop();
      message('Your guest access ended. You step outside the cottage.', 'world');
    }
  }
  function getCottages() {
    return { plots:structuredClone(cottages), owner:identity,
      inside:insideCottage && c?.x === insideCottage.x && c?.y === insideCottage.y ? cottageId(insideCottage) : null };
  }
  function housingAction(op, {x,y,guest} = {}) {
    if (!c || c.dead || c.transit || c.sailing) return {ok:false,message:'Visit the cottage on foot in living form.'};
    const plot = cottages.find(p => p.x === x && p.y === y);
    if (op === 'enter' || op === 'leave') {
      if (!plot) return {ok:false,message:'This plot has no registered door.'};
      if (op === 'enter') {
        if (!canAct(!c.dead,atDoor(c,plot),mayEnter(plot,identity,c.id))) return {ok:false,message:'Stand at the south door with an invitation from the owner.'};
        stop(); c.x = x; c.y = y; insideCottage = plot;
      } else {
        if (!insideCottage || insideCottage.x !== x || insideCottage.y !== y || c.x !== x || c.y !== y)
          return {ok:false,message:'You are already outside.'};
        stop(); c.x = x; c.y = y + 1; insideCottage = null;
      }
      const result = message(op === 'enter' ? 'You enter '+plot.ownerName+'’s cottage.' : 'You step out onto the threshold.', 'world');
      save(); emit(); return result;
    }
    if (!['register','grant','revoke'].includes(op) || !c.house || c.house.x !== x || c.house.y !== y || !atDoor(c,c.house))
      return {ok:false,message:'Stand on the tile south of your own cottage door.'};
    const request = {kind:'cottage',op,x,y,requestId:nextId(),...(guest?{guest, revision:plot?.revision}:{})};
    const actor = {...c,characterId:c.id};
    if (!updateCottages(cottages,request,identity,actor))
      return {ok:false,message:'The plot, owner or guest list does not permit this change.'};
    if (host) {
      applyWorldIntent(request,identity,actor); return {ok:true,message:'The cottage register has been updated.'};
    }
    return sendIntent?.(request) ? {ok:true,message:'Sent to the steward. The door sign updates after confirmation.'} :
      {ok:false,message:'The steward is unavailable.'};
  }
  let changedActors=new Set(entities.filter(e=>legacyMobIds.has(e.id)));
  let routeTitle='',lastSurveyTile=-1, transitUiAt=0;
  let indexedEntities=null,sectorEntities,entityLookup;
  function districtIndex(){
    if(indexedEntities===entities)return;
    indexedEntities=entities;sectorEntities=new Map();entityLookup=new Map();
    for(const e of entities){
      entityLookup.set(e.id,e);
      const k=((e.homeX??e.x)>>5)+32*((e.homeY??e.y)>>5);
      if(!sectorEntities.has(k))sectorEntities.set(k,[]);
      sectorEntities.get(k).push(e);
    }
  }
  function localEntities(center,radius=48){
    if(!center)return [];
    districtIndex();
    const results=new Set();
    // Creatures roam up to seven tiles from their homes. Include the bordering patrol cells.
    for(let sy=Math.max(0,(center.y-radius-8)>>5);sy<=Math.min(31,(center.y+radius+8)>>5);sy++)
      for(let sx=Math.max(0,(center.x-radius-8)>>5);sx<=Math.min(31,(center.x+radius+8)>>5);sx++)
        for(const e of sectorEntities.get(sx+sy*32)||[])if(distance(e,center)<=radius)results.add(e);
    if(c?.pet&&distance(c.pet,center)<=radius)results.add(c.pet);
    if(c?.house&&distance(c.house,center)<=radius)results.add(c.house);
    for (const plot of cottages) {
      if (distance(plot,center) <= radius && !(ownsDoor(plot,identity,c?.id) && c?.house?.x === plot.x && c?.house?.y === plot.y))
        results.add(cottageEntity(plot));
    }
    return [...results];
  }
  function surveyArrival(){
    if(!c||c.transit)return;
    const tile=c.y*1024+c.x;
    if(tile!==lastSurveyTile){lastSurveyTile=tile;observeLandmark(c);}
  }
  function currentJourney(){
    if(c?.transit){
      const t=c.transit,to=towns().find(town=>town.id===t.to);
      return {mode:t.mode,title:(t.mode==='ferry'?'Ferry':'Coach')+' to '+to.name,destination:{x:to.x,y:to.y},remainingMs:Math.max(0,t.until-now()),totalMs:t.until-t.start};
    }
    if(path.length)return {mode:c?.sailing?'sail':'walk',title:routeTitle||queued&&find(queued.id)?.name||(c?.sailing?'Sailing':'Traveling on foot'),destination:path[0],remainingTiles:path.length};
    return null;
  }
  function state() {
    const runes = carriedRunes(c);
    return {
      character: c,
      player: c,
      market:c&&!c.transit?marketAt(station('vendor')):null,
      journey:currentJourney(),
      hunts: hunts.map(fitHunt),
      entities: [...localEntities(c), ...hunts.map(fitHunt).filter(b=>c&&distance(c,b)<=48), sentinelEntity(encounter), ...activeGateEnds(),...adventureEntities(expeditions).filter(e=>c&&distance(c,e)<=48)],
      expeditions:expeditionCards(expeditions,c,now()),
      runes,
      selectedRune: c ? selectedRune(c, runes)?.id : null,
      corpses,
      log,
      context,
      target,
      selectedId: target,
      warMode,
      region: c ? getRegion(c.x, c.y) : '',
      tick,
      goals: GUIDES,
      persistenceWarning,
    };
  }
  function emit() {
    for (const fn of listeners) fn(state());
  }
  function save() {
    if (!c) return;
    write('char:' + c.id, {
      v: 1,
      c: insideCottage && c.x === insideCottage.x && c.y === insideCottage.y ? { ...c, y:c.y + 1 } : c,
      corpses,
      log,
      entities: [...changedActors]
        .filter((e) => {
          const changed=legacyMobIds.has(e.id)||!e.alive||!!e.effects||e.hp<e.maxHp||e.x!==e.homeX&&e.kind==='enemy'||e.y!==e.homeY&&e.kind==='enemy';
          if(!changed)changedActors.delete(e);return changed;
        })
        .map((e) => ({
          id: e.id,
          alive: e.alive,
          hp: e.hp,
          x: e.x,
          y: e.y,
          respawnAt: e.respawnAt || 0,
          ...(e.effects ? { effects: e.effects } : {}),
        })),
      nodes: activeDepletions(),
    });
    dirty = false;
  }
  function editExchange(mutate) {
    if (!c || sessionOnly)
      return { ok: false, message: 'Player exchanges need a durable character save.' };
    const before = {
      exchanges: structuredClone(c.exchanges || []),
      inventory: { ...c.inventory },
      gold: c.gold,
      equipment: { ...c.equipment },
      log: [...log],
      tick,
    };
    c.exchanges ??= [];
    let result;
    try {
      result = mutate(c);
      if (!result?.ok) throw Error(result?.message || 'The exchange could not be changed.');
      tidyEquipment();
      if (result.journal) message(result.journal, 'trade');
      save();
      if (sessionOnly) throw Error('The trade could not be saved. Your previous balances are intact.');
    } catch (error) {
      Object.assign(c, {
        exchanges: before.exchanges,
        inventory: before.inventory,
        gold: before.gold,
        equipment: before.equipment,
      });
      log = before.log;
      tick = before.tick;
      if (sessionOnly) save();
      return { ok: false, message: error.message };
    }
    emit();
    return result;
  }
  function listCharacters() {
    const roster = read('roster', []);
    const ids = new Set(Array.isArray(roster) ? roster : []);
    // A character record is authoritative even if the page closed before indexing it.
    const prefix = key('char:');
    if (!sessionOnly && typeof storage.key === 'function') {
      try {
        for (let i = 0; i < storage.length; i++) {
          const item = storage.key(i);
          if (item?.startsWith(prefix)) ids.add(item.slice(prefix.length));
        }
      } catch {
        storageUnavailable();
      }
    }
    if (sessionOnly)
      for (const item of memory.keys()) {
        if (item.startsWith(prefix)) ids.add(item.slice(prefix.length));
      }
    return [...ids].flatMap((id) => {
      const saved = read('char:' + id, null)?.c;
      return saved
        ? [
            {
              id,
              name: saved.name,
              template: saved.template,
              stats: saved.stats,
              appearance: saved.appearance,
              dead: saved.dead,
            },
          ]
        : [];
    });
  }
  function reset() {
    c = null; insideCottage = null;
    lastSurveyTile=-1;
    entities = freshEntities();
    changedActors=new Set(entities.filter(e=>legacyMobIds.has(e.id)));
    corpses = [];
    log = [];
    context = null;
    target = null;
    warMode = false;
    lastSealRequest = -Infinity;
    path = [];
    queued = null;
    attackId = null;
    pendingHarvest = null;
    nodes = new Map();
    clock = 0;
    nextSwing = 0;
    nextSpell = 0;
    nextBandage = 0;
    nextAid = 0;
    nextTame = 0;
    stepBank = 0;
    regenBank = 0;
    aiBank = 0;
    saveBank = 0;
    lastTick = now();
    tick = 0;
    dirty = false;
  }
  function createCharacter(options = {}) {
    const rawName = String(options.name || '');
    const name = rawName.trim().replace(/\s+/g, ' ');
    const template = TEMPLATES.find((t) => t.id === String(options.template || 'warrior').toLowerCase());
    const roster = listCharacters();
    if (
      !template ||
      !name ||
      [...name].length > 24 ||
      /[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u.test(rawName)
    )
      return fail('Choose a name of 1–24 letters and a starting profession.');
    if (options.custom != null) {
      const issue = customizationError(options.custom);
      if (issue) return fail(issue);
    }
    const home=towns().find(town=>town.id===(options.home||'greyhaven'));
    if(!home)return fail('Choose a town from the atlas.');
    if (roster.length >= MAX_CHARACTERS) return fail('All five character slots are occupied.');
    if (roster.some((s) => s.name.toLocaleLowerCase() === name.toLocaleLowerCase()))
      return fail('This name is already in your roster.');
    if (c) save();
    reset();
    c = makeCharacter(name, customProfession(template, options.custom), options.appearance || {});
    if(home.id!=='greyhaven'){const start=arrivalAt(home.id);if(start)Object.assign(c,start);}
    surveyArrival();
    c.custom = options.custom != null;
    c.skillLocks = {};
    message(home.id==='greyhaven'?'You arrive at Greyhaven Harbor. The sound of hammers carries over the water.':'You arrive at '+home.name+'. '+home.description,'world');
    message('Click a person or resource to approach. Open your backpack for supplies.', 'hint');
    save();
    write('roster', [...roster.map((s) => s.id), c.id]);
    write('last', c.id);
    emit();
    return { ok: true, character: c, id: c.id };
  }
  async function createCharacterSafely(options) {
    const owner = identity;
    const create = () =>
      owner === identity
        ? createCharacter(options)
        : { ok: false, message: 'The active identity changed.' };
    if (globalThis.navigator?.locks) return navigator.locks.request(key('roster-edit'), create);
    return create();
  }
  function selectCharacter(id) {
    const record = read('char:' + id, null);
    if (!record?.c || !listCharacters().some((s) => s.id === id))
      return { ok: false, message: 'Character not found.' };
    if (c) save();
    // Read again after saving when re-selecting the active character.
    const stored = read('char:' + id, record);
    const s = migrateTownRecord(stored);
    if (!(s.c.sailing ? canSail(s.c.x, s.c.y) : canWalk(s.c.x, s.c.y)))
      return fail('This character has an invalid saved position.');
    reset();
    c = s.c;
    for (const skill of SKILLS) c.skills[skill] ??= 0;
    c.skillLocks ??= {};
    if (c.house) entities.push(c.house);
    if (c.pet) {
      c.pet.nextAttack = 0;
      entities.push(c.pet);
    }
    corpses = Array.isArray(s.corpses) ? s.corpses : [];
    log = Array.isArray(s.log) ? s.log.slice(-MAX_LOG) : [];
    tick = Math.max(0, ...log.map((l) => Number(l.id) || 0));
    for (const saved of s.entities||[]) {
      const e=find(saved.id);
      if(!e||!['enemy','sheep'].includes(e.kind))continue;
      changedActors.add(e);
      if (e.kind === 'sheep') {
        if (saved?.alive === false && saved.respawnAt > now()) {
          e.alive = false;
          e.respawnAt = saved.respawnAt;
        }
        continue;
      }
      if (e.kind !== 'enemy') continue;
      if (saved && Number.isFinite(saved.hp)) {
        if (saved.effects) e.effects = saved.effects;
        e.hp = cap(saved.hp, 0, e.maxHp);
        e.alive = e.hp > 0;
        e.respawnAt = saved.respawnAt || 0;
        if (canWalk(saved.x, saved.y)) {
          e.x = saved.x;
          e.y = saved.y;
        }
      }
    }
    applyNodes(s.nodes);
    finishPassage();surveyArrival();
    settleSentinel();settleAdventures();collectHunts();
    if (s !== stored) save();
    write('last', id);
    emit();
    return { ok: true, character: c };
  }
  function backupRecord(owner, id) {
    if (owner !== identity) throw new Error('The active Prism ID changed.');
    if (c?.id === id) save();
    const record = read('char:' + id, null);
    if (!record || record.c?.id !== id) throw new Error('Character not found.');
    if (!portableExchanges(record.c.exchanges))
      throw new Error('Resolve outstanding player trades before exporting this character.');
    record.c.frontier = frontierRecord(owner, record.c, storage, now());
    return validateCharacterRecord(record);
  }
  function previewRestore(owner, record) {
    if (owner !== identity) throw new Error('The active Prism ID changed.');
    validateCharacterRecord(record);
    const { id, name } = record.c;
    if (c?.id === id)
      throw new Error('Return to the Character Hall before replacing the character you are playing.');
    const roster = listCharacters(),
      previous = read('char:' + id, null);
    if (!canRestoreExchanges(previous?.c?.exchanges, record.c.exchanges))
      throw new Error('This backup cannot replace a pending or newer player trade.');
    if (!previous && roster.length >= MAX_CHARACTERS)
      throw new Error('All five character slots are occupied.');
    if (roster.some((row) => row.id !== id && row.name.toLocaleLowerCase() === name.toLocaleLowerCase()))
      throw new Error('Another character in this roster already has that name.');
    if (sessionOnly) throw new Error('Allow persistent site storage before restoring a character.');
    return {
      previousName: previous?.c?.name || null,
      expected: previous ? JSON.stringify(previous) : null,
    };
  }
  async function restoreRecord(owner, record, { expected, replace = false } = {}) {
    record = validateCharacterRecord(record);
    const id = record?.c?.id;
    const validateTarget = () => {
      const preview = previewRestore(owner, record);
      if (preview.expected !== expected)
        throw new Error('The local character changed. Inspect the backup again.');
      if (preview.previousName && !replace)
        throw new Error('Confirm replacement of the existing character.');
    };
    validateTarget();
    const commit = () => {
      validateTarget();
      const roster = listCharacters().map((row) => row.id);
      const prior = read('char:' + id, null)?.c;
      const incoming = frontierRecord(owner, record.c, storage, now()),
        local = prior ? frontierRecord(owner, prior, storage, now()) : incoming;
      const frontier = {
        murders: Math.max(local.murders, incoming.murders),
        until: Math.max(local.until, incoming.until),
        detained: Math.max(local.detained, incoming.detained),
      };
      const target = key('char:' + id),
        payload = JSON.stringify({ ...record, c: { ...record.c, frontier } });
      // One atomic localStorage write commits the entire character. Roster discovery repairs an interrupted index update.
      try {
        storage.setItem(target, payload);
      } catch {
        throw new Error('Storage is full or unavailable. The saved character could not be written.');
      }
      memory.set(target, payload);
      if (!roster.includes(id)) write('roster', [...roster, id]);
      emit();
      return { id, name: record.c.name };
    };
    if (!globalThis.navigator?.locks) return commit();
    return navigator.locks.request(key('roster-edit'), () =>
      navigator.locks.request('shards-of-verdant:' + id, { ifAvailable: true }, (lock) => {
        if (!lock) throw new Error('Close the other tab playing this character before restoring it.');
        return commit();
      }),
    );
  }
  function removeCharacter(id) {
    const roster = listCharacters();
    if (!roster.some((s) => s.id === id)) return false;
    if (!portableExchanges(read('char:' + id, null)?.c?.exchanges)) return false;
    if (c?.id === id) reset();
    const ids = roster.map((s) => s.id).filter((n) => n !== id);
    write('roster', ids);
    write('char:' + id, null);
    if (read('last', null) === id) write('last', null);
    emit();
    return true;
  }
  async function retireCharacter(id, expectedName) {
    const retire = () => {
      const record = read('char:' + id, null);
      if (!record || record.c?.name !== expectedName)
        return { ok: false, message: 'The character or name has changed.' };
      if (!portableExchanges(record.c.exchanges))
        return { ok: false, message: 'Settle this character’s player trades before retirement.' };
      if (!removeCharacter(id))
        return { ok: false, message: 'The character is no longer in the roster.' };
      return { ok: true };
    };
    if (!globalThis.navigator?.locks) return retire();
    return navigator.locks.request(key('roster-edit'), () =>
      navigator.locks.request('shards-of-verdant:' + id, { ifAvailable: true }, (lock) =>
        lock
          ? retire()
          : { ok: false, message: 'Leave the realm in the tab playing this character first.' },
      ),
    );
  }
  function setIdentity(value) {
    const next = String(value || 'local');
    if (next === identity) return;
    save();
    reset();
    identity = next; cottages = [];
    encounter = loadEncounter();
    expeditions=loadExpeditions();receivedExpeditions=false;hunts=loadHunts();receivedHunts=false;
    emit();
  }
  function complete(id) {
    if (!c.goals[id]) {
      c.goals[id] = true;
      const task = GUIDES.find((g) => g.id === id);
      if (task) message('Journal updated · ' + task.name, 'skill');
    }
  }
  function increaseSkill(skill) {
    if ((c.skillLocks?.[skill] || 'up') !== 'up') return false;
    const tenth = Math.round((c.skills[skill] || 0) * 10);
    const total = Object.values(c.skills).reduce((sum, n) => sum + Math.round(n * 10), 0);
    const donor =
      total === 7000
        ? Object.keys(c.skills).find((s) => c.skillLocks?.[s] === 'down' && c.skills[s] > 0)
        : null;
    const next = skillAdvance(tenth, total - (donor ? 1 : 0));
    if (next === tenth) return false;
    if (donor) c.skills[donor] = (Math.round(c.skills[donor] * 10) - 1) / 10;
    c.skills[skill] = next / 10;
    return true;
  }
  function setSkillLock(skill, mode) {
    if (!SKILLS.includes(skill) || !['up', 'down', 'locked'].includes(mode))
      return fail('Choose a skill and its gain setting.');
    c.skillLocks ??= {};
    c.skillLocks[skill] = mode;
    return message(
      skill +
        {
          up: ' can increase with practice.',
          down: ' can decrease to make room at the skill cap.',
          locked: ' will stay at its present value.',
        }[mode],
      'skill',
    );
  }
  function train(skill, stat) {
    if (rng() > 0.72) return;
    if (increaseSkill(skill)) {
      message(skill + ' improves to ' + c.skills[skill].toFixed(1) + '.', 'skill');
      if (
        stat &&
        rng() < 0.06 &&
        c.stats[stat] < 100 &&
        Object.values(c.stats).reduce((a, b) => a + b, 0) < 225
      ) {
        c.stats[stat]++;
        c.maxHp = c.stats.str;
        c.maxStamina = c.stats.dex;
        c.maxMana = c.stats.int;
        message(
          { str: 'Strength', dex: 'Dexterity', int: 'Intelligence' }[stat] + ' increases.',
          'skill',
        );
      }
    }
  }
  function onFootprint(h, x, y) {
    return h && x >= h.x - 1 && x <= h.x && y >= h.y - 1 && y <= h.y;
  }
  function landWalkable(x, y) {
    return canWalk(x, y) && !onFootprint(c?.house, x, y) && !cottages.some(p => onCottage(p,x,y));
  }
  function walkable(x, y) {
    return c?.sailing ? canSail(x, y) : landWalkable(x, y);
  }
  function routeFor(start, goal, reach) {
    return findPath(start, goal, reach, start === c ? walkable : landWalkable, start===c && c.sailing?'sea':'road');
  }
  function approach(e, reach, action) {
    if (distance(c, e) <= reach) {
      stop();
      return action();
    }
    const route = routeFor(c, e, reach);
    if (!route) return fail('You cannot reach that from here.');
    path = route.reverse();
    routeTitle=e.name;
    queued = { id: e.id, reach, action };
    attackId = null;
    context = null;
    return { ok: true, walking: true };
  }
  function find(id) {
    if(huntDefinition(id))return fitHunt(hunts.find(r=>r.id===id));
    if (typeof id === 'string' && id.startsWith('cottage-')) {
      const p = cottages.find(h => cottageId(h) === id); if (p) return cottageEntity(p);
    }
    if (typeof id === 'string' && id.startsWith('gate-'))
      return activeGateEnds().find((g) => g.id === id);
    if(typeof id==='string'&&id.includes('.')){
      const landmark=adventureEntities(expeditions).find(e=>e.id===id);
      if(landmark)return landmark;
    }
    if (id === SENTINEL.id) return sentinelEntity(encounter);
    districtIndex();return (c?.pet?.id===id?c.pet:null)||(c?.house?.id===id?c.house:null)||entityLookup.get(id)||corpses.find((e) => e.id === id);
  }
  function stop() {
    routeTitle='';
    path = [];
    queued = null;
    attackId = null;
  }
  function moveTo(x, y, title) {
    if (!Number.isInteger(x) || !Number.isInteger(y) || !walkable(x, y))
      return fail('That ground is impassable.');
    const route = routeFor(c, { x, y }, 0);
    if (!route) return fail('You cannot find a path there.');
    stop();
    path = route.reverse();
    routeTitle=typeof title==='string'?title.slice(0,100):'';
    context = null;
    return { ok: true };
  }
  function walk(dx, dy) {
    if (
      ![dx, dy].every((v) => Number.isInteger(v) && Math.abs(v) <= 1) ||
      !canStep(c.x, c.y, dx, dy, walkable)
    )
      return { ok: false, message: 'The way is blocked.' };
    const from = getRegion(c.x, c.y);
    c.x += dx;
    c.y += dy;
    c.facing = [dx, dy];
    dirty = true;
    if (c.pet?.aboard) {
      c.pet.x = c.x;
      c.pet.y = c.y;
    }
    surveyArrival();
    if (from !== getRegion(c.x, c.y)) message('You enter ' + getRegion(c.x, c.y) + '.', 'world');
    const active = context && find(context.id);
    if (active && distance(c, active) > REACH) context = null;
    return { ok: true };
  }
  function sail(id) {
    if (c.dead) return fail('A spirit cannot take the helm.');
    const berth = nearbyBerth(c, id);
    if (!berth)
      return fail('Bring the skiff alongside a marked wharf, or stand beside its mooring to board.');
    stop();
    context = null;
    target = null;
    warMode = false;
    if (c.sailing) {
      c.sailing = false;
      Object.assign(c, berth.land);
      if (c.pet?.aboard) {
        delete c.pet.aboard;
        Object.assign(c.pet, berth.land);
      }
      return message('You make fast at ' + berth.name + ' and step ashore.', 'world');
    }
    if (c.pet && c.pet.command !== 'stay' && distance(c, c.pet) <= 2) {
      c.pet.aboard = true;
      c.pet.attackId = null;
    }
    c.sailing = true;
    Object.assign(c, berth.water);
    const other = BERTHS.find((b) => b.id !== berth.id);
    return message(
      'You take the helm. Steer over open water to ' +
        other.name +
        ' (' +
        other.land.x +
        ', ' +
        other.land.y +
        '), then click the mooring to land.',
      'world',
    );
  }
  function grantHarvest(e) {
    const spec = HARVEST[e.kind];
    const item=e.kind==='herb'&&ITEMS[e.yieldItem]?.type==='reagent'?e.yieldItem:spec.item;
    const amount = rng() < 0.35 ? 2 : 1;
    if (e.id === 'pearl-bank') {
      transfer(c.inventory, { pearl: 1 });
      message('You pry a black pearl from an oyster.', 'loot');
    }
    transfer(c.inventory, { [item]: amount });
    c.stamina = Math.max(0, c.stamina - 1);
    train(spec.skill, e.kind === 'fish' ? 'dex' : 'str');
    complete('gather');
    return message('You ' + spec.verb + ' ' + amount + ' × ' + ITEMS[item].name + '.', 'loot');
  }
  function claimNode(e, owner, requestId) {
    if ((nodes.get(e.id)?.readyAt || 0) > now()) return false;
    if(nodes.size>=MAX_DEPLETIONS){advanceSharedWorld();if(nodes.size>=MAX_DEPLETIONS&&!nodes.has(e.id))return false;}
    const node = { id: e.id, readyAt: now() + HARVEST[e.kind].delay, owner, requestId };
    nodes.set(e.id, node);
    e.readyAt = node.readyAt;
    dirty = true;
    return true;
  }
  function harvest(e) {
    const rule = HARVEST[e.kind];
    if (!canAct(!c.dead, distance(e, c) <= REACH, (nodes.get(e.id)?.readyAt || 0) <= now()))
      return fail('This resource needs time to replenish.');
    if (rule.tool && !c.inventory[rule.tool])
      return fail('You need ' + ITEMS[rule.tool].name.toLowerCase() + ' to work here.');
    if (c.stamina <= 0) return fail('You need a moment to catch your breath.');
    const requestId = nextId();
    if (host) {
      if (!claimNode(e, identity, requestId)) return fail('This resource is depleted.');
      return grantHarvest(e);
    }
    if (pendingHarvest) return fail('Your previous harvest is still being resolved.');
    if (typeof sendIntent !== 'function') return fail('Waiting for the shard steward.');
    pendingHarvest = { id: e.id, requestId, at: now() };
    sendIntent({ kind: 'harvest', id: e.id, requestId });
    return { ok: true, pending: true };
  }
  function setWorldAuthority(isHost, send) {
    if (host !== !!isHost) pendingHarvest = null;
    host = !!isHost;
    sendIntent = typeof send === 'function' ? send : null;
    receivedEncounter = false;receivedExpeditions=false;receivedHunts=false;lastHuntRequest=-Infinity;lastExpeditionRequest=-Infinity;
  }
  function activeDepletions(){
    const time=now();
    return [...nodes.values()].filter(n=>n.readyAt>time).map(n=>({...n}));
  }
  function getSharedWorld() {
    return {
      v: 1,
      cottages: structuredClone(cottages),
      hunts:structuredClone(hunts),
      sentinel: readEncounter(encounter),
      expeditions:structuredClone(expeditions),
      nodes: activeDepletions(),
    };
  }
  // The always-on operator loads this record before admitting peers. Validate every
  // subsystem first so a malformed disk image cannot replace a working realm in part.
  function restoreWorldState(snapshot){
    if(!host||!snapshot||snapshot.v!==1)return false;
    const restoredHunts=snapshot.hunts===undefined?freshHunts(nextId,now()):readHunts(snapshot.hunts);
    if(!restoredHunts)return false;
    const restoredSentinel=readEncounter(snapshot.sentinel);
    const restoredAdventures=snapshot.expeditions===undefined?freshExpeditions(nextId):readExpeditions(snapshot.expeditions);
    const restoredCottages = readCottages(snapshot.cottages === undefined ? [] : snapshot.cottages);
    if (!restoredCottages) return false;
    if(!restoredSentinel||!restoredAdventures||!applyNodes(snapshot.nodes))return false;
    cottages = restoredCottages; checkVisitor();
    encounter=restoredSentinel; expeditions=restoredAdventures;hunts=restoredHunts;
    return true;
  }
  function advanceSharedWorld(){
    if(!host)return false;
    const time=now();let changed=false;
    if(refreshHunts(hunts,time,nextId)){write('hunts',hunts);changed=true;}
    if(refreshExpeditions(expeditions,time,nextId)){write('expeditions',expeditions);changed=true;}
    if(awakenSentinel(encounter,time,nextId)){recordSentinel(0);changed=true;}
    for(const [id,node] of nodes)if(node.readyAt<=time){
      nodes.delete(id);const e=find(id);if(e)e.readyAt=0;changed=true;
    }
    return changed;
  }
  function applyNodes(list) {
    if (!Array.isArray(list) || list.length > MAX_DEPLETIONS) return false;
    const next = new Map(),
      time = now();
    for (const row of list) {
      const e = find(row?.id);
      if (
        !e || !Object.hasOwn(HARVEST,e.kind) ||
        next.has(row.id) ||
        !Number.isSafeInteger(row.readyAt) || row.readyAt<0 ||
        row.readyAt > time + 60000 ||
        typeof row.requestId !== 'string' ||
        row.requestId.length > 80 ||
        typeof row.owner !== 'string' ||
        row.owner.length > 512
      )
        return false;
      if (row.readyAt > time)
        next.set(row.id, {
          id: row.id,
          readyAt: row.readyAt,
          requestId: row.requestId,
          owner: row.owner,
        });
    }
    const affected=new Set([...nodes.keys(),...next.keys()]);
    nodes = next;
    for (const id of affected){const e=find(id);if(e)e.readyAt=nodes.get(id)?.readyAt||0;}
    return true;
  }
  function applySharedWorld(snapshot) {
    if(host || snapshot?.v!==1)return false;
    const incomingHunts=snapshot.hunts===undefined?null:readHunts(snapshot.hunts);
    if(snapshot.hunts!==undefined&&!incomingHunts)return false;
    const adventures=snapshot.expeditions===undefined?null:readExpeditions(snapshot.expeditions);
    const sharedCottages = readCottages(snapshot.cottages === undefined ? [] : snapshot.cottages);
    if (!sharedCottages) return false;
    if((snapshot.expeditions!==undefined&&!adventures)||!applyNodes(snapshot.nodes))return false;
    cottages = sharedCottages; checkVisitor();
    if(incomingHunts){
      const old=hunts;
      hunts=incomingHunts.map((r,i)=>{
        const before=old[i];
        if(receivedHunts&&(r.wave===before.wave?r.revision<before.revision:r.born<before.born||before.victories.some(w=>w.wave===r.wave)))return before;
        return r;
      });
      if(hunts.some((r,i)=>r.wave!==old[i].wave||r.revision!==old[i].revision)){
        write('hunts',hunts);collectHunts();
      }
      receivedHunts=true;
    }
    if(adventures){
      const prior=expeditions;
      expeditions=adventures.map((r,i)=>{
        const old=prior[i];
        if(receivedExpeditions && (old.wave===r.wave&&old.revision>r.revision || old.spoils.some(s=>s.wave===r.wave)&&old.wave!==r.wave))return old;
        return r;
      });
      if(expeditions.some((r,i)=>r.wave!==prior[i].wave||r.revision!==prior[i].revision)){
        for(const [i,r] of expeditions.entries()){
          const d=expeditionById.get(r.id);
          if(r.note && receivedExpeditions && r.revision!==prior[i].revision && c && distance(c,d)<=18)message(r.note,'world');
        }
        write('expeditions',expeditions);settleAdventures();
      }
      receivedExpeditions=true;
    }
    if (snapshot.sentinel) {
      const incoming = readEncounter(snapshot.sentinel);
      // A newly elected steward supplies the baseline. Thereafter, late copies
      // of a published turn cannot restore a defeated guardian.
      const older =
        incoming &&
        receivedEncounter &&
        (incoming.wave === encounter.wave
          ? incoming.hp > encounter.hp
          : incoming.since < encounter.since || encounter.spoils.some((s) => s.wave === incoming.wave));
      if (incoming && !older && JSON.stringify(incoming) !== JSON.stringify(encounter)) {
        const previous = encounter;
        encounter = incoming;
        const damage = previous.wave === incoming.wave ? previous.hp - incoming.hp : 0;
        recordSentinel(damage);
      }
      if (incoming) receivedEncounter = true;
    }
    if (pendingHarvest && c && !c.dead) {
      const n = nodes.get(pendingHarvest.id);
      if (n) {
        if (n.requestId === pendingHarvest.requestId && n.owner === identity) grantHarvest(find(n.id));
        else message('Another traveler reached that resource first.', 'world');
        pendingHarvest = null;
        save();
      }
    }
    emit();
    return true;
  }
  function settleAdventures(){
    if(!c)return;
    const result=settleExpeditions(expeditions,identity,c);
    if(result.harm && !c.dead){
      c.hp=Math.max(0,c.hp-result.harm);message('The chamber strikes you for '+result.harm+' damage.','combat');if(!c.hp)die();
    }
    for(const entry of result.messages)message(entry,'loot');
    if(result.changed)save();
  }
  function actInExpedition(intent,owner,actor){
    const time=now();
    if(refreshExpeditions(expeditions,time,nextId))write('expeditions',expeditions);
    const result=advanceExpedition(expeditions,intent,owner,actor,time);
    if(result.ok){
      write('expeditions',expeditions);
      if(c && distance(c,expeditionById.get(result.dungeon))<=18)message(result.text,'world');
      settleAdventures();emit();
    }
    return result;
  }
  function approachAdventure(e){
    if(c.dead||c.sailing)return fail('Approach this place on foot, among the living.');
    return approach(e,REACH,()=>{
      const run=expeditions.find(r=>r.id===e.dungeon);
      if(e.kind==='questgiver')return message(talkToPatron(c,run.id),'world');
      if(run.stage==='complete')return fail(expeditionHint(run,now()));
      const intent=nextExpeditionIntent(run,e,identity,nextId),actor={x:c.x,y:c.y,dead:c.dead,characterId:c.id};
      if(host){
        const result=actInExpedition(intent,identity,actor);return result.ok?{ok:true}:fail(result.text);
      }
      const checked=advanceExpedition([structuredClone(run)],intent,identity,actor,now());
      if(!checked.ok)return fail(checked.text);
      if(now()-lastExpeditionRequest<800)return fail('Let the chamber settle before acting again.');
      if(!sendIntent?.(intent))return fail('The expedition steward could not be reached.');
      lastExpeditionRequest=now();return {ok:true,pending:true};
    });
  }
  function settleSentinel() {
    if (!c) return;
    const { backlash, awards } = settleEncounter(encounter, identity, c);
    if (backlash && !c.dead) {
      c.hp = Math.max(0, c.hp - backlash);
      message(
        'The tideglass ward flares for ' +
          backlash +
          ' damage. Trade blows with another traveler to break its rhythm.',
        'combat',
      );
      if (c.hp === 0) die();
    }
    if (awards)
      message(
        'The Sentinel’s vault opens. Your bank received ' +
          30 * awards +
          ' gold and ' +
          awards +
          ' riverstone gem' +
          (awards === 1 ? '' : 's') +
          '.',
        'loot',
      );
    if (backlash || awards) save();
  }
  function recordSentinel(damage) {
    write('sentinel', encounter);
    if (c && damage > 0 && distance(c, SENTINEL) <= 10) {
      if (encounter.hp === 0)
        message(
          'The Tideglass Sentinel falls silent. Its seal will kindle again in two minutes.',
          'combat',
        );
      else
        message(
          'The seal loses ' +
            damage +
            ' strength. Tideglass Sentinel: ' +
            encounter.hp +
            '/' +
            SENTINEL.maxHp +
            '.',
          'combat',
        );
    }
    settleSentinel();
  }
  function resolveStrike(intent, owner, actor) {
    const before = encounter.hp;
    if (!strikeSeal(encounter, intent, owner, actor, now())) return false;
    recordSentinel(before - encounter.hp);
    emit();
    return true;
  }
  function challengeSentinel(e) {
    if (c.dead) return fail('Only the living can touch the tideglass seal.');
    if (!encounter.hp) return fail('The Tideglass Sentinel slumbers. The seal will return.');
    target = e.id;
    return approach(e, REACH, () => {
      const intent = nextStrike(encounter, identity, c.id, nextId());
      if (host) {
        return resolveStrike(intent, identity, { ...c, characterId: c.id })
          ? { ok: true }
          : fail('Give the seal a moment between strikes.');
      }
      if (now() - lastSealRequest < STRIKE_INTERVAL)
        return fail('Give the seal a moment between strikes.');
      if (!sendIntent || !sendIntent(intent)) return fail('The shard steward could not be reached.');
      lastSealRequest = now();
      return { ok: true, pending: true };
    });
  }
  function applyWorldIntent(intent, peerId, position) {
    if(host&&intent?.kind==='hunt-strike')return resolveHunt(intent,peerId,position);
    if (host && intent?.kind === 'cottage') {
      const next = updateCottages(cottages,intent,peerId,position);
      if (!next) return false;
      cottages = next; checkVisitor(); emit(); return true;
    }
    if(host && intent?.kind==='expedition')return actInExpedition(intent,peerId,position).ok;
    if (host && intent?.kind === 'sentinel-strike') return resolveStrike(intent, peerId, position);
    if (
      !host ||
      intent?.kind !== 'harvest' ||
      typeof peerId !== 'string' ||
      peerId.length > 512 ||
      typeof intent.requestId !== 'string' ||
      intent.requestId.length > 80
    )
      return false;
    const e = find(intent.id);
    if (
      !e || !Object.hasOwn(HARVEST,e.kind) ||
      !Number.isInteger(position?.x) ||
      !Number.isInteger(position?.y) ||
      distance(e, position) > REACH ||
      position?.dead
    )
      return false;
    const claimed = claimNode(e, peerId, intent.requestId);
    if (claimed) emit();
    return claimed;
  }
  function die() {
    if (c.dead) return;
    delete c.effects;
    if (insideCottage && c.x === insideCottage.x && c.y === insideCottage.y) c.y++;
    insideCottage = null;
    if (c.sailing) {
      c.sailing = false;
      Object.assign(c, BERTHS[0].land);
      if (c.pet?.aboard) {
        delete c.pet.aboard;
        Object.assign(c.pet, BERTHS[0].land);
      }
    }
    const retained = {},
      fallen = { ...c.inventory };
    for (const id of ['hatchet', 'pole'])
      if (fallen[id]) {
        retained[id] = 1;
        transfer(fallen, { [id]: 1 }, -1);
      }
    corpses.push({
      id: nextId(),
      kind: 'corpse',
      name: c.name + '’s corpse',
      x: c.x,
      y: c.y,
      items: fallen,
      gold: c.gold,
      owner: c.id,
      expires: now() + 20 * 60000,
    });
    c.inventory = retained;
    c.equipment = { weapon: null, armor: null, offhand: null };
    c.gold = 0;
    c.dead = true;
    c.hp = 0;
    stop();
    warMode = false;
    target = null;
    context = null;
    pendingHarvest = null;
    message(
      'You have died. Walk as a spirit to Sister Elen or the Wayfarer’s Shrine, then return to reclaim your belongings.',
      'combat',
    );
    save();
  }
  function revive(e) {
    if (!c.dead) return message(e.name + ' bids you safe travels.', 'world');
    if (distance(c, e) > REACH) return fail('Your spirit must stand beside a healer or shrine.');
    c.dead = false;
    c.hp = Math.max(1, Math.ceil(c.maxHp / 3));
    c.stamina = c.maxStamina;
    c.mana = Math.ceil(c.maxMana / 3);
    transfer(c.inventory, { robe: 1 });
    c.equipment.armor = 'robe';
    return message('Life returns to your body. Your belongings await at your corpse.', 'world');
  }
  function wound(e, amount) {
    changedActors.add(e);
    if (e.effects) delete e.effects.frozenUntil;
    e.hp = Math.max(0, e.hp - amount);
    dirty = true;
    if (e.hp > 0) return;
    delete e.effects;
    e.alive = false;
    e.respawnAt = now() + 45000;
    const beast = CREATURES[e.species] || CREATURES.rat;
    const drops = { [beast.drop]: 1 };
    if (rng() < 0.12) drops.gem = 1;
    const body = {
      id: nextId(),
      kind: 'corpse',
      name: e.name + ' remains',
      x: e.x,
      y: e.y,
      items: drops,
      gold: beast.gold+(e.veteran?6:0),
      expires: now() + 600000,
    };
    corpses.push(body);
    target = body.id;
    attackId = null;
    c.kills++;
    recordBounty(c,e);
    complete('hunt');
    message(e.name + ' falls. Search the remains for loot.', 'combat');
  }
  function weapon() {
    return ITEMS[c.equipment.weapon] || { skill: 'Wrestling', damage: 3 };
  }
  function collectHunts(){
    if(!c)return;
    const {damage,wins}=settleHunts(hunts,identity,c);
    if(damage&&!c.dead){
      c.hp=Math.max(0,c.hp-damage);message('Your quarry retaliates for '+damage+' damage.','combat');if(!c.hp)die();
    }
    for(const win of wins)message('Hunt completed: '+win.name+'. Your vault receives '+win.gold+' gold and '+win.qty+' × '+ITEMS[win.item].name+'.','loot');
    if(damage||wins.length)save();
  }
  function resolveHunt(intent,owner,actor){
    if(!acceptHuntStrike(hunts,intent,owner,actor,now()))return false;
    const run=hunts.find(r=>r.id===intent.id);
    if(c&&distance(c,huntDefinition(intent.id))<=15)message(huntDefinition(intent.id).name+(run.hp?' · '+run.hp+' health remaining.':' falls.'),'combat');
    write('hunts',hunts);collectHunts();emit();return true;
  }
  function fieldStrike(e,style,spell){
    const run=hunts.find(r=>r.id===e.id);
    if(!run?.hp || c.dead || c.sailing || c.transit)return fail('The living must meet this quarry on land.');
    if(now()-lastHuntRequest<1500)return {ok:false,message:'Wait for your next opening.'};
    if(style==='bow'&&!c.inventory.arrow){attackId=null;return fail('Your quiver is empty.');}
    if(spell && (c.mana<spell.mana||!hasItems(c.inventory,spell.reagents)))return fail('You lack the mana or reagents for '+spell.name+'.');
    const intent=huntIntent(run,identity,c.id,style,nextId);
    // Pay before applying the hit, because retaliation can kill the attacker and create a corpse.
    // Refused outbound attempts restore the supplies in the same call.
    if(style==='bow')transfer(c.inventory,{arrow:1},-1);
    if(spell){c.mana-=spell.mana;transfer(c.inventory,spell.reagents,-1);}
    const sent=host?resolveHunt(intent,identity,{...c,characterId:c.id}):sendIntent?.(intent);
    if(!sent){
      if(style==='bow')transfer(c.inventory,{arrow:1});
      if(spell){c.mana+=spell.mana;transfer(c.inventory,spell.reagents);}
      return fail('The steward could not admit this strike.');
    }
    lastHuntRequest=now();nextSwing=clock+1850;
    if(spell){nextSpell=clock+Math.max(1550,500*spell.circle);message(c.name+': “'+spell.words+'!”','spell');}
    train(spell?'Magery':weapon().skill,spell?'int':style==='melee'?'str':'dex');return {ok:true,pending:!host};
  }
  function swing(e) {
    if(e.kind==='fieldBoss'){
      if(clock<nextSwing)return {ok:true};
      nextSwing=clock+1800;
      return fieldStrike(e,weapon().skill==='Archery'?'bow':'melee');
    }
    if (clock < nextSwing) return { ok: true };
    const w = weapon();
    if (!canAct(!c.dead, distance(c, e) <= (w.range || REACH), e.alive)) return { ok: false };
    if (w.skill === 'Archery' && !c.inventory.arrow) {
      attackId = null;
      return fail('Your quiver is empty.');
    }
    if (w.skill === 'Archery') transfer(c.inventory, { arrow: 1 }, -1);
    nextSwing = clock + Math.max(850, 1850 - c.stats.dex * 8);
    const hit = rng() < 0.62 + (c.skills[w.skill] || 0) * 0.003;
    train(w.skill, w.skill === 'Archery' ? 'dex' : 'str');
    train('Tactics');
    if (hit) {
      train('Anatomy');
      const strength = c.stats.str + (w.skill !== 'Archery' && clockEffects('strengthUntil') ? 8 : 0);
      const damage = w.damage + Math.floor(rng() * 4 + strength / 14);
      message('You strike ' + e.name + ' for ' + damage + '.', 'combat');
      wound(e, damage);
    } else message('Your attack misses ' + e.name + '.', 'combat');
    return { ok: true };
  }
  function attack(e) {
    if(e?.kind==='expedition')return approachAdventure(e);
    if (e?.id === SENTINEL.id) return challengeSentinel(e);
    if (!e?.alive || !['enemy','fieldBoss'].includes(e.kind)) return fail('Choose a living hostile creature.');
    if (c.dead) return fail('Spirits cannot fight.');
    target = e.id;
    warMode = true;
    return approach(e, weapon().range || REACH, () => {
      attackId = e.id;
      return swing(e);
    });
  }
  function clockEffects(name) {
    return (c.effects?.[name] || 0) > now();
  }
  function cast(id, e) {
    const spell = SPELLS.find((s) => s.id.toLowerCase() === String(id || '').toLowerCase());
    if (!spell) return fail('Choose a spell from your spellbook.');
    if (c.dead) return fail('Spirits cannot cast spells.');
    if (clock < nextSpell) return fail('You are still recovering from your last spell.');
    if(spell.target==='enemy' && e?.kind==='fieldBoss'){
      if(!['harm','fireball','explosion','chainLightning'].includes(spell.id))return fail('This quarry resists conditions. Cast a direct attack spell.');
      const reach=Math.min(6,spell.range);
      return approach(e,reach,()=>fieldStrike(e,'spell',spell));
    }
    if (spell.target === 'enemy') {
      if (!e?.alive || e.kind !== 'enemy') return fail('Choose a living hostile creature.');
      if (distance(c, e) > spell.range) return approach(e, spell.range, () => cast(id, e));
    }
    const problem = spellProblem(spell, c, e, entities, now(), landWalkable);
    if (problem) return fail(problem);
    if (c.mana < spell.mana) return fail('You lack the mana for ' + spell.name + '.');
    if (!hasItems(c.inventory, spell.reagents))
      return fail(
        'Missing reagents: ' +
          Object.keys(spell.reagents)
            .map((k) => ITEMS[k].name)
            .join(', ') +
          '.',
      );
    c.mana -= spell.mana;
    transfer(c.inventory, spell.reagents, -1);
    nextSpell = clock + Math.max(1400, 500 * spell.circle);
    stop();
    context = null;
    message(c.name + ': “' + spell.words + '!”', 'spell');
    train('Magery', 'int');
    if (spell.target === 'enemy') {
      target = e.id;
      train('Evaluating Intelligence');
    }
    applySpell(spell, {
      c,
      e,
      enemies: localEntities(c,20),
      time: now(),
      rng,
      wound,
      message,
      transfer,
      newId: nextId,
    });
    return { ok: true };
  }
  function loot(e) {
    if (e?.kind !== 'corpse') return fail('Choose remains to search.');
    if (c.dead) return fail('Your spirit cannot carry belongings.');
    return approach(e, REACH, () => {
      transfer(c.inventory, e.items);
      c.gold += e.gold;
      const goods = Object.entries(e.items).map(([id, n]) => n + ' × ' + ITEMS[id].name);
      if (e.gold) goods.push(e.gold + ' gold');
      corpses = corpses.filter((body) => body.id !== e.id);
      target = null;
      context = null;
      return message('You recover ' + (goods.join(', ') || 'nothing') + '.', 'loot');
    });
  }
  function interact(e) {
    if (!e) return fail('Choose a nearby person, creature or object.');
    target = e.id;
    if(e.kind==='fieldBoss')return warMode?attack(e):message(e.alive?e.name+' · '+e.hp+'/'+e.maxHp+' health. Vulnerable to '+e.weakness+'. Fight alongside another traveler to split its attention.':e.name+' has fallen. Its lair is quiet.','world');
    if(e.kind==='questgiver'||e.kind==='expedition')return approachAdventure(e);
    if (e.id === SENTINEL.id) return challengeSentinel(e);
    if (e.kind === 'moongate') {
      if (c.dead || c.sailing) return fail('Approach the moongate on foot.');
      return approach(e, REACH, () => {
        const gate = find(e.id);
        if (!gate || !landWalkable(gate.destination.x, gate.destination.y))
          return fail('The gate has faded or its destination is blocked.');
        travel(c, gate.destination);
        stop();
        target = null;
        context = null;
        return message('You step through the moongate into ' + getRegion(c.x, c.y) + '.', 'spell');
      });
    }
    if (e.kind === 'enemy')
      return warMode
        ? attack(e)
        : message(
            e.alive
              ? e.name + ' · ' + e.hp + '/' + e.maxHp + ' health. Enter war mode or attack to engage.'
              : 'The creature is slain. Search the remains.',
            'world',
          );
    if (e.door) {
      const door = { id:e.id, name:e.name, x:e.x, y:e.y+1 };
      return approach(door,0,() => {context={type:'cottage-door',title:e.name,id:e.id};return message('You reach '+e.name+' door.', 'world');});
    }
    if (e.kind === 'mooring') return approach(e, REACH, () => sail(e.id));
    if (c.sailing && e.kind !== 'fish') return fail('Make fast at a wharf before working ashore.');
    if (e.kind === 'corpse') return loot(e);
    if (e.kind === 'sheep' && !e.alive) return fail('The flock has wandered away for now.');
    return approach(e, REACH, () => {
      if (c.dead && !['shrine', 'healer'].includes(e.kind))
        return fail('Only a healer or shrine can help your spirit.');
      if (HARVEST[e.kind]) return harvest(e);
      if (e.id === 'island-cache') {
        if ((c.islandCacheAt || 0) > now())
          return fail('You have already searched the castaway’s cache.');
        c.islandCacheAt = now() + 20 * 60000;
        c.gold += 16;
        transfer(c.inventory, { pearl: 3, gem: 1 });
        return message(
          'The castaway’s cache holds three black pearls, a riverstone gem and 16 gold.',
          'loot',
        );
      }
      if (e.kind === 'chest') {
        if (
          entities.some(
            (m) => m.kind === 'enemy' && m.alive && m.species === 'skeleton' && distance(e, m) < 8,
          )
        )
          return fail('The Crypt Warden still guards the strongbox.');
        if ((c.chestClaimAt || 0) > now()) return fail('You have already searched the strongbox.');
        c.chestClaimAt = now() + 15 * 60000;
        c.gold += 24;
        transfer(c.inventory, { gem: 1, recallRune: 1 });
        return message(
          'The strongbox holds a riverstone gem, a marked recall rune and 24 gold.',
          'loot',
        );
      }
      const type = e.kind === 'banker' ? 'bank' : e.kind;
      context = { type, id: e.id, title: e.name };
      const greeting = {
        house: 'Your cottage lockbox is ready.',
        pet: 'Your companion watches you for a command.',
        vendor: 'I have provisions for the road. What will you trade?',
        banker: 'Your vault is at your service.',
        trainer: 'I can teach you the beginnings of a skill.',
        forge: 'The coals glow hot enough to smelt ore and forge iron.',
        loom: 'A shuttle rests on the loom, ready for fresh fleece.',
      };
      if (['shrine', 'healer'].includes(e.kind)) return revive(e);
      return message(e.name + ': ' + (greeting[e.kind] || 'Well met, traveler.'), 'world');
    });
  }
  function station(kind) {
    return localEntities(c,REACH).find((e)=>e.kind===kind);
  }
  function tidyEquipment() {
    for (const [slot, id] of Object.entries(c.equipment))
      if (id && !c.inventory[id]) c.equipment[slot] = null;
  }
  function equip(id) {
    const item = ITEMS[id];
    if (!item || !c.inventory[id] || !['armor', 'weapon', 'offhand'].includes(item.type))
      return fail('Choose equipment in your backpack.');
    if (item.type === 'offhand' && c.equipment.weapon === 'bow')
      return fail('You need both hands to use your bow.');
    c.equipment[item.type] = id;
    if (id === 'bow') c.equipment.offhand = null;
    return message('You equip ' + item.name + '.', 'inventory');
  }
  function unequip(slot) {
    if (!['armor', 'weapon', 'offhand'].includes(slot)) return fail('Choose an equipment slot.');
    const id = c.equipment[slot];
    if (!id) return fail('That equipment slot is empty.');
    c.equipment[slot] = null;
    return message('You return ' + ITEMS[id].name + ' to your backpack.', 'inventory');
  }
  function use(id) {
    const item = ITEMS[id];
    if (!item || !c.inventory[id]) return fail('That item is absent from your pack.');
    if (['weapon', 'armor', 'offhand'].includes(item.type)) return equip(id);
    if(id==='tidalPearl'){
      if(c.mana>=c.maxMana&&!c.effects?.poisonNext)return fail('Your mind is clear and your body free of poison.');
      c.mana=Math.min(c.maxMana,c.mana+16);
      if(c.effects){delete c.effects.poisonUntil;delete c.effects.poisonNext;}
      transfer(c.inventory,{tidalPearl:1},-1);return message('The tide pearl clears the poison and restores up to 16 mana.','spell');
    }
    if (id === 'bandage') {
      if (c.hp >= c.maxHp) return fail('You are already in good health.');
      if (clock < nextBandage) return fail('Give your wounds a moment before binding them again.');
      nextBandage = clock + 3500;
      c.hp = Math.min(c.maxHp, c.hp + 6 + Math.floor(c.skills.Healing / 10));
      train('Healing', 'dex');
      transfer(c.inventory, { bandage: 1 }, -1);
      return message('You bind your wounds.', 'skill');
    }
    if (item.type === 'food') {
      if (c.hp >= c.maxHp && c.stamina >= c.maxStamina) return fail('You feel rested and well fed.');
      c.hp = Math.min(c.maxHp, c.hp + 2);
      c.stamina = Math.min(c.maxStamina, c.stamina + 8);
      transfer(c.inventory, { [id]: 1 }, -1);
      return message('You eat ' + item.name + ' and regain strength.', 'inventory');
    }
    if (id === 'recallRune' || item.type === 'rune') {
      c.selectedRune = id;
      return cast('recall');
    }
    if (id === 'blankRune')
      return message('Cast Mark on clear land to inscribe your position on this rune.', 'spell');
    if (id === 'houseDeed') return placeHouse(c);
    return message('You examine ' + item.name + '.', 'inventory');
  }
  function craft(id) {
    const recipe = RECIPES.find((r) => r.id === id);
    if (!recipe) return fail('Choose a known recipe.');
    if (recipe.station && !station(recipe.station))
      return fail('You need to stand beside the ' + recipe.station + '.');
    if (!hasItems(c.inventory, recipe.materials))
      return fail(
        'Missing materials: ' +
          Object.entries(recipe.materials)
            .map(([i, n]) => n + ' × ' + ITEMS[i].name)
            .join(', ') +
          '.',
      );
    transfer(c.inventory, recipe.materials, -1);
    transfer(c.inventory, recipe.output);
    recordProduction(c,recipe.output);
    train(recipe.skill, recipe.station === 'forge' ? 'str' : 'dex');
    complete('craft');
    return message(
      'You make ' +
        Object.entries(recipe.output)
          .map(([i, n]) => n + ' × ' + ITEMS[i].name)
          .join(', ') +
        '.',
      'loot',
    );
  }
  function trade(mode, id, qty) {
    const market=marketAt(station('vendor'));
    if (!market) return fail('Stand beside a merchant to trade.');
    if (!ITEMS[id] || !positiveInt(qty)) return fail('Choose an item and a positive quantity.');
    const price=mode==='buy'?market.buy[id]:market.sell[id]??Math.max(1,Math.floor(ITEMS[id].price*.5));
    if (mode === 'buy') {
      if (!market.stock.includes(id)) return fail('The provisioner does not stock that item.');
      if (!canTransfer(c.gold, price * qty)) return fail('You need ' + price * qty + ' gold.');
      c.gold -= price * qty;
      transfer(c.inventory, { [id]: qty });
    } else {
      if (!canTransfer(c.inventory[id] || 0, qty)) return fail('You do not carry that many.');
      c.gold += price * qty;
      transfer(c.inventory, { [id]: qty }, -1);
      tidyEquipment();
    }
    complete('trade');
    return message(
      'You ' +
        (mode === 'buy' ? 'buy ' : 'sell ') +
        qty +
        ' × ' +
        ITEMS[id].name +
        ' for ' +
        price * qty +
        ' gold.',
      'trade',
    );
  }
  function bookPassage(id){
    const from=station('vendor'),routes=passages(from),route=routes.options.find(r=>r.id===id);
    if(!route)return fail('Visit the departure merchant to book this route.');
    if(!canTransfer(c.gold,route.fare))return fail('The fare is '+route.fare+' gold.');
    stop();c.gold-=route.fare;context=null;c.sailing=false;
    const start=now();
    c.transit={from:routes.from,to:id,mode:route.mode,fare:route.fare,start,until:start+route.durationMs};
    return message('You board the '+route.mode+' to '+route.name+'. Fare: '+route.fare+' gold.','world');
  }
  function finishPassage(){
    if(!c?.transit||now()<c.transit.until)return false;
    const to=c.transit.to,point=arrivalAt(to);
    if(!point)return false;
    travel(c,point);delete c.transit;stop();context=null;target=null;
    const destination=towns().find(t=>t.id===to);
    message('You arrive at '+destination.name+'.','world');surveyArrival();save();return true;
  }
  function cancelPassage(){
    if(!c.transit)return fail('You are not on a booked passage.');
    if(finishPassage())return fail('You have already arrived.');
    c.gold+=c.transit.fare;delete c.transit;return message('You step off at the departure terminal. Your fare is returned.','world');
  }
  function bank({ direction = 'deposit', item = 'gold', qty = 1 }, atHome = false) {
    if (atHome ? !c.house || distance(c, c.house) > REACH : !station('banker'))
      return fail(
        atHome
          ? 'Stand beside your cottage to access its lockbox.'
          : 'Stand beside the banker to access your vault.',
      );
    const vault = atHome ? c.house.storage : c.bank;
    if (
      !positiveInt(qty) ||
      !['deposit', 'withdraw'].includes(direction) ||
      (item !== 'gold' && !ITEMS[item])
    )
      return fail('Select a valid bank transfer.');
    const deposit = direction === 'deposit';
    if (item === 'gold') {
      if (!canTransfer(deposit ? c.gold : vault.gold, qty)) return fail('Insufficient gold.');
      c.gold += qty * (deposit ? -1 : 1);
      vault.gold += qty * (deposit ? 1 : -1);
    } else {
      const from = deposit ? c.inventory : vault.items,
        to = deposit ? vault.items : c.inventory;
      if (!canTransfer(from[item] || 0, qty)) return fail('Insufficient items.');
      transfer(from, { [item]: qty }, -1);
      transfer(to, { [item]: qty });
      tidyEquipment();
    }
    if (deposit && !atHome) complete('bank');
    return message(
      'You ' + direction + ' ' + qty + ' ' + (item === 'gold' ? 'gold' : ITEMS[item].name) + '.',
      'trade',
    );
  }
  function teach(skill) {
    if (!station('trainer')) return fail('Stand beside the captain to train.');
    if (!SKILLS.includes(skill) || c.skills[skill] >= 30)
      return fail('The captain can coach skills below 30.0.');
    if (c.gold < 5) return fail('A lesson costs 5 gold.');
    let gains = 0;
    while (gains < 10 && c.skills[skill] < 30 && increaseSkill(skill)) gains++;
    if (!gains) return fail('Set this skill to Increase and leave room under the total cap.');
    c.gold -= 5;
    return message('Captain Rowan trains ' + skill + ' to ' + c.skills[skill].toFixed(1) + '.', 'skill');
  }
  function placeHouse({ x, y }) {
    if (c.house) return fail('You already own a cottage in this shard.');
    if (!c.inventory.houseDeed) return fail('The provisioner sells small cottage deeds.');
    if (!Number.isInteger(x) || !Number.isInteger(y) || distance(c, { x, y }) > 1)
      return fail('Stand beside the spot you wish to claim.');
    const plot = [
      { x, y },
      { x: x - 1, y },
      { x, y: y - 1 },
      { x: x - 1, y: y - 1 },
    ];
    if (
      plot.some(
        (t) =>
          !canWalk(t.x, t.y) ||
          !['grass', 'moss'].includes(terrainAt(t.x, t.y)) ||
          (isGuarded(t.x,t.y)||getRegion(t.x, t.y) === 'Greyhaven Harbor'),
      )
    )
      return fail('Find open grass or moss outside a guarded settlement.');
    if (cottages.some(h => plot.some(t => onCottage(h,t.x,t.y) || atDoor(t,h)) || onCottage(h,x,y+1)))
      return fail('Another registered cottage and its doorstep occupy this plot.');
    if (entities.some((e) => plot.some((t) => distance(e, t) <= 2) && e.kind !== 'pet'))
      return fail('Leave a little space around roads, people and other land uses.');
    const entrance = { x, y: y + 1 };
    if (!canWalk(entrance.x, entrance.y))
      return fail('The cottage needs a clear approach from the south.');
    c.house = {
      id: 'player-house',
      kind: 'house',
      name: c.name + '’s cottage',
      x,
      y,
      alive: true,
      storage: { gold: 0, items: {} },
    };
    transfer(c.inventory, { houseDeed: 1 }, -1);
    entities.push(c.house);
    target = c.house.id;
    stop();
    if (onFootprint(c.house, c.x, c.y)) Object.assign(c, entrance);
    if (c.pet && onFootprint(c.house, c.pet.x, c.pet.y)) Object.assign(c.pet, entrance);
    context = { type: 'house', title: c.house.name, id: c.house.id };
    return message('You claim this plot and build your cottage. The lockbox inside is yours.', 'world');
  }
  function tame(e) {
    if (c.pet) return fail('You can guide one animal companion at a time.');
    if (
      !e?.alive ||
      !(e.kind === 'sheep' || (e.kind === 'enemy' && ['rat', 'wolf'].includes(e.species)))
    )
      return fail('Choose a living sheep, rat or wolf to tame.');
    if (clock < nextTame) return fail('Give the animal a moment to settle.');
    return approach(e, REACH, () => {
      if (!e.alive || c.dead) return fail('The animal is beyond your reach.');
      const species = e.species || 'sheep';
      const skill = c.skills['Animal Taming'] || 0;
      const chance = (species === 'wolf' ? 0.35 : species === 'rat' ? 0.7 : 0.85) + skill / 250;
      nextTame = clock + 2500;
      train('Animal Taming', 'int');
      if (rng() >= chance) return fail('The ' + species + ' shies away. Try again when it has settled.');
      const hp = species === 'wolf' ? 26 : species === 'sheep' ? 18 : 14;
      c.pet = {
        id: 'pet-' + nextId(),
        kind: 'pet',
        species,
        name: 'Tame ' + species,
        x: e.x,
        y: e.y,
        alive: true,
        hp,
        maxHp: hp,
        command: 'follow',
        attackId: null,
        nextAttack: 0,
      };
      changedActors.add(e);
      e.alive = false;
      e.hp = 0;
      e.respawnAt = now() + 60000;
      entities.push(c.pet);
      attackId = null;
      warMode = false;
      target = c.pet.id;
      return message('The ' + species + ' accepts you as its master. It will follow you.', 'world');
    });
  }
  function dismissPet() {
    const id = c.pet.id;
    entities = entities.filter((e) => e.id !== id);
    if (target === id) target = null;
    if (context?.id === id) context = null;
    c.pet = null;
  }
  function commandPet(command, e) {
    const p = c.pet;
    if (!p) return fail('You have no animal companion.');
    if (!['follow', 'guard', 'stay', 'attack', 'release', 'bandage'].includes(command))
      return fail('Choose a companion command.');
    if (distance(c, p) > 12) return fail('Your companion is out of earshot.');
    if (command === 'release') {
      dismissPet();
      return message('You release ' + p.name + ' back into the wild.', 'world');
    }
    if (command === 'bandage') {
      if (distance(c, p) > 1 || !c.inventory.bandage || p.hp >= p.maxHp || clock < nextBandage)
        return fail('Stand beside a wounded pet with a clean bandage.');
      transfer(c.inventory, { bandage: 1 }, -1);
      p.hp = Math.min(p.maxHp, p.hp + 8);
      train('Veterinary', 'dex');
      nextBandage = clock + 3500;
      return message('You bind your companion’s wounds.', 'skill');
    }
    if (command === 'attack' && (!e?.alive || e.kind !== 'enemy' || distance(p, e) > 7))
      return fail('Choose a living hostile creature near your companion.');
    p.command = command;
    p.attackId = command === 'attack' ? e.id : null;
    return message('You command ' + p.name + ' to ' + command + '.', 'world');
  }
  function updatePet() {
    const p = c.pet;
    if (!p || c.dead || c.sailing) return;
    let prey = p.attackId ? find(p.attackId) : null;
    if (prey && (!prey.alive || distance(p, prey) > 8)) {
      p.attackId = null;
      prey = null;
    }
    if (!prey && p.command === 'guard')
      prey = entities.find(
        (e) => e.kind === 'enemy' && e.alive && distance(c, e) <= 3 && distance(p, e) <= 6,
      );
    if (prey) {
      p.attackId = prey.id;
      if (distance(p, prey) > 1) {
        const tile = routeFor(p, prey, 1)?.[0];
        if (tile) Object.assign(p, tile);
      } else if (clock >= p.nextAttack) {
        p.nextAttack = clock + 2100;
        const damage = (p.species === 'wolf' ? 5 : 2) + Math.floor(rng() * 3);
        message(p.name + ' strikes ' + prey.name + ' for ' + damage + '.', 'combat');
        wound(prey, damage);
        if (!prey.alive) p.attackId = null;
      }
      dirty = true;
      return;
    }
    if (p.command !== 'stay' && distance(p, c) > 1) {
      const tile = routeFor(p, c, 1)?.[0];
      if (tile) {
        Object.assign(p, tile);
        dirty = true;
      }
    }
  }
  function frontierNotice(text) {
    if (!c || typeof text !== 'string' || !text.trim() || text.length > 240) return { ok: false };
    const outcome = message(text, 'world');
    save();
    emit();
    return outcome;
  }
  function applyFrontierDamage(amount, attackerName) {
    if (
      !c ||
      c.dead ||
      c.transit || isGuarded(c.x,c.y) ||
      !Number.isInteger(amount) ||
      amount < 1 ||
      amount > 15
    )
      return { ok: false };
    const attacker = typeof attackerName === 'string' ? attackerName.slice(0, 48) : 'A traveler';
    const damage = Math.min(c.hp, amount);
    c.hp -= damage;
    message(attacker + ' hits you for ' + damage + '.', 'combat');
    if (c.hp === 0) die();
    save();
    emit();
    return { ok: true, damage, dead: c.dead };
  }
  function canAid(peer) {
    return (
      c &&
      !c.dead &&
      !c.transit && peer &&
      !peer.dead && !peer.transit &&
      Number.isInteger(peer.x) &&
      Number.isInteger(peer.y) &&
      distance(c, peer) <= REACH
    );
  }
  function givePartyAid(peer) {
    if (!canAid(peer) || !c.inventory.bandage || clock < nextBandage)
      return { ok: false, message: 'Stand beside your living party member with a clean bandage.' };
    if (Number.isFinite(peer.hp) && peer.hp >= peer.maxHp)
      return { ok: false, message: 'Your companion is already healthy.' };
    transfer(c.inventory, { bandage: 1 }, -1);
    train('Healing', 'dex');
    nextBandage = clock + 3500;
    const result = message('You apply a clean bandage to your party member.', 'skill');
    save();
    emit();
    return result;
  }
  function receivePartyAid(peer) {
    if (!canAid(peer) || c.hp >= c.maxHp || clock < nextAid)
      return { ok: false, message: 'You cannot receive aid right now.' };
    nextAid = clock + 3500;
    const hp = Math.min(c.maxHp - c.hp, 7);
    c.hp += hp;
    const result = message('Your party member bandages you for ' + hp + ' health.', 'skill');
    save();
    emit();
    return result;
  }
  function act(type, payload = {}) {
    if (!c) return { ok: false, message: 'First choose a character.' };
    if (!payload || typeof payload !== 'object') return { ok: false, message: 'Invalid action.' };
    if (c.dead && !['move','stopJourney', 'walkTo', 'interact', 'respawn', 'select', 'close', 'say'].includes(type))
      return fail('You are a spirit. Seek a healer or shrine.');
    finishPassage();
    if(c.transit&&!['cancelPassage','say','close'].includes(type))return fail('Finish or cancel your booked passage first.');
    const e = find(payload.id ?? target);
    let result;
    switch (type) {
      case 'survey':case 'obtainChart':case 'digTreasure':
        result=exploreAction(type,c,{now:now(),train,hasMerchant:!!station('vendor')});
        if(result.message)message(result.message,result.ok?'world':'notice');break;
      case 'acceptContract':case 'turnInBounty':case 'deliverContract':
        result=contractAction(type,c,station('vendor'),payload.id);tidyEquipment();
        if(result.message)message(result.message,result.ok?'trade':'notice');break;
      case 'bookPassage': result=bookPassage(payload.id);break;
      case 'cancelPassage': result=cancelPassage();break;
      case 'sail':
        result = sail();
        break;
      case 'select':
        target = e?.id || null;
        result = { ok: true };
        break;
      case 'move':
        stop();
        result = walk(payload.dx, payload.dy);
        break;
      case 'stopJourney':stop();result={ok:true};break;
      case 'walkTo':
        result = moveTo(payload.x, payload.y,payload.title);
        break;
      case 'interact':
        result = interact(
          find(payload.id) || entities.find((p) => p.x === payload.x && p.y === payload.y) || e,
        );
        break;
      case 'attack':
        result = attack(e);
        break;
      case 'war':
        warMode = payload.enabled === undefined ? !warMode : !!payload.enabled;
        if (!warMode) stop();
        result = message('You enter ' + (warMode ? 'war' : 'peace') + ' mode.', 'world');
        break;
      case 'cast':
        result = cast(payload.spell, e);
        break;
      case 'attuneRune': {
        const rune = carriedRunes(c).find((r) => r.id === payload.item);
        if (!rune) {
          result = fail('The marked rune must be in your pack.');
          break;
        }
        c.selectedRune = rune.id;
        result = message('You select ' + rune.name + ' for travel.', 'spell');
        break;
      }
      case 'craft':
        result = craft(payload.recipe);
        break;
      case 'buy':
      case 'sell':
        result = trade(type, payload.item, payload.qty ?? 1);
        break;
      case 'bank':
        result = bank(payload);
        break;
      case 'skillLock':
        result = setSkillLock(payload.skill, payload.mode);
        break;
      case 'train':
        result = teach(payload.skill);
        break;
      case 'placeHouse':
        result = placeHouse(payload);
        break;
      case 'house':
        result = bank(payload, true);
        break;
      case 'tame':
        result = tame(e);
        break;
      case 'pet':
        result = commandPet(payload.command, e);
        break;
      case 'use':
        result = use(payload.item);
        break;
      case 'equip':
        result = equip(payload.item);
        break;
      case 'unequip':
        result = unequip(payload.slot);
        break;
      case 'loot':
        result = loot(e);
        break;
      case 'respawn': {
        const healer = entities
          .filter((p) => ['healer', 'shrine'].includes(p.kind))
          .sort((a, b) => distance(c, a) - distance(c, b))[0];
        result = healer ? interact(healer) : fail('No healer is in reach.');
        break;
      }
      case 'meditate':
        if (attackId || entities.some((p) => p.kind === 'enemy' && p.alive && distance(c, p) <= 1)) {
          result = fail('It is too dangerous to meditate here.');
          break;
        }
        if (c.mana >= c.maxMana) {
          result = fail('Your mind is already clear.');
          break;
        }
        if (clock < nextSpell) {
          result = fail('Your mind needs a moment to settle.');
          break;
        }
        nextSpell = clock + 3500;
        c.mana = Math.min(c.maxMana, c.mana + 4);
        train('Meditation', 'int');
        result = message('You focus your thoughts and recover mana.', 'skill');
        break;
      case 'track': {
        const quarry = entities
          .filter((p) => p.kind === 'enemy' && p.alive)
          .sort((a, b) => distance(c, a) - distance(c, b))[0];
        if (!quarry) {
          result = fail('You find no recent tracks.');
          break;
        }
        const dx = quarry.x - c.x,
          dy = quarry.y - c.y;
        const heading =
          (dy < 0 ? 'north' : dy > 0 ? 'south' : '') + (dx < 0 ? 'west' : dx > 0 ? 'east' : '');
        target = quarry.id;
        train('Tracking', 'dex');
        result = message(
          'Tracks of ' +
            quarry.name +
            ' lead ' +
            (heading || 'here') +
            ', ' +
            distance(c, quarry) +
            ' paces away.',
          'skill',
        );
        break;
      }
      case 'close':
        context = null;
        result = { ok: true };
        break;
      case 'say': {
        const words = String(payload.text || '')
          .trim()
          .slice(0, 240);
        if (!words) return { ok: false };
        result = message(c.name + ': ' + words, 'speech');
        const citizens=localEntities(c,2);
        for(const npc of adventureEntities(expeditions))if(npc.kind==='questgiver'&&distance(c,npc)<=2)citizens.push(npc);
        const answer=answerSpeech(c,citizens,words,target);
        if(answer?.service){
          const opened=interact(answer.actor);
          result={...opened,reply:opened.message};
        } else if(answer?.reply){
          const reply=answer.actor.name+': '+answer.reply;message(reply,'speech');
          result={...result,reply};
        }
        break;
      }
      default:
        return { ok: false, message: 'Unknown action.' };
    }
    dirty = true;
    if (type !== 'move' && type !== 'walkTo' && type !== 'select') save();
    emit();
    return result;
  }
  function updateEnemies() {
    for (const e of localEntities(c,30).filter((p) => p.kind === 'enemy')) {
      changedActors.add(e);
      if (!e.alive) {
        if ((e.respawnAt || 0) <= now()) {
          Object.assign(e, {
            hp: e.maxHp,
            alive: true,
            x: e.homeX,
            y: e.homeY,
            nextAttack: clock + 1200,
          });
          dirty = true;
        }
        continue;
      }
      const affliction = poisonDamage(e, now());
      if (affliction) {
        message('Poison harms ' + e.name + ' for ' + affliction + '.', 'combat');
        wound(e, affliction);
      }
      if (!e.alive) continue;
      if (e.effects?.blastAt && e.effects.blastAt <= now()) {
        const damage = e.effects.blastDamage;
        delete e.effects.blastAt;
        delete e.effects.blastDamage;
        message('An explosion strikes ' + e.name + ' for ' + damage + '.', 'combat');
        wound(e, damage);
      }
      if (!e.alive || e.effects?.frozenUntil > now()) continue;
      const home = { x: e.homeX, y: e.homeY };
      const withinLeash = distance(c, home) <= 7;
      const engagedPet = c.pet?.attackId === e.id && distance(c.pet, e) <= 2;
      const victim = engagedPet ? c.pet : c;
      const near = distance(victim, e);
      const sees =
        !c.dead && !c.sailing && withinLeash && (near <= 3 || attackId === e.id || engagedPet);
      if (!sees) {
        if (distance(e, home) > 0) {
          const back = routeFor(e, home, 0)?.[0];
          if (back) {
            e.x = back.x;
            e.y = back.y;
            dirty = true;
          }
        }
        continue;
      }
      if (near > 1) {
        const dest = routeFor(e, victim, 1)?.[0];
        if (dest) {
          e.x = dest.x;
          e.y = dest.y;
          dirty = true;
        }
      } else if (clock >= e.nextAttack) {
        e.nextAttack = clock + 2300;
        if (engagedPet) {
          const damage = (CREATURES[e.species] || CREATURES.rat).damage+(e.veteran?1:0);
          victim.hp = Math.max(0, victim.hp - damage);
          message(e.name + ' strikes ' + victim.name + ' for ' + damage + '.', 'combat');
          if (!victim.hp) {
            message('Your companion falls in battle.', 'combat');
            dismissPet();
          }
          continue;
        }
        const blocked = c.equipment.offhand && rng() < 0.1 + c.skills.Parrying / 350;
        if (blocked) {
          train('Parrying', 'dex');
          message('Your buckler deflects ' + e.name + '’s blow.', 'combat');
          continue;
        }
        const harm = Math.max(
          1,
          (CREATURES[e.species] || CREATURES.rat).damage + (e.veteran?1:0) +
            Math.floor(rng() * 3) -
            (ITEMS[c.equipment.armor]?.defense || 0) -
            (clockEffects('armorUntil') ? 3 : 0),
        );
        c.hp = Math.max(0, c.hp - harm);
        message(e.name + ' hits you for ' + harm + '.', 'combat');
        if (c.hp > 0 && ['rat','spider'].includes(e.species) && !c.effects?.poisonNext && rng() < 0.25) {
          poison(c, now());
          message(e.name+' poisons you. Cast Cure to stop the venom.', 'combat');
        }
        if (c.hp === 0) die();
      }
    }
  }
  function advanceMove() {
    if (!path.length) return;
    const dest = path.pop();
    const moved = walk(dest.x - c.x, dest.y - c.y);
    if (!moved.ok) {
      stop();
      return;
    }
    if (!path.length && queued) {
      const job = queued;
      queued = null;
      const e = find(job.id);
      if (e) {
        if (distance(c, e) <= job.reach) job.action();
        else approach(e, job.reach, job.action);
      }
    }
  }
  function step(elapsedMs) {
    const timestamp = now();
    const delta = Number.isFinite(elapsedMs) ? elapsedMs : timestamp - lastTick;
    lastTick = timestamp;
    if (!c || delta < 0) return;
    if(c.transit){
      if(finishPassage())emit();
      else if(timestamp>=transitUiAt){transitUiAt=timestamp+500;emit();}
      return;
    }
    surveyArrival();
    const elapsed = Math.min(delta, 1500);
    clock += elapsed;
    stepBank += elapsed;
    regenBank += elapsed;
    aiBank += elapsed;
    saveBank += elapsed;
    let notify = false;
    while (stepBank >= 130) {
      stepBank -= 130;
      if (path.length) {
        advanceMove();
        notify = true;
      }
    }
    if (attackId && !c.dead && clock >= nextSwing) {
      const e = find(attackId);
      if (!e?.alive) attackId = null;
      else if (distance(c, e) <= (weapon().range || REACH)) swing(e);
      else attack(e);
      notify = true;
    }
    if (aiBank >= 700) {
      aiBank %= 700;
      updatePet();
      updateEnemies();
      notify = true;
      if (!c.dead) {
        const harm = poisonDamage(c, timestamp);
        if (harm) {
          c.hp = Math.max(0, c.hp - harm);
          message('Poison harms you for ' + harm + '.', 'combat');
          if (c.hp === 0) die();
        }
      }
      if (c.gate && c.gate.until <= timestamp) {
        delete c.gate;
        dirty = true;
      }
      if (c.effects)
        for (const k of ['strengthUntil', 'armorUntil'])
          if (c.effects[k] <= timestamp) {
            delete c.effects[k];
            dirty = true;
          }
      if(host&&refreshHunts(hunts,timestamp,nextId))write('hunts',hunts);
      if(host&&refreshExpeditions(expeditions,timestamp,nextId))write('expeditions',expeditions);
      if (host && awakenSentinel(encounter, timestamp, nextId)) recordSentinel(0);
      for (const e of localEntities(c,35))
        if (e.kind === 'sheep' && !e.alive && e.respawnAt <= timestamp) e.alive = true;
      for (const [id,n] of nodes) if(n.readyAt<=timestamp){nodes.delete(id);const e=find(id);if(e)e.readyAt=0;}
      corpses = corpses.filter((body) => body.expires > timestamp);
      if (pendingHarvest && timestamp - pendingHarvest.at > 7000) {
        pendingHarvest = null;
        message('No harvest confirmation arrived. Try the resource again.', 'notice');
      }
    }
    if (regenBank >= 5000 && !c.dead) {
      regenBank %= 5000;
      c.mana = Math.min(c.maxMana, c.mana + 1);
      c.stamina = Math.min(c.maxStamina, c.stamina + 1);
      if (
        !attackId &&
        !c.effects?.poisonNext &&
        !entities.some((e) => e.kind === 'enemy' && e.alive && distance(c, e) <= 2)
      )
        c.hp = Math.min(c.maxHp, c.hp + 1);
      dirty = true;
      notify = true;
    }
    if (saveBank >= 1500) {
      if (dirty) save();
      saveBank = 0;
    }
    if (notify) emit();
  }
  return {
    editExchange,
    listCharacters,
    createCharacter,
    createCharacterSafely,
    selectCharacter,
    removeCharacter,
    retireCharacter,
    setIdentity,
    backupRecord,
    previewRestore,
    restoreRecord,
    getState: state,
    getCottages, housingAction,
    getContracts:()=>c?contractBoard(c,c.transit?null:station('vendor')):{available:[],active:[],recent:[],reputation:{},completed:0},
    getPassages:()=>passages(c&&!c.transit?station('vendor'):null),
    act,
    step,
    getSharedWorld,
    exportWorldState:getSharedWorld,restoreWorldState,advanceSharedWorld,
    applySharedWorld,
    applyWorldIntent,
    setWorldAuthority,
    setTravelGates,
    save,
    givePartyAid,
    receivePartyAid,
    frontierNotice,
    applyFrontierDamage,
    lastCharacter: () => read('last', null),
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
