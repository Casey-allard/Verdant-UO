"""Three real PRISM devices share a restricted party over the Stitch data channels."""

async def check_three_party(a, b, c, first, second, third):
    await a.wait_for_function('shard.getPeers().length===2')
    await b.wait_for_function('shard.getPeers().length===2')
    await c.wait_for_function('shard.getPeers().length===2')
    for tab in [a,b,c]:
        await tab.evaluate("""async() => {
          const {mountPartyPanel}=await import('./src/party-panel.js');
          const panel=document.createElement('section');
          panel.id='party-integration-panel';document.body.prepend(panel);
          window.unmountParty=mountPartyPanel(panel,shard,{givePartyAid:()=>({ok:true})});
        }""")
    assert not await b.evaluate('id=>shard.party.invite(id)', third)
    await a.locator('#party-integration-panel').get_by_role('button',name='Invite Pell').click()
    await c.wait_for_function("shard.party.state().phase==='invited'")
    assert not await c.evaluate("shard.party.say('Before acceptance')")
    await c.locator('#party-integration-panel').get_by_role('button',name='Accept invitation').click()
    for tab in [a,b,c]:
        await tab.wait_for_function('shard.party.state().count===3')
    await c.get_by_label('Private party message').fill('The third scout has arrived.')
    await c.get_by_role('button',name='Send privately').click()
    for tab in [a,b]:
        await tab.wait_for_function("notices.some(n=>n.includes('[Party] Pell: The third scout has arrived.'))")
    await b.get_by_label('Party member').select_option(third)
    await b.get_by_role('button',name='Use bandage').click()
    await c.wait_for_function('id=>window.bandagedBy===id',arg=second)
    assert not await a.evaluate('id=>window.bandagedBy===id',second)
    assert await c.evaluate("shard.party.rendezvous('alderwick')")
    for tab in [a,b]:
        await tab.wait_for_function("shard.party.state().marker?.id==='alderwick'")
    await c.get_by_role('button',name='Leave party').click()
    for tab in [a,b]:
        await tab.wait_for_function('shard.party.state().count===2')
    assert not await c.evaluate("shard.party.say('After departure')")
    for tab in [a,b,c]:
        await tab.evaluate("unmountParty(); document.querySelector('#party-integration-panel').remove()")
    await c.evaluate('shard.close()')
    await a.wait_for_function('shard.getPeers().length===1')
    print('PASS: three PRISM devices, leader-managed admission, private member speech, selected bandage, group rendezvous and departure')
