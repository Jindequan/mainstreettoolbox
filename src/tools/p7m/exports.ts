import type { Extracted, Invoice } from './engine';
import { originalName } from './engine';
export const mime=(kind:Extracted['kind'])=>({pdf:'application/pdf',xml:'application/xml',zip:'application/zip',bin:'application/octet-stream'}[kind]);
export function download(data:BlobPart,name:string,type:string){
  const url=URL.createObjectURL(new Blob([data],{type}));
  const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
export function uniqueName(name:string,used:Set<string>){
  let n=name,i=2; const j=name.lastIndexOf('.'), stem=j>0?name.slice(0,j):name, ext=j>0?name.slice(j):'';
  while(used.has(n.toLowerCase()))n=stem+'-'+i+++ext;
  used.add(n.toLowerCase());return n;
}
export async function zipOriginals(results:Extracted[],filter: boolean|'xml'=false){
  const {default:JSZip}=await import('jszip'); const zip=new JSZip(), used=new Set<string>();
  for(const r of results)if(!filter||r.kind===(filter==='xml'?'xml':'pdf'))zip.file(uniqueName(originalName(r.name,r.kind),used),r.bytes);
  if(!used.size)throw Error(filter==='xml'?'no_xml':'no_pdf');
  return zip.generateAsync({type:'uint8array',compression:'STORE'});
}
const invoiceRows=(results:Extracted[])=>results.flatMap(r=>r.invoices.map((i,index)=>({r,i,index})));
export async function excelSummary(results:Extracted[]){
  const {default:ExcelJS}=await import('exceljs');const w=new ExcelJS.Workbook();
  const inv=w.addWorksheet('Fatture'), lines=w.addWorksheet('Righe'), tax=w.addWorksheet('IVA'), payments=w.addWorksheet('Pagamenti');
  inv.addRow(['File','Body','Fornitore','P.IVA fornitore','Cliente','P.IVA cliente','Data','Numero','Tipo','Valuta','Totale dichiarato','Allegati']);
  lines.addRow(['File','Body','Numero','Riga','Descrizione','Quantità','Prezzo unitario','Totale riga','IVA %']);
  tax.addRow(['File','Body','Numero','Aliquota','Imponibile','Imposta','Natura']);
  payments.addRow(['File','Body','Numero','Modalità','Scadenza','Importo']);
  for(const {r,i,index} of invoiceRows(results)){
    const id=[r.name,index+1,i.number]; inv.addRow([r.name,index+1,i.supplier,i.supplierVAT,i.customer,i.customerVAT,i.date,i.number,i.type,i.currency,i.total,i.attachmentCount]);
    for(const x of i.lines)lines.addRow([...id,x.number,x.description,x.quantity,x.unitPrice,x.total,x.vat]);
    for(const x of i.taxes)tax.addRow([...id,x.rate,x.taxable,x.tax,x.nature]);
    for(const x of i.payments)payments.addRow([...id,x.method,x.due,x.amount]);
  }
  for(const sheet of w.worksheets){sheet.getRow(1).font={bold:true};sheet.views=[{state:'frozen',ySplit:1}];sheet.columns.forEach(c=>c.width=24);}
  return new Uint8Array(await w.xlsx.writeBuffer());
}
export async function invoicePDF(i:Invoice){
  const {PDFDocument,StandardFonts,rgb}=await import('pdf-lib');const pdf=await PDFDocument.create();
  const font=await pdf.embedFont(StandardFonts.Helvetica);const bold=await pdf.embedFont(StandardFonts.HelveticaBold);
  let page=pdf.addPage([595.28,841.89]), y=795, replaced=false;
  const safe=(s:string)=>Array.from(s).map(c=>{try{font.encodeText(c);return c;}catch{replaced=true;return '?';}}).join('');
  const write=(value:string,size=10,heading=false)=>{
    const f=heading?bold:font, limit=505;let line='';
    const clean=safe(value).replace(/[\r\n\t]+/g,' ');
    for(const ch of clean){
      if(f.widthOfTextAtSize(line+ch,size)>limit&&line){put(line);line='';}
      line+=ch;
    }
    put(line);
    function put(s:string){if(y<55){page=pdf.addPage([595.28,841.89]);y=795;}page.drawText(s,{x:45,y,size,font:f,color:rgb(.12,.17,.22)});y-=size+6;}
  };
  write('Fattura elettronica - copia di lettura',17,true);
  write('Non sostituisce il documento XML originale firmato.',10);
  write(i.type+'  '+i.number+'  |  '+i.date+'  |  '+i.currency,13,true);
  write('Fornitore: '+i.supplier+'  '+i.supplierVAT);
  write('Cliente: '+i.customer+'  '+i.customerVAT);y-=12;
  write('Dettaglio righe',13,true);
  for(const l of i.lines){write(l.number+'  '+l.description);write('    Q.tà: '+l.quantity+' | Prezzo: '+l.unitPrice+' | Totale: '+l.total+' | IVA: '+l.vat+'%');}
  y-=10;write('Riepilogo IVA',13,true);
  for(const t of i.taxes)write('IVA '+t.rate+'%  Imponibile '+t.taxable+'  Imposta '+t.tax+'  '+t.nature);
  write('Totale dichiarato: '+(i.total||'non indicato')+' '+i.currency,13,true);
  for(const p of i.payments)write('Pagamento: '+p.method+'  Scadenza: '+p.due+'  Importo: '+p.amount);
  if(i.attachmentCount)write('Allegati: '+i.attachmentCount+' (conservati nell’XML originale)');
  if(replaced)write('Nota: alcuni caratteri non supportati dal font sono sostituiti con ?. Consultare XML originale.');
  return pdf.save();
}
export async function zipInvoices(results:Extracted[]){
  const {default:JSZip}=await import('jszip'); const zip=new JSZip(), used=new Set<string>();
  for(const {r,i,index} of invoiceRows(results)){
    const stem=[i.date,i.supplierVAT,i.number].map(x=>x.replace(/[^\p{L}\p{N}._-]+/gu,'_')).filter(Boolean).join('_')||originalName(r.name,'xml').replace(/\.xml$/,'');
    zip.file(uniqueName(stem+'-'+(index+1)+'.pdf',used),await invoicePDF(i));
  }
  if(!used.size)throw Error('no_invoice');return zip.generateAsync({type:'uint8array',compression:'STORE'});
}

export async function integrityReport(results:Extracted[],lang:'en'|'it'){
  const {PDFDocument,StandardFonts,rgb}=await import('pdf-lib');
  const doc=await PDFDocument.create(),font=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold);
  const it=lang==='it',t=(a:string,b:string)=>it?b:a;
  let page=doc.addPage([595.28,841.89]),y=795;
  const write=(value:string,size=10,heading=false)=>{
    const f=heading?bold:font;let line='';
    const clean=Array.from(value.replace(/[\r\n\t]+/g,' ')).map(c=>{try{f.encodeText(c);return c;}catch{return '?';}}).join('');
    const put=(str:string)=>{if(y<55){page=doc.addPage([595.28,841.89]);y=795;}page.drawText(str,{x:45,y,size,font:f,color:rgb(.12,.17,.22)});y-=size+6;};
    for(const ch of clean){if(f.widthOfTextAtSize(line+ch,size)>505&&line){put(line);line='';}line+=ch;}put(line);
  };
  write(t('P7M integrity report','Rapporto integrità P7M'),17,true);
  write(t('Local cryptographic check only. Not a qualified trust, revocation, timestamp or legal validation. Retain the original signed container.','Solo controllo crittografico locale. Non attesta attendibilità, revoca, marca temporale, qualifica o validità legale. Conservare il contenitore originale.'));
  write(new Date().toISOString());
  for(const r of results){
    y-=10;write(r.name,12,true);write(t('Original input SHA-256: ','SHA-256 file iniziale: ')+r.containerSha256);write(t('Extracted payload SHA-256: ','SHA-256 contenuto estratto: ')+r.sha256);
    if(!r.signers.length)write(t('No CMS signature.','Nessuna firma CMS.'));
    for(const s of r.signers){
      write(t('Layer ','Livello ')+s.layer+t(' / Signer ',' / Firmatario ')+s.index+': '+(s.status==='valid'?t('Integrity verified','Integrità verificata'):s.status==='invalid'?t('Integrity check failed','Controllo non riuscito'):t('Not determined','Non determinato')),11,true);
      write(t('Name: ','Nome: ')+(s.name||'-'));write(t('Issuer: ','Emittente: ')+(s.issuer||'-'));write(t('Certificate dates: ','Date certificato: ')+s.from+' - '+s.until);write(t('Serial: ','Seriale: ')+s.serial);
    }
  }
  write(t('Unsupported font characters may appear as ?. Inspect the original document for exact text.','I caratteri non supportati possono apparire come ?. Consultare il documento originale.'));
  return doc.save();
}
