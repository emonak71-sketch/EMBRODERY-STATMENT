import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createServer } from 'vite';
import { chromium, webkit } from 'playwright';

const server = await createServer({ configFile: false, logLevel: 'error', server: { host: '127.0.0.1', port: 0 }, plugins: [{
  name: 'appearance-test-page',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      if (req.url !== '/__appearance_test') return next();
      res.setHeader('Content-Type', 'text/html');
      res.end('<html><body><div id="root"></div><script type="module" src="/scripts/color-palette-test-entry.tsx"></script></body></html>');
    });
  },
}] });
await server.listen();
const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browsers = [chromium, ...(process.env.TEST_WEBKIT === '1' ? [webkit] : [])];
try {
  for (const engine of browsers) {
    const browser = await engine.launch(engine === chromium && existsSync(chrome) ? { executablePath: chrome, headless: true } : { headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/__appearance_test', { waitUntil: 'domcontentloaded', timeout: 120000 });
      await page.locator('#palette-background').fill('#123456');
      await page.locator('#palette-text').fill('#fedcba');
      await page.locator('#palette-surface').fill('#234567');
      await page.locator('#palette-buttonText').fill('#abcdef');
      const color = selector => page.locator(selector).evaluate(el => getComputedStyle(el).color);
      const background = selector => page.locator(selector).evaluate(el => getComputedStyle(el).backgroundColor);
      assert.equal(await background('.app-shell'), 'rgb(18, 52, 86)');
      assert.equal(await background('#card'), 'rgb(35, 69, 103)');
      assert.equal(await color('#card'), 'rgb(254, 220, 186)');
      assert.equal(await color('#primary'), 'rgb(171, 205, 239)');
      assert.notEqual(await color('#document-text'), 'rgb(254, 220, 186)');
      await page.reload();
      await page.locator('#palette-background').waitFor();
      assert.equal(await background('.app-shell'), 'rgb(18, 52, 86)');
      await page.getByRole('button', { name: 'Reset custom colors' }).click();
      assert.equal(await page.locator('html').getAttribute('data-color-background'), null);
      await page.getByRole('button', { name: 'Bangla' }).click();
      assert.equal(await page.getByText('নিজের মতো সব রং').count(), 1);
      await page.getByRole('button', { name: 'সমুদ্র' }).click();
      assert.equal(await page.locator('html').getAttribute('data-color-text'), null);
    } finally { await browser.close(); }
  }
  console.log('Appearance colors, persistence, reset and Bangla labels passed.');
} finally { await server.close(); }
