"""Fight a named overland quarry through two real signed sessions and a separate steward."""
import asyncio


async def hunt_status(page):
    return await page.evaluate("""()=>{
      const state=game.getState(), c=state.character, hunt=game.getSharedWorld().hunts[0];
      return {character:c.name,x:c.x,y:c.y,life:c.hp,war:state.warMode,target:state.target,
        hunt:{wave:hunt.wave,hp:hunt.hp,revision:hunt.revision,
          beats:hunt.fighters.map(f=>({character:f.characterId,beat:f.beat}))},
        opener:window.huntOpener,realm:shard.getRealm(),transport:shard.getConnectionReport(),revision:shard.getChronicle()?.revision,
        log:state.log.slice(-6),status:statuses.at(-1)};
    }""")


async def check_hunt(a, b):
    pages = [a, b]
    for page in pages:
        await page.evaluate("""async()=>{
          const {FIELD_BOSSES}=await import('./src/field-bosses.js');
          const {canWalk}=await import('./src/map.js');
          const boss=FIELD_BOSSES[0], c=game.getState().character;
          const spots=[[0,1],[1,0],[0,-1],[-1,0]].map(([dx,dy])=>[boss.x+dx,boss.y+dy]);
          const [x,y]=spots.find(([x,y])=>canWalk(x,y));
          game.act('war',{enabled:false});
          moveToFixture(x,y);
          window.huntBase={gold:c.bank.gold,hides:c.bank.items.hide||0};
        }""")
    await asyncio.gather(*(p.wait_for_function(
        "shard.getRealm().available && peers.length===1 && Math.abs(peers[0].x-276)<3"
    ) for p in pages))
    wave = await a.evaluate('game.getSharedWorld().hunts[0].wave')
    await b.wait_for_function('wave=>game.getSharedWorld().hunts[0].wave===wave', arg=wave)
    try:
        # The HUD enters war once and leaves the target engaged. Run the same game
        # clock here so attack recovery and transient transport backpressure are
        # handled by normal combat, including the next swing after a refused send.
        for page in pages:
            opener = await page.evaluate("""()=>{
              window.huntOpener=game.act('attack',{id:'cairnmaw'});
              window.huntClock=setInterval(()=>game.step(),100);
              return window.huntOpener;
            }""")
            if not opener['ok']:
                diagnostics = await hunt_status(page)
                print('Hunt opener:', diagnostics, flush=True)
                assert opener.get('message') == 'The steward could not admit this strike.', diagnostics
        await asyncio.gather(*(p.wait_for_function("""wave=>{
          const c=game.getState().character, run=game.getSharedWorld().hunts[0];
          return run.wave===wave && run.hp===0 && run.victories.at(-1)?.shares.length===2 &&
            run.fighters.length===2 && run.fighters.every(f=>f.beat>0 && f.dealt>0) &&
            c.bank.gold===huntBase.gold+43 && c.bank.items.hide===huntBase.hides+4 &&
            c.huntLedger.some(r=>r.wave===wave && r.paid);
        }""", arg=wave, timeout=40000) for p in pages))
    except Exception as exc:
        diagnostics = await asyncio.gather(*(hunt_status(p) for p in pages))
        raise AssertionError(f'Cairnmaw fight failed for wave {wave}: {diagnostics}') from exc
    finally:
        await asyncio.gather(*(p.evaluate("""()=>{
          clearInterval(window.huntClock);game.act('war',{enabled:false});
        }""") for p in pages))
    print('PASS: two signed hunters defeat Cairnmaw together and receive separate bank rewards from the persistent steward.', flush=True)
