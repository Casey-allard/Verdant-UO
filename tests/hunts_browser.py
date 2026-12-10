"""Fight a named overland quarry through two real signed sessions and a separate steward."""
import asyncio


async def check_hunt(a, b):
    pages = [a, b]
    for page in pages:
        await page.evaluate("""async()=>{const {FIELD_BOSSES}=await import('./src/field-bosses.js');
          const {canWalk}=await import('./src/map.js');const boss=FIELD_BOSSES[0];
          const spots=[[0,1],[1,0],[0,-1],[-1,0]].map(([dx,dy])=>[boss.x+dx,boss.y+dy]);
          const [x,y]=spots.find(([x,y])=>canWalk(x,y));moveToFixture(x,y);
          window.huntBase=game.getState().character.bank.gold;
          window.huntStart=game.getSharedWorld().hunts[0].wave;
        }""")
    await asyncio.gather(*(p.wait_for_function('peers.length===1 && Math.abs(peers[0].x-276)<3') for p in pages))
    for turn in range(20):
        hp = await a.evaluate('game.getSharedWorld().hunts[0].hp')
        if not hp:
            break
        page = pages[turn % 2]
        result = await page.evaluate("""()=>{
          game.act('war',{enabled:false});
          game.step(1500);game.step(500);
          const r=game.act('attack',{id:'cairnmaw'});game.act('war',{enabled:false});return r;
        }""")
        assert result['ok'], result
        try:
            await asyncio.gather(*(p.wait_for_function('hp=>game.getSharedWorld().hunts[0].hp<hp',arg=hp,timeout=8000) for p in pages))
        except Exception as exc:
            diagnostics = await asyncio.gather(*(p.evaluate("""()=>{
              const c=game.getState().character;
              return {self:{x:c.x,y:c.y,hp:c.hp,dead:c.dead},hunt:game.getSharedWorld().hunts[0],
                realm:shard.getRealm(),revision:shard.getChronicle()?.revision,
                last:game.getState().log.slice(-12),net:statuses.slice(-3)};
            }""") for p in pages))
            raise AssertionError(f'Hunt turn {turn} started at {hp} HP, returned {result}: {diagnostics}') from exc
        # The authority uses a real clock for each player's recovery window.
        await asyncio.sleep(.85)
    for page in pages:
        await page.wait_for_function("""()=>{
          const c=game.getState().character, run=game.getSharedWorld().hunts[0];
          return run.hp===0&&run.victories.at(-1)?.shares.length===2&&c.bank.gold===huntBase+43&&
            c.huntLedger.some(r=>r.wave===huntStart&&r.paid);
        }""")
    print('PASS: two signed hunters defeat Cairnmaw together and receive separate bank rewards from the persistent steward.',flush=True)
