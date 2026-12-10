"""Party interaction through the actual realm gate and game HUD."""
import asyncio


async def check_party_ui(first, second, ice):
    async def enter(tab, name):
        if ice:
            relay = next((config for config in ice if isinstance(config.get('urls'), str) and
                          config['urls'].startswith(('turn:', 'turns:'))), None)
            if relay:
                await tab.locator('summary').click()
                await tab.locator('#turn-url').fill(relay['urls'])
                await tab.locator('#turn-user').fill(relay['username'])
                await tab.locator('#turn-pass').fill(relay['credential'])
                await tab.locator('#ice button').first.click()
        await tab.locator('.back').click()
        await tab.locator('.path-choice').first.wait_for()
        await tab.locator('#character-name').fill(name)
        await tab.locator('#create-form .enter').click()
        await tab.locator('#play').wait_for(timeout=30000)

    await enter(first, 'Harbor Alice')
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
