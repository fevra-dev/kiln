// Run with Playwright MCP's browser_run_code against `pnpm build && pnpm start -p 3111`.
// Every page at every size, side by side, then the landing page's motion.
// oxlint-disable-next-line no-unused-expressions -- the Playwright tool takes one bare function
async (page) => {
  const ORIGIN = 'http://localhost:3111';
  const FIXED = [[320, 560], [390, 740], [390, 844], [768, 1024], [900, 700], [960, 700], [1024, 768], [1210, 612], [1210, 709], [1280, 720], [1920, 1000]];
  const PAGES = [
    { path: '/', fitsWindow: true, reach: 'Start a teleburn' },
    { path: '/teleburn', reach: 'Connect a wallet' },
    { path: '/verify', reach: 'What counts as proof' },
    { path: '/history', reach: 'Connect a wallet' },
    { path: '/docs', reach: 'Kiln on Twitter' },
    ...['user-guide', 'readme', 'teleburn-summary', 'teleburn-spec-v1-0', 'inscription-metadata-spec', 'api-reference', 'integration-guide'].map((slug) => ({ path: `/docs/${slug}`, reach: null })),
  ];
  const SHORT_WINDOWS = [[1210, 400], [1210, 320], [640, 360]];
  const errors = [];
  const watch = (p) => {
    p.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)));
    p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    p.on('request', (r) => /^https?:/.test(r.url()) && !r.url().startsWith(ORIGIN) && errors.push(`request to ${r.url().slice(0, 120)}`));
  };

  const measure = () => {
    const MARGIN = 16;
    const root = document.documentElement;
    const targets = [...document.querySelectorAll('a,button,input,summary')].filter((el) => !el.closest('.doc')).map((el) => {
      const box = el.getBoundingClientRect();
      const text = document.createRange();
      text.selectNodeContents(el);
      let lines = 0;
      let lineBottom = -Infinity;
      for (const r of [...text.getClientRects()].sort((a, b) => a.top - b.top)) {
        if (r.top >= lineBottom - 2) lines++;
        lineBottom = Math.max(lineBottom, r.bottom);
      }
      return { lines, name: (el.innerText || el.id).replace(/\s+/g, ' ').slice(0, 28), height: box.height, left: box.left, right: box.right };
    });
    const image = document.querySelector('canvas');
    return {
      sideways: root.scrollWidth - root.clientWidth,
      down: root.scrollHeight - root.clientHeight,
      targets: targets.length,
      tooSmall: targets.filter((t) => t.height < 44),
      inMargin: targets.filter((t) => t.left < MARGIN || t.right > root.clientWidth - MARGIN).map((t) => t.name),
      wrapped: targets.filter((t) => t.lines > 1).map((t) => t.name),
      kiln: image && `${image.clientWidth}x${image.clientHeight}`,
    };
  };

  const open = async (page, path, [width, height]) => {
    await page.setViewportSize({ width, height });
    await page.goto(ORIGIN + path, { waitUntil: 'networkidle' });
    await page.waitForTimeout(700);
    const measured = await page.evaluate(measure);
    await page.screenshot({ path: `.playwright-mcp/sweep-${path.slice(1).replace('/', '-') || 'home'}-${width}x${height}.png` });
    return measured;
  };

  const sweep = async ({ path, fitsWindow, reach }) => {
    const context = await page.context().browser().newContext();
    const tab = await context.newPage();
    watch(tab);
    const lines = [];
    for (const size of FIXED) {
      const m = await open(tab, path, size);
      const ok = m.sideways <= 0 && (!fitsWindow || m.down <= 0) && m.targets > 0 && m.tooSmall.length === 0 && m.inMargin.length === 0 && m.wrapped.length === 0;
      lines.push(`${ok ? 'pass' : 'FAIL'} ${path} ${size.join('x')} ${JSON.stringify(m)}`);
    }
    for (const size of reach ? SHORT_WINDOWS : []) {
      const m = await open(tab, path, size);
      await tab.mouse.move(size[0] / 2, size[1] / 2);
      await tab.mouse.wheel(0, 2000);
      await tab.waitForTimeout(400);
      const box = await tab.getByText(reach).last().boundingBox();
      const ok = m.sideways <= 0 && box && box.y >= 0 && box.y + box.height <= size[1];
      lines.push(`${ok ? 'pass' : 'FAIL'} ${path} ${size.join('x')} scrolls ${m.down}px, "${reach}" at ${JSON.stringify(box)}`);
    }
    await context.close();
    return lines;
  };
  const lines = [];
  for (let i = 0; i < PAGES.length; i += 4) lines.push(...(await Promise.all(PAGES.slice(i, i + 4).map(sweep))).flat());

  watch(page);

  for (const [reducedMotion, shouldMove] of [['reduce', false], ['no-preference', true]]) {
    await page.emulateMedia({ reducedMotion });
    await open(page, '/', [1210, 709]);
    const first = await page.screenshot();
    await page.waitForTimeout(1000);
    const moved = !first.equals(await page.screenshot());
    lines.push(`${moved === shouldMove ? 'pass' : 'FAIL'} motion "${reducedMotion}": picture ${moved ? 'changed' : 'stayed the same'}`);
  }
  await page.emulateMedia({ reducedMotion: null });

  lines.push(`console errors: ${JSON.stringify(errors)}`);
  return lines.join('\n');
}
