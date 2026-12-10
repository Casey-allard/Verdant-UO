"""Leave the local district and keep an authenticated party and chartered guild together."""
import asyncio


async def check_guild_journey(a, b):
    async def close(tab):
        if await tab.locator('dialog').is_visible():
            await tab.get_by_role('button', name='Close dialog').click()

    async def open_dialog(tab, name):
        await close(tab)
        await tab.locator(f'#play [data-open={name}]').first.click()

    for tab in (a,b):
        await open_dialog(tab,'guild')
    await a.get_by_label('Guild name').fill('Coastal Surveyors')
    await a.get_by_label('Charter purpose').fill('Chart the road from Greyhaven to Alderwick.')
    await a.get_by_role('button',name='Found guild').click()
    await a.get_by_role('button',name='Invite Harbor Ben to guild').click()
    await b.get_by_role('button',name='Accept guild invitation').click()
    await b.get_by_role('button',name='Resign membership').wait_for()
    await a.get_by_role('button',name='Dismiss Harbor Ben').wait_for()
    await open_dialog(a,'party')
    await open_dialog(b,'party')
    await a.get_by_role('button',name='Invite Harbor Ben').click()
    await b.get_by_role('button',name='Accept invitation').click()
    await a.get_by_role('button',name='Rally here').wait_for()
    await close(a)
    await a.get_by_role('tab',name='Nearby').click()
    await a.locator('[data-act=interact][data-id=mercer]').first.click()
    await a.locator('#sheet-body [data-act=buy][data-item=pickaxe]').wait_for()
    await open_dialog(a,'atlas')
    await a.locator('#atlas-category').select_option('settlements')
    await a.locator('#atlas-site').select_option('alderwick')
    await a.locator('[data-chart=passage]').click()
    await a.wait_for_function("document.querySelector('#region')?.textContent.includes('Alderwick')",timeout=55000)
    assert 'Greyhaven' in await b.locator('#region').inner_text()
    await open_dialog(a,'party')
    await a.get_by_label('Private party message').fill('Alderwick road is clear.')
    await a.get_by_role('button',name='Send privately').click()
    await b.wait_for_function("document.querySelector('#log-lines').textContent.includes('Alderwick road is clear.')")
    await open_dialog(a,'guild')
    await open_dialog(b,'guild')
    await a.get_by_label('Guild speech').fill('The expedition reached Alderwick.')
    await a.get_by_role('button',name='Speak to guild').click()
    await b.get_by_text('Harbor Alice · The expedition reached Alderwick.',exact=True).wait_for()
    await a.get_by_role('button',name='Dismiss Harbor Ben').click()
    await b.get_by_role('button',name='Found guild').wait_for()
    for page in (a,b):
        await close(page)
        await page.locator('#leave').click()
    print('PASS: founder-signed enrollment, real coach journey, party and guild speech across districts, member removal')
