import {quotePosition,priceText,type Scenario} from '../data/homeowner-prices';
const panel=document.getElementById('quote-check');
if(panel){
 const scenarios=JSON.parse(panel.dataset.scenarios||'[]') as Scenario[];
 const select=document.getElementById('hc-scenario') as HTMLSelectElement;
 const quote=document.getElementById('hc-quote') as HTMLInputElement;
 const output=document.getElementById('hc-range')!;
 const basis=document.getElementById('hc-basis')!;
 const unit=document.getElementById('hc-unit')!;
 const verdict=document.getElementById('hc-verdict')!;
 const track=(name:string)=>{const w=window as Window&{gtag?:(...a:unknown[])=>void};w.gtag?.('event',name,{service_slug:panel.dataset.service});};
 function update(compare:boolean){
  const x=scenarios[Number(select.value)];if(!x)return;
  const small=document.createElement('small');small.textContent=x.unit;
  output.replaceChildren(document.createTextNode(priceText(x.low,x.high)+' '),small);basis.textContent=x.basis;unit.textContent='Enter the total '+x.unit+', including comparable work.';
  if(!compare){verdict.textContent='Enter a quote to compare it with this benchmark.';return;}
  const state=quotePosition(quote.valueAsNumber,x);
  if(state==='invalid'){verdict.textContent='Enter a positive total to check a quote.';return;}
  verdict.textContent=state==='below'?'Below the published range. Confirm that all required work is included.':state==='above'?'Above the published range. Ask about access, scope, local prices or extra fees before deciding.':'Within the published range for this scope. Confirm the included work and local conditions.';
  track('homeowner_quote_check_completed');
 }
 select.addEventListener('change',()=>{quote.value='';update(false);track('homeowner_estimate_completed');});
 quote.addEventListener('input',()=>update(false));
 quote.addEventListener('keydown',e=>{if(e.key==='Enter')update(true);});
 document.getElementById('hc-compare')?.addEventListener('click',()=>update(true));
 document.getElementById('hc-copy')?.addEventListener('click',async()=>{
  const result=document.getElementById('hc-copy-status')!;
  const text=Array.from(document.querySelectorAll('.hc-questions li')).map(v=>v.textContent).join('\n');
  try{await navigator.clipboard.writeText(text);result.textContent='Copied.';track('homeowner_questions_copied');}
  catch{result.textContent='Copy unavailable. Select the questions above to copy them.';}
 });
}
