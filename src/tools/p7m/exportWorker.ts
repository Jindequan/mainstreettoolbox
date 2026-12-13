import {zipOriginals,zipInvoices,excelSummary,invoicePDF,integrityReport} from './exports';
import type {Extracted,Invoice} from './engine';
self.onmessage=async(e:MessageEvent<{kind:string;results:Extracted[];invoice?:Invoice;lang:'en'|'it'}>)=>{
  try{
    const {kind,results,invoice,lang}=e.data;
    const data=kind==='excel'?await excelSummary(results):kind==='invoice'?await zipInvoices(results):kind==='single-invoice'?await invoicePDF(invoice!):kind==='report'?await integrityReport(results,lang):await zipOriginals(results,kind==='pdf'?true:kind==='xml'?'xml':false);
    const bytes=new Uint8Array(data);self.postMessage({data:bytes},{transfer:[bytes.buffer]});
  }catch(e){self.postMessage({error:e instanceof Error?e.message:'unknown'});}
};
