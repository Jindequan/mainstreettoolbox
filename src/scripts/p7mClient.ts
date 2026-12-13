import type {Extracted,Invoice} from '../tools/p7m/engine';
const work=document.getElementById('p7-work')!;
const c=JSON.parse(work.dataset.copy!);
const mode=work.dataset.mode;
const input=document.getElementById('p7-file') as HTMLInputElement, drop=document.getElementById('p7-drop')!, status=document.getElementById('p7-status')!, results=document.getElementById('p7-results')!, actions=document.getElementById('p7-actions')!;
const btn=(id:string)=>document.getElementById(id) as HTMLButtonElement;
const zipBtn=btn('p7-zip'),pdfBtn=btn('p7-pdfs'),xmlBtn=btn('p7-xmls'),invBtn=btn('p7-invoices'),excelBtn=btn('p7-excel'),reportBtn=btn('p7-report');
let worker:Worker|null=null, exportWorker:Worker|null=null, sequence=0, records:Extracted[]=[], pending=false, exporting=false, urls:string[]=[];
const max=40*1024*1024;
const el=<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string,cls?:string)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const msg=(e:unknown)=>c.errors[e instanceof Error?e.message:String(e)]||c.errors.unknown;
function reset(){
  sequence++;worker?.terminate();worker=null;exportWorker?.terminate();exportWorker=null;records=[];pending=false;exporting=false;
  urls.forEach(URL.revokeObjectURL);urls=[];input.value='';results.replaceChildren();actions.hidden=true;status.textContent=c.reset;
}
function refresh(){
  actions.hidden=records.length===0;
  zipBtn.disabled=pending||exporting||!records.length;
  pdfBtn.disabled=pending||exporting||!records.some(r=>r.kind==='pdf');
  xmlBtn.disabled=pending||exporting||!records.some(r=>r.kind==='xml');
  reportBtn.disabled=pending||exporting||!records.some(r=>r.signers.length);
  invBtn.disabled=excelBtn.disabled=pending||exporting||!records.some(r=>r.invoices.length);
}
async function exp(fn:()=>Promise<void>){
  if(exporting||pending)return;
  const seq=sequence;exporting=true;refresh();status.textContent=c.exporting;
  try{await fn();if(seq===sequence)status.textContent=c.saved;}catch(e){if(seq===sequence)status.textContent=msg(e);}
  finally{if(seq===sequence){exporting=false;refresh();}}
}
function action(label:string,fn:()=>void){const b=el('button',label,'btn btn-secondary btn-sm');b.type='button';b.addEventListener('click',fn);return b;}
function detail(title:string){const d=el('details');d.append(el('summary',title));return d;}
function line(parent:HTMLElement,label:string,value:string,cls?:string){const p=el('p',undefined,cls);p.append(el('strong',label+': '),document.createTextNode(value||'—'));parent.append(p);}
function bytesBlob(b:Uint8Array){return new Uint8Array(b).buffer;}
function invoiceDetail(i:Invoice,idx:number){
  const d=detail(c.invoice+' · '+(i.number||idx+1)+' · '+i.date);
  line(d,c.supplier,i.supplier+' '+i.supplierVAT);line(d,c.customer,i.customer+' '+i.customerVAT);line(d,c.number,i.number);line(d,c.total,i.total?i.total+' '+i.currency:c.missing);
  const wrap=el('div',undefined,'invoice-table'),table=el('table'),head=el('tr');[c.item,c.qty,c.amount,c.vat].forEach(s=>head.append(el('th',s)));table.append(head);
  for(const l of i.lines.slice(0,200)){const row=el('tr');[l.description,l.quantity,l.total,l.vat].forEach(s=>row.append(el('td',s)));table.append(row);}wrap.append(table);d.append(wrap);
  if(i.lines.length>200)d.append(el('p',c.truncated,'muted'));
  const createdAt=sequence;
  d.append(action(c.invoicePDF,()=>void exp(async()=>{const m=await import('../tools/p7m/exports');const data=await runExport('single-invoice',[],i);if(createdAt===sequence)m.download(bytesBlob(data),'invoice-'+(idx+1)+'.pdf','application/pdf');})));
  return d;
}
function render(r:Extracted,card:HTMLElement){
  card.append(el('p',r.kind.toUpperCase()+' · '+r.bytes.length.toLocaleString()+' bytes · '+c.layer+' '+r.layers));
  if((mode==='pdf'||mode==='batch')&&r.kind!=='pdf')card.append(el('p',c.notPDF,'muted'));
  if(r.xmlWarning)card.append(el('p',c.xmlWarning,'warn'));
  const row=el('div',undefined,'row-actions');
  row.append(action(c.original,()=>void(async()=>{const current=sequence;const m=await import('../tools/p7m/exports');const {originalName}=await import('../tools/p7m/engine');if(current===sequence)m.download(bytesBlob(r.bytes),originalName(r.name,r.kind),m.mime(r.kind));})()));
  if(r.kind==='pdf'){
    const u=URL.createObjectURL(new Blob([bytesBlob(r.bytes)],{type:'application/pdf'}));urls.push(u);
    const a=el('a',c.preview,'btn btn-secondary btn-sm');a.href=u;a.target='_blank';a.rel='noopener noreferrer';row.append(a);
  }
  card.append(row);
  const d=detail(c.details);
  line(d,work.dataset.lang==='it'?'SHA-256 file iniziale':'Original input SHA-256',r.containerSha256);
  line(d,work.dataset.lang==='it'?'SHA-256 contenuto estratto':'Extracted payload SHA-256',r.sha256);
  if(!r.signers.length)d.append(el('p',c.noSign));
  for(const s of r.signers){line(d,c.layer+' '+s.layer+' · '+c.signer+' '+s.index,c[s.status],s.status==='valid'?'ok':s.status==='invalid'?'bad':'warn');line(d,c.signer,s.name);line(d,c.issuer,s.issuer);line(d,c.validity,s.from+' — '+s.until);line(d,c.serial,s.serial);}
  if(mode==='verify')d.open=true;card.append(d);
  if(r.kind==='xml'){
    const x=detail(c.xml);const preview=el('pre',new TextDecoder(r.bytes[0]===255&&r.bytes[1]===254?'utf-16le':r.bytes[0]===254&&r.bytes[1]===255?'utf-16be':'utf-8').decode(r.bytes.subarray(0,32768)));x.append(preview);
    if(r.bytes.length>32768)x.append(el('p',c.truncated,'muted'));card.append(x);
  }
  r.invoices.forEach((i,idx)=>{const inv=invoiceDetail(i,idx);if(mode==='invoice')inv.open=true;card.append(inv);});
}
function parse(file:File,id:number):Promise<Extracted>{
  return new Promise((resolve,reject)=>{
    if(!worker)worker=new Worker(new URL('../tools/p7m/worker.ts',import.meta.url),{type:'module'});
    const w=worker;
    const timer=setTimeout(()=>{w.terminate();if(worker===w)worker=null;reject(Error('timeout'));},45000);
    w.onmessage=(e)=>{if(e.data.id!==id)return;clearTimeout(timer);e.data.error?reject(Error(e.data.error)):resolve(e.data.result);};
    w.onerror=()=>{clearTimeout(timer);w.terminate();if(worker===w)worker=null;reject(Error('invalid_cms'));};
    w.postMessage({id,file});
  });
}
async function load(files:File[]){
  reset();const seq=sequence;
  if(!files.length){status.textContent=c.ready;return;}
  if(files.length>100||files.some(f=>f.size>max)||files.reduce((a,f)=>a+f.size,0)>150*1024*1024){status.textContent=c.limit;return;}
  pending=true;refresh();let failed=0;
  for(let i=0;i<files.length;i++){
    if(seq!==sequence)return;
    status.textContent=c.processing+' '+(i+1)+' / '+files.length;
    const card=el('article',undefined,'result');card.append(el('h3',files[i].name));results.append(card);
    try{const r=await parse(files[i],i);if(seq!==sequence)return;records.push(r);render(r,card);}
    catch(e){if(seq!==sequence)return;failed++;card.append(el('p',msg(e),'bad'));}
  }
  if(seq!==sequence)return;pending=false;status.textContent=c.complete+': '+records.length+' / '+files.length+' · '+c.failed+': '+failed;refresh();
}
input.addEventListener('change',()=>void load(Array.from(input.files||[])));
drop.addEventListener('dragover',e=>{e.preventDefault();drop.classList.add('dragover');});
drop.addEventListener('dragleave',()=>drop.classList.remove('dragover'));
drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('dragover');void load(Array.from(e.dataTransfer?.files||[]));});
btn('p7-clear').addEventListener('click',reset);
type ExportKind='zip'|'pdf'|'xml'|'invoice'|'excel'|'report'|'single-invoice';
function runExport(kind:ExportKind,current:Extracted[],invoice?:Invoice):Promise<Uint8Array>{
  return new Promise((resolve,reject)=>{
    const w=new Worker(new URL('../tools/p7m/exportWorker.ts',import.meta.url),{type:'module'});exportWorker=w;
    // Originals require bytes. For generated documents, transfer only selected parsed metadata.
    const payload=current.map(r=>({...r,bytes:kind==='zip'||kind==='pdf'||kind==='xml'?new Uint8Array(r.bytes):new Uint8Array()}));
    const timer=setTimeout(()=>{finish();reject(Error('timeout'));},120000);
    function finish(){clearTimeout(timer);w.terminate();if(exportWorker===w)exportWorker=null;}
    w.onmessage=e=>{finish();e.data.error?reject(Error(e.data.error)):resolve(e.data.data);};
    w.onerror=()=>{finish();reject(Error('unknown'));};
    w.postMessage({kind,results:payload,invoice,lang:work.dataset.lang},payload.map(r=>r.bytes.buffer));
  });
}
const exportBatch=(kind:Exclude<ExportKind,'single-invoice'>)=>void exp(async()=>{
  const seq=sequence,current=[...records],data=await runExport(kind,current),m=await import('../tools/p7m/exports');
  const name=kind==='excel'?'fatture-riepilogo.xlsx':kind==='invoice'?'fatture-copie-lettura.zip':kind==='pdf'?'p7m-original-pdfs.zip':kind==='xml'?'p7m-original-xml.zip':kind==='report'?'p7m-integrity-report.pdf':'p7m-originals.zip';
  if(seq===sequence)m.download(bytesBlob(data),name,kind==='excel'?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':kind==='report'?'application/pdf':'application/zip');
});
zipBtn.onclick=()=>exportBatch('zip');pdfBtn.onclick=()=>exportBatch('pdf');xmlBtn.onclick=()=>exportBatch('xml');invBtn.onclick=()=>exportBatch('invoice');excelBtn.onclick=()=>exportBatch('excel');reportBtn.onclick=()=>exportBatch('report');
window.addEventListener('pagehide',reset);
