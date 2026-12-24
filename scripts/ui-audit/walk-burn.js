async (page) => {
  const dir = '.playwright-mcp/';
  const log = [];
  const OWNER = '9aK8B44zaXskqtYadaSBSqtrtp9yCiGndeDRmMzP7bBP';
  const MINT = '98HS6b3LySdiyGmiq3LsJTsVndTd68wH7KGpi3ScQFg';
  const INS = '7a414bae133fc150086a78419ec3e7a8d808fc0628a36cb85126a44d5e86c2e9i0';
  const ctx = await page.context().browser().newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  const sims = []; p.on('console', m => { if (m.type()==='error') log.push('CONSOLE '+m.text().slice(0,200)); });
  p.on('request', r => { if (r.url().includes('/api/tx/simulate')) sims.push(r.postData()); });
  // Every chain call that could send is answered here. Nothing leaves this machine as a transaction.
  await ctx.route('**/api/rpc', async route => {
    const b = route.request().postDataJSON();
    const reply = result => route.fulfill({ json: { jsonrpc: '2.0', id: b.id, result } });
    if (b.method === 'getBalance') return reply({ context: { slot: 1 }, value: 50000000 });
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
  try {
  await p.goto('http://localhost:3111/teleburn'); await p.waitForTimeout(1500);
  await p.fill('#mint', MINT); await p.fill('#inscriptionId', INS); await p.waitForTimeout(4000);
  await shot('1-form-filled');
  await p.getByRole('button', { name: /CONTINUE TO VERIFICATION/ }).click(); await p.waitForTimeout(800);
  await shot('2-connect');
  await p.locator('.wallet-adapter-button-trigger').click(); await p.waitForTimeout(600);
  await shot('3-wallet-modal');
  await p.locator('.wallet-adapter-modal-list button').first().click(); await p.waitForTimeout(700);
  await shot('4-chosen-not-connected'); log.push('button after choosing: '+await p.locator('.wallet-adapter-button-trigger').innerText()); await p.locator('.wallet-adapter-button-trigger').click(); await p.waitForTimeout(700); await shot('4b-connected');
  await p.getByText(/READY TO TELEBURN|WOULD FAIL|SIMULATION FAILED/).first().waitFor({ timeout: 25000 }); await p.waitForTimeout(3000);
  await shot('5-preview');
  // Can the user go back and fix a mistake?
  const before = sims.length;
  await p.getByRole('button', { name: /BACK/ }).click(); 
  const seen = [];
  for (let i=0;i<8;i++){ await p.waitForTimeout(400); seen.push(await p.evaluate(()=>[!!document.querySelector('#mint'), document.querySelector('.step-connect')?'connect':document.querySelector('.step-preview')?'preview':'other'].join(':'))); }
  log.push('after BACK (form visible:step) ' + seen.join(' ') + ' | new simulate calls: ' + (sims.length-before));
  await p.getByText(/READY TO TELEBURN|WOULD FAIL|SIMULATION FAILED/).first().waitFor({ timeout: 25000 }); await p.waitForTimeout(2000);
  await p.getByRole('button', { name: /PROCEED/ }).click(); await p.waitForTimeout(600);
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
  await p.goto('http://localhost:3111/docs'); await p.waitForTimeout(1500);
  await p.getByText('User Guide').first().click(); await p.waitForTimeout(1500);
  await p.screenshot({ path: dir + 'walk-10-doc-phone.png' });
  log.push('doc window box ' + JSON.stringify(await p.locator('.document-window').boundingBox()));
  } catch (e) { log.push('STOPPED '+String(e).slice(0,300)); await p.screenshot({path:dir+'walk-stopped.png',fullPage:true}); }
  await ctx.close();
  return log.join('\n');
}
