import { calculatePTO, format, localToday, reconcileCSV, issueCSV, EXAMPLE, HEADERS, MAX_CSV_CHARS, type AccrualInput, type LedgerRow } from '../engines/pto';
const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const field = (id: string) => get<HTMLInputElement | HTMLSelectElement>(id);
const value = (id: string) => field(id).value;
const text = (id: string, v: string) => { get(id).textContent = v; };
const show = (id: string, visible: boolean) => {get(id).hidden = !visible;};
const form = get<HTMLFormElement>('pto-form');
const unit = () => value('pto-unit');
const mode = () => value('pto-mode');
function updatePolicy(){
  const hourly=mode()==='hourly', dates=value('pto-countmode')==='calendar';
  show('pto-workday-wrap',unit()==='days');
  show('pto-divisor-wrap',mode()==='annual');
  show('pto-countmode-wrap',!hourly);
  show('pto-completed-wrap',!hourly&&!dates);
  show('pto-first-wrap',!hourly&&dates);
  show('pto-cadence-wrap',!hourly&&dates);
  show('pto-eligible-wrap',hourly);
  const label=mode()==='annual'?'Annual PTO allowance':hourly?'PTO earned per eligible hour':'PTO earned per period';
  text('pto-rate-text',label+' ('+unit()+')');
  for(const el of document.querySelectorAll('[data-pto-unit]'))el.textContent=unit();
  const period=Array.from(get<HTMLSelectElement>('pto-round').options).find(o=>o.value==='period')!;
  period.disabled=hourly;
  if(hourly&&value('pto-round')==='period')field('pto-round').value='total';
  text('pto-count-note',hourly?'Enter eligible hours only through the date shown. Round the total accrued amount.':dates?'Count a period if its end is on or before the through date. Monthly dates keep their day or month-end; twice-monthly uses the 15th and month-end.':'Enter only completed periods included in your opening-to-through-date window.');
}
function clearBalance(){
  show('pto-results',false);show('pto-error',false);show('pto-empty',true);text('pto-status','');
}
function readInputs():AccrualInput{
  return {
    opening:value('pto-opening'),used:value('pto-used'),adjustment:value('pto-adjustment'),
    mode:mode() as AccrualInput['mode'],rate:value('pto-rate'),annualPeriods:value('pto-divisor'),
    countMode:value('pto-countmode') as AccrualInput['countMode'],completed:value('pto-completed'),
    firstEnd:value('pto-first'),through:value('pto-through'),cadence:value('pto-cadence') as AccrualInput['cadence'],
    eligibleHours:value('pto-eligible'),rounding:value('pto-round') as AccrualInput['rounding'],
    places:Number(value('pto-places')),unit:unit() as AccrualInput['unit'],hoursPerDay:value('pto-workday'),
    forecast:get<HTMLInputElement>('pto-forecast').checked,today:localToday(),
  };
}
function renderBalance(focus=true){
  clearBalance();
  try{
    const result=calculatePTO(readInputs());
    text('pto-balance',format(result.balance));text('pto-out-opening',format(result.opening));text('pto-out-earned',format(result.earned));
    text('pto-out-used',format(result.used));text('pto-out-adjustment',format(result.adjustment));
    show('pto-out-count-row',result.count!==null);text('pto-out-count',String(result.count??''));
    show('pto-equivalent',result.hoursEquivalent!==null);text('pto-equivalent',result.hoursEquivalent===null?'':format(result.hoursEquivalent)+' hours equivalent');
    show('pto-negative',result.balance<0n);show('pto-forecast-note',result.forecast);
    show('pto-empty',false);show('pto-results',true);
    text('pto-status',(result.forecast?'Forecast':'Estimated')+' balance: '+format(result.balance)+' '+result.unit+'.');
    if(focus)get('pto-summary-title').focus({preventScroll:false});
  }catch(e){
    show('pto-empty',false);show('pto-error',true);text('pto-error',e instanceof Error?e.message:'Check your inputs.');
    if(focus)get('pto-error').focus();
  }
}
form.addEventListener('input',()=>{updatePolicy();clearBalance();});
form.addEventListener('change',()=>{updatePolicy();clearBalance();});
form.addEventListener('submit',e=>{e.preventDefault();renderBalance();});
form.addEventListener('reset',()=>{queueMicrotask(()=>{field('pto-through').value=localToday();updatePolicy();clearBalance();});});
get('pto-example').addEventListener('click',()=>{
  const values:Record<string,string>={'pto-unit':'hours','pto-mode':'annual','pto-rate':'78','pto-divisor':'26','pto-countmode':'manual','pto-completed':'10','pto-opening':'12','pto-used':'8','pto-adjustment':'-2','pto-round':'total','pto-places':'2','pto-through':localToday()};
  for(const [id,v] of Object.entries(values))field(id).value=v;
  get<HTMLInputElement>('pto-forecast').checked=false;
  updatePolicy();renderBalance();
});
field('pto-through').value=localToday();
updatePolicy();

const ledgerText=get<HTMLTextAreaElement>('ledger-text');
const fileInput=get<HTMLInputElement>('ledger-file');
const exportButton=get<HTMLButtonElement>('ledger-export');
let checkedRows:LedgerRow[]|null=null, readVersion=0;
function resetLedger(){
  checkedRows=null;show('ledger-results',false);show('ledger-error',false);text('ledger-status','');
  exportButton.disabled=true;get('ledger-rows').replaceChildren();
}
function ledgerError(message:string){
  resetLedger();text('ledger-error',message);show('ledger-error',true);get('ledger-error').focus();
}
function download(name:string,csv:string){
  const link=document.createElement('a'), url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  link.href=url;link.download=name;document.body.appendChild(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function checkLedger(){
  resetLedger();
  try{
    checkedRows=reconcileCSV(ledgerText.value,value('ledger-tolerance'));
    const fragment=document.createDocumentFragment();
    const unit=value('ledger-unit'), bad=checkedRows.some(r=>r.issues.length);
    const qty=(n:bigint|null)=>n===null?'—':format(n)+' '+unit;
    for(const r of checkedRows){
      const tr=document.createElement('tr');
      const cell=(label:string,content:string)=>{
        const td=document.createElement('td');td.dataset.label=label;const span=document.createElement('span');span.textContent=content;td.append(span);tr.appendChild(td);return {td,span};
      };
      const {span}=cell('Period / row',r.start&&r.end?r.start+' – '+r.end:'Invalid or missing date');
      const rowNum=document.createElement('small');rowNum.className='rownum';rowNum.textContent='CSV row '+r.row;span.appendChild(rowNum);
      cell('Expected close',qty(r.expected));cell('Reported close',qty(r.closing));cell('Difference',qty(r.difference));
      const {span:check}=cell('Check',r.issues.length?'':'Matches');
      if(r.issues.length){
        const ul=document.createElement('ul');ul.className='issue';
        for(const issue of r.issues){const li=document.createElement('li');li.textContent=issue.message;ul.appendChild(li);}
        check.appendChild(ul);
      }else check.className='matched';
      fragment.append(tr);
    }
    get('ledger-rows').replaceChildren(fragment);
    const message=bad?'Needs review. See the flagged periods below.':'All provided periods reconcile within your tolerance.';
    get('ledger-summary').dataset.ok=String(!bad);text('ledger-summary',message);
    text('ledger-status',message);exportButton.disabled=!bad;show('ledger-results',true);
    get('ledger-result-title').focus();
  }catch(e){ledgerError(e instanceof Error?e.message:'Unable to check this CSV.');}
}
ledgerText.addEventListener('input',()=>{readVersion++;fileInput.value='';resetLedger();});
field('ledger-tolerance').addEventListener('input',resetLedger);
field('ledger-unit').addEventListener('change',resetLedger);
fileInput.addEventListener('change',async()=>{
  const f=fileInput.files?.[0], version=++readVersion;
  resetLedger();
  if(!f)return;
  ledgerText.value='';
  if(f.size>MAX_CSV_CHARS*4){ledgerError('The CSV is too large.');return;}
  try{
    const content=await f.text();
    if(version!==readVersion)return;
    if(content.length>MAX_CSV_CHARS){ledgerError('The CSV is too large.');return;}
    ledgerText.value=content;
    text('ledger-status','CSV loaded. Select Check balances to review.');
  }catch{if(version===readVersion)ledgerError('Could not read that file. Try pasting the CSV.');}
});
get('ledger-example').addEventListener('click',()=>{readVersion++;fileInput.value='';ledgerText.value=EXAMPLE;field('ledger-unit').value='hours';field('ledger-tolerance').value='0.01';checkLedger();});
get('ledger-clear').addEventListener('click',()=>{readVersion++;fileInput.value='';ledgerText.value='';resetLedger();ledgerText.focus();});
get('ledger-check').addEventListener('click',checkLedger);
get('ledger-template').addEventListener('click',()=>download('pto-ledger-template.csv',HEADERS.join(',')+'\r\n'));
exportButton.addEventListener('click',()=>{if(checkedRows&&checkedRows.some(r=>r.issues.length))download('pto-reconciliation-issues.csv',issueCSV(checkedRows));});
