"""Stream and render the continent in Chromium. Pass the static site's base URL."""

import json
import os
import statistics
import sys
from urllib.parse import urljoin

from playwright.sync_api import sync_playwright

BASE = (sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3000').rstrip('/') + '/'
DUNGEONS = [(185, 188), (787, 325), (748, 760), (885, 96), (150, 585)]
CLIMATES = [(814, 167), (739, 389), (812, 660), (115, 680)]
SURVEY = [(31, 31), (62, 32), (65, 32), (146, 100), (206, 374), (823, 151),
          (743, 406), (823, 674), (534, 719), *CLIMATES, *DUNGEONS, (31, 31)]
VIEWPORT = '''<body style="margin:0"><canvas
    style="width:100vw;height:100vh;image-rendering:pixelated;display:block"></canvas></body>'''

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium'),
        headless=True, args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 940, 'height': 537})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.route('**/_continent', lambda route: route.fulfill(content_type='text/html', body=VIEWPORT))
    page.goto(urljoin(BASE, '_continent'))
    page.evaluate('''async () => {
        const {createWorldView} = await import('./src/world.js');
        window.map = await import('./src/map.js');
        window.geo = await import('./src/world-projection.js');
        window.canvas = document.querySelector('canvas');
        window.viewer = createWorldView(canvas);
        window.focusAt = (x,y) => {
            const player = {id:'survey', kind:'player', name:'Cartographer', x, y};
            viewer.render({player, entities:map.mapEntities, peers:[]});
            viewer.centerPlayer();
        };
    }''')
    readings = []
    for x, y in SURVEY:
        page.evaluate('([x,y]) => focusAt(x,y)', [x, y])
        page.wait_for_function('''([x,y]) => canvas.dataset.district === `${x>>6},${y>>6}` &&
            !!geo.peekChunkGeometry(x>>6,y>>6) && viewer.stats().pending === 0''', arg=[x, y])
        page.wait_for_timeout(80)
        state = page.evaluate('''() => ({world:map.residentMapChunks(),
            geometry:geo.residentGeometryChunks(), ...viewer.stats(), backing:canvas.dataset.geometryBacking})''')
        assert state['world'] <= 12 and state['geometry'] <= 9, state
        assert state['patches'] <= 56 and state['visibleDistricts'] <= 9, state
        assert state['backing'] == 'opfs-sync', state
        readings.append(state)
        if os.environ.get('SURVEY_SCREENSHOTS') and (x, y) in CLIMATES + DUNGEONS:
            page.screenshot(path=f'/tmp/uo-survey-{x}-{y}.png')

    for zoom in [.75, 1.35, 1]:
        page.evaluate('(z) => viewer.setZoom(z)', zoom)
        page.wait_for_timeout(150)
        assert page.evaluate('viewer.tileAt(470,290)') == {'x': 31, 'y': 31}

    # Clock, accessibility and per-device weather preference survive region changes.
    page.evaluate('Date.now = () => 24 * 60_000 * 590 + 17 * 60_000')
    assert page.evaluate('viewer.atmosphere().period') == 'Dusk'
    assert page.evaluate('viewer.atmosphere().time') == '17:00'
    page.emulate_media(reduced_motion='reduce')
    assert page.evaluate('viewer.atmosphere().reducedMotion')
    page.evaluate('viewer.setWeatherEnabled(false)')
    assert not page.evaluate('viewer.atmosphere().enabled')
    page.evaluate('''async () => {
        viewer.destroy();
        const {createWorldView} = await import('./src/world.js');
        window.viewer = createWorldView(canvas);
        focusAt(885,96);
    }''')
    assert not page.evaluate('viewer.atmosphere().enabled')
    assert page.evaluate('viewer.atmosphere().weather') == 'Sheltered'
    page.evaluate('viewer.setWeatherEnabled(true)')
    assert page.evaluate('viewer.atmosphere().enabled')
    assert not errors, errors
    print(json.dumps({
        'shots': len(readings),
        'maxMapDistricts': max(x['world'] for x in readings),
        'maxGeometryDistricts': max(x['geometry'] for x in readings),
        'maxPatches': max(x['patches'] for x in readings),
        'medianRetainedPaintMs': round(statistics.median(x['lastRenderMs'] for x in readings), 2),
        'maxRetainedPaintMs': round(max(x['lastRenderMs'] for x in readings), 2),
    }))
    browser.close()
