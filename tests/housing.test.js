import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game.js';
import { atDoor, cottageId, readCottages, updateCottages, GUEST_LIMIT, COTTAGE_LIMIT } from '../src/housing.js';

const id = (n) => 'sha256:' + n.toString(16).padStart(64,'0');
const owner = id(1), guest = id(2), sign = { x:41, y:31 };
function play(identity,name) {
  const storage = new Map();
  const game = createGame({ identity, storage:{
    getItem:k=>storage.get(k) ?? null, setItem:(k,v)=>storage.set(k,v),
    key:i=>[...storage.keys()][i],get length(){return storage.size;},
  } });
  const c = game.createCharacter({name}).character;
  return {game,c};
}
function visit(game, snapshot) { game.setWorldAuthority(false); assert.equal(game.applySharedWorld(snapshot),true); }

test('a deeded cottage publishes its sign and private guest entry while the owner lockbox stays off Stitch', () => {
  const {game:home,c:host} = play(owner,'Mira'), {game:away,c:visitor} = play(guest,'Aster');
  host.inventory.houseDeed = 1;
  Object.assign(host,sign);
  assert.ok(home.act('placeHouse',sign).ok);
  assert.ok(atDoor(host,sign));
  assert.ok(home.act('house',{direction:'deposit',item:'bread',qty:1}).ok);
  assert.ok(home.housingAction('register',sign).ok);
  const snapshot=home.getSharedWorld();
  assert.deepEqual(snapshot.cottages,[{...sign,owner,characterId:host.id,ownerName:'Mira',guests:[],revision:1}]);
  assert.doesNotMatch(JSON.stringify(snapshot.cottages),/lockbox|bread|storage|inventory/);
  Object.assign(visitor,{x:41,y:32});
  visit(away,snapshot);
  assert.ok(away.getState().entities.some(e=>e.name==='Mira’s cottage' && e.id===cottageId(sign)));
  assert.ok(away.act('interact',{id:cottageId(sign)}).ok);
  assert.equal(away.getState().context.type,'cottage-door');
  assert.equal(away.act('walkTo',sign).ok,false);
  assert.equal(away.housingAction('enter',sign).ok,false);
  assert.equal(away.act('house',{direction:'withdraw',item:'bread',qty:1}).ok,false);
  assert.ok(home.housingAction('grant',{...sign,guest}).ok);
  visit(away,home.getSharedWorld());
  assert.ok(away.housingAction('enter',sign).ok);
  assert.deepEqual([visitor.x,visitor.y],[41,31]);
  assert.equal(away.getCottages().inside,cottageId(sign));
  assert.equal(away.act('house',{direction:'withdraw',item:'bread',qty:1}).ok,false);
  // Saving an inside visitor always records the safe threshold for the next connection.
  assert.equal(away.backupRecord(guest,visitor.id).c.y,32);
  assert.ok(home.housingAction('revoke',{...sign,guest}).ok);
  visit(away,home.getSharedWorld());
  assert.equal(away.getCottages().inside,null);
  assert.ok(atDoor(visitor,sign));
  assert.equal(host.house.storage.items.bread,1);
});

test('the registered title refuses overlapping land, substituted owners and stale or excessive guest grants', () => {
  const actor={characterId:'keeper',name:'Mira',x:41,y:32,dead:false};
  const register={kind:'cottage',op:'register',...sign};
  const plots=updateCottages([],register,owner,actor);
  assert.ok(plots);
  assert.equal(updateCottages(plots,register,guest,{...actor,name:'Other'}),null);
  const claim={...register,x:42};
  assert.equal(updateCottages(plots,claim,guest,{...actor,x:42}),null);
  assert.equal(updateCottages(plots,{...register,op:'grant',revision:1,guest:id(3),owner},guest,actor),null);
  assert.equal(updateCottages(plots,{...register,op:'grant',revision:1,guest:id(3)},owner,{...actor,characterId:'other'}),null);
  assert.equal(updateCottages(plots,{...register,op:'grant',revision:1,guest},owner,{...actor,y:39}),null);
  assert.equal(updateCottages(plots,{...register,op:'grant',revision:1,guest},owner,{...actor,transit:true}),null);
  let current=plots;
  for(let n=2;n<2+GUEST_LIMIT;n++) current=updateCottages(current,{...register,op:'grant',revision:current[0].revision,guest:id(n)},owner,actor);
  assert.equal(current[0].guests.length,GUEST_LIMIT);
  assert.equal(updateCottages(current,{...register,op:'grant',revision:current[0].revision,guest:id(99)},owner,actor),null);
  const oldGrant = {...register,op:'grant',guest:id(8),revision:current[0].revision};
  current=updateCottages(current,{...register,op:'revoke',guest:id(2),revision:current[0].revision},owner,actor);
  assert.equal(updateCottages(current,oldGrant,owner,actor),null,'an earlier permission edit cannot override revocation');
  const host=createGame({identity:owner,storage:null}), file=host.exportWorldState();
  const fresh=createGame({identity:owner,storage:null});
  assert.ok(fresh.restoreWorldState({...file,cottages:current}));
  assert.deepEqual(fresh.getSharedWorld().cottages,current);
  for (const corrupt of [[...current,...current], [{...current[0],storage:{gold:7}}], Array(COTTAGE_LIMIT+1).fill(current[0])]) {
    assert.equal(readCottages(corrupt),null);
    assert.equal(fresh.restoreWorldState({...file,cottages:corrupt}),false);
    assert.deepEqual(fresh.getSharedWorld().cottages,current);
  }
  delete file.cottages;
  assert.ok(fresh.restoreWorldState(file),'pre-cottage archives remain readable');
  assert.deepEqual(fresh.getSharedWorld().cottages,[]);
});
