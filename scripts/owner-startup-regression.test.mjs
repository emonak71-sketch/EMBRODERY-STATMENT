import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { preview } from 'vite';
import { chromium } from 'playwright';

// Exercise the built Owner app with a local, mocked session. No live data is used.
const server = await preview({
  configFile: false, build: { outDir: 'dist-owner' },
  preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error',
});
const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
let browser;
try {
  browser = await chromium.launch(existsSync(chrome) ? { executablePath: chrome, headless: true } : { headless: true });
  const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/owner.html';
  const login = await browser.newPage();
  await login.goto(url);
  await login.getByRole('heading', { name: 'Owner sign in' }).waitFor();
  await login.close();

  const context = await browser.newContext();
  const user = { id: '00000000-0000-4000-8000-000000000001', email: 'owner@example.test', aud: 'authenticated', role: 'authenticated' };
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const session = {
    access_token: encode({ alg: 'HS256', typ: 'JWT' }) + '.' + encode({ sub: user.id, exp: expires, role: 'authenticated' }) + '.test',
    refresh_token: 'local-test-only', token_type: 'bearer', expires_in: 3600, expires_at: expires, user,
  };
  await context.addInitScript(value => {
    localStorage.setItem('embroidery-statement-owner-auth', JSON.stringify(value));
  }, session);
  await context.route('https://**.supabase.co/**', async route => {
    const path = new URL(route.request().url()).pathname;
    const data = path.endsWith('/billing_admins') ? { user_id: user.id } : path.endsWith('/auth/v1/user') ? user : [];
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
  });
  await context.routeWebSocket('**/*', socket => socket.close());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  await page.getByRole('heading', { name: 'Welcome to your control center' }).waitFor();
  await page.getByRole('button', { name: 'Notifications' }).click();
  await page.getByText('Notifications', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('heading', { name: 'Owner Application Settings' }).waitFor();
  await page.getByRole('button', { name: 'Customers & Access' }).click();
  await page.getByText('Customer Access Manager', { exact: true }).waitFor();
  await page.getByText('The application could not finish loading. Please reopen it or try again.').waitFor({ state: 'hidden' });
  assert.deepEqual(errors, []);
  await context.close();
  console.log('Owner sign-in and authenticated navigation passed with a mocked session.');
} finally {
  await browser?.close();
  await new Promise(resolve => server.httpServer.close(resolve));
}
