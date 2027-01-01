// Local static build only. Browser contexts intercept every non-local request.
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict'), fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const base='http://127.0.0.1:'+(process.env.PREVIEW_PORT||'4179');
const snow='/lawn/snow-removal-pricing-calculator/', builder='/salon/service-price-list-builder/', guide='/guides/price-list-templates/';
const sample='/templates/free-handyman-price-list.csv';
const field=(page,id)=>page.locator('#f-'+id);
async function fit(page,label){
  const sizes=await page.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);
  assert.ok(sizes[0]<=sizes[1]+1,label+' horizontal overflow '+sizes);
}
async function ready(page,url){await page.goto(base+url);await page.waitForFunction(()=>!!document.querySelector('.result-card')||!!document.querySelector('.free-box'));}
async function result(page,expected){await page.waitForFunction(s=>document.querySelector('#r-primary')?.textContent===s,expected);}
(async()=>{
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'mst-snow-price-'));
  try{
    for(const [name,browserType] of [['chromium',chromium],['webkit',webkit]]){
      const browser=await browserType.launch({headless:true});
      try{
        for(const width of [320,375,390,768,1280]){
          const ctx=await browser.newContext({viewport:{width,height:840},acceptDownloads:true});
          await ctx.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
          await ctx.addInitScript(()=>{Object.defineProperty(navigator,'clipboard',{value:{writeText:async v=>{window._copied=v}},configurable:true});window.prompt=(_,v)=>{window._copied=v;return null}});
          const page=await ctx.newPage(), errors=[];
          page.on('pageerror',e=>errors.push(e.message));
          await ready(page,snow);
          await result(page,'$40.00 – $60.00 per push');
          await field(page,'mode').selectOption('hourly');
          await result(page,'$80.00 – $150.00 for 2 hrs on site');
          await field(page,'mode').selectOption('seasonal');
          await result(page,'$350.00 – $700.00 per season');
          await field(page,'mode').selectOption('cost');
          await result(page,'$76.91 per visit');
          await field(page,'laborRate').fill('12345.67');
          await field(page,'mode').selectOption('hand');
          await result(page,'$50.00 per visit');
          assert.equal(await field(page,'laborRate').isVisible(),false);
          await field(page,'handMinutes').fill('45');
          await field(page,'handRate').fill('60');
          await field(page,'handMinimum').fill('50');
          await field(page,'handDeice').fill('12.34');
          await field(page,'handLength').fill('24.5');
          await result(page,'Enter valid quote inputs');
          assert.equal(await page.locator('[data-act="copy"]').isEnabled(),false);
          assert.equal(await page.locator('[data-act="print"]').isEnabled(),false);
          assert.equal(await page.locator('[data-estimate-cta]').getAttribute('aria-disabled'),'true');
          await field(page,'handWidth').fill('10');
          await result(page,'$62.34 per visit');
          await fit(page,name+' '+width+' snow');
          const detail=await page.locator('#r-secondary').innerText();
          for(const text of ['$45.00','$5.00','$12.34','245.00 sq ft'])assert.ok(detail.includes(text));
          await page.locator('[data-act="copy"]').click();
          await page.waitForFunction(()=>!!window._copied);
          const quote=await page.evaluate(()=>window._copied);
          assert.ok(quote.includes('$62.34')&&quote.includes('$45.00')&&!quote.includes('12345.67')&&!quote.includes('http:'));
          assert.equal(page.url(),base+snow);
          await page.emulateMedia({media:'print'});
          assert.equal(await page.locator('.tool-form').isVisible(),false);
          assert.equal(await page.locator('.explain').isVisible(),false);
          assert.equal(await page.locator('#r-secondary').isVisible(),true);
          assert.equal(await page.locator('.estimate-handoff').isVisible(),false);
          if(name==='chromium'&&width===390)await page.pdf({path:path.join(temp,'snow.pdf'),format:'Letter'});
          await page.emulateMedia({media:'screen'});
          if(name==='chromium'&&width===390){
            await page.locator('[data-estimate-cta]').click();
            await page.waitForURL(base+'/estimate-generator/');
            const draft=await page.evaluate(()=>JSON.parse(localStorage.getItem('mst_estimate_draft_v1')));
            const item=draft.lines[0];assert.equal(item.price,62.34);
            assert.ok(item.note.includes('$45.00')&&item.note.includes('$12.34')&&!item.note.includes('12345.67'));
            await ready(page,snow);await result(page,'$62.34 per visit');
          }
          await page.reload(); await result(page,'$62.34 per visit');
          await field(page,'mode').selectOption('push');
          await result(page,'$40.00 – $60.00 per push');
          await page.locator('[data-act="copy"]').click();
          await page.waitForFunction(()=>window._copied?.includes('http:'));
          const link=await page.evaluate(()=>window._copied);
          assert.ok(!link.includes('handRate')&&!link.includes('laborRate')&&!link.includes('12345'));
          assert.equal(await field(page,'handRate').isVisible(),false);
          // User entry guide + actual static sample download.
          await ready(page,guide);
          await fit(page,name+' '+width+' guide');
          const free=page.locator('.free-box'),paid=page.locator('.buy-box');
          assert.ok((await free.innerText()).includes('Free editable price list'));
          assert.ok((await paid.innerText()).includes('$5'));
          const sampleResponse=await ctx.request.get(base+sample);
          assert.equal(sampleResponse.status(),200);
          const staticCSV=fs.readFileSync(path.resolve('public/templates/free-handyman-price-list.csv'));
          assert.deepEqual(await sampleResponse.body(),staticCSV);
          assert.equal(await free.locator('a[download]').getAttribute('href'),sample);
          const [staticDownload]=await Promise.all([page.waitForEvent('download'),free.locator('a[download]').click()]);
          assert.equal(staticDownload.suggestedFilename(),'free-handyman-price-list.csv');
          await free.locator('a').first().click();
          await result(page,'5 services');
          assert.equal(await field(page,'salonName').inputValue(),'Example Handyman');
          await fit(page,name+' '+width+' builder');
          await field(page,'salonName').fill('=SUM(A1)');
          await page.locator('[data-col="service"]').first().fill('Repair, "special"');
          await page.locator('[data-col="price"]').first().fill('91.23');
          const [download]=await Promise.all([page.waitForEvent('download'),page.locator('[data-act="price-list-csv"]').click()]);
          const dest=path.join(temp,name+'-'+width+'.csv');await download.saveAs(dest);
          const csv=fs.readFileSync(dest,'utf8');
          assert.ok(csv.includes('"\'=SUM(A1)","Repair, ""special""","60","91.23"'));
          assert.ok(csv.startsWith('\ufeff')&&csv.includes('\r\n'));
          assert.equal(download.suggestedFilename(),'service-price-list.csv');
          await page.emulateMedia({media:'print'});
          assert.equal(await page.locator('#r-doc').isVisible(),true);
          assert.equal(await page.locator('.explain').isVisible(),false);
          assert.equal(await page.locator('#r-primary').isVisible(),false);
          const doc=await page.locator('#r-doc').innerText();
          assert.ok(doc.includes('Repair, "special"')&&doc.includes('$91.23'));
          if(name==='chromium'&&width===390)await page.pdf({path:path.join(temp,'price-list.pdf'),format:'Letter'});
          await page.emulateMedia({media:'screen'});
          assert.deepEqual(errors,[]);
          await ctx.close();console.log(name,width,'PASS');
        }
      }finally{await browser.close()}
    }
    if(process.env.E2E_OUTPUT){fs.mkdirSync(process.env.E2E_OUTPUT,{recursive:true});for(const file of ['snow.pdf','price-list.pdf'])fs.copyFileSync(path.join(temp,file),path.join(process.env.E2E_OUTPUT,file));}
  }finally{fs.rmSync(temp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exit(1)});
