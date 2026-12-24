// Run with Playwright MCP's browser_run_code against `pnpm build && pnpm start -p 3111`.
// Real NFTs and real simulations with a stand-in wallet. Nothing is sent: this script answers /api/rpc itself.
// The three-minute rules are tested with a simulated clock. Uses 4 of the 10 tests a minute the server allows.
// oxlint-disable-next-line no-unused-expressions -- the Playwright tool takes one bare function
async (page) => {
  const ORIGIN = 'http://localhost:3111';
  const INSCRIPTION = '7a414bae133fc150086a78419ec3e7a8d808fc0628a36cb85126a44d5e86c2e9i0';
  const PNFT = { mint: '98HS6b3LySdiyGmiq3LsJTsVndTd68wH7KGpi3ScQFg', owner: '9aK8B44zaXskqtYadaSBSqtrtp9yCiGndeDRmMzP7bBP' };
  const NO_SOL = { mint: 'JEKNV4n8cUtRG5fS84sVMqYJiuKzbVvnu3pAEWHZusr2', owner: 'F9KhdXjPnNhorBhapMFhpmE8KsMYBDeUeegZ2VudueB4' };
  const OTHER_WALLET = '8vizj4VUCM44RJgkPgzm6oG852KgVN5iFfYyFq9HBAFR';
  const NO_ANSWER = "Sent, but Solana hasn't confirmed it. It may still go through.";
  const browser = page.context().browser();

  const standInWallet = ({ owner, refuses }) => {
    const A = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
    const keyOf = (address) => {
      let n = 0n;
      for (const c of address) n = n * 58n + BigInt(A.indexOf(c));
      const bytes = new Uint8Array(32);
      for (let i = 31; i >= 0; i--) { bytes[i] = Number(n & 255n); n >>= 8n; }
      return { toBytes: () => bytes, toBase58: () => address };
    };
    const listeners = {};
    window.signatures = 0;
    const wallet = {
      isPhantom: true, isConnected: false, publicKey: null,
      on(event, f) { listeners[event] = f; },
      off() {},
      async connect() { wallet.isConnected = true; wallet.publicKey = keyOf(owner); return { publicKey: wallet.publicKey }; },
      async disconnect() { wallet.isConnected = false; },
      async signTransaction(tx) {
        window.signatures += 1;
        await new Promise((resolve) => setTimeout(resolve, 1200));
        while (window.walletWaits) await new Promise((resolve) => setTimeout(resolve, 50));
        if (refuses) throw Object.assign(new Error('User rejected the request.'), { code: 4001 });
        tx.signatures[0] = new Uint8Array(64).fill(7);
        return tx;
      },
    };
    window.changeAccount = (address) => { wallet.publicKey = keyOf(address); listeners.accountChanged(wallet.publicKey); };
    window.isPhantomInstalled = true;
    window.phantom = { solana: wallet };
    window.solana = wallet;
  };

  const measure = () => {
    const root = document.documentElement;
    const parts = [...document.querySelectorAll('main a, main button, main summary')];
    return {
      sideways: root.scrollWidth - root.clientWidth,
      small: parts.filter((el) => el.getBoundingClientRect().height < 44).map((el) => el.innerText),
      outside: parts.filter((el) => el.getBoundingClientRect().right > root.clientWidth - 16).map((el) => el.innerText),
    };
  };

  // One real answer for each request, shared by the cases, so that they can run side by side.
  const answers = new Map();
  const realAnswer = (route) => {
    const request = route.request();
    const key = request.url() + (request.postData() ?? '');
    // Asked from the first page, because a case that ends early takes its own requests with it.
    const ask = () => page.request.fetch(request.url(), { method: request.method(), headers: { 'content-type': 'application/json' }, ...(request.postData() && { data: request.postData() }) });
    if (!answers.has(key)) answers.set(key, ask().then(async (r) => ({ status: r.status(), json: await r.json() })));
    return answers.get(key);
  };

  const LANDED = { slot: 1, confirmations: null, err: null, confirmationStatus: 'finalized' };
  const walk = async (name, steps, { nft = PNFT, width = 390, refuses = false, clock = false, reducedMotion = 'no-preference', change = (body) => body, chain = { status: LANDED } } = {}) => {
    const context = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion });
    const p = await context.newPage();
    p.setDefaultTimeout(25000);
    const log = [];
    const seen = { built: 0, sent: 0, asked: [], over: false };
    const say = (what, ok) => log.push(`${ok ? 'pass' : 'FAIL'} ${name}: ${what}`);
    // The inscription's own scripts are blocked on purpose, and Kiln answers 403 for a wallet that does not hold the NFT.
    p.on('console', (m) => m.type() === 'error' && !/Blocked script execution|status of 403/.test(m.text()) && log.push(`${name} CONSOLE ${m.text().slice(0, 160)}`));
    p.on('pageerror', (e) => log.push(`${name} ERROR ${String(e).slice(0, 160)}`));
    // An error in a handler would end the browser server, and a case may end while a request is open.
    const answer = (url, handler) => context.route(url, (route) => handler(route).catch((e) => seen.over || log.push(`${name} ROUTE ${String(e).slice(0, 160)}`)));
    await answer('**/api/rpc', async (route) => {
      const { id, method, params } = route.request().postDataJSON();
      const reply = (result) => route.fulfill({ json: { jsonrpc: '2.0', id, result } });
      if (method === 'sendTransaction') { seen.sent += 1; return reply('1'.repeat(64)); }
      seen.asked.push(Boolean(params[1]?.searchTransactionHistory));
      await new Promise((resolve) => setTimeout(resolve, clock ? 0 : 1500));
      return reply({ context: { slot: 1 }, value: [chain.status] });
    });
    await answer('**/api/nfts', (route) => route.fulfill({ json: { nfts: [], complete: true } }));
    await answer(/\/api\/(tx\/simulate|inscription\/preflight)/, async (route) => route.fulfill(await realAnswer(route)));
    await answer('**/api/tx/burn-memo', async (route) => {
      seen.built += 1;
      const { status, json } = await realAnswer(route);
      await route.fulfill({ status, json: await change(json, p) });
    });
    await p.addInitScript(standInWallet, { owner: nft.owner, refuses });
    if (clock) await p.clock.install();

    const picture = (part) => p.screenshot({ path: `.playwright-mcp/burn-${name}-${part}.png`, fullPage: true });
    const says = (sentence) => p.locator('main [role=status]').filter({ hasText: sentence }).first().waitFor({ state: 'attached' });
    const step = () => p.locator('[aria-current=step]').innerText();
    const button = (label) => p.getByRole('button', { name: label, exact: true });
    const signatures = () => p.evaluate(() => window.signatures);
    const fits = async (part) => {
      const m = await p.evaluate(measure);
      say(`${part} at ${width} px ${JSON.stringify(m)}`, m.sideways <= 0 && !m.small.length && !m.outside.length);
    };
    const review = async () => {
      await p.goto(`${ORIGIN}/teleburn`);
      await button('Phantom').click();
      await p.fill('#mint', nft.mint);
      await p.fill('#inscriptionId', INSCRIPTION);
      await button('Review').click();
    };
    const pressBurn = async () => {
      const box = p.locator('main input[type=checkbox]');
      await box.waitFor();
      await box.scrollIntoViewIfNeeded();
      // Chromium can send a click made right after a scroll to the inscription frame's old place.
      await p.waitForTimeout(250);
      await box.check();
      await button('Burn this NFT').scrollIntoViewIfNeeded();
      await p.waitForTimeout(250);
      await button('Burn this NFT').click();
    };
    try {
      await review();
      await steps({ p, say, seen, picture, says, step, button, signatures, fits, pressBurn });
    } catch (e) {
      say(`stopped: ${String(e).slice(0, 400)}`, false);
      await picture('stopped').catch(() => undefined);
    }
    seen.over = true;
    await context.close();
    return log;
  };

  const confirmed = async ({ p, say, seen, picture, says, step, button, signatures, fits, pressBurn }) => {
    await pressBurn();
    await says('Approve the burn in your wallet.');
    say(`focus is on ${await p.evaluate(() => document.activeElement.tagName)}`, (await p.evaluate(() => document.activeElement.tagName)) === 'H1');
    await p.waitForTimeout(700);
    await picture('1-wallet');
    await fits('wallet');
    await says('Sent. Waiting for Solana to confirm.');
    const top = async () => Math.round((await p.locator('main canvas').last().boundingBox()).y);
    const before = await top();
    await p.waitForTimeout(900);
    await picture('2-sent');
    await says('Your NFT is burned.');
    await p.waitForTimeout(700);
    await picture('3-burning');
    await p.getByRole('link', { name: 'See the proof' }).waitFor();
    say('the button did not move', (await top()) === before);
    await p.waitForTimeout(2500);
    await picture('4-end');
    await fits('end');
    await p.locator('main summary').click();
    say('memo and signature are under the details', /teleburn:7a414bae/.test(await p.locator('main details').innerText()));
    await picture('5-details');
    const proof = await p.getByRole('link', { name: 'See the proof' }).getAttribute('href');
    say(`proof: ${proof}`, proof === `/verify?nft=${PNFT.mint}`);
    say(`signed ${await signatures()}, built ${seen.built}, sent ${seen.sent}`, (await signatures()) === 1 && seen.built === 1 && seen.sent === 1);
    await button('Burn another NFT').click();
    await p.locator('#mint').waitFor();
    say('"Burn another NFT" opens an empty Choose', (await step()) === 'Choose' && (await p.inputValue('#mint')) === '' && (await p.inputValue('#inscriptionId')) === '');
    await p.reload();
    say('a reload after the end opens Choose', (await step()) === 'Choose');
  };

  const results = await Promise.all([
    walk('phone', confirmed),
    walk('wide', confirmed, { width: 1280 }),
    walk('still', confirmed, { width: 320, reducedMotion: 'reduce' }),
    walk('refused', async ({ p, say, seen, picture, says, step, button, signatures, fits, pressBurn }) => {
      await pressBurn();
      await says('Not burned. User rejected the request.');
      await p.waitForTimeout(1000);
      await picture('no');
      await fits('refused');
      say('nothing was sent', seen.sent === 0);
      await button('Review again').click();
      await p.locator('main input[type=checkbox]').waitFor();
      say('Review again: an empty box, no second request to the wallet', (await step()) === 'Review' && !(await p.locator('main input[type=checkbox]').isChecked()) && (await signatures()) === 1);
    }, { refuses: true }),
    walk('tampered', async ({ p, say, seen, says, signatures, picture, pressBurn }) => {
      await pressBurn();
      await says('Not burned.');
      await picture('no');
      say(`the wallet was never asked: ${await p.locator('main [role=status]').innerText()}`, (await signatures()) === 0 && seen.sent === 0);
    }, {
      change: (body) => {
        const at = 'teleburn:7a414bae';
        const bytes = atob(body.transaction);
        if (bytes.split(at).length !== 2) throw new Error('the memo is not in the transaction');
        return { ...body, transaction: btoa(bytes.replace(at, 'teleburn:7a414baf')) };
      },
    }),
    walk('failed', async ({ p, say, says, step, picture, fits, pressBurn }) => {
      await pressBurn();
      await says('Solana rejected it. Your NFT was not burned.');
      await p.waitForTimeout(800);
      await picture('no');
      await fits('failed');
      say('the transaction can be viewed', (await p.getByRole('link', { name: 'View transaction' }).count()) === 1);
      await p.goBack();
      await p.waitForTimeout(500);
      say('Back opens Review', (await step()) === 'Review');
    }, { width: 320, chain: { status: { ...LANDED, err: { InstructionError: [2, 'Custom'] } } } }),
    walk('changed', async ({ p, say, seen, step, picture, signatures, pressBurn }) => {
      await pressBurn();
      await p.getByText('The wallet changed, so nothing was signed.').first().waitFor();
      await p.waitForTimeout(1500);
      await picture('review');
      say(`back on ${await step()}, signed ${await signatures()}`, (await step()) === 'Review' && (await signatures()) === 0 && seen.sent === 0);
    }, { change: async (body, p) => { await p.evaluate((a) => window.changeAccount(a), OTHER_WALLET); return body; } }),
    walk('left-early', async ({ p, say, seen, signatures, pressBurn }) => {
      await pressBurn();
      await p.getByRole('link', { name: 'Docs' }).click();
      await p.waitForURL(`${ORIGIN}/docs`);
      await p.waitForTimeout(3000);
      say('Kiln had built the burn', seen.built === 1);
      say(`left while Kiln builds: wallet asked ${await signatures()}, sent ${seen.sent}`, (await signatures()) === 0 && seen.sent === 0);
    }, { change: async (body, p) => { await p.waitForURL(`${ORIGIN}/docs`); await p.waitForTimeout(500); return body; } }),
    walk('left-late', async ({ p, say, seen, step, signatures, pressBurn }) => {
      await p.evaluate(() => { window.walletWaits = true; });
      await pressBurn();
      await p.waitForFunction(() => window.signatures === 1);
      await p.getByRole('link', { name: 'Docs' }).click();
      await p.waitForURL(`${ORIGIN}/docs`);
      await p.evaluate(() => { window.walletWaits = false; });
      await p.waitForTimeout(2500);
      say(`left while the wallet asks: wallet asked ${await signatures()}, sent ${seen.sent}`, (await signatures()) === 1 && seen.sent === 0);
      await p.goto(`${ORIGIN}/teleburn`);
      say('nothing is remembered', (await step()) === 'Choose');
    }),
    walk('no-sol', async ({ p, say, button, picture }) => {
      await p.getByRole('alert').filter({ hasText: /./ }).first().waitFor();
      await picture('review');
      const main = await p.locator('main').innerText();
      say('Review says that the wallet cannot pay', main.includes("doesn't have enough SOL"));
      say('no Burn button', (await button('Burn this NFT').count()) === 0);
    }, { nft: NO_SOL }),
    walk('no-answer', async ({ p, say, seen, picture, says, step, button, fits, pressBurn }) => {
      await pressBurn();
      await says('Sent. Waiting for Solana to confirm.');
      for (let i = 0; i < 4; i++) { await p.clock.fastForward(20000); await p.waitForTimeout(150); }
      await says(NO_ANSWER);
      await picture('1-none');
      await fits('no answer');
      say('no Review again yet', (await button('Review again').count()) === 0);
      await p.goBack();
      await p.waitForTimeout(400);
      say('Back stays on Burn', (await step()) === 'Burn');
      seen.asked.length = 0;
      await p.reload();
      await says('Sent. Asking Solana whether it went through.');
      say('a reload opens on Burn', (await step()) === 'Burn');
      await picture('2-reload');
      const pass = async () => { for (let i = 0; i < 6; i++) { await p.clock.fastForward(2100); await p.waitForTimeout(150); } };
      await pass();
      await says(NO_ANSWER);
      say('Solana searched its whole history', seen.asked.length > 0 && !seen.asked.includes(false));
      const early = await button('Review again').count();
      await p.clock.fastForward(180000);
      await button('Check again').click();
      await pass();
      await says(NO_ANSWER);
      say('Review again comes only after three minutes', early === 0 && (await button('Review again').count()) === 1);
      await picture('3-late');
      await button('Review again').click();
      await p.getByText('Your wallet is not connected, so nothing can be burned.').waitFor();
      await picture('4-review');
      await p.reload();
      await p.waitForTimeout(500);
      say('the burn is forgotten', (await step()) === 'Choose');
    }, { clock: true, chain: { status: null } }),
  ]);
  return results.flat().join('\n');
}
