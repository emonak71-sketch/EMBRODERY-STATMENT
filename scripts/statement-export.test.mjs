import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createServer} from 'vite';
import {chromium} from 'playwright';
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
  await page.getByRole('button',{name:/All parties/}).click();
  await page.getByRole('button',{name:'Save file'}).waitFor({timeout:120000});
  const [bulk]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Save file'}).click()]);
  const files=unzipSync(new Uint8Array(readFileSync(await bulk.path())));
  assert.deepEqual(Object.keys(files).sort(),['001_প্রথম পার্টি_Statement.pdf','002_Second Party_Statement.pdf'].sort());
  assert.equal((Buffer.from(files['002_Second Party_Statement.pdf']).toString('latin1').match(/\/Type \/Page\b/g)||[]).length,1);
  console.log('A4 export passed: three-page PDF and separately numbered party PDFs in ZIP.');
}finally{await browser?.close();await server.close();}
