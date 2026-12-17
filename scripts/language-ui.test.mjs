import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { existsSync } from 'node:fs';

const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
await server.listen();
let browser;
try {
  browser = await chromium.launch(existsSync(chrome) ? { executablePath: chrome, headless: true } : { headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') console.error(message.text()); });
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  const address = server.httpServer.address();
  const response = await page.goto('http://127.0.0.1:' + address.port);
  await page.getByRole('button', {name:'বাংলা',exact:true}).first().waitFor({state:'visible',timeout:30000});
  if (!(await page.getByRole('button', {name:'বাংলা', exact:true}).count())) {
    throw new Error('Startup failed: ' + response?.status() + ' ' + (await page.locator('body').innerText()).slice(0, 700) + ' ' + errors.join('; '));
  }
  await page.getByRole('button', { name: 'বাংলা', exact: true }).first().click();
  await page.getByRole('button', { name: 'Continue / চালিয়ে যান' }).click();
  await page.locator('html[data-app-ready="true"]').waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('app_language')), 'bn');
  await page.reload();
  await page.locator('html[data-app-ready="true"]').waitFor();
  await page.getByRole('button', { name: 'Continue / চালিয়ে যান' }).waitFor({state:'hidden'});
  assert.equal(await page.evaluate(() => localStorage.getItem('app_language')), 'bn');
  assert.equal(await page.evaluate(() => localStorage.getItem('app_language_selected_v1')), 'true');
  // A different browser profile has its own first-run selection.
  const fresh=await browser.newPage({viewport:{width:390,height:844}});
  await fresh.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
  await fresh.goto('http://127.0.0.1:'+address.port);
  await fresh.getByRole('button', { name: 'English', exact: true }).first().click();
  await fresh.getByRole('button', { name: 'Continue / চালিয়ে যান' }).click();
  assert.equal(await fresh.evaluate(() => localStorage.getItem('app_language')), 'en');
  await fresh.close();
  assert.deepEqual(errors, []);
  console.log('Language selection and persistence passed at mobile width.');
} finally {
  await browser?.close();
  await server.close();
}
