"""Complete a regional order and coach journey, then restore the character through the Pages UI."""
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright
from pages_smoke import game_url


def check_journey(url):
    with sync_playwright() as pw, TemporaryDirectory() as tmp:
        browser = pw.chromium.launch(headless=True, executable_path=os.environ.get("CHROMIUM_EXECUTABLE"))
        context = browser.new_context(accept_downloads=True, viewport={"width": 1440, "height": 1000}, service_workers="block")
        faults = []
        def allow_assets(route):
            target, base = urlsplit(route.request.url), urlsplit(url)
            if (route.request.method == 'GET' and target.scheme == base.scheme and target.netloc == base.netloc
                    and target.path.startswith(base.path)):
                route.continue_()
            else:
                faults.append(route.request.url)
                route.abort()
        context.route("**/*", allow_assets)
        context.route_web_socket("**/*", lambda ws: (faults.append(ws.url), ws.close()))
        p = context.new_page()
        p.set_default_timeout(20000)
        p.on("pageerror", lambda error: faults.append(str(error)))
        p.goto(url, wait_until="domcontentloaded")
        p.locator("#join-stitch").uncheck()
        p.locator("[data-path=ranger]").click()
        p.locator("#character-name").fill("Elara Wayfarer")
        p.locator("#create-form button.enter").click()
        expect(p.locator("#player-name")).to_have_text("Elara Wayfarer")
        before = p.locator('#coords').inner_text()
        def atlas(category, destination, action):
            p.locator('#play [data-open=atlas]').first.click()
            p.locator('#atlas-category').select_option(category)
            p.locator('#atlas-site').select_option(destination)
            p.locator('[data-chart="'+action+'"]').click()
            expect(p.locator('dialog')).not_to_be_visible()
        atlas('landmarks','mercer','go')
        board = p.locator('#play [data-open=contracts], #play [data-open=commissions]').first
        board.click()
        workshop = p.locator('button[data-contract^="greyhaven.work:"][data-contract-action="acceptContract"]')
        workshop.click()
        p.get_by_role('button',name='Close dialog').click()
        p.locator('#chat-text').fill('Mara, rumor?')
        p.locator('#chat-text').press('Enter')
        expect(p.locator('#log-lines')).to_contain_text('glass-hearted sentinel')
        atlas('landmarks','orchard-tree','go')
        expect(p.locator('#log-lines')).to_contain_text('Timber',timeout=25000)
        p.get_by_role('tab',name='Craft',exact=True).click()
        p.locator('button[data-recipe=arrows]').click()
        expect(p.locator('#log-lines')).to_contain_text('You make')
        atlas('landmarks','mercer','go')
        board.click()
        p.locator('button[data-contract^="greyhaven.work:"][data-contract-action="deliverContract"]').click()
        expect(p.get_by_role('heading',name='Paid commissions')).to_be_visible()
        expect(p.locator('#dialog-content')).to_contain_text('1 completed')
        p.get_by_role('button',name='Close dialog').click()
        atlas('settlements','alderwick','passage')
        expect(p.locator('#region')).to_contain_text('Alderwick',timeout=45000)
        there = p.locator('#coords').inner_text()
        assert before != there
        p.locator('#leave').click()
        p.locator('[data-open=saves]').first.click()
        with p.expect_download() as download:
            p.locator('[data-download]').click()
        sealed=Path(tmp)/'elara.verdant'
        download.value.save_as(sealed)
        assert sealed.stat().st_size>100
        p.get_by_role('button',name='Close dialog').click()
        p.locator('[data-open=retire]').click()
        p.locator('#retire-form input').fill('Elara Wayfarer')
        p.locator('#retire-form button[type=submit]').click()
        expect(p.locator('.saved-row')).to_have_count(0)
        p.locator('#identity').click()
        p.locator('dialog [data-open=saves]').click()
        p.locator('[data-file]').set_input_files(sealed)
        expect(p.locator('[data-confirm]')).to_have_text('Restore Elara Wayfarer')
        p.locator('[data-confirm]').click()
        expect(p.locator('[data-status]')).to_contain_text('is saved on this device')
        p.get_by_role('button',name='Close dialog').click()
        p.reload(wait_until="domcontentloaded")
        p.locator('#join-stitch').uncheck()
        p.locator('#resume').click()
        expect(p.locator('#region')).to_contain_text('Alderwick')
        expect(p.locator('#coords')).to_have_text(there)
        p.locator('#play [data-open=contracts], #play [data-open=commissions]').first.click()
        expect(p.locator('#dialog-content')).to_contain_text('1 completed')
        assert not faults, faults
        print('PASS: regional atlas, local NPC rumor, paid workshop order, overland carriage and sealed restore at destination')
        browser.close()


if __name__ == '__main__':
    with game_url() as url:
        check_journey(url)
