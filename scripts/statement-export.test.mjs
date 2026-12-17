import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createServer} from 'vite';
import {chromium,webkit,devices} from 'playwright';
import {unzipSync} from 'fflate';
const chrome=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
const server=await createServer({configFile:false,server:{host:'127.0.0.1',port:0},logLevel:'error',plugins:[{
  name:'statement-test-page',configureServer(s){s.middlewares.use((req,res,next)=>{
    if(!req.url?.startsWith('/__statement_test'))return next();
    res.setHeader('Content-Type','text/html');res.end('<html><body><div id="root"></div><script type="module" src="/scripts/statement-export-test-entry.tsx"></script></body></html>');
  });}
}]});
await server.listen();
let browser;
try{
  browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome,headless:true}:{headless:true});
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/__statement_test');
  await page.getByRole('button',{name:/Current party/}).click();
  await page.getByRole('button',{name:'Save file'}).waitFor({timeout:120000});
  const [single]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Save file'}).click()]);
  const pdf=readFileSync(await single.path()).toString('latin1');
  assert.match(pdf,/^%PDF/);
  assert.equal((pdf.match(/\/Type \/Page\b/g)||[]).length,3);
  assert.match(pdf,/\/MediaBox \[0 0 595\.\d+ 841\.\d+\]/);
  assert.match(single.suggestedFilename(),/^001_/);
  await page.getByRole('button',{name:/All parties.*ZIP/}).click();
  await page.getByRole('button',{name:'Save file'}).waitFor({timeout:120000});
  const [bulk]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Save file'}).click()]);
  const files=unzipSync(new Uint8Array(readFileSync(await bulk.path())));
  assert.deepEqual(Object.keys(files).sort(),['001_প্রথম পার্টি_Statement.pdf','002_Second Party_Statement.pdf'].sort());
  assert.equal((Buffer.from(files['002_Second Party_Statement.pdf']).toString('latin1').match(/\/Type \/Page\b/g)||[]).length,1);
  await page.getByRole('button',{name:/All parties.*one A4 PDF/}).click();
  await page.getByRole('button',{name:'Save file'}).waitFor({timeout:120000});
  const [combined]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Save file'}).click()]);
  const combinedPdf=readFileSync(await combined.path()).toString('latin1');
  assert.match(combinedPdf,/^%PDF/);
  assert.equal((combinedPdf.match(/\/Type \/Page\b/g)||[]).length,4);

  const mobile=await browser.newPage({viewport:{width:390,height:844},userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1'});
  await mobile.addInitScript(()=>{
    Object.defineProperty(navigator,'canShare',{value:()=>true});
    Object.defineProperty(navigator,'share',{value:async({files})=>{
      const bytes=await files[0].arrayBuffer();
      window.__sharedPdf={name:files[0].name,header:new TextDecoder('latin1').decode(bytes).slice(0,5)};
    }});
  });
  await mobile.goto('http://127.0.0.1:'+server.httpServer.address().port+'/__statement_test');
  await mobile.getByRole('button',{name:/Current party/}).click();
  await mobile.getByRole('button',{name:'Save / Share file'}).waitFor({timeout:120000});
  assert.equal(await mobile.getByRole('link',{name:'Open PDF'}).count(),1);
  await mobile.getByRole('button',{name:'Save / Share file'}).click();
  await mobile.waitForFunction(()=>!!window.__sharedPdf);
  assert.equal((await mobile.evaluate(()=>window.__sharedPdf)).header,'%PDF-');
  await mobile.close();
  if(process.env.TEST_WEBKIT==='1'){
    const safari=await webkit.launch({headless:true});
    try{
      const {defaultBrowserType,...iphone}=devices['iPhone 13'];
      const iosPage=await safari.newPage(iphone);
      await iosPage.addInitScript(()=>{
        Object.defineProperty(navigator,'canShare',{value:()=>true});
        Object.defineProperty(navigator,'share',{value:async({files})=>{
          const bytes=await files[0].arrayBuffer();
          const text=new TextDecoder('latin1').decode(bytes);
          window.__sharedPdf={header:text.slice(0,5),pages:(text.match(/\/Type \/Page\b/g)||[]).length};
        }});
      });
      await iosPage.goto('http://127.0.0.1:'+server.httpServer.address().port+'/__statement_test');
      await iosPage.getByRole('button',{name:/All parties.*one A4 PDF/}).click();
      await iosPage.getByRole('button',{name:'Save / Share file'}).waitFor({timeout:180000});
      await iosPage.getByRole('button',{name:'Save / Share file'}).click();
      await iosPage.waitForFunction(()=>!!window.__sharedPdf);
      assert.deepEqual(await iosPage.evaluate(()=>window.__sharedPdf),{header:'%PDF-',pages:4});
      assert.equal(await iosPage.getByRole('link',{name:'Open PDF'}).count(),1);
      console.log('WebKit iPhone emulation: combined four-page PDF and share handoff passed.');
    }finally{await safari.close();}
  }
  console.log('A4 export passed: single, combined, ZIP, and simulated iPhone sharing.');
}finally{await browser?.close();await server.close();}
