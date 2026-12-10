"""Enter and resume a character against a subpath-mounted checkout or a published Pages URL."""

import os
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
from urllib.parse import urlsplit, urlunsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@contextmanager
def game_url():
    published = os.environ.get("PAGES_SMOKE_URL")
    if published:
        parts = urlsplit(published)
        if parts.scheme != "https" or not parts.hostname or parts.username or parts.password:
            raise ValueError("The Pages environment URL must be a public HTTPS URL")
        yield urlunsplit((parts.scheme, parts.netloc, parts.path.rstrip("/") + "/", "", ""))
        return

    repository = os.environ.get("GITHUB_REPOSITORY", "Casey-allard/Verdant-UO").split("/")[-1]
    with TemporaryDirectory() as parent:
        (Path(parent) / repository).symlink_to(ROOT, target_is_directory=True)
        handler = partial(QuietHandler, directory=parent)
        with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
            Thread(target=server.serve_forever, daemon=True).start()
            try:
                yield f"http://127.0.0.1:{server.server_port}/{repository}/"
            finally:
                server.shutdown()


def check_paperdoll(page):
    page.get_by_role("button", name="Open character paperdoll", exact=True).click()
    doll = page.locator("#paperdoll-panel")
    expect(doll.locator(".pd-figure")).to_be_visible()
    main_hand = doll.locator('[data-slot="weapon"]')
    expect(main_hand).to_have_attribute("data-item", "sword")
    main_hand.click()
    doll.locator('[data-doll-action="unequip"]').click()
    expect(main_hand).to_have_attribute("aria-label", "Main hand · Empty")
    loose_sword = doll.locator('[data-token="bag:sword"]')
    expect(loose_sword).to_be_visible()
    loose_sword.click()
    doll.locator('[data-doll-action="equip"]').click()
    expect(main_hand).to_have_attribute("data-item", "sword")
    expect(loose_sword).to_have_count(0)
    page.keyboard.press("Escape")
    expect(doll).not_to_be_visible()


def check(url):
    base = urlsplit(url)
    faults, wasm = [], set()
    with sync_playwright() as pw:
        # The default uses the Chromium revision installed with Playwright in CI.
        browser = pw.chromium.launch(headless=True, executable_path=os.environ.get("CHROMIUM_EXECUTABLE"))
        ctx = browser.new_context(viewport={"width": 1366, "height": 1000}, service_workers="block")
        def read_only(route):
            req = route.request
            target = urlsplit(req.url)
            if (req.method == "GET" and target.scheme == base.scheme and target.netloc == base.netloc
                    and target.path.startswith(base.path)):
                route.continue_()
            else:
                faults.append(f"Unexpected {req.method} outside game assets: {req.url}")
                route.abort()

        def forbid_socket(route):
            faults.append(f"Local game attempted a network session: {route.url}")
            route.close()

        ctx.route("**/*", read_only)
        ctx.route_web_socket("**/*", forbid_socket)
        page = ctx.new_page()
        page.set_default_timeout(15000)
        page.on("pageerror", lambda error: faults.append(str(error)))

        def response(res):
            if res.status >= 400:
                faults.append(f"HTTP {res.status} for {res.url}")
            if urlsplit(res.url).path.endswith(".wasm") and res.ok:
                wasm.add(urlsplit(res.url).path.rsplit("/", 1)[-1])

        page.on("response", response)
        page.goto(url, wait_until="domcontentloaded")
        expect(page.locator(".path-choice")).to_have_count(3)
        page.locator("#join-stitch").uncheck()
        name = "Harbor Traveler"
        page.locator("#character-name").fill(name)
        page.locator("#create-form button.enter").click()
        expect(page.locator("#player-name")).to_have_text(name)
        expect(page.locator("#net-state")).to_have_text("Local play")
        canvas = page.locator("#world")
        expect(canvas).to_be_visible()
        page.wait_for_function("""() => {
          const canvas = document.querySelector('#world');
          if (!canvas || canvas.width < 100 || canvas.height < 100) return false;
          const ctx = canvas.getContext('2d');
          const points = Array.from({length: 16}, (_, i) => Array.from(ctx.getImageData(
            (i % 4 + 1) * canvas.width / 5, (Math.floor(i / 4) + 1) * canvas.height / 5, 1, 1).data).join());
          return new Set(points).size > 3;
        }""")
        page.get_by_role("tab", name="Backpack").click()
        expect(page.locator("#sheet-body")).to_contain_text("Iron longsword")
        check_paperdoll(page)
        page.locator("#war-mode").click()
        expect(page.locator("#war-mode")).to_have_attribute("aria-pressed", "true")
        page.locator("#leave").click()
        expect(page.locator("#resume")).to_be_visible()
        page.reload(wait_until="domcontentloaded")
        expect(page.locator(".saved-row.chosen")).to_contain_text(name)
        page.locator("#join-stitch").uncheck()
        page.locator("#resume").click()
        expect(page.locator("#player-name")).to_have_text(name)
        expect(page.locator("#net-state")).to_have_text("Local play")
        assert {"shards-rules.wasm", "verdant-wasm.wasm", "verdant-simd.wasm"} <= wasm, wasm
        assert not faults, faults
        browser.close()
    print(f"PASS: gateway, rules and rendering Wasm, paperdoll equipment, backpack, war mode, save and resume on {url}")


if __name__ == "__main__":
    with game_url() as target:
        check(target)
