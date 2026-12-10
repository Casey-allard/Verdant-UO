"""Exercise the public combat interface using the Stitch browser fixture's two isolated profiles."""

async def check_frontier(a, b):
    async def join(page, name):
        return await page.evaluate("""async name => {
          const {joinShard,getPrismIdentity}=await import('./src/network.js');
          const {createGame}=await import('./src/game.js');
          const {createFrontier}=await import('./src/frontier.js');
          const {id}=await getPrismIdentity();
          const game=createGame({identity:id,storage:null});
          game.createCharacter({name,template:'mage'});
          const c=()=>game.getState().character;
          const avatar=()=>({name:c().name,x:c().x,y:c().y,characterId:c().id,dead:c().dead,hp:c().hp,maxHp:c().maxHp});
          let session;
          const frontier=createFrontier({identity:id,game,session:()=>session});
          session=await joinShard({character:avatar(),iceServers:window.testIce,onPresence:()=>frontier.touch(),
            onFrontier:(peer,body)=>frontier.receive(peer,body)});
          frontier.touch();
          game.subscribe(()=>session.update(avatar()));
          window.testFrontier={frontier,game,session,move(x,y){
            game.act('walkTo',{x,y});
            for(let i=0;i<65;i++)game.step(130);
            return c().x===x&&c().y===y;
          }};
          return id;
        }""", name)
    a_id = await join(a, 'Mirel')
    b_id = await join(b, 'Fenn')
    try:
        for page in (a, b):
            await page.wait_for_function('testFrontier.session.getPeers().length===1')
            await page.evaluate('testFrontier.frontier.setEnabled(true)')
        await a.wait_for_function('testFrontier.frontier.state().targets[0]?.nearby')
        assert await a.evaluate('id=>testFrontier.frontier.attack(id)', b_id)
        await a.wait_for_function('testFrontier.frontier.state().detained>0')
        assert await b.evaluate('testFrontier.game.getState().character.hp') == 10

        # The target of the guard intervention can still travel and defend themself.
        for page in (a, b):
            assert await page.evaluate('testFrontier.move(40,31)')
        await b.wait_for_function('testFrontier.frontier.state().targets[0]?.nearby && !testFrontier.frontier.state().targets[0]?.guarded')
        assert await b.evaluate('id=>testFrontier.frontier.attack(id)', a_id)
        await a.wait_for_function('testFrontier.game.getState().character.hp===5')
        await b.wait_for_function("testFrontier.game.getState().log.some(e=>e.text.includes('wanted traveler'))")
        await a.evaluate('testFrontier.frontier.setEnabled(false)')
        await b.wait_for_function('testFrontier.frontier.state().targets.length===0')
        assert not await b.evaluate('id=>testFrontier.frontier.attack(id)', a_id)
        await a.evaluate('testFrontier.frontier.setEnabled(true)')
        await b.wait_for_function('testFrontier.frontier.state().targets.length===1')
        import asyncio
        await asyncio.sleep(2.1)
        assert await b.evaluate('id=>testFrontier.frontier.attack(id)', a_id)
        await a.wait_for_function('testFrontier.game.getState().character.dead')
        assert await a.evaluate('testFrontier.game.getState().corpses.length') == 1
        assert await b.evaluate('testFrontier.frontier.state().murders') == 0
        print('PASS: two authenticated frontier travelers, harbor guards, opt-out, lawful defence, death and corpse')
    finally:
        for page in (a, b):
            await page.evaluate('testFrontier.frontier.close(); testFrontier.session.close()')
