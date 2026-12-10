"""A deed, registry and revocable doorstep access on a real pinned realm."""
import asyncio
import re


async def open_cottage_hall(tab):
    await tab.evaluate("""async()=>{
      const {mountCottageHall}=await import('./src/cottage-panel.js');
      const root=document.createElement('section');
      root.id='test-cottage';document.body.append(root);
      window.unmountHousing=mountCottageHall(root,game,()=>shard,()=>window.openedDoorTrade=true);
    }""")
    return tab.locator('#test-cottage')


async def register_cottage(a,b,owner,guest):
    # The preceding hunts can defeat a traveler. Each visit starts with both
    # characters alive, using the ordinary healer action when necessary.
    for tab in (a,b):
        await tab.evaluate("""()=>{
          if(game.getState().character.dead) {
            moveToFixture(32,24);
            if(!game.act('interact',{id:'elen'}).ok || game.getState().character.dead)
              throw Error('The healer did not revive the cottage visitor.');
          }
        }""")
    await a.evaluate("""()=>{
      const c=game.getState().character;
      c.gold=500;
      moveToFixture(31,31);
      const merchant=game.getState().entities.find(e=>e.id==='mercer');
      moveToFixture(merchant.x,merchant.y);
      if(!game.act('interact',{id:'mercer'}).ok || !game.act('buy',{item:'houseDeed'}).ok)
        throw Error('Fixture could not buy a cottage deed.');
      moveToFixture(41,31);
      if(!game.act('placeHouse',{x:41,y:31}).ok) throw Error('Cottage could not be placed.');
      moveToFixture(41,32);
      if(!game.act('house',{direction:'deposit',item:'bread',qty:1}).ok) throw Error('The owner could not store bread.');
    }""")
    await b.evaluate('moveToFixture(41,32)')
    hall,visitor=await asyncio.gather(open_cottage_hall(a),open_cottage_hall(b))
    await hall.get_by_role('button',name='Register my door').click()
    await asyncio.gather(*(p.wait_for_function(
        'owner=>game.getCottages().plots.some(c=>c.owner===owner && c.x===41 && c.y===31)',
        arg=owner) for p in [a,b]))
    await visitor.get_by_text('The door is locked.',exact=False).wait_for()
    assert not await b.evaluate("game.housingAction('enter',{x:41,y:31}).ok")
    try:
        await asyncio.gather(*(tab.wait_for_function("shard.getPeers().some(p=>p.x===41 && p.y===32 && !p.dead)",timeout=20000) for tab in [a,b]))
        await hall.get_by_role('button',name='Invite Edda').click()
    except Exception:
        for tab in [a,b]:
            print('Cottage doorstep diagnostic',await tab.evaluate("({p:shard.getPeers(),self:[game.getState().character.x,game.getState().character.y,game.getState().character.dead],hall:document.querySelector('#test-cottage').innerText,realm:shard.getRealm()})"),flush=True)
        raise
    await b.wait_for_function("id=>game.getCottages().plots[0].guests.includes(id)",arg=guest)
    await visitor.get_by_role('button',name='Trade at the door').click()
    assert await b.evaluate('openedDoorTrade')
    await visitor.get_by_role('button',name='Enter cottage').click()
    await visitor.get_by_text('You are inside the sitting room.').wait_for()
    assert not await b.evaluate("game.act('house',{direction:'withdraw',item:'bread',qty:1}).ok")
    assert await a.evaluate('game.getState().character.house.storage.items.bread === 1')
    return {'owner':owner,'guest':guest}


async def check_door_after_restart(a,b,registry):
    owner,guest=registry['owner'],registry['guest']
    await asyncio.gather(*(p.wait_for_function(
        '([owner,guest])=>game.getCottages().plots.some(c=>c.owner===owner&&c.guests.includes(guest))',
        arg=[owner,guest]) for p in [a,b]))
    await a.locator('#test-cottage').get_by_role('button',name=re.compile(r'^Revoke ')).click()
    try:
        await b.wait_for_function('id=>!game.getCottages().plots[0].guests.includes(id)',arg=guest,timeout=9000)
    except Exception:
        for tab in [a,b]:
            print('Cottage edit diagnostic',await tab.evaluate("""()=>({hall:document.querySelector('#test-cottage [role=status]')?.textContent,realm:shard.getRealm(),character:{x:game.getState().character.x,y:game.getState().character.y},plots:game.getCottages().plots,status:statuses.at(-1),history:shard.getChronicle()?.revision})"""),flush=True)
        raise
    assert not await b.evaluate("game.housingAction('enter',{x:41,y:31}).ok")
    await b.wait_for_function("game.getCottages().inside===null && game.getState().character.y===32")
    await asyncio.gather(*(tab.evaluate('unmountHousing()') for tab in [a,b]))
    print('PASS: owner bought a deed and registered a cottage, a guest entered by permission, and the restored realm enforced revocation.',flush=True)
