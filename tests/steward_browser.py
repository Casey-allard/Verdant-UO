"""A real signed, characterless operator with two browsers and a disk restart."""

import asyncio
import json
import shutil
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'ops'))
from housing_browser import check_door_after_restart, register_cottage
from steward import Archive, attach


async def check_steward(pw, client, origin, ice, ws, http):
    with TemporaryDirectory(prefix='greyhaven-realm-') as directory:
        root = Path(directory)

        async def host():
            context = await pw.chromium.launch_persistent_context(
                str(root / 'profile'),
                executable_path=shutil.which('chromium'),
                args=['--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
            )
            await context.route_web_socket('wss://ntfy.sh/**', ws)
            await context.route('https://ntfy.sh/**', http)
            archive = Archive(root)
            try:
                tab, key = await attach(context, origin, archive, network={'iceServers': ice})
                return context, tab, key, archive
            except BaseException:
                await context.close()
                raise

        context, operator, pin, disk = await host()
        a, b = await client(), await client()
        try:

            async def join(tab, name):
                return await tab.evaluate(
                    """async ([pin,ice,name])=>{
                  history.replaceState(null,'','?steward='+encodeURIComponent(pin));
                  const {createGame}=await import('./src/game.js');
                  const {getPrismIdentity,joinShard}=await import('./src/network.js');
                  const {id}=await getPrismIdentity();
                  window.game=createGame({identity:id,storage:null});
                  const character=game.createCharacter({name}).character;
                  Object.assign(character,{x:62,y:32});
                  function position(){
                    const c=game.getState().character;
                    return {name:c.name,characterId:c.id,x:c.x,y:c.y,dead:c.dead,transit:Boolean(c.transit),
                      hp:c.hp,maxHp:c.maxHp,profession:c.profession};
                  }
                  window.moveToFixture=(x,y)=>{Object.assign(character,{x,y});shard.update(position());};
                  window.peers=[]; window.statuses=[]; window.authority=null;
                  window.shard=await joinShard({character:position(),iceServers:ice,
                    onStatus:s=>statuses.push(s),
                    onPresence:p=>window.peers=p,
                    onWorld:s=>game.applySharedWorld(s),
                    onAuthority:yes=>{window.authority=yes;game.setWorldAuthority(yes,i=>shard.worldIntent(i));}
                  });
                  game.subscribe(()=>shard.update(position()));
                  window.advanceEast=()=>{
                    const ok=game.act('move',{dx:1,dy:0}).ok;
                    shard.update(position());
                    return ok&&character.x;
                  };
                  return id;
                }""",
                    [pin, ice, name],
                )

            aid, bid = await asyncio.gather(join(a, 'Maren'), join(b, 'Edda'))
            assert len({pin, aid, bid}) == 3
            await asyncio.gather(
                *(
                    p.wait_for_function(
                        'shard.getRealm().available && shard.getChronicle()?.revision>=1 && peers.length===1 && authority===false',
                        timeout=40000,
                    )
                    for p in [a, b]
                )
            )
            assert await operator.evaluate('realmHost.info().travellers') == 2
            # Starting together at the old east gate, both walk across the
            # old map boundary using the live simulation's tile movement.
            for x in [63, 64, 65]:
                assert await asyncio.gather(*(p.evaluate('advanceEast()') for p in [a, b])) == [x, x]
                await asyncio.gather(*(p.wait_for_function('x=>peers[0]?.x===x', arg=x) for p in [a, b]))
            assert await a.evaluate('id=>shard.party.invite(id)', bid)
            await b.wait_for_function("shard.party.state().phase==='invited'")
            assert await b.evaluate('shard.party.accept()')
            await a.wait_for_function("shard.party.state().phase==='joined'")
            await b.wait_for_function("shard.party.state().phase==='joined'")
            # A remote province leaves the render window but remains addressable
            # in the social roster and still receives authenticated party traffic.
            await b.evaluate('moveToFixture(823,674)')
            await a.wait_for_function('!peers.length && shard.getPeers()[0]?.x===823')
            assert not await a.evaluate("shard.say('At the city gate')")
            assert await a.evaluate("shard.party.rendezvous('drowned-abbey')")
            await b.wait_for_function("shard.party.state().marker?.id==='drowned-abbey'")
            assert await b.evaluate('shard.party.state().marker.y') == 585
            for page in [a, b]:
                await page.evaluate("""async()=>{const {mapEntities}=await import('./src/map.js');
                  const node=mapEntities.find(p=>p.id==='sunspire-tree');moveToFixture(node.x,node.y);}""")
            await a.wait_for_function('peers.length===1 && peers[0].x>800')
            assert await a.evaluate("game.act('interact',{id:'sunspire-tree'}).ok")
            await asyncio.gather(
                *(
                    p.wait_for_function(
                        "shard.getChronicle()?.harvests===1 && game.getSharedWorld().nodes.some(n=>n.id==='sunspire-tree')"
                    )
                    for p in [a, b]
                )
            )
            assert not await b.evaluate("game.act('interact',{id:'sunspire-tree'}).ok")
            from expeditions_browser import complete_abbey

            await complete_abbey(a, b)
            await b.wait_for_function("shard.getChronicle().honors.some(h=>h.id==='drowned-abbey')")
            from hunts_browser import check_hunt

            await check_hunt(a, b)
            registry = await register_cottage(a, b, aid, bid)
            ledger = await a.evaluate('shard.getChronicle()')
            assert disk.current['revision'] >= ledger['revision']
            wave = next(h['wave'] for h in ledger['honors'] if h['id'] == 'drowned-abbey')

            # Both browsers stay open as the real Chromium and local archive
            # bridge go away; neither client becomes a substitute authority.
            await operator.evaluate('realmHost.close()')
            await context.close()
            context = None
            await asyncio.gather(
                *(
                    p.wait_for_function(
                        '!shard.getRealm().available && authority===false', timeout=35000
                    )
                    for p in [a, b]
                )
            )
            assert not await a.evaluate(
                "shard.worldIntent({kind:'harvest',id:'old-oak',requestId:'offline'})"
            )
            archived = json.loads((root / 'realm-a.json').read_bytes())['record']
            (root / 'realm-a.json').write_bytes(b'interrupted replacement')
            context, operator, restored, disk = await host()
            assert restored == pin and disk.current['revision'] >= archived['revision']
            await asyncio.gather(
                *(
                    p.wait_for_function(
                        'wave=>shard.getRealm().available && shard.getChronicle()?.honors.some(h=>h.wave===wave) && authority===false',
                        arg=wave,
                        timeout=45000,
                    )
                    for p in [a, b]
                )
            )
            assert await b.evaluate('shard.getChronicle().clears') == ledger['clears']
            await check_door_after_restart(a, b, registry)
            # New progress must be writable after recovering the latest twin.
            await b.evaluate("""async()=>{const {mapEntities}=await import('./src/map.js');
              const node=mapEntities.find(p=>p.id==='frostwatch-tree'); moveToFixture(node.x,node.y);}""")
            assert await b.evaluate("game.act('interact',{id:'frostwatch-tree'}).ok")
            await a.wait_for_function('shard.getChronicle().harvests===2')
            assert disk.current['chronicle']['harvests'] == 2
            assert (root / 'realm-a.json').read_bytes() == (root / 'realm-b.json').read_bytes()
            # Verify the real Pages-compatible panel shows recorded and fallback destinations.
            await a.evaluate("""async()=>{const {mountChronicle}=await import('./src/chronicle-panel.js');
              const root=document.createElement('section');root.id='test-chronicle';document.body.append(root);
              window.unmountChronicle=mountChronicle(root,shard);}""")
            assert await a.locator('#test-chronicle').get_by_text('Recent victories').is_visible()
            assert 'steward=' not in await a.locator('#test-chronicle a').get_attribute('href')
            await a.evaluate('unmountChronicle()')
            print(
                'PASS: two signed travellers cross the original east gate, range-filter visible players, rendezvous across provinces, compete for continental harvest, clear the Drowned Abbey, retain authority boundaries through outage, and recover the latest durable archive and victory after process restart.',
                flush=True,
            )
        finally:
            await asyncio.gather(a.context.close(), b.context.close())
            if context:
                await context.close()
