async (page) => {
  const out = [];
  const sizes = [[360, 640], [390, 844], [768, 1024], [1280, 720], [1440, 900], [1920, 1080]];
  for (const path of ['/', '/teleburn', '/verify', '/history', '/docs']) {
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await page.goto('http://localhost:3111' + path, { waitUntil: 'load' });
      await page.waitForTimeout(700);
      if (path === '/') await page.keyboard.press('Escape');
      await page.waitForTimeout(1500);
      const measured = await page.evaluate(() => {
        const targets = [...document.querySelectorAll('a,button,input')].map((el) => {
          const box = el.getBoundingClientRect();
          return { name: (el.innerText || el.placeholder || el.title).slice(0, 28), height: Math.round(box.height), top: Math.round(box.top) };
        });
        return {
          pageHeight: document.documentElement.scrollHeight,
          contentWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
          words: document.body.innerText.split(/\s+/).length,
          firstTarget: targets[0],
          under44: targets.filter((t) => t.height < 44).length,
        };
      });
      out.push(`${path} ${width}x${height} ${JSON.stringify(measured)}`);
      await page.screenshot({ path: `.playwright-mcp/sweep-${path.slice(1) || 'home'}-${width}.png`, fullPage: true });
    }
  }
  return out.join('\n');
}
