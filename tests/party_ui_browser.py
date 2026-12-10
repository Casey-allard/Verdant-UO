"""Party interaction through the actual realm gate and game HUD."""
import asyncio
from threading import Event


async def check_party_ui(first, second, ice, server):
    async def enter(tab, name, check_early_input=False):
        if ice:
            relay = next((config for config in ice if isinstance(config.get('urls'), str) and
                          config['urls'].startswith(('turn:', 'turns:'))), None)
            if relay:
                await tab.locator('summary').click()
                await tab.locator('#turn-url').fill(relay['urls'])
                await tab.locator('#turn-user').fill(relay['username'])
                await tab.locator('#turn-pass').fill(relay['credential'])
                await tab.locator('#ice button').first.click()
        if check_early_input:
            requested, release = Event(), Event()
            server.main_gate = (requested, release)
            landing = asyncio.create_task(tab.locator('.back').click())
            try:
                assert await asyncio.to_thread(requested.wait, 15)
                entrance = tab.locator('#create-form .enter')
                assert await entrance.is_disabled()
                before = tab.url
                await entrance.evaluate('el => el.click()')
                assert tab.url == before and '?' not in tab.url
            finally:
                release.set()
                server.main_gate = None
            await landing
        else:
            await tab.locator('.back').click()
        await tab.locator('.path-choice').first.wait_for()
        await tab.locator('#character-name').fill(name)
        await tab.locator('#create-form .enter').click()
        await tab.locator('#play').wait_for(timeout=30000)

    await enter(first, 'Harbor Alice', check_early_input=True)
    await enter(second, 'Harbor Ben')
    await asyncio.gather(*(tab.wait_for_function(
        "document.querySelector('#net-state')?.textContent.includes('Connected to 1')"
    ) for tab in [first, second]))
    await first.locator('[data-open=party]').click()
    await first.get_by_role('button', name='Invite Harbor Ben').click()
    await second.locator('[data-open=party]').click()
    await second.get_by_role('button', name='Accept invitation').click()
    await first.get_by_role('button', name='Rally here').wait_for()
    await first.locator('#party-panel input').fill('Meet at the docks')
    await first.get_by_role('button', name='Send privately').click()
    await second.wait_for_function("document.querySelector('#log-lines').textContent.includes('Meet at the docks')")
    await first.get_by_role('button', name='Rally here').click()
    await second.get_by_role('button', name='Walk to rally').click()
    await second.get_by_role('button', name='Leave party').click()
    await first.get_by_role('button', name='Invite Harbor Ben').wait_for()

    for tab in [first, second]:
        await tab.get_by_role('button', name='Close dialog').click()
        await tab.locator('[data-open=trade]').click()
    await first.get_by_role('button', name='Invite Harbor Ben').click()
    await second.get_by_role('button', name='Open exchange').click()
    for tab, item, qty in [(first, 'gold', '3'), (second, 'bandage', '1')]:
        await tab.get_by_label('Trade item').select_option(item)
        await tab.get_by_label('Quantity').fill(qty)
        await tab.get_by_role('button', name='Reserve offer').click()
    for tab in [first, second]:
        await tab.get_by_role('button', name='Accept both offers').click()
    for tab in [first, second]:
        await tab.get_by_text('Completed', exact=True).wait_for()

    async def balances(tab, name):
        return await tab.evaluate('''name => {
          const key = Object.keys(localStorage).find(k => k.includes(':char:') && JSON.parse(localStorage[k]).c?.name===name);
          const c = JSON.parse(localStorage[key]).c; return [c.gold, c.inventory.bandage];
        }''', name)
    assert await balances(first, 'Harbor Alice') == [32, 4]
    assert await balances(second, 'Harbor Ben') == [38, 2]

    for tab in [first, second]:
        await tab.get_by_role('button', name='Close dialog').click()
        await tab.locator('[data-open=frontier]').click()
        await tab.get_by_role('button', name='Join frontier rules').click()
    await first.get_by_role('button', name='Attack under guard').click()
    await first.wait_for_function("document.querySelector('#frontier-panel')?.textContent.includes('Detained for')")
    await second.get_by_role('button', name='Leave frontier rules').click()
    await first.wait_for_function("document.querySelector('#frontier-panel')?.textContent.includes('No other enrolled')")

    for tab in [first, second]:
        await tab.get_by_role('button', name='Close dialog').click()
        await tab.locator('[data-open=trade]').click()
    await first.get_by_role('button', name='Invite Harbor Ben').click()
    await second.get_by_role('button', name='Open exchange').click()
    await first.get_by_label('Trade item').select_option('gold')
    await first.get_by_label('Quantity').fill('5')
    await first.get_by_role('button', name='Reserve offer').click()
    await second.get_by_text('5 × Gold', exact=True).wait_for()
    await first.get_by_role('button', name='Close dialog').click()
    await first.locator('#leave').click()
    await first.locator('[data-open=retire]').click()
    await first.locator('#retire-form').get_by_label('Character name').fill('Harbor Alice')
    await first.get_by_role('button',name='Retire character').click()
    await first.locator('#retire-form').get_by_role('alert').filter(has_text='Settle this character’s player trades before retirement.').wait_for()
    await first.get_by_role('button',name='Cancel',exact=True).click()
    await first.locator('#resume').click()
    await first.locator('[data-open=trade]').click()
    await first.get_by_text('5 × Gold',exact=True).wait_for()
    await first.get_by_role('button',name='Cancel exchange').click()
    await second.get_by_text('Canceled',exact=True).wait_for(timeout=30000)
    assert await balances(first,'Harbor Alice')==[32,4]
    assert await balances(second,'Harbor Ben')==[38,2]
