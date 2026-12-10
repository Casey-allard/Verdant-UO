"""Exercise the live host/follower game through two authenticated Stitch sessions."""
import asyncio


async def fight_sentinel(host_tab, guest_tab):
    async def prepare(tab, name, host):
        await tab.evaluate("""async ([name, host]) => {
            const [{createGame}, {getPrismIdentity}] = await Promise.all([
              import('./src/game.js'), import('./src/network.js')
            ]);
            window.gameTime = 1000000;
            window.game = createGame({identity:(await getPrismIdentity()).id, now:()=>gameTime});
            const actor = game.createCharacter({name}).character;
            Object.assign(actor, {x:52,y:51});
            shard.update({x:actor.x,y:actor.y,dead:actor.dead,characterId:actor.id});
            game.setWorldAuthority(host, intent=>shard.worldIntent(intent));
            game.subscribe(()=>shard.publishWorld());
        }""", [name, host])

    await prepare(guest_tab, 'Nere', False)
    await prepare(host_tab, 'Arden', True)
    await host_tab.evaluate('shard.publishWorld()')
    wave = await host_tab.evaluate('game.getSharedWorld().sentinel.wave')
    await guest_tab.wait_for_function('wave => game.getSharedWorld().sentinel.wave === wave', arg=wave)

    expected = 90
    for turn in range(7):
        await asyncio.gather(*(tab.evaluate('window.gameTime += 1600') for tab in [host_tab, guest_tab]))
        page = host_tab if turn % 2 == 0 else guest_tab
        result = await page.evaluate("game.act('interact', {id:'tideglass-sentinel'})")
        assert result['ok']
        expected = max(0, expected - (6 if turn == 0 else 14))
        for tab in [host_tab, guest_tab]:
            await tab.wait_for_function('hp=>game.getSharedWorld().sentinel.hp===hp', arg=expected)
        # Successive remote turns fall outside the transport's 200 ms action budget.
        await asyncio.sleep(.15)
    for page in [host_tab, guest_tab]:
        bank = await page.evaluate('game.getState().character.bank')
        assert bank == {'gold':30, 'items':{'gem':1}}, bank
    assert await guest_tab.evaluate("game.getState().log.some(e=>e.text.includes('vault opens'))")
