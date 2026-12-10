// The public register contains door signs and admission rights. Deeds and lockboxes
// belong to character saves. A realm only accepts changes from an authenticated actor.
import { canWalk, getRegion, isGuarded, mapEntities, terrainAt, WORLD_SIZE } from './map.js';
import { isKappa } from '../vendor/stitch/src/prism-id.js';

export const COTTAGE_LIMIT = 24;
export const GUEST_LIMIT = 4;
export const cottageId = ({ x, y }) => 'cottage-' + x + '-' + y;
export const onCottage = (plot, x, y) =>
  x >= plot.x - 1 && x <= plot.x && y >= plot.y - 1 && y <= plot.y;
export const atDoor = (actor, plot) => actor?.x === plot.x && actor?.y === plot.y + 1;
export const ownsDoor = (plot, owner, character) => plot.owner === owner && plot.characterId === character;
export const mayEnter = (plot, owner, character) => ownsDoor(plot, owner, character) || plot.guests.includes(owner);
const boundedTile = (n) => Number.isInteger(n) && n >= 2 && n < WORLD_SIZE - 2;
const charId = (v) => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(v);
const name = (v) => typeof v === 'string' && v.trim() === v && v.length > 0 &&
  [...v].length <= 24 && !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(v);

function overlaps(a, b) {
  return (Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1) ||
    onCottage(a, b.x, b.y + 1) || onCottage(b, a.x, a.y + 1);
}

function inspectGround(x, y) {
  if (!boundedTile(x) || !boundedTile(y) || !canWalk(x, y + 1)) return false;
  for (const tx of [x - 1, x]) {
    for (const ty of [y - 1, y]) {
      if (!canWalk(tx, ty) || !['grass', 'moss'].includes(terrainAt(tx, ty)) ||
          isGuarded(tx, ty) || getRegion(tx, ty) === 'Greyhaven Harbor') return false;
      if (mapEntities.some(e => Math.max(Math.abs(tx-e.x), Math.abs(ty-e.y)) <= 2)) return false;
    }
  }
  return true;
}

// Terrain and authored service positions are fixed. A bounded cache avoids walking
// every registered footprint on each identical network snapshot.
const sites = new Map();
export function validCottageGround(x, y) {
  if (!boundedTile(x) || !boundedTile(y)) return false;
  const key = y * WORLD_SIZE + x;
  if (!sites.has(key)) {
    if (sites.size >= COTTAGE_LIMIT * 2) sites.delete(sites.keys().next().value);
    sites.set(key, inspectGround(x,y));
  }
  return sites.get(key);
}

export function readCottages(value) {
  if (!Array.isArray(value) || value.length > COTTAGE_LIMIT) return null;
  const accepted = [];
  for (const p of value) {
    if (!p || Object.keys(p).length !== 7 ||
        !Object.keys(p).every(k => ['x','y','owner','characterId','ownerName','guests','revision'].includes(k)) ||
        !Number.isSafeInteger(p.revision) || p.revision < 1 || !isKappa(p.owner) || !charId(p.characterId) || !name(p.ownerName) ||
        !validCottageGround(p.x,p.y) ||
        !Array.isArray(p.guests) || p.guests.length > GUEST_LIMIT || p.guests.includes(p.owner) ||
        !p.guests.every(isKappa) || new Set(p.guests).size !== p.guests.length ||
        accepted.some(other => other.owner === p.owner || overlaps(p, other))) return null;
    accepted.push({ x:p.x, y:p.y, owner:p.owner, characterId:p.characterId, ownerName:p.ownerName, guests:[...p.guests], revision:p.revision });
  }
  return accepted;
}

export function updateCottages(plots, request, owner, actor) {
  if (!isKappa(owner) || !actor || actor.dead || actor.transit || actor.sailing ||
      !charId(actor.characterId) || !name(actor.name) || !atDoor(actor, request)) return null;
  const p = plots.find(other => other.x === request.x && other.y === request.y);
  if (request.op === 'register') {
    if (plots.length >= COTTAGE_LIMIT || p || plots.some(other => other.owner === owner || overlaps(other,request)) ||
        !validCottageGround(request.x, request.y)) return null;
    return [...plots, {x:request.x,y:request.y,owner,characterId:actor.characterId,ownerName:actor.name,guests:[],revision:1}];
  }
  if (!p || p.revision !== request.revision || p.revision >= Number.MAX_SAFE_INTEGER || !ownsDoor(p, owner, actor.characterId) || !isKappa(request.guest) || request.guest === owner) return null;
  let guests;
  if (request.op === 'grant' && p.guests.length < GUEST_LIMIT && !p.guests.includes(request.guest))
    guests = [...p.guests,request.guest];
  else if (request.op === 'revoke' && p.guests.includes(request.guest))
    guests = p.guests.filter(id => id !== request.guest);
  else return null;
  return plots.map(other => other === p ? {...p, guests, revision:p.revision+1} : other);
}
