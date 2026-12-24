// oxlint-disable-next-line no-unused-expressions -- the Playwright tool takes one bare function
async (page) => {
  const OWNER = '9aK8B44zaXskqtYadaSBSqtrtp9yCiGndeDRmMzP7bBP';
  const URL = 'http://localhost:3111/history';
  const REFUSED = 'You closed the request or refused it. Nothing happened.';
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1';
  const ANDROID = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
  const browser = page.context().browser();

  const fakeWallet = ({ owner, refuse }) => {
    const A = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
    let n = 0n; for (const c of owner) n = n * 58n + BigInt(A.indexOf(c));
    const bytes = new Uint8Array(32); for (let i = 31; i >= 0; i--) { bytes[i] = Number(n & 255n); n >>= 8n; }
    window.asked = 0;
    const w = { isPhantom: true, isConnected: false, publicKey: null, on() {}, off() {},
      async connect() {
        window.asked += 1;
        if (refuse) throw Object.assign(new Error('User rejected the request.'), { code: 4001 });
        w.isConnected = true; w.publicKey = { toBytes: () => bytes, toBase58: () => owner };
        return { publicKey: w.publicKey };
      },
      async disconnect() { w.isConnected = false; } };
    window.isPhantomInstalled = true; window.phantom = { solana: w }; window.solana = w;
  };

  const scenario = (name, { width, userAgent, wallet }, steps) => async () => {
    const log = [];
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, ...(userAgent && { userAgent }) });
    await ctx.route('**/api/**', (route) => route.fulfill({ status: 503, json: { error: 'answered by the test' } }));
    const p = await ctx.newPage();
    p.setDefaultTimeout(10000);
    p.on('pageerror', (e) => log.push('PAGE ERROR ' + String(e).slice(0, 200)));
    p.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('503')) log.push('CONSOLE ' + m.text().slice(0, 200)); });
    if (wallet) await p.addInitScript(fakeWallet, { owner: OWNER, ...wallet });
    try {
      await p.goto(URL);
      await steps(p, log, ctx);
    } catch (e) { log.push('STOPPED ' + String(e).slice(0, 300)); }
    await p.screenshot({ path: `.playwright-mcp/wallet-${name}.png` }).catch(() => undefined);
    await ctx.close();
    return `${name}: ${log.join(' | ')}`;
  };
  const phantom = (p) => p.getByRole('button', { name: 'Phantom' });
  const asked = (p) => p.evaluate(() => window.asked);

  const results = await Promise.all([
    scenario('connect-and-reload', { width: 390, wallet: { refuse: false } }, async (p, log) => {
      await phantom(p).click();
      await p.getByText('9aK8B44z').first().waitFor();
      log.push('one press: connected, wallet asked ' + await asked(p));
      await p.reload();
      await phantom(p).waitFor(); await p.waitForTimeout(1500);
      log.push('after reload: wallet asked ' + await asked(p));
      await phantom(p).click();
      await p.getByText('9aK8B44z').first().waitFor();
      log.push('same wallet pressed: connected, wallet asked ' + await asked(p));
    }),
    scenario('refused', { width: 1280, wallet: { refuse: true } }, async (p, log) => {
      await phantom(p).click();
      await p.getByText(REFUSED).waitFor();
      log.push('sentence shown, wallet asked ' + await asked(p));
    }),
    scenario('none', { width: 390 }, async (p, log) => {
      await p.getByText('No wallet found.').waitFor();
      log.push('sentence shown, scroll width ' + await p.evaluate(() => document.documentElement.scrollWidth));
    }),
    scenario('iphone', { width: 390, userAgent: IPHONE }, async (p, log, ctx) => {
      await ctx.route('https://phantom.app/**', (route) => route.fulfill({ body: 'phantom' }));
      await phantom(p).click();
      await p.waitForURL('https://phantom.app/**');
      log.push('went to ' + p.url());
    }),
    scenario('android', { width: 390, userAgent: ANDROID }, async (p, log) => {
      await p.getByText('Connect a wallet').waitFor(); await p.waitForTimeout(1000);
      log.push('buttons ' + JSON.stringify(await p.getByRole('button').allInnerTexts()));
    }),
  ].map((run) => run()));
  return results.join('\n');
}
