async (page) => {
  const dir = '.playwright-mcp/';
  const log = [];
  const OWNER = '8vizj4VUCM44RJgkPgzm6oG852KgVN5iFfYyFq9HBAFR';
  const MINT = 'FGpMtNz7YJAvhVqENQ9TE4uKZhn5uAyD7E5PZpR3889J';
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
    await p.screenshot({ path: dir + 'print-' + name + '.png', fullPage: true });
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
  await p.setViewportSize({width:1280,height:720}); await p.waitForTimeout(500);
  await shot('desktop-5-preview');
  log.push('proceed button top at 1280x720: '+JSON.stringify(await p.getByRole('button',{name:/PROCEED/}).boundingBox()));
  // boot timing, first visit and on returning home through the logo
  for (const label of ['first visit','back through logo']) {
    if (label==='first visit') await p.goto('http://localhost:3111/'); else { await p.goto('http://localhost:3111/verify'); await p.waitForTimeout(800); await p.locator('a[href="/"]').first().click(); await p.getByText('Press any key').waitFor(); }
    const t=Date.now(); await p.getByText('INITIATE TELEBURN').waitFor({timeout:20000}); log.push(label+': landing visible after '+(Date.now()-t)+' ms');
  }
  } catch (e) { log.push('STOPPED '+String(e).slice(0,300)); await p.screenshot({path:dir+'walk-stopped.png',fullPage:true}); }
  await ctx.close();
  return log.join('\n');
}
