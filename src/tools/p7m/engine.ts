import * as asn1 from 'asn1js';
import { ContentInfo, SignedData, Certificate, IssuerAndSerialNumber } from 'pkijs';
import { XMLParser, XMLValidator } from 'fast-xml-parser';

export const MAX_FILE = 40 * 1024 * 1024;
export const MAX_TOTAL = 150 * 1024 * 1024;
export const MAX_FILES = 100;
export const MAX_LAYERS = 5;
const SIGNED = '1.2.840.113549.1.7.2';
const hex = (a: Uint8Array) => Array.from(a, x => x.toString(16).padStart(2,'0')).join('');
const error = (code: string): never => { throw new Error(code); };

export type Status = 'valid' | 'invalid' | 'unknown';
export interface Signer {
  layer: number; index: number; status: Status; name: string; issuer: string;
  from: string; until: string; serial: string;
}
export interface Invoice {
  supplier: string; supplierVAT: string; customer: string; customerVAT: string;
  date: string; number: string; type: string; currency: string; total: string;
  lines: {number:string; description:string; quantity:string; unitPrice:string; total:string; vat:string}[];
  taxes: {rate:string; taxable:string; tax:string; nature:string}[];
  payments: {method:string; due:string; amount:string}[];
  attachmentCount: number;
}
export interface Extracted {
  name: string; bytes: Uint8Array; kind: 'pdf'|'xml'|'zip'|'bin'; layers: number;
  signers: Signer[]; sha256: string; containerSha256: string; invoices: Invoice[]; xmlWarning: boolean;
}
const view = (b: Uint8Array) => new Uint8Array(b);
function normalize(input: Uint8Array): Uint8Array {
  if (input[0] === 0x30) return input;
  const text = new TextDecoder().decode(input).replace(/^\uFEFF/,'').trim();
  const body = text.replace(/^-----BEGIN (?:PKCS7|CMS)-----\s*/i,'').replace(/\s*-----END (?:PKCS7|CMS)-----$/i,'').replace(/\s+/g,'');
  if (!body || !/^[A-Za-z0-9+/]+={0,2}$/.test(body) || body.length % 4 === 1) return error('invalid_cms');
  try { return Uint8Array.from(atob(body), c=>c.charCodeAt(0)); } catch { return error('invalid_cms'); }
}
function decodeCMS(b: Uint8Array): ContentInfo | null {
  if (b[0] !== 0x30) return null;
  try {
    const as = asn1.fromBER(b);
    if (as.offset !== b.length) return null;
    return new ContentInfo({schema:as.result});
  } catch { return null; }
}
function flatten(o: asn1.OctetString): Uint8Array {
  const parts: Uint8Array[] = [];
  let n=0;
  function walk(block: asn1.OctetString, depth:number) {
    if (depth>32 || block.idBlock.tagClass!==1 || block.idBlock.tagNumber!==4) error('invalid_cms');
    if (block.valueBlock.isConstructed) {
      for (const child of block.valueBlock.value) walk(child as asn1.OctetString,depth+1);
    } else { const p=block.valueBlock.valueHexView; n+=p.length; if(n>MAX_FILE) error('file_limit'); parts.push(p); }
  }
  walk(o,0); const out=new Uint8Array(n); let i=0;
  for(const p of parts){out.set(p,i);i+=p.length;} return out;
}
function identify(b:Uint8Array):Extracted['kind'] {
  if (b[0]===37 && b[1]===80 && b[2]===68 && b[3]===70 && b[4]===45) return 'pdf';
  if (b[0]===80 && b[1]===75 && ((b[2]===3&&b[3]===4)||(b[2]===5&&b[3]===6))) return 'zip';
  const h=decodeXML(b.subarray(0,2048)).trimStart();
  if (/^<\?xml\b|^<[\w:.-]+[\s/>]/u.test(h)) return 'xml';
  return 'bin';
}
export function decodeXML(b:Uint8Array):string {
  if ((b[0]===0xff&&b[1]===0xfe)||(b[0]===0x3c&&b[1]===0)) return new TextDecoder('utf-16le').decode(b);
  if ((b[0]===0xfe&&b[1]===0xff)||(b[0]===0&&b[1]===0x3c)) return new TextDecoder('utf-16be').decode(b);
  const head=new TextDecoder('ascii').decode(b.subarray(0,256));
  const enc=head.match(/encoding\s*=\s*["']([^"']+)["']/i)?.[1];
  try { return new TextDecoder(enc||'utf-8',{fatal:false}).decode(b); } catch { return new TextDecoder().decode(b); }
}
const val=(v:unknown)=>v==null?'':typeof v==='object'?'':String(v).replace(/&(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/gi,entity=>{
  const named:Record<string,string>={'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'"};
  if(named[entity])return named[entity];
  if(!entity.startsWith('&#'))return entity;
  const n=entity[2].toLowerCase()==='x'?parseInt(entity.slice(3,-1),16):Number(entity.slice(2,-1));
  return Number.isInteger(n)&&n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):entity;
});
const arr=<T>(v:T|T[]|undefined|null):T[]=>v==null?[]:Array.isArray(v)?v:[v];
function party(v:any) {
  const a=v?.DatiAnagrafici||{}, n=a.Anagrafica||{};
  return {name:val(n.Denominazione)||[val(n.Nome),val(n.Cognome)].filter(Boolean).join(' '),vat:[val(a.IdFiscaleIVA?.IdPaese),val(a.IdFiscaleIVA?.IdCodice)].join('')||val(a.CodiceFiscale)};
}
export function parseInvoice(b:Uint8Array):Invoice[] {
  if(b.length>8*1024*1024) error('xml_limit');
  const xml=decodeXML(b);
  if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(xml)) error('unsafe_xml');
  if(XMLValidator.validate(xml)!==true) error('invalid_xml');
  const data=new XMLParser({removeNSPrefix:true,parseTagValue:false,parseAttributeValue:false,ignoreAttributes:true,processEntities:false,trimValues:true}).parse(xml);
  const root=data.FatturaElettronica;
  if(!root) return [];
  const header=root.FatturaElettronicaHeader, s=party(header?.CedentePrestatore), c=party(header?.CessionarioCommittente);
  return arr<any>(root.FatturaElettronicaBody).map(body=>{
    const g=body?.DatiGenerali?.DatiGeneraliDocumento||{}, goods=body?.DatiBeniServizi||{};
    return {supplier:s.name,supplierVAT:s.vat,customer:c.name,customerVAT:c.vat,date:val(g.Data),number:val(g.Numero),type:val(g.TipoDocumento),currency:val(g.Divisa),total:val(g.ImportoTotaleDocumento),
      lines:arr<any>(goods.DettaglioLinee).map(x=>({number:val(x.NumeroLinea),description:val(x.Descrizione),quantity:val(x.Quantita),unitPrice:val(x.PrezzoUnitario),total:val(x.PrezzoTotale),vat:val(x.AliquotaIVA)})),
      taxes:arr<any>(goods.DatiRiepilogo).map(x=>({rate:val(x.AliquotaIVA),taxable:val(x.ImponibileImporto),tax:val(x.Imposta),nature:val(x.Natura)})),
      payments:arr<any>(body?.DatiPagamento).flatMap(x=>arr<any>(x.DettaglioPagamento).map(y=>({method:val(y.ModalitaPagamento),due:val(y.DataScadenzaPagamento),amount:val(y.ImportoPagamento)}))),
      attachmentCount:arr(body?.Allegati).length};
  });
}
function signerCert(sd:SignedData,index:number):Certificate|undefined {
  const sid=sd.signerInfos[index].sid;
  if(sid instanceof IssuerAndSerialNumber) return sd.certificates?.find((c):c is Certificate=>c instanceof Certificate && c.issuer.isEqual(sid.issuer) && c.serialNumber.isEqual(sid.serialNumber));
  // SKI matching is handled by PKI.js verify; never label every embedded certificate as signer.
  return undefined;
}
function certFields(c?:Certificate) {
  const attr=(rdn:Certificate['subject'],oid:string)=>val((rdn.typesAndValues.find(x=>x.type===oid)?.value as any)?.valueBlock?.value);
  return c?{name:attr(c.subject,'2.5.4.3')||attr(c.subject,'2.5.4.10'),issuer:attr(c.issuer,'2.5.4.3')||attr(c.issuer,'2.5.4.10'),from:c.notBefore.value.toISOString(),until:c.notAfter.value.toISOString(),serial:hex(c.serialNumber.valueBlock.valueHexView)}:{name:'',issuer:'',from:'',until:'',serial:''};
}
export async function extract(raw:Uint8Array,name:string):Promise<Extracted> {
  if(!raw.length) error('empty');
  if(raw.length>MAX_FILE) error('file_limit');
  let bytes=raw, layers=0; const signers:Signer[]=[];
  const rawKind=identify(raw);
  if(rawKind!=='xml' || /\.p7m$/i.test(name)){
    bytes=normalize(raw);
    while(true){
      const ci=decodeCMS(bytes);
      if(!ci || ci.contentType!==SIGNED){
        if(!layers) error('invalid_cms');
        if(ci) error('unsupported_cms');
        break;
      }
      if(layers>=MAX_LAYERS) error('depth_limit');
      const sd=new SignedData({schema:ci.content});
      const content=sd.encapContentInfo.eContent;
      if(!content) error('detached');
      if(!sd.signerInfos.length || sd.signerInfos.length>32) error('invalid_cms');
      layers++;
      for(let i=0;i<sd.signerInfos.length;i++){
        let cert=signerCert(sd,i), status:Status='unknown';
        try {
          const result=await sd.verify({signer:i,checkChain:false,extendedMode:true});
          if(typeof result==='boolean') status=result?'valid':'invalid';
          else {status=result.signatureVerified===true?'valid':result.signatureVerified===false?'invalid':'unknown'; cert=result.signerCertificate||cert;}
        } catch(e:any) {
          cert=e?.signerCertificate||cert;
          if(e?.signatureVerified===false || (e?.code===15 && e?.message==="Error during verification: Message digest doesn't match")) status='invalid';
        }
        signers.push({layer:layers,index:i+1,status,...certFields(cert)});
      }
      bytes=flatten(content!);
      if (!bytes.length) error('empty_payload');
      // A nested PEM/base64 CMS is also supported, but arbitrary original content is not decoded.
      if(bytes[0]!==0x30 && identify(bytes)==='bin'){
        try {const candidate=normalize(bytes);if(decodeCMS(candidate)?.contentType===SIGNED) bytes=candidate;} catch {}
      }
      if(!decodeCMS(bytes)) break;
    }
  }
  const kind=identify(bytes); let invoices:Invoice[]=[], xmlWarning=false;
  if(kind==='xml') {try { invoices=parseInvoice(bytes); } catch { xmlWarning=true; }}
  const digest=await crypto.subtle.digest('SHA-256',view(bytes));
  const containerDigest=layers?await crypto.subtle.digest('SHA-256',view(raw)):digest;
  return {name,bytes,kind,layers,signers,sha256:hex(new Uint8Array(digest)),containerSha256:hex(new Uint8Array(containerDigest)),invoices,xmlWarning};
}
export function originalName(name:string,kind:Extracted['kind']):string {
  let n=name.replace(/(?:\.p7m|\.p7s)+$/ig,'').replace(/[\\/\x00-\x1f<>:"|?*]/g,'_').replace(/^\.+/,'').slice(0,180)||'document';
  if(kind==='pdf'||kind==='xml') {if(!n.toLowerCase().endsWith('.'+kind))n+='.'+kind;}
  else if(kind==='zip'&&!/\.(zip|docx|xlsx|pptx|odt|ods)$/i.test(n))n+='.zip';
  else if(kind==='bin'&&!/\.bin$/i.test(n))n+='.bin';
  return n;
}
