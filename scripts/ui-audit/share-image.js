// Makes public/share.png from the landing page. Run like sweep-pages.js, then rebuild.
// oxlint-disable-next-line no-unused-expressions -- the Playwright tool takes one bare function
async (page) => {
  await page.setViewportSize({ width: 1200, height: 630 });
  await page.goto('http://localhost:3111/', { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: 'header, main a { display: none !important }' });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'public/share.png' });
}
