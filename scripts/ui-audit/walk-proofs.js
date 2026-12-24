// Run with Playwright MCP's browser_run_code against `pnpm build && pnpm start -p 3111`.
// /verify with real NFTs by link and by hand, and /history with a stand-in wallet. A teleburn is made up here: no real one is recorded yet.
// oxlint-disable-next-line no-unused-expressions -- the Playwright tool takes one bare function
async (page) => {
  const ORIGIN = 'http://localhost:3111';
  const BURNED = 'JEKNNk32A6Vg6wG4q9b3mN5J6W5d9QiXGRYcS1JLTQjN';
  const LIVING = { mint: 'RY7LfpDp5Q3sLRP4W7NWAq5aM3ApnheXt2sDQ7oYV5h', owner: 'BMaLYu2akppioNgrU6cabaKhUHNwfWiUhRVRcHWCUPGF' };
  const TELEBURN = {
    asset: LIVING.mint, burner: LIVING.owner, format: 'v1', signature: '5'.repeat(88), blockTime: 1766000000,
    inscriptionId: '7a414bae133fc150086a78419ec3e7a8d808fc0628a36cb85126a44d5e86c2e9i0',
    memo: 'teleburn:7a414bae133fc150086a78419ec3e7a8d808fc0628a36cb85126a44d5e86c2e9i0',
  };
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

  const walk = async (name, width, steps, answers = {}) => {
    const context = await browser.newContext({ viewport: { width, height: 844 } });
    const p = await context.newPage();
    p.setDefaultTimeout(25000);
    const log = [];
    const say = (what, ok) => log.push(`${ok ? 'pass' : 'FAIL'} ${name} ${width} px: ${what}`);
    p.on('console', (m) => m.type() === 'error' && log.push(`${name} CONSOLE ${m.text().slice(0, 160)}`));
    p.on('pageerror', (e) => log.push(`${name} ERROR ${String(e).slice(0, 160)}`));
    for (const [url, json] of Object.entries(answers)) await context.route(url, (route) => route.fulfill({ json }).catch(() => undefined));
    await p.addInitScript(standInWallet, LIVING.owner);
    try {
      await steps({ p, say, main: () => p.locator('main').innerText() });
      const m = await p.evaluate(measure);
      say(JSON.stringify(m), m.sideways <= 0 && !m.small.length && !m.outside.length);
    } catch (e) {
      say(`stopped: ${String(e).slice(0, 300)}`, false);
    }
    await p.screenshot({ path: `.playwright-mcp/proofs-${name}-${width}.png`, fullPage: true });
    await context.close();
    return log;
  };

  const byLink = (nft, title) => async ({ p, say, main }) => {
    await p.goto(`${ORIGIN}/verify?nft=${nft}`);
    await p.getByRole('heading', { name: title, exact: true }).waitFor();
    say(`"${title}" for the whole address`, (await main()).includes(nft));
  };
  const history = async ({ p, say, main }) => {
    await p.goto(`${ORIGIN}/history`);
    await p.getByRole('button', { name: 'Phantom' }).click();
    await p.getByText('1 teleburn', { exact: true }).waitFor();
    const proof = await p.getByRole('link', { name: 'Proof' }).getAttribute('href');
    say(`proof: ${proof}, ${(await main()).includes('RY7LfpDp…DQ7oYV5h')}`, proof === `/verify?nft=${LIVING.mint}`);
  };
  const made = { '**/api/verify': { mint: LIVING.mint, compressed: false, status: 'teleburned', teleburn: TELEBURN } };
  const list = { '**/api/history': { teleburns: [TELEBURN], complete: false } };

  const results = await Promise.all([
    walk('burned', 390, byLink(BURNED, 'Burned, but not teleburned')),
    walk('living', 320, byLink(LIVING.mint, 'Not burned')),
    walk('teleburned', 320, byLink(LIVING.mint, 'Teleburned to Bitcoin'), made),
    walk('teleburned', 390, byLink(LIVING.mint, 'Teleburned to Bitcoin'), made),
    walk('teleburned', 1280, byLink(LIVING.mint, 'Teleburned to Bitcoin'), made),
    walk('history', 320, history, list),
    walk('history', 1280, history, list),
    walk('by-hand', 390, async ({ p, say }) => {
      await p.goto(`${ORIGIN}/verify?nft=nonsense`);
      await p.getByText('That is not a valid Solana address.').waitFor();
      await p.fill('#nft', BURNED);
      await p.keyboard.press('Enter');
      await p.getByRole('heading', { name: 'Burned, but not teleburned' }).waitFor();
      say(`the link is now ${p.url()}`, p.url() === `${ORIGIN}/verify?nft=${BURNED}`);
    }),
  ]);
  return results.flat().join('\n');
}
