"""A real caster marks the crypt and a second Prism traveler uses the live gate."""

async def cross_moongate(caster, visitor):
    for tab in (caster,visitor):
        await tab.evaluate("""() => {
          window.gameTime=Date.now();
          window.travelAvatar=()=>{
            const c=game.getState().character;
            return {name:c.name,characterId:c.id,x:c.x,y:c.y,dead:c.dead,gate:c.gate};
          };
          game.subscribe(()=>shard.update(travelAvatar()));
        }""")
    assert await caster.evaluate("""() => {
      const c=game.getState().character;
      c.hp=c.maxHp=c.stats.str=80;c.mana=c.maxMana=c.stats.int=80;
      Object.assign(c.inventory,{blankRune:1,pearl:3,bloodMoss:3,mandrake:3,sulfur:3});
      return game.act('cast',{spell:'mark'}).ok && c.selectedRune==='rune-52-51';
    }""")
    for tab in (caster,visitor):
        assert await tab.evaluate("""() => {
          game.act('walkTo',{x:31,y:31});
          for(let i=0;i<70;i++)game.step(130);
          const c=game.getState().character;
          return c.x===31 && c.y===31 && !c.dead;
        }""")
    assert await caster.evaluate("() => {window.gameTime=Date.now();return game.act('cast',{spell:'gateTravel'}).ok;}")
    await visitor.wait_for_function("peers.some(p=>p.gate?.to.x===52 && p.gate?.to.y===51)")
    assert await visitor.evaluate("""() => {
      window.gameTime=Date.now();game.setTravelGates(peers);
      const outgoing=game.getState().entities.find(e=>e.kind==='moongate'&&e.x===31&&e.y===31);
      return !!outgoing && game.act('interact',{id:outgoing.id}).ok;
    }""")
    await caster.wait_for_function('peers.some(p=>p.x===52 && p.y===51)')
    assert await visitor.evaluate("""() => {
      const returning=game.getState().entities.find(e=>e.kind==='moongate'&&e.x===52&&e.y===51);
      return !!returning && game.act('interact',{id:returning.id}).ok;
    }""")
    await caster.wait_for_function('peers.some(p=>p.x===31 && p.y===31)')
    print('PASS: one traveler marked a rune and cast Gate Travel; another traversed both published endpoints')
