"""Probe two signed user sessions through real HTTP/WebSocket signaling and WebRTC."""

import argparse
import asyncio
import contextlib
import functools
import os
import secrets
import shutil
import socket
import subprocess
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit

from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'ops'))


class Static(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@contextlib.contextmanager
def website():
    server = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Static, directory=ROOT))
    Thread(target=server.serve_forever, daemon=True).start()
    try:
        yield f'http://127.0.0.1:{server.server_port}/'
    finally:
        server.shutdown()
        server.server_close()


@contextlib.asynccontextmanager
async def rendezvous(origin):
    from aiohttp import web
    from rendezvous import create_app

    async def serve(port):
        runner = web.AppRunner(create_app([origin]), access_log=None)
        await runner.setup()
        await web.TCPSite(runner, '127.0.0.1', port).start()
        return runner

    runner = await serve(0)
    port = runner.addresses[0][1]

    async def restart():
        nonlocal runner
        await runner.cleanup()
        runner = await serve(port)

    try:
        yield f'http://127.0.0.1:{port}', restart
    finally:
        await runner.cleanup()


@contextlib.contextmanager
def turn_config():
    module = os.environ.get('STITCH_TEST_TURN_MODULE')
    if not module:
        yield None
        return
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        port = sock.getsockname()[1]
    key = secrets.token_urlsafe(24)
    proc = subprocess.Popen(
        ['node', str(ROOT / 'tests/stitch-loopback-turn.mjs'), module, str(port)],
        env={**os.environ, 'STITCH_TEST_KEY': key},
    )
    try:
        yield [{'urls': f'turn:127.0.0.1:{port}?transport=tcp', 'username': 'tester', 'credential': key}]
    finally:
        proc.terminate()
        proc.wait(timeout=5)


async def check(pages, room, ice, endpoint, public, restart=None):
    async with async_playwright() as pw:
        # Isolated browser processes also rule out shared in-memory BroadcastChannel discovery.
        flags = {
            'executable_path': shutil.which('chromium'),
            'args': ['--disable-background-timer-throttling'],
        }
        browsers = await asyncio.gather(*(pw.chromium.launch(**flags) for _ in range(2)))
        tabs = []
        errors = []
        try:

            async def join(browser, name):
                page = await browser.new_page()
                tabs.append(page)
                page.on('pageerror', lambda exc: errors.append(str(exc)))
                await page.goto(pages + 'identity.html', wait_until='domcontentloaded')
                if endpoint:
                    # Both players use the same public-facing settings form as the game.
                    await page.get_by_text('Connection settings', exact=True).click()
                    await page.locator('#discovery-url').fill(endpoint)
                    await page.get_by_role('button', name='Save discovery server').click()
                    await page.wait_for_function(
                        "document.querySelector('#status').textContent.includes('discovery setting saved')"
                    )
                value = await page.evaluate(
                    """async ([room,ice,name])=>{
                    const {joinShard,getPrismIdentity}=await import('./src/network.js');
                    window.states=[];window.visible=[];window.events=[];
                    window.s=await joinShard({room, ...(ice?{iceServers:ice}:{}),
                      character:{name,x:67,y:32,characterId:crypto.randomUUID()},
                      onStatus:s=>states.push(s),onPresence:p=>window.visible=p,onPartyNotice:n=>events.push(n)});
                    return (await getPrismIdentity()).id;
                }""",
                    [room, ice, name],
                )
                return page, value

            (a, aid), (b, bid) = await asyncio.gather(
                join(browsers[0], 'Maren'), join(browsers[1], 'Edda')
            )
            assert aid != bid
            await asyncio.gather(
                *(
                    p.wait_for_function('id=>visible.some(v=>v.id===id)', arg=id, timeout=35000)
                    for p, id in [(a, bid), (b, aid)]
                )
            )
            assert await a.evaluate('id=>s.party.invite(id)', bid)
            await b.wait_for_function("s.party.state().phase==='invited'")
            assert await b.evaluate('s.party.accept()')
            await a.wait_for_function("s.party.state().phase==='joined'")
            await b.wait_for_function("s.party.state().phase==='joined'")
            if restart:
                await restart()
                await asyncio.gather(
                    *(
                        p.wait_for_function(
                            "states.some(s=>s.detail.includes('discovery unavailable')) && !states.at(-1).detail.includes('unavailable')",
                            timeout=15000,
                        )
                        for p in [a, b]
                    )
                )
                c, _ = await join(browsers[0], 'Roan')
                await c.wait_for_function('visible.length===2', timeout=25000)
                assert await a.evaluate("s.party.state().phase==='joined'")
                assert await b.evaluate("s.party.state().phase==='joined'")
                print(
                    'PASS: existing party channels remained joined through an actual rendezvous restart and a third traveller discovered both peers.',
                    flush=True,
                )
            assert not errors, errors
            label = 'public ntfy.sh' if public else 'operator HTTP/WebSocket rendezvous'
            print(
                'PASS: two independent Chromium processes discovered each other through '
                + label
                + ', authenticated distinct Prism identities on native WebRTC and accepted a private party invitation.',
                flush=True,
            )
        except BaseException:
            for p in tabs:
                if not p.is_closed():
                    print(await p.evaluate('window.states?.map(s=>s.detail)||[]'), flush=True)
            raise
        finally:
            await asyncio.gather(*(b.close() for b in browsers))


async def main(public):
    room = 'probe-' + secrets.token_hex(12)
    with website() as pages, turn_config() as ice:
        if public:
            await check(pages, room, ice, None, True)
        else:
            parsed = urlsplit(pages)
            async with rendezvous(parsed.scheme + '://' + parsed.netloc) as (base, restart):
                await check(pages, room, ice, base, False, restart)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        '--public', action='store_true', help='Use one fresh, isolated real ntfy.sh topic for this run.'
    )
    asyncio.run(main(parser.parse_args().public))
