async (page) => {
  const dir = '.playwright-mcp/';
  const log = [];
  const OWNER = '9aK8B44zaXskqtYadaSBSqtrtp9yCiGndeDRmMzP7bBP';
  const MINT = '98HS6b3LySdiyGmiq3LsJTsVndTd68wH7KGpi3ScQFg';
  const INS = '7a414bae133fc150086a78419ec3e7a8d808fc0628a36cb85126a44d5e86c2e9i0';
  const ctx = await page.context().browser().newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  p.on('console', m => { if (m.type()==='error') log.push('CONSOLE '+m.text().slice(0,200)); });
  // Every chain call that could send is answered here. Nothing leaves this machine as a transaction.
  await ctx.route('**/api/rpc', async route => {
    const b = route.request().postDataJSON();
    const reply = result => route.fulfill({ json: { jsonrpc: '2.0', id: b.id, result } });
    if (b.method === 'sendTransaction') { log.push('sendTransaction intercepted'); return reply('1'.repeat(64)); }
    if (b.method === 'getSignatureStatuses') return reply({ context: { slot: 1 }, value: [{ slot: 1, confirmations: null, err: null, confirmationStatus: 'finalized' }] });
    return route.abort();
  });
  await p.addInitScript((owner) => {
    const A='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
    let n=0n; for (const c of owner) n=n*58n+BigInt(A.indexOf(c));
    const bytes=new Uint8Array(32); for (let i=31;i>=0;i--){bytes[i]=Number(n&255n);n>>=8n;}
    const w={isPhantom:true,isConnected:false,publicKey:null,on(){},off(){},
      async connect(){w.isConnected=true;w.publicKey={toBytes:()=>bytes,toBase58:()=>owner};return{publicKey:w.publicKey}},
      async disconnect(){w.isConnected=false},
      async signTransaction(tx){ tx.signatures[0]=new Uint8Array(64).fill(7); return tx; }};
    window.isPhantomInstalled=true; window.phantom={solana:w}; window.solana=w;
  }, OWNER);
  const shot = async (name) => {
    const m = await p.evaluate(() => ({ h: document.documentElement.scrollHeight, w: document.documentElement.scrollWidth, words: document.body.innerText.split(/\s+/).length }));
    log.push(name + ' ' + JSON.stringify(m));
    await p.screenshot({ path: dir + 'walk-' + name + '.png', fullPage: true });
  };
  // Chromium can send a click made right after a scroll to the ordinals.com frame's old place.
  const settle = async (target) => { await target.scrollIntoViewIfNeeded(); await p.waitForTimeout(250); return target; };
  try {
  await p.goto('http://localhost:3111/teleburn'); await p.waitForTimeout(1500);
  await p.getByRole('button', { name: 'Phantom' }).click(); await p.waitForTimeout(700);
  await p.fill('#mint', MINT); await p.fill('#inscriptionId', INS); await p.waitForTimeout(4000);
  await shot('1-choose');
  const review = async () => {
    await p.getByRole('button', { name: 'Review', exact: true }).click();
    await p.getByRole('button', { name: 'Burn this NFT' }).waitFor({ timeout: 25000 });
  };
  await review(); await p.waitForTimeout(1500);
  await shot('5-review');
  const chosen = () => p.evaluate(() => [document.querySelector('[aria-current=step]')?.textContent,
    document.querySelector('#mint')?.value, document.querySelector('#inscriptionId')?.value, document.activeElement.tagName].join(' '));
  await p.goBack(); await p.waitForTimeout(500);
  log.push('browser Back: ' + await chosen());
  await review();
  await (await settle(p.getByRole('button', { name: 'Back', exact: true }))).click(); await p.waitForTimeout(500);
  log.push('page Back: ' + await chosen());
  await review();
  await (await settle(p.getByRole('button', { name: 'Burn this NFT' }))).click({ force: true }); await p.waitForTimeout(300);
  log.push('after a press with an empty box: ' + await p.locator('[aria-current=step]').innerText());
  for (const box of await p.locator('main input[type=checkbox]').all()) await (await settle(box)).check();
  await (await settle(p.getByRole('button', { name: 'Burn this NFT' }))).click(); await p.waitForTimeout(600);
  await shot('6-execute');
  await p.getByRole('button', { name: /EXECUTE TELEBURN/ }).click(); await p.waitForTimeout(400);
  await p.screenshot({ path: dir + 'walk-7-modal.png' });
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  log.push('modal still open after Escape: ' + await p.locator('[role=dialog]').isVisible());
  log.push('focus inside modal: ' + await p.evaluate(()=>!!document.activeElement.closest('[role=dialog]')));
  await p.locator('.confirm-checkbox input').check();
  await p.getByRole('button', { name: /CONFIRM BURN/ }).click(); 
  await p.getByText('TELEBURN COMPLETE').first().waitFor({ timeout: 25000 }); await p.waitForTimeout(900);
  await p.screenshot({ path: dir + 'walk-8-celebration.png' });
  await p.waitForTimeout(5000);
  await shot('9-done');
  await p.goBack(); await p.waitForTimeout(500);
  log.push('Back after a confirmed burn: ' + await chosen());
  await p.goto(`http://localhost:3111/teleburn?mint=${MINT}&inscriptionId=${INS}`); await p.waitForTimeout(1500);
  log.push('opened from a link that names both: ' + await chosen());
  await p.goto('http://localhost:3111/docs'); await p.waitForTimeout(1500);
  await p.getByText('User Guide').first().click(); await p.waitForTimeout(1500);
  await p.screenshot({ path: dir + 'walk-10-doc-phone.png' });
  log.push('doc window box ' + JSON.stringify(await p.locator('.document-window').boundingBox()));
  } catch (e) { log.push('STOPPED '+String(e).slice(0,300)); await p.screenshot({path:dir+'walk-stopped.png',fullPage:true}); }
  await ctx.close();
  return log.join('\n');
}
