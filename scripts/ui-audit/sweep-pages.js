// Run with Playwright MCP's browser_run_code against `pnpm build && pnpm start -p 3111`.
// Task 12 of the redesign plan adds the other pages to PAGES once each has its new look.
async (page) => {
  const ORIGIN = 'http://localhost:3111';
  const FIXED = [[320, 560], [390, 740], [390, 844], [768, 1024], [900, 700], [960, 700], [1024, 768], [1210, 612], [1210, 709], [1280, 720], [1920, 1000]];
  const PAGES = [
    { path: '/', fitsWindow: true, reach: 'Start a teleburn' },
    { path: '/teleburn', fitsWindow: false, reach: 'Connect a wallet' },
  ];
  const SHORT_WINDOWS = [[1210, 400], [1210, 320], [640, 360]];
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)));
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));

  const measure = () => {
    const MARGIN = 16;
    const root = document.documentElement;
    const targets = [...document.querySelectorAll('a,button,input,summary')].map((el) => {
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

  const lines = [];
  const open = async (path, [width, height]) => {
    await page.setViewportSize({ width, height });
    await page.goto(ORIGIN + path, { waitUntil: 'networkidle' });
    await page.waitForTimeout(700);
    const measured = await page.evaluate(measure);
    await page.screenshot({ path: `.playwright-mcp/sweep-${path.slice(1) || 'home'}-${width}x${height}.png` });
    return measured;
  };

  for (const { path, fitsWindow, reach } of PAGES) {
    for (const size of FIXED) {
      const m = await open(path, size);
      const ok = m.sideways <= 0 && (!fitsWindow || m.down <= 0) && m.targets > 0 && m.tooSmall.length === 0 && m.inMargin.length === 0 && m.wrapped.length === 0;
      lines.push(`${ok ? 'pass' : 'FAIL'} ${path} ${size.join('x')} ${JSON.stringify(m)}`);
    }
    for (const size of SHORT_WINDOWS) {
      const m = await open(path, size);
      await page.mouse.move(size[0] / 2, size[1] / 2);
      await page.mouse.wheel(0, 2000);
      await page.waitForTimeout(400);
      const box = await page.getByText(reach).last().boundingBox();
      const ok = m.sideways <= 0 && box && box.y >= 0 && box.y + box.height <= size[1];
      lines.push(`${ok ? 'pass' : 'FAIL'} ${path} ${size.join('x')} scrolls ${m.down}px, "${reach}" at ${JSON.stringify(box)}`);
    }
  }

  for (const [reducedMotion, shouldMove] of [['reduce', false], ['no-preference', true]]) {
    await page.emulateMedia({ reducedMotion });
    await open('/', [1210, 709]);
    const first = await page.screenshot();
    await page.waitForTimeout(1000);
    const moved = !first.equals(await page.screenshot());
    lines.push(`${moved === shouldMove ? 'pass' : 'FAIL'} motion "${reducedMotion}": picture ${moved ? 'changed' : 'stayed the same'}`);
  }
  await page.emulateMedia({ reducedMotion: null });

  lines.push(`console errors: ${JSON.stringify(errors)}`);
  return lines.join('\n');
}
