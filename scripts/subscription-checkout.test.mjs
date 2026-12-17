import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {chromium} from 'playwright';
import {existsSync} from 'node:fs';
const chrome=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
const server=await createServer({configFile:false,server:{host:'127.0.0.1',port:0},logLevel:'error',plugins:[{
  name:'checkout-test-page',
  configureServer(s){s.middlewares.use((req,res,next)=>{
    if(!req.url?.startsWith('/__checkout_test'))return next();
    res.setHeader('Content-Type','text/html');
    res.end('<html><body><div id="root"></div><script type="module" src="/scripts/checkout-test-entry.tsx"></script></body></html>');
  });}
}]});
await server.listen();
let browser;
try{
  browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome,headless:true}:{headless:true});
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1cAAAAASUVORK5CYII=','base64');
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'canShare',{value:()=>true});
    Object.defineProperty(navigator,'share',{value:async(data)=>{window.__shared=data;}});
  });
  const base='http://127.0.0.1:'+server.httpServer.address().port;
  await page.goto(base+'/__checkout_test');
  await page.getByRole('button',{name:'Subscription',exact:true}).click();
  assert.equal(await page.getByRole('button',{name:'Nagad'}).count(),0);
  const prices=[99,179,259,349,429,509,589,669,749,839,919,999];
  for(let i=0;i<prices.length;i++){
    await page.getByRole('button',{name:new RegExp('^'+(i+1)+' month')}).click();
    await page.getByRole('button',{name:'Nagad'}).click();
    const send=page.getByRole('button',{name:'Send confirmation to owner on WhatsApp'});
    assert.equal(await send.isEnabled(),false);
    await page.locator('input[type=file]').setInputFiles({name:'receipt.png',mimeType:'image/png',buffer:png});
    assert.equal(await send.isEnabled(),true);
    const link=await page.getByRole('link',{name:'Open owner’s WhatsApp directly'}).getAttribute('href');
    const url=new URL(link);
    assert.equal(url.pathname,'/8801650206700');
    assert.match(url.searchParams.get('text'),new RegExp('Amount: BDT '+prices[i]+'\\n'));
    assert.match(url.searchParams.get('text'),/Gmail: test@example.com/);
    assert.match(url.searchParams.get('text'),/Method: Nagad/);
  }
  await page.getByRole('button',{name:'Send confirmation to owner on WhatsApp'}).click();
  assert.equal(await page.evaluate(()=>window.__shared.files[0].name),'receipt.png');
  assert.match(await page.evaluate(()=>window.__shared.text),/Gmail: test@example.com/);
  await page.evaluate(()=>sessionStorage.clear());
  await page.goto(base+'/__checkout_test?bn');
  await page.getByRole('button',{name:'সাবস্ক্রিপশন',exact:true}).click();
  await page.getByRole('button',{name:/^১ মাস/}).click();
  await page.getByRole('button',{name:'bKash'}).click();
  assert.equal(await page.getByRole('button',{name:'মালিককে হোয়াটসঅ্যাপে নিশ্চিত করুন'}).isEnabled(),false);
  await page.locator('input[type=file]').setInputFiles({name:'receipt.png',mimeType:'image/png',buffer:png});
  const bnLink=new URL(await page.getByRole('link',{name:'মালিকের হোয়াটসঅ্যাপ সরাসরি খুলুন'}).getAttribute('href'));
  assert.equal(bnLink.hostname,'wa.me');
  assert.match(bnLink.searchParams.get('text'),/Gmail: test@example.com/);
  assert.match(bnLink.searchParams.get('text'),/Duration: 1 month/);
  assert.match(bnLink.searchParams.get('text'),/Amount: BDT 99/);
  assert.doesNotMatch(bnLink.searchParams.get('text'),/[\u0980-\u09FF]/);
  // Windows WebView does not reliably support the browser share sheet.
  const desktop=await browser.newPage();
  await desktop.addInitScript(()=>{
    window.__TAURI__={core:{invoke:async()=>{}},opener:{openUrl:async(url)=>{window.__openedUrl=url;}}};
    Object.defineProperty(navigator,'canShare',{value:()=>true});
    Object.defineProperty(navigator,'share',{value:async()=>{throw new Error('Share unavailable');}});
  });
  await desktop.goto(base+'/__checkout_test');
  await desktop.getByRole('button',{name:'Subscription',exact:true}).click();
  await desktop.getByRole('button',{name:/^2 months/}).click();
  await desktop.getByRole('button',{name:'bKash'}).click();
  await desktop.locator('input[type=file]').setInputFiles({name:'receipt.png',mimeType:'image/png',buffer:png});
  await desktop.getByRole('button',{name:'Send confirmation to owner on WhatsApp'}).click();
  await desktop.waitForFunction(()=>Boolean(window.__openedUrl));
  const opened=new URL(await desktop.evaluate(()=>window.__openedUrl));
  assert.equal(opened.hostname,'wa.me');
  assert.equal(opened.pathname,'/8801650206700');
  assert.match(opened.searchParams.get('text'),/Amount: BDT 179/);
  await desktop.close();
  console.log('Subscription checkout: all 12 prices, wallet selection, WhatsApp details and Bangla passed.');
}finally{await browser?.close();await server.close();}
