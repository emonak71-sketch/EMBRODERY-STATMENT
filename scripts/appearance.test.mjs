import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { existsSync } from 'node:fs';

const server = await createServer({ configFile: false, server: { host: '127.0.0.1', port: 0 }, logLevel: 'error',
  plugins: [{ name: 'appearance-fixture', configureServer(s) {
    s.middlewares.use((req, res, next) => {
      if (req.url !== '/appearance-test') return next();
      res.setHeader('Content-Type', 'text/html');
      res.end('<html><body><div id="root"></div><script type="module" src="/scripts/appearance-test-entry.tsx"></script></body></html>');
    });
  }}] });
await server.listen();
let browser;
try {
  const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  browser = await chromium.launch(existsSync(chrome) ? { executablePath: chrome, headless: true } : { headless: true });
  const page = await browser.newPage({ viewport: { width: 1200, height: 850 } });
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/appearance-test');
  await page.getByRole('button', { name: 'Forest' }).click();
  assert.equal(await page.getByRole('button', { name: 'Forest' }).getAttribute('aria-pressed'), 'true');
  await page.getByRole('button', { name: '130%' }).click();
  await page.locator('#custom-theme-color').fill('#993366');
  await page.reload();
  assert.equal(await page.locator('#custom-theme-color').inputValue(), '#993366');
  assert.equal(await page.getByRole('button', { name: '130%' }).getAttribute('aria-pressed'), 'true');
  await page.getByRole('button', { name: 'About', exact: true }).click();
  assert.equal(await page.getByText('Em On', { exact: true }).count(), 1);
  assert.equal(await page.getByText('Version', { exact: true }).count(), 1);
  await page.getByRole('button', { name: 'Help & Support' }).click();
  assert.equal(await page.locator('main').innerText(), 'support');
  console.log('Appearance and separate navigation passed.');
} finally {
  await browser?.close();
  await server.close();
}
