"""Run against an HTTP-served shard using Playwright and Chromium. Pass its base URL as argv[1]."""
from urllib.parse import urljoin
from playwright.sync_api import sync_playwright
import os
import sys

base = (sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:3000/').rstrip('/')+'/'
module = urljoin(base,'src/world-projection.js')
sample = urljoin(base,'_geometry_check')
key = 'greyhaven-geometry-v1-ee4469a42f446fa01fdd27b59842aa7573f96921713342c5862504180a520b45'

with sync_playwright() as playwright:
    browser=playwright.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    context=browser.new_context()
    context.route(sample,lambda route:route.fulfill(body='<title>Geometry verification</title>',content_type='text/html'))
    isolated=context.new_page()
    def run():
        isolated.goto(sample)
        return isolated.evaluate('''async url=>{const world=await import(url);const engine=await import(new URL('engine.js',url));
          for(let i=0;i<4096;i++){const x=i%64,y=Math.floor(i/64);if(world.planeX[i] !== (x-y)*17 || world.planeY[i] !==(x+y)*8.5 || world.relief[i]!==engine.terrainHeight(x,y))throw Error('geometry mismatch at '+i);}
          return [world.geometryBacking,world.geometryCache,world.projectionBackend]}''',module)
    assert run()==['opfs-sync','filled','VerdantUI SIMD128']
    assert run()==['opfs-sync','warm','VerdantUI SIMD128']
    # Corrupt a committed byte without truncating the file. The following boot must repair the slab.
    isolated.evaluate('''async key=>{const dir=await (await navigator.storage.getDirectory()).getDirectoryHandle('verdant-uo-vram');
        const file=await dir.getFileHandle(key+'.bin');const writer=await file.createWritable({keepExistingData:true});
        await writer.write({type:'write',position:12,data:new Uint8Array([254])});await writer.close()}''',key)
    assert run()==['opfs-sync','filled','VerdantUI SIMD128']
    holder=context.new_page();holder.goto(sample)
    holder.evaluate('''async key=>{await new Promise(resolve=>{navigator.locks.request(key,async()=>{resolve();await new Promise(release=>window.releaseLock=release)})})}''',key)
    assert run()==['memory','resident','VerdantUI SIMD128']
    holder.evaluate('releaseLock()')
    assert run()==['opfs-sync','warm','VerdantUI SIMD128']
    print('Chromium verified OPFS fill, warm hit, corruption repair, competing-tab memory fallback and post-lock warm hit. All 4,096 rows matched on each boot.')
    browser.close()
