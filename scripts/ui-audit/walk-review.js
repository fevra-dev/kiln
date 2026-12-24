// Run with Playwright MCP's browser_run_code against `pnpm build && pnpm start -p 3111`.
// Real NFTs and real simulations with a stand-in wallet. Uses 8 of the 10 tests a minute the server allows.
// oxlint-disable-next-line no-unused-expressions -- the Playwright tool takes one bare function
async (page) => {
  const ORIGIN = 'http://localhost:3111';
  const INSCRIPTION = '7a414bae133fc150086a78419ec3e7a8d808fc0628a36cb85126a44d5e86c2e9i0';
  const PNFT = { mint: '98HS6b3LySdiyGmiq3LsJTsVndTd68wH7KGpi3ScQFg', owner: '9aK8B44zaXskqtYadaSBSqtrtp9yCiGndeDRmMzP7bBP' };
  const PRINT = { mint: 'FGpMtNz7YJAvhVqENQ9TE4uKZhn5uAyD7E5PZpR3889J', owner: '8vizj4VUCM44RJgkPgzm6oG852KgVN5iFfYyFq9HBAFR' };
  const FTX = { mint: 'JEEjxagMHGQ8dpt9Yo9HAuSbBZ4682Ssh7yvCYJRcHD3', owner: 'JBpj7yp4Afvb71TmanVwJZXGeX4kqbGFvjCFCRo3EbTM' };
  const POSITION = { mint: 'mkxYSRbRabsZGwpiocQ7E6Zgh6RSetwLinU71shcj6g', owner: 'CBRSiXuPjFTx55VDTTfBK5pp7HjHFMkzgixANzAccGWp' };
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

  const walk = async (name, { mint, owner }, width, { change, then } = {}) => {
    const context = await browser.newContext({ viewport: { width, height: 844 } });
    const p = await context.newPage();
    const log = [];
    const say = (what, ok) => log.push(`${ok ? 'pass' : 'FAIL'} ${name}: ${what}`);
    p.on('console', (m) => m.type() === 'error' && log.push(`${name} CONSOLE ${m.text().slice(0, 160)}`));
    p.on('pageerror', (e) => log.push(`${name} ERROR ${String(e).slice(0, 160)}`));
    await context.route('**/api/rpc', (route) => route.abort());
    await context.route('**/api/nfts', (route) => route.fulfill({ json: { nfts: [], complete: true } }));
    if (change) {
      await context.route('**/api/tx/simulate', async (route) => {
        const answer = await route.fetch();
        if (!answer.ok()) return route.fulfill({ response: answer });
        const body = await answer.json();
        await route.fulfill({ json: { report: { ...body.report, ...change.report } } });
      });
      await context.route('**/api/inscription/preflight*', async (route) => {
        const answer = await route.fetch();
        await route.fulfill({ json: { ...(await answer.json()), ...change.bitcoin } });
      });
    }
    await p.addInitScript(standInWallet, owner);
    const picture = (part) => p.screenshot({ path: `.playwright-mcp/review-${name}-${part}.png`, fullPage: true });
    const settled = () => p.getByRole('button', { name: 'Burn this NFT' }).or(p.getByRole('alert').filter({ hasText: /./ })).first().waitFor({ timeout: 25000 });
    const boxes = () => p.locator('main input').evaluateAll((all) => all.map((i) => (i.type === 'checkbox' ? i.checked : i.value !== '')));
    const tickAll = async () => {
      for (const box of await p.locator('main input[type=checkbox]').all()) {
        await box.scrollIntoViewIfNeeded();
        // Chromium can send a click made right after a scroll to the ordinals.com frame's old place.
        await p.waitForTimeout(250);
        await box.check();
      }
    };
    try {
      await p.goto(`${ORIGIN}/teleburn`);
      await p.getByRole('button', { name: 'Phantom' }).click();
      await p.fill('#mint', mint);
      await p.fill('#inscriptionId', INSCRIPTION);
      await p.getByRole('button', { name: 'Review', exact: true }).click();
      await settled();
      await p.waitForTimeout(1500);
      await picture('open');
      const m = await p.evaluate(measure);
      say(`${width} px ${JSON.stringify(m)}`, m.sideways <= 0 && !m.small.length && !m.outside.length);
      const main = await p.locator('main').innerText();
      say('both whole IDs', main.includes(mint) && main.includes(INSCRIPTION));
      await then({ p, say, main, boxes, tickAll, settled, picture });
    } catch (e) {
      say(`stopped: ${String(e).slice(0, 300)}`, false);
      await picture('stopped');
    }
    await context.close();
    return log;
  };

  const burnIsOff = async (p) => (await p.getByRole('button', { name: 'Burn this NFT' }).getAttribute('aria-disabled')) === 'true';
  const needs = (sentence, count) => async ({ p, say, main, boxes, tickAll, picture }) => {
    say(`says "${sentence}"`, main.includes(sentence));
    say(`${count} empty boxes, Burn is off`, (await boxes()).length === count && !(await boxes()).includes(true) && (await burnIsOff(p)));
    await tickAll();
    say('Burn is on once all are ticked', !(await burnIsOff(p)));
    await p.waitForTimeout(800);
    await picture('ready');
  };

  const results = await Promise.all([
    walk('pnft', PNFT, 1280, { then: needs('Nobody can undo it.', 1) }),
    walk('print', PRINT, 390, { then: needs('could be made again', 2) }),
    walk('ftx', FTX, 390, { then: needs('FTX could make this NFT again', 2) }),
    walk('position', POSITION, 390, {
      then: async ({ p, say, main }) => {
        say(`refused: ${main.match(/Kiln cannot[^]*?Retry/)?.[0].replace(/\s+/g, ' ')}`, main.includes('Kiln cannot burn this NFT now'));
        say('no Burn button', (await p.getByRole('button', { name: 'Burn this NFT' }).count()) === 0);
      },
    }),
    walk('long-name', PNFT, 320, {
      change: { report: { nftName: 'W'.repeat(80) }, bitcoin: { confirmations: 0, burned: null, cursed: true } },
      then: async ({ p, say, main, boxes, tickAll, settled, picture }) => {
        say('the name is there', main.includes('W'.repeat(80)));
        await p.fill('#mempool', 'MEMPOOL');
        await tickAll();
        await picture('ready');
        say('Burn is on', !(await burnIsOff(p)));
        await p.getByRole('button', { name: 'Retry' }).first().click();
        await settled();
        say(`Retry empties every box: ${await boxes()}`, (await boxes()).length === 3 && !(await boxes()).includes(true));
      },
    }),
    walk('other-wallet', PNFT, 390, {
      then: async ({ p, say, boxes, tickAll, picture }) => {
        await tickAll();
        await p.evaluate((address) => window.changeAccount(address), PRINT.owner);
        await p.getByRole('alert').filter({ hasText: /./ }).first().waitFor({ timeout: 25000 });
        say('another wallet is tested again and refused', (await boxes()).length === 0);
        await picture('changed');
      },
    }),
  ]);
  return results.flat().join('\n');
}
