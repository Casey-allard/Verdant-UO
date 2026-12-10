"""Two isolated Chromium profiles, real Stitch WebRTC and Prism cryptography.

Run with Python Playwright installed. Only the public ntfy HTTP/WS boundary is
replaced by an in-process relay. No public messages are published by the test.
"""
import asyncio
import functools
import json
import os
import secrets
import socket
import subprocess
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
from threading import Thread
from urllib.parse import urlsplit
from playwright.async_api import async_playwright
from frontier_browser import check_frontier
from guild_browser import check_guild_journey
from magery_browser import cross_moongate
from encounter_browser import fight_sentinel
from party_ui_browser import check_party_ui
from party_group_browser import check_three_party
from steward_browser import check_steward

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def do_GET(self):
        gate = getattr(self.server, 'main_gate', None)
        if gate and urlsplit(self.path).path.endswith('/src/main.js'):
            gate[0].set()
            gate[1].wait(25)
        super().do_GET()

    def log_message(self, *args):
        pass


async def main():
    server = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(QuietHandler, directory=ROOT))
    Thread(target=server.serve_forever, daemon=True).start()
    origin = f'http://127.0.0.1:{server.server_port}'
    ice = json.loads(os.environ.get('STITCH_TEST_ICE', '[]'))
    turn, module = None, os.environ.get('STITCH_TEST_TURN_MODULE')
    if module:
        with socket.socket() as reserved:
            reserved.bind(('127.0.0.1', 0))
            port = reserved.getsockname()[1]
        key = secrets.token_urlsafe(24)
        turn = subprocess.Popen(['node', str(ROOT / 'tests/stitch-loopback-turn.mjs'), module, str(port)],
                                env={**os.environ, 'STITCH_TEST_KEY': key})
        ice = [{'urls': f'turn:127.0.0.1:{port}?transport=tcp', 'username': 'tester', 'credential': key}]
    sockets, retained = {}, {}
    errors = []
    try:
        async with async_playwright() as pw:
            browser = await pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])

            async def ws(route):
                topic = urlsplit(route.url).path.split('/')[1]
                bucket = sockets.setdefault(topic, [])
                bucket.append(route)


            async def http(route):
                req = route.request
                topic = urlsplit(req.url).path.split('/')[1]
                headers = {
                    'Access-Control-Allow-Origin': origin,
                    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
                    'Access-Control-Allow-Headers': 'cache,content-type',
                }
                if req.method == 'POST':
                    event = json.dumps({'event': 'message', 'message': req.post_data})
                    if (await req.all_headers()).get('cache') == 'yes':
                        retained.setdefault(topic, []).append(event)
                    for socket in list(sockets.get(topic, [])):
                        socket.send(event)
                await route.fulfill(status=200, headers=headers,
                                    body='\n'.join(retained.get(topic, [])) if req.method == 'GET' else '')

            async def client():
                ctx = await browser.new_context()
                await ctx.route_web_socket('wss://ntfy.sh/**', ws)
                await ctx.route('https://ntfy.sh/**', http)
                tab = await ctx.new_page()
                tab.on('pageerror', lambda exc: errors.append(str(exc)))
                await tab.goto(origin + '/identity.html')
                return tab

            if not os.environ.get('STITCH_SKIP_STEWARD'):
                await check_steward(pw, client, origin, ice, ws, http)
            if os.environ.get('STITCH_ONLY_STEWARD'):
                assert not errors, errors
                await browser.close()
                return
            a, b = await client(), await client()
            async def join(page, name):
                await page.evaluate('v => window.testIce = v', ice)
                return await page.evaluate("""async name => {
                    const net = await import('./src/network.js');
                    const {id} = await net.getPrismIdentity();
                    window.peers = []; window.messages = []; window.statuses = [];
                    window.shared = {v:1,nodes:[]};
                    window.shard = await net.joinShard({character:{name,x:8,y:9,profession:'Scribe',characterId:'test-avatar-'+name},
                      iceServers:testIce, onTrade:(message,sender)=>{window.lastTrade={message,sender};}, onPartyNotice:v=>(window.notices??=[]).push(v),
                      onPartyAid:p=>{window.bandagedBy=p.id;return {ok:true};}, onPresence: v=>peers=v, onChat: v=>messages.push(v),
                      onStatus:v=>statuses.push(v),onAuthority:v=>{window.host=v;window.game?.setWorldAuthority(v,intent=>shard.worldIntent(intent));},
                      getWorld:()=>window.game?.getSharedWorld() ?? shared,onWorld:v=>{window.shared=v;window.game?.applySharedWorld(v);},
                      onWorldIntent:(intent,peer,position)=>{if(window.game)return game.applyWorldIntent(intent,peer,position);window.intent={intent,peer,position}; window.shared={v:1,nodes:[{id:intent.id,owner:peer}]};}});
                    return id;
                }""", name)
            first, second = await join(a, 'Eryn'), await join(b, 'Ivo')
            assert first != second
            await a.wait_for_function('peers.length === 1 && peers[0].name==="Ivo"', timeout=30000)
            await b.wait_for_function('peers.length === 1 && peers[0].name==="Eryn"')
            assert await a.evaluate('peers[0].id') == second
            assert await b.evaluate('peers[0].id') == first
            assert await a.evaluate('host') and not await b.evaluate('host')
            trade = {'v': 1, 'type': 'offer', 'tradeId': 'transport-test', 'fromChar': 'test-avatar-Eryn', 'toChar': 'test-avatar-Ivo'}
            assert not await a.evaluate('([id,msg])=>shard.tradeSend(id,{...msg,toChar:"other-character"})', [second,trade])
            assert await a.evaluate('([id,msg])=>shard.tradeSend(id,msg)', [second,trade])
            await b.wait_for_function('window.lastTrade?.message.tradeId === "transport-test"')
            assert await b.evaluate('lastTrade.sender.id') == first
            assert await b.evaluate('lastTrade.sender.characterId') == 'test-avatar-Eryn'
            await b.evaluate('shard.update({x:9,dead:false,color:"#8154a0"})')
            await a.wait_for_function('peers[0].x===9 && peers[0].color==="#8154a0"')
            await b.evaluate('shard.update({gate:{id:"test-gate",until:Date.now()+30000,from:{x:31,y:31},to:{x:32,y:31}}})')
            await a.wait_for_function('peers[0].gate?.to.x === 32')
            await b.evaluate('shard.update({gate:{id:"bad-gate",until:Date.now()+90000,from:{x:31,y:31},to:{x:32,y:31}}})')
            await a.wait_for_function('peers[0].gate === null')
            await b.evaluate('shard.say("By the harbour.")')
            await a.wait_for_function('messages[0]?.text==="By the harbour."')
            assert await a.evaluate('messages[0].id') == second
            await b.evaluate('shard.update({x:40,y:40})')
            await a.wait_for_function('peers[0].x===40')
            assert not await b.evaluate('shard.say("Outside hearing range.")')
            await b.evaluate('shard.update({x:9,y:9})')
            await a.wait_for_function('peers[0].x===9')
            await b.evaluate('shard.worldIntent({kind:"harvest",id:"ore",requestId:"request-1"})')
            await a.wait_for_function('window.intent?.position.x===9')
            await b.wait_for_function('shared.nodes[0]?.id==="ore"')
            assert await b.evaluate('shared.nodes[0].owner') == second
            await a.evaluate('id=>shard.party.invite(id)', second)
            await b.wait_for_function("shard.party.state().phase==='invited'")
            assert not await b.evaluate("shard.party.say('not joined')")
            await b.evaluate('shard.party.accept()')
            await a.wait_for_function("shard.party.state().phase==='joined'")
            await b.wait_for_function("shard.party.state().phase==='joined'")
            await a.evaluate("shard.party.say('Meet by the pier.')")
            await b.wait_for_function("notices.some(x=>x.includes('[Party] Eryn: Meet by the pier.'))")
            await a.evaluate('shard.party.rally()')
            await b.wait_for_function("shard.party.state().marker?.x===8")
            await a.evaluate("shard.party.offerAid(()=>({ok:true}))")
            await b.wait_for_function("window.bandagedBy === " + json.dumps(first))
            challenger = await client()
            third = await join(challenger, 'Pell')
            await check_three_party(a, b, challenger, first, second, third)
            await fight_sentinel(a, b)
            await cross_moongate(a, b)
            await a.evaluate('shard.close()')
            await b.wait_for_function('peers.length === 0 && host')
            await b.evaluate('shard.close()')
            await check_frontier(a, b)
            await b.reload()
            assert await b.evaluate("(async()=> (await (await import('./src/network.js')).getPrismIdentity()).id)()") == second
            await a.reload()
            await a.locator('#offer').click()
            await a.locator('#offering').wait_for()
            offer = await a.locator('#offer-uri').input_value()
            old = await b.locator('#held').inner_text()
            assert old == second
            await b.locator('#uri').fill(offer)
            await b.locator('#join button').click()
            await a.locator('#verify').wait_for()
            code = (await b.locator('#pair-code').inner_text()).split()[1]
            await a.locator('#code').fill('000000' if code != '000000' else '111111')
            await a.locator('#verify button').click()
            await a.wait_for_function("document.querySelector('#status').textContent.includes('refused')")
            await a.locator('#code').fill(code)
            await a.locator('#verify button').click()
            await b.wait_for_function("document.querySelector('#held').textContent === " + json.dumps(first))
            await b.locator('#profiles').select_option(second)
            await b.wait_for_function("document.querySelector('#held').textContent === " + json.dumps(second))
            hud_a, hud_b = await client(), await client()
            await check_party_ui(hud_a, hud_b, ice, server)
            await check_guild_journey(hud_a, hud_b)
            isolated = await browser.new_context()
            await isolated.route('https://ntfy.sh/**', lambda route: route.abort())
            await isolated.route_web_socket('wss://ntfy.sh/**', lambda ws: ws.close(code=1013, reason='Fixture outage'))
            lone = await isolated.new_page()
            lone.on('pageerror', lambda exc: errors.append(str(exc)))
            await lone.goto(origin + '/identity.html')
            await join(lone, 'Aster')
            await lone.wait_for_function("statuses.at(-1)?.state === 'degraded'")
            assert await lone.evaluate('peers.length === 0 && host')
            await lone.evaluate('shard.close()')
            assert not errors, errors
            await browser.close()
            print('PASS: isolated profiles, signed presence, WebRTC movement/chat, resource authority, '
                  'parties, private speech, rally, peer aid, cooperative sentinel, frontier, steward departure, identity reload, wrong-code rejection, existing-ID linking, roster selection, gate presence, provider outage and two-client Party/Trade/Frontier HUD')
    finally:
        if turn:
            turn.terminate()
            turn.wait(timeout=5)
        server.shutdown()
        server.server_close()


if __name__ == '__main__':
    asyncio.run(main())
