"""Walk beyond the original coast and book an island voyage through the same atlas on a phone."""
import os
from playwright.sync_api import expect, sync_playwright
from pages_smoke import game_url


def test_atlas(url):
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, executable_path=os.environ.get("CHROMIUM_EXECUTABLE"))
        page = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        faults = []
        page.on("pageerror", lambda e: faults.append(str(e)))
        page.goto(url)
        expect(page.locator("#starting-town option")).to_have_count(12)
        page.locator(".hero-place").click()
        expect(page.locator("#atlas-site option")).to_have_count(12)
        page.locator("#atlas-category").select_option("wilds")
        assert page.locator("#atlas-site option").count() >= 25
        page.locator("#chart-search").fill("Cairnmaw")
        expect(page.locator("#atlas-place h3")).to_contain_text("Cairnmaw")
        page.locator("#atlas-category").select_option("settlements")
        page.locator("#atlas-site").select_option("greyhaven")
        page.locator("[data-chart=home]").click()
        page.locator("#join-stitch").uncheck()
        page.locator("#create-form .enter").click()
        expect(page.locator("#world")).to_be_visible()
        page.locator("#play [data-open=atlas]").first.click()
        page.locator("#atlas-site").select_option("alderwick")
        page.locator("[data-chart=go]").click()
        expect(page.locator("#journey-status")).to_contain_text("Alderwick")
        expect(page.locator("#region")).to_have_text("Alderwick", timeout=65000)
        expect(page.locator("#journey-status")).to_be_empty(timeout=10000)
        x, y = [int(t) for t in page.locator("#coords").inner_text().split("/")]
        assert min(x, y) >= 64
        page.locator("#identity").click()
        page.locator("[data-copy-meeting]").click()
        assert "meet=alderwick" in page.locator(".meeting-url").input_value()
        page.get_by_role("button", name="Close dialog").click()
        page.locator("#leave").click()
        page.locator("[data-new]").click()
        page.locator("#starting-town").select_option("starfall")
        page.locator("#character-name").fill("Starfall Voyager")
        page.locator("#create-form .enter").click()
        expect(page.locator("#region")).to_contain_text("Starfall")
        page.locator("#play [data-open=atlas]").first.click()
        page.locator("#atlas-site").select_option("greyhaven")
        expect(page.locator("#atlas-place")).to_contain_text("ferry")
        page.locator("[data-chart=passage]").click()
        expect(page.locator("#journey-status")).to_contain_text("Ferry")
        expect(page.locator("#region")).to_contain_text("Greyhaven",timeout=45000)
        assert page.evaluate("document.body.scrollWidth<=innerWidth")
        assert not faults, faults
        print("PASS: mobile world directory, 100+ tile overland journey beyond Greyhaven, meeting link and island ferry.")
        browser.close()


if __name__ == "__main__":
    with game_url() as root:
        test_atlas(root)
