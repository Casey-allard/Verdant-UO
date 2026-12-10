"""Two independently authenticated travelers recover the Drowned Abbey relic on a live steward."""
import asyncio


async def complete_abbey(a,b):
    dungeon='drowned-abbey'
    for page in (a,b):
        # Place both fixtures in Saltreach, then use normal contract and dungeon actions.
        await page.evaluate("""() => {
          const c=game.getState().character;
          Object.assign(c,{x:289,y:799});
          if(!game.act('interact',{id:'drowned-abbey.patron'}).ok)throw Error('Patron was unreachable');
          Object.assign(c,{x:150,y:585});
          shard.update({x:c.x,y:c.y,characterId:c.id,dead:c.dead});
        }""")
    await b.wait_for_function("""wave=>game.getSharedWorld().expeditions.find(r=>r.id==='drowned-abbey').wave===wave""",
                              arg=await a.evaluate("game.getSharedWorld().expeditions.find(r=>r.id==='drowned-abbey').wave"))
    hint=await a.evaluate("game.getState().expeditions.find(r=>r.id==='drowned-abbey').hint")
    song=hint.split('reads ')[1].split('. Notes')[0].split(' · ')
    wave=await a.evaluate("game.getSharedWorld().expeditions.find(r=>r.id==='drowned-abbey').wave")
    await asyncio.sleep(.35)
    for i,key in enumerate([*song,'relic']):
        player=(a,b)[i%2]
        prior=await player.evaluate("game.getSharedWorld().expeditions.find(r=>r.id==='drowned-abbey').revision")
        result=await player.evaluate("""id=>{
          const c=game.getState().character;
          const target=game.getState().entities.find(e=>e.id===id);
          if(!target)throw Error('Station missing: '+id);
          game.act('walkTo',{x:target.x,y:target.y});
          for(let n=0;n<24 && (c.x!==target.x||c.y!==target.y);n++)game.step(130);
          if(Math.max(Math.abs(c.x-target.x),Math.abs(c.y-target.y))>1)throw Error('Station inaccessible: '+id);
          shard.update({x:c.x,y:c.y,characterId:c.id,dead:c.dead});
          return game.act('interact',{id});
        }""",dungeon+'.'+key)
        assert result['ok'],result
        for page in (a,b):
            try:
                await page.wait_for_function("r=>game.getSharedWorld().expeditions.find(s=>s.id==='drowned-abbey').revision>r",arg=prior,timeout=7000)
            except Exception as exc:
                detail=await player.evaluate("""()=>({pos:[game.getState().character.x,game.getState().character.y],life:game.getState().character.hp,
                  state:game.getSharedWorld().expeditions.find(s=>s.id==='drowned-abbey'),last:game.getState().log.at(-1),
                  realm:shard.getRealm(),chronicle:shard.getChronicle(),status:statuses.at(-1)})""")
                raise AssertionError(f'Abbey action {i} {key} expected revision above {prior}: {result}, {detail}') from exc
        # Each player observes the steward's 800 ms per-character recovery.
        await asyncio.sleep(.46)
    for page in (a,b):
        await page.wait_for_function("""wave=>shard.getChronicle()?.clears>=1 &&
            shard.getChronicle().honors.some(h=>h.id==='drowned-abbey'&&h.wave===wave)""",arg=wave)
        counts=await page.evaluate("""() => {
          const c=game.getState().character;
          return [c.bank.items.tidalPearl,c.expeditionQuests['drowned-abbey'].due,
            game.getSharedWorld().expeditions.find(r=>r.id==='drowned-abbey').stage];
        }""")
        assert counts==[1,True,'complete'],counts
    print('PASS: two expedition patrons, four shared bell notes, a recovered relic, both bank rewards and the permanent chronicle honor')
    return wave
