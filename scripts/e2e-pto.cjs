// Run after npm run build. Install Playwright and its Chromium/WebKit engines separately.
// Optionally point PLAYWRIGHT_MODULE to an existing isolated tool installation.
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {spawn}=require('node:child_process'), assert=require('node:assert/strict'),fs=require('node:fs');
const port=Number(process.env.PREVIEW_PORT || 51923), root='http://127.0.0.1:'+port, path='/tools/pto-calculator/';
const server=spawn(process.execPath,['node_modules/astro/astro.js','preview','--host','127.0.0.1','--port',String(port)],{stdio:'ignore'});
(async()=>{
for(let i=0;i<70;i++){try{if((await fetch(root+path)).ok)break;}catch{}if(i===69)throw Error('Preview not ready');await new Promise(r=>setTimeout(r,100));}
const html=await(await fetch(root+path)).text();
assert.ok(html.includes('rel="canonical" href="https://mainstreettoolbox.com'+path+'"'));
assert.match(html,/<h1>PTO Calculator<\/h1>/);assert.match(html,/connect-src 'none'/);assert.doesNotMatch(html,/G-PTO-OFFLINE-TEST|googletagmanager\.com|fonts\.googleapis/);
const sitemap=await(await fetch(root+'/sitemap-0.xml')).text();assert.equal(sitemap.split('https://mainstreettoolbox.com'+path).length-1,1);
for(const route of ['/','/tools/'])assert.ok((await(await fetch(root+route)).text()).includes('href="'+path+'"'));
assert.equal((await fetch(root+'/not-existing-pto-check/')).status,404);
for(const engine of [chromium,webkit]){
const browser=await engine.launch({headless:true});
try{for(const width of [320,375,390,768,1280]){
const page=await browser.newPage({viewport:{width,height:850},hasTouch:width<=390,acceptDownloads:true});page.setDefaultTimeout(8000);
const errors=[],externals=[],data=[];
page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
page.on('request',r=>{if(!r.url().startsWith(root)&&!r.url().startsWith('blob:'))externals.push(r.url());if(r.postData()||r.url().includes('PRIVATE_TEST_MARKER'))data.push(r.url());});
await page.route('**/*',r=>r.request().url().startsWith(root)?r.continue():r.abort());await page.goto(root+path);
await page.locator('#pto-example').click();assert.equal(await page.locator('#pto-balance').textContent(),'32');
await page.locator('#pto-rate').fill('80');assert.ok(await page.locator('#pto-results').isHidden());await page.locator('#pto-completed').fill('26');await page.locator('#pto-round').selectOption('period');
await page.getByRole('button',{name:'Calculate balance'}).click();assert.equal(await page.locator('#pto-out-earned').textContent(),'80.08');
await page.locator('#pto-countmode').selectOption('calendar');await page.locator('#pto-first').fill('2024-01-31');await page.locator('#pto-through').fill('2024-03-31');await page.locator('#pto-cadence').selectOption('monthly');
await page.getByRole('button',{name:'Calculate balance'}).click();assert.equal(await page.locator('#pto-out-count').textContent(),'3');
await page.locator('#pto-mode').selectOption('hourly');assert.equal(await page.locator('#pto-round').inputValue(),'total');await page.locator('#pto-rate').fill('0.0417');await page.locator('#pto-eligible').fill('120');await page.locator('#pto-places').selectOption('4');
await page.getByRole('button',{name:'Calculate balance'}).click();assert.equal(await page.locator('#pto-out-earned').textContent(),'5.004');
await page.locator('#pto-through').fill('2199-12-31');await page.getByRole('button',{name:'Calculate balance'}).click();assert.match(await page.locator('#pto-error').textContent(),/forecast/);
await page.locator('#pto-forecast').check();await page.getByRole('button',{name:'Calculate balance'}).click();assert.ok(await page.locator('#pto-forecast-note').isVisible());
await page.locator('#pto-unit').selectOption('days');assert.ok(await page.locator('#pto-workday').isVisible());await page.locator('#pto-workday').fill('0');await page.getByRole('button',{name:'Calculate balance'}).click();assert.match(await page.locator('#pto-error').textContent(),/Hours per day/);
await page.locator('#pto-example').click();await page.locator('#ledger-example').click();assert.equal(await page.locator('#ledger-rows tr').count(),3);
const dlP=page.waitForEvent('download');await page.locator('#ledger-export').click();const dl=await dlP;assert.match(fs.readFileSync(await dl.path(),'utf8'),/closing mismatch/);
const tP=page.waitForEvent('download');await page.locator('#ledger-template').click();const td=await tP;assert.equal(fs.readFileSync(await td.path(),'utf8'),'period_start,period_end,opening,earned,used,adjustment,closing\r\n');
await page.locator('#ledger-text').fill('period_start,period_end,opening,earned,used,adjustment,closing\n2026-01-01,2026-01-15,=PRIVATE_TEST_MARKER,2,0,0,2');await page.locator('#ledger-check').click();assert.match(await page.locator('#ledger-rows').textContent(),/Invalid opening/);
const bP=page.waitForEvent('download');await page.locator('#ledger-export').click();assert.ok(!fs.readFileSync(await(await bP).path(),'utf8').includes('PRIVATE_TEST_MARKER'));
await page.locator('#ledger-file').setInputFiles({name:'local.csv',mimeType:'text/csv',buffer:Buffer.from('period_start,period_end,opening,earned,used,adjustment,closing\n2026-01-01,2026-01-15,0,2,0,0,2')});
await page.waitForFunction(()=>document.querySelector('#ledger-text').value.includes('2026-01-01')&&!document.querySelector('#ledger-text').value.includes('PRIVATE'));
await page.locator('#ledger-check').focus();await page.keyboard.press('Enter');assert.match(await page.locator('#ledger-summary').textContent(),/All provided/);
await page.locator('#ledger-example').click();
const size=await page.evaluate(()=>({body:document.documentElement.scrollWidth,w:innerWidth,targets:[...document.querySelectorAll('.pto-main input,.pto-main select,.pto-main button')].filter(x=>x.getClientRects().length&&x.type!=='checkbox').map(x=>[x.id,x.getBoundingClientRect().height])}));assert.ok(size.body<=size.w+1,JSON.stringify(size));assert.ok(size.targets.every(t=>t[1]>=43),JSON.stringify(size.targets.filter(t=>t[1]<43)));
assert.deepEqual(errors,[]);assert.deepEqual(externals,[]);assert.deepEqual(data,[]);
if(width===390&&engine===chromium&&process.env.PTO_SCREENSHOT)await page.screenshot({path:process.env.PTO_SCREENSHOT,fullPage:true});
await page.locator('#ledger-clear').click();assert.equal(await page.locator('#ledger-text').inputValue(),'');await page.reload();assert.equal(await page.locator('#ledger-text').inputValue(),'');assert.ok(await page.locator('#pto-results').isHidden());await page.close();console.log(engine.name(),width,'PASS');
}}finally{await browser.close();}
}
console.log('All 10 viewport checks passed');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.kill());
