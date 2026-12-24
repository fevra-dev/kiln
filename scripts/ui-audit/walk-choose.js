// Run with Playwright MCP's browser_run_code against `pnpm build && pnpm start -p 3111`.
// A real wallet's NFT list and pictures, with a stand-in wallet. Uses 5 of the 10 lists a minute the server allows.
// oxlint-disable-next-line no-unused-expressions -- the Playwright tool takes one bare function
async (page) => {
  const ORIGIN = 'http://localhost:3111';
  const INSCRIPTION = '7a414bae133fc150086a78419ec3e7a8d808fc0628a36cb85126a44d5e86c2e9i0';
  const LISTED = { mint: 'RY7LfpDp5Q3sLRP4W7NWAq5aM3ApnheXt2sDQ7oYV5h', owner: 'BMaLYu2akppioNgrU6cabaKhUHNwfWiUhRVRcHWCUPGF' };
  const NOT_LISTED = '98HS6b3LySdiyGmiq3LsJTsVndTd68wH7KGpi3ScQFg';
  const OTHER_WALLET = '8vizj4VUCM44RJgkPgzm6oG852KgVN5iFfYyFq9HBAFR';
  const short = (address) => `${address.slice(0, 8)}…${address.slice(-8)}`;
  const browser = page.context().browser();

  const standInWallet = (owner) => {
    const A = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
    const keyOf = (address) => {
      let n = 0n;
      for (const c of address) n = n * 58n + BigInt(A.indexOf(c));
      const bytes = new Uint8Array(32);
      for (let i = 31; i >= 0; i--) { bytes[i] = Number(n & 255n); n >>= 8n; }
      return { toBytes: () => bytes, toBase58: () => address };
    };
    const listeners = {};
    const wallet = {
      isPhantom: true, isConnected: false, publicKey: null,
      on(event, f) { listeners[event] = f; },
      off() {},
      async connect() { wallet.isConnected = true; wallet.publicKey = keyOf(owner); return { publicKey: wallet.publicKey }; },
      async disconnect() { wallet.isConnected = false; },
    };
    window.changeAccount = (address) => { wallet.publicKey = keyOf(address); listeners.accountChanged(wallet.publicKey); };
    window.isPhantomInstalled = true;
    window.phantom = { solana: wallet };
    window.solana = wallet;
  };

  const measure = () => {
    const root = document.documentElement;
    const parts = [...document.querySelectorAll('main a, main button, main summary, main label:has(input), main input:not([type=checkbox])')];
    return {
      sideways: root.scrollWidth - root.clientWidth,
      small: parts.filter((el) => el.getBoundingClientRect().height < 44).map((el) => el.innerText || el.id),
      outside: parts.filter((el) => el.getBoundingClientRect().right > root.clientWidth - 16).map((el) => el.innerText || el.id),
    };
  };

  const walk = async (name, steps, { width = 390, list } = {}) => {
    const context = await browser.newContext({ viewport: { width, height: 844 } });
    const p = await context.newPage();
    p.setDefaultTimeout(25000);
    const log = [];
    const seen = { over: false, hosts: new Set(), referrers: 0 };
    const say = (what, ok) => log.push(`${ok ? 'pass' : 'FAIL'} ${name}: ${what}`);
    // Helius has no copy of some pictures and refuses others; the row then stays without one. Kiln answers 403 for an NFT the wallet does not hold.
    const expected = (m) => /cdn\.helius-rpc\.com|Blocked script execution/.test(m.location().url + m.text()) || (list?.status && /status of 503/.test(m.text())) || /status of 403/.test(m.text());
    p.on('console', (m) => m.type() === 'error' && !expected(m) && log.push(`${name} CONSOLE ${m.text().slice(0, 200)}`));
    p.on('pageerror', (e) => log.push(`${name} ERROR ${String(e).slice(0, 160)}`));
    p.on('request', (request) => {
      if (request.resourceType() !== 'image' || request.url().startsWith('data:')) return;
      seen.hosts.add(new URL(request.url()).host);
      if (request.url().includes('helius') && request.headers().referer) seen.referrers += 1;
    });
    await context.route('**/api/rpc', (route) => route.abort().catch(() => undefined));
    if (list) await context.route('**/api/nfts', (route) => route.fulfill({ status: list.status ?? 200, json: list.body }).catch(() => undefined));
    await p.addInitScript(standInWallet, LISTED.owner);

    const picture = (part) => p.screenshot({ path: `.playwright-mcp/choose-${name}-${part}.png`, fullPage: true });
    const button = (label) => p.getByRole('button', { name: label, exact: true });
    const rows = () => p.locator('main li button');
    const fits = async (part) => {
      const m = await p.evaluate(measure);
      say(`${part} at ${width} px ${JSON.stringify(m)}`, m.sideways <= 0 && !m.small.length && !m.outside.length);
    };
    try {
      await p.goto(`${ORIGIN}/teleburn`);
      await button('Phantom').click();
      await steps({ p, say, seen, picture, button, rows, fits });
    } catch (e) {
      say(`stopped: ${String(e).slice(0, 400)}`, false);
      await picture('stopped').catch(() => undefined);
    }
    await context.close();
    return log;
  };

  const wholeWay = async ({ p, say, seen, picture, button, rows, fits }) => {
    await rows().first().waitFor();
    say('six rows at first', (await rows().count()) === 6);
    await p.waitForTimeout(2500);
    await picture('1-list');
    await fits('list');
    await button('Show more').click();
    say('then thirty', (await rows().count()) === 30);
    for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, 500); await p.waitForTimeout(500); }
    const loaded = await p.locator('main li img').evaluateAll((all) => all.filter((i) => i.complete && i.naturalWidth > 0).length);
    say(`${loaded} of 30 pictures loaded while scrolling`, loaded > 0);
    await picture('2-more');

    await p.fill('#mint', '');
    const all = await p.evaluate(async (wallet) => (await (await fetch('/api/nfts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ wallet }) })).json()).nfts, LISTED.owner);
    const wanted = all.find((nft) => nft.id === LISTED.mint);
    say(`the list holds ${all.length}, and "${wanted.name}"`, Object.keys(wanted).sort().join() === 'id,name,picture');
    await p.locator('#mint').pressSequentially(wanted.name.toUpperCase());
    const row = rows().filter({ hasText: short(LISTED.mint) });
    await row.waitFor();
    await picture('3-search');
    await row.click();
    await button('Change').waitFor();
    say('one NFT is left, and focus is on Change', (await rows().count()) === 0 && (await p.evaluate(() => document.activeElement.innerText)) === 'Change');
    await fits('chosen');
    await p.fill('#inscriptionId', INSCRIPTION);
    await p.getByText('Found. Confirmed on Bitcoin.').waitFor();
    await picture('4-chosen');
    const chosenPicture = await p.locator('main img').first().getAttribute('src');
    await button('Review').click();
    await button('Burn this NFT').or(p.getByRole('alert').filter({ hasText: /./ })).first().waitFor();
    await p.waitForTimeout(1500);
    const main = await p.locator('main').innerText();
    say('Review shows the same NFT', main.includes(LISTED.mint) && main.includes(wanted.name));
    say(`and the same picture: ${chosenPicture}`, chosenPicture !== null && (await p.locator('main section').first().locator('img').getAttribute('src')) === chosenPicture);
    await picture('5-review');
    await fits('review');
    await p.goBack();
    await button('Change').waitFor();
    say('Back keeps the choice', (await p.locator('main').innerText()).includes(short(LISTED.mint)));
    const hosts = [...seen.hosts].filter((host) => !/localhost|^ord-lb\.ordinalswallet\.com$/.test(host));
    say(`pictures came from ${hosts.join()}`, hosts.length === 1 && hosts[0] === 'cdn.helius-rpc.com');
    say('no request told Helius where it came from', seen.referrers === 0);
  };

  const results = await Promise.all([
    walk('phone', wholeWay),
    walk('wide', wholeWay, { width: 1280 }),
    walk('names', async ({ p, say, picture, button, rows, fits }) => {
      await rows().first().waitFor();
      await picture('list');
      await fits('long and repeated names');
      say('both repeated names are marked', (await p.getByText('Same name as another NFT here').count()) === 2);
      await p.locator('#mint').focus();
      await p.keyboard.press('Tab');
      await p.keyboard.press('Enter');
      await button('Change').waitFor();
      say('a row can be chosen with the keyboard', (await p.evaluate(() => document.activeElement.innerText)) === 'Change');
      await picture('chosen');
      await fits('a long name, chosen');
      await p.keyboard.press('Enter');
      say('Change goes back to the field', (await p.evaluate(() => document.activeElement.id)) === 'mint');
      await p.evaluate((address) => window.changeAccount(address), OTHER_WALLET);
      await p.waitForTimeout(500);
      await p.fill('#mint', NOT_LISTED);
      await button('Change').waitFor();
      await p.evaluate((address) => window.changeAccount(address), LISTED.owner);
      await p.locator('#mint').waitFor();
      say('another wallet clears the choice', (await p.inputValue('#mint')) === '');
    }, {
      width: 320,
      list: { body: { complete: false, nfts: [
        { id: NOT_LISTED, name: 'W'.repeat(80), picture: null },
        { id: LISTED.mint, name: 'Utopia #DL7', picture: null },
        { id: OTHER_WALLET, name: 'utopia  #dl7', picture: null },
        { id: LISTED.owner, name: null, picture: null },
      ] } },
    }),
    walk('down', async ({ p, say, picture, button, fits }) => {
      await p.getByText('The list did not load. You can paste an address.').waitFor();
      await picture('list');
      await fits('no list');
      await p.fill('#mint', NOT_LISTED);
      await button('Change').waitFor();
      await p.fill('#inscriptionId', INSCRIPTION);
      await button('Review').click();
      await p.getByRole('alert').filter({ hasText: /./ }).first().waitFor();
      const main = await p.locator('main').innerText();
      say('a pasted address reaches Review, which refuses an NFT of another wallet', main.includes(NOT_LISTED) && main.includes('Kiln cannot burn this NFT now'));
      await picture('review');
    }, { list: { status: 503, body: { error: 'down' } } }),
  ]);
  return results.flat().join('\n');
}
