import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game.js';

test('paperdoll unequip moves a worn item back into the loose backpack without changing ownership', () => {
  const stored = new Map(),
    storage = { getItem: (k) => stored.get(k) ?? null, setItem: (k, v) => stored.set(k, v) };
  const game = createGame({ storage });
  const created = game.createCharacter({ name: 'Fletcher', template: 'warrior' });
  const c = game.getState().character;
  assert.equal(game.act('unequip', { slot: 'weapon' }).ok, true);
  assert.equal(c.equipment.weapon, null);
  assert.equal(c.inventory.sword, 1);
  assert.equal(game.act('unequip', { slot: 'weapon' }).ok, false);
  assert.equal(game.act('unequip', { slot: '__proto__' }).ok, false);
  const reopened = createGame({ storage });
  assert.equal(reopened.selectCharacter(created.id).ok, true);
  assert.equal(reopened.getState().character.equipment.weapon, null);
  assert.equal(reopened.act('equip', { item: 'sword' }).ok, true);
  assert.equal(reopened.getState().character.equipment.weapon, 'sword');
  assert.equal(reopened.getState().character.inventory.sword, 1);
});
