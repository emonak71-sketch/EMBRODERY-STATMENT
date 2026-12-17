import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { existsSync } from 'node:fs';

const server = await createServer({ configFile: false, server: { host: '127.0.0.1', port: 0 }, logLevel: 'error',
  plugins: [{ name: 'otp-fixture', configureServer(s) {
    s.middlewares.use((req, res, next) => {
      if (req.url !== '/otp-test') return next();
      res.setHeader('Content-Type', 'text/html');
      res.end('<html><body><div id="root"></div><script type="module" src="/scripts/otp-test-entry.tsx"></script></body></html>');
    });
  }}] });
await server.listen();
let browser;
try {
  const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  browser = await chromium.launch(existsSync(chrome) ? { executablePath: chrome, headless: true } : { headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/otp-test');
  await page.getByPlaceholder('name@example.com').fill('test@example.com');
  await page.locator('input[autocomplete="current-password"]').fill('password');
  await page.getByRole('button', { name: 'Sign in securely' }).click();
  const code = page.getByRole('textbox', { name: '8-digit verification code' });
  await code.fill('11111111');
  await page.getByRole('button', { name: 'Verify code' }).click();
  await page.getByText('The code is invalid or expired. Try again.').waitFor();
  await page.getByRole('button', { name: 'Did not receive a code? Resend' }).click();
  await code.fill('12345678');
  await page.getByRole('button', { name: 'Verify code' }).click();
  await page.getByText('Verified session').waitFor();
  assert.equal(await page.locator('.otp-cell').count(), 0);
  console.log('OTP login UI passed: invalid code, resend, valid code.');
} finally {
  await browser?.close();
  await server.close();
}
