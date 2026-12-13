import { extract } from './engine';
self.onmessage=async(e:MessageEvent<{id:number;file:File}>)=>{
  const {id,file}=e.data;
  try{
    const result=await extract(new Uint8Array(await file.arrayBuffer()),file.name);
    // Own the returned buffer before transfer (ASN.1 views can reference their original container).
    result.bytes=new Uint8Array(result.bytes);
    self.postMessage({id,result},{transfer:[result.bytes.buffer]});
  }catch(e){self.postMessage({id,error:e instanceof Error?e.message:'invalid_cms'});}
};
