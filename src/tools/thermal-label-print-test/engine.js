export const formats={inch:{w:101.6,h:152.4,label:'4 × 6 inches',badge:'101.6 × 152.4 mm',short:'4 × 6 IN',name:'4x6-inch'},metric:{w:100,h:150,label:'100 × 150 mm',badge:'100 × 150 mm',short:'100 × 150 MM',name:'100x150-mm'}};
const svgNS='http://www.w3.org/2000/svg';
export function gauge(f){
 const W=f.w,H=f.h,cx=W/2,cy=H/2,x1=cx-40,x2=cx+40,y1=cy-60,y2=cy+60;
 const n=x=>Number(x.toFixed(4));
 const hTick=Array.from({length:9},(_,i)=>{const x=n(x1+i*10),t=i%2===0?2.2:1.2;return '<path d="M '+x+' '+n(cy-t)+' V '+n(cy+t)+'"/>';}).join('');
 const vTick=Array.from({length:13},(_,i)=>{const y=n(y1+i*10),t=i%2===0?2.2:1.2;return '<path d="M '+n(cx-t)+' '+y+' H '+n(cx+t)+'"/>';}).join('');
 const mark=(x,y,sx,sy)=>'<path d="M '+n(x+sx*4)+' '+n(y)+' H '+n(x)+' V '+n(y+sy*4)+'"/>';
 const corners=[mark(4,4,1,1),mark(W-4,4,-1,1),mark(4,H-4,1,-1),mark(W-4,H-4,-1,-1)].join('');
 return '<svg xmlns="'+svgNS+'" width="'+W+'mm" height="'+H+'mm" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Thermal label gauge with exact horizontal 80 millimetre and vertical 120 millimetre test axes" shape-rendering="geometricPrecision"><rect width="'+W+'" height="'+H+'" fill="white"/><g fill="none" stroke="#101010" stroke-width=".45" stroke-linecap="butt">'+corners+'<rect x="'+n(x1)+'" y="'+n(y1)+'" width="80" height="120" stroke-width=".24" stroke-dasharray="1 1"/><path id="horizontalGauge" d="M '+n(x1)+' '+n(cy)+' H '+n(x2)+'"/><path id="verticalGauge" d="M '+n(cx)+' '+n(y1)+' V '+n(y2)+'"/>'+hTick+vTick+'<path d="M '+n(x1)+' '+n(cy-4)+' V '+n(cy+4)+' M '+n(x2)+' '+n(cy-4)+' V '+n(cy+4)+' M '+n(cx-4)+' '+n(y1)+' H '+n(cx+4)+' M '+n(cx-4)+' '+n(y2)+' H '+n(cx+4)+'"/></g><g font-family="Arial,Helvetica,sans-serif" fill="#111"><text x="'+cx+'" y="7.3" text-anchor="middle" font-size="2.7" font-weight="700">MAIN STREET TOOLBOX • TEST LABEL</text><text x="'+cx+'" y="10.6" text-anchor="middle" font-size="2.1">'+f.short+' · NO POSTAGE</text><rect x="'+n(cx+4)+'" y="'+n(cy-8)+'" width="22" height="5" fill="white"/><text x="'+n(cx+5)+'" y="'+n(cy-4.3)+'" font-size="3.3" font-weight="700">80 mm →</text><rect x="'+n(cx-28)+'" y="'+n(cy-25)+'" width="23" height="6" fill="white"/><text x="'+n(cx-27)+'" y="'+n(cy-21)+'" font-size="3.3" font-weight="700">120 mm ↑</text><text x="'+cx+'" y="'+n(H-9.9)+'" text-anchor="middle" font-size="2.2" font-weight="700">MEASURE BETWEEN END TICKS</text><text x="'+cx+'" y="'+n(H-6.7)+'" text-anchor="middle" font-size="2">Actual size · no Fit · portrait</text><text x="'+cx+'" y="'+n(H-3.7)+'" text-anchor="middle" font-size="1.8">Dummy calibration artwork — not a shipping label</text></g></svg>';
}
export function exactPDF(f){
 const W=f.w,H=f.h,cx=W/2,cy=H/2,l=cx-40,r=cx+40,t=cy-60,b=cy+60,k=72/25.4;
 const n=x=>Number(x.toFixed(8)).toString();
 // Geometry is emitted in millimetres under a PDF transformation; the page
 // MediaBox is set directly in points, independent of browser paper rounding.
 let a=['q',n(k)+' 0 0 -'+n(k)+' 0 '+n(H*k)+' cm','0 G 0 g','.45 w','0 J'];
 const line=(x,y,u,v)=>a.push(n(x)+' '+n(y)+' m '+n(u)+' '+n(v)+' l S');
 const corner=(x,y,sx,sy)=>a.push(n(x+sx*4)+' '+n(y)+' m '+n(x)+' '+n(y)+' l '+n(x)+' '+n(y+sy*4)+' l S');
 corner(4,4,1,1);corner(W-4,4,-1,1);corner(4,H-4,1,-1);corner(W-4,H-4,-1,-1);
 a.push('.24 w [1 1] 0 d',n(l)+' '+n(t)+' 80 120 re S','[] 0 d .45 w');
 line(l,cy,r,cy);line(cx,t,cx,b);
 for(let i=0;i<=8;i++){let x=l+i*10,z=i%2?1.2:2.2;line(x,cy-z,x,cy+z);}
 for(let i=0;i<=12;i++){let y=t+i*10,z=i%2?1.2:2.2;line(cx-z,y,cx+z,y);}
 line(l,cy-4,l,cy+4);line(r,cy-4,r,cy+4);line(cx-4,t,cx+4,t);line(cx-4,b,cx+4,b);
 a.push('Q','0 g');
 const escape=s=>s.replace(/[\\()]/g,'\\$&');
 const label=(x,y,size,txt,bold=false,center=false)=>{
  // Approximate center for ASCII headings; lengths do not affect geometry.
  const px=x*k-(center?txt.length*size*k*.25:0);
  a.push('BT /'+(bold?'F2':'F1')+' '+n(size*k)+' Tf '+n(px)+' '+n((H-y)*k)+' Td ('+escape(txt)+') Tj ET');
 };
 label(cx,7.3,2.6,'MAIN STREET TOOLBOX - TEST LABEL',true,true);
 label(cx,10.6,2,' '+(f.name==='4x6-inch'?'4 x 6 IN':'100 x 150 MM')+' - NO POSTAGE',false,true);
 label(cx+5,cy-4.3,3.1,'80 mm',true);
 label(cx-27,cy-21,3.1,'120 mm',true);
 label(cx,H-9.9,2.2,'MEASURE BETWEEN END TICKS',true,true);
 label(cx,H-6.7,2,'Actual size - no Fit - portrait',false,true);
 label(cx,H-3.7,1.8,'Dummy calibration artwork - not a shipping label',false,true);
 const stream=a.join('\n')+'\n';
 const objs=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
 '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+n(W*k)+' '+n(H*k)+'] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
 '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
 '<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream'];
 let doc='%PDF-1.4\n',offsets=[0];for(let i=0;i<objs.length;i++){offsets.push(doc.length);doc+=(i+1)+' 0 obj\n'+objs[i]+'\nendobj\n';}
 let xref=doc.length;doc+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n';
 for(let i=1;i<offsets.length;i++)doc+=String(offsets[i]).padStart(10,'0')+' 00000 n \n';
 doc+='trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 return doc;
}

const result=(kind,title,body)=>({kind,title,body});
export function diagnose(w,h){
 if([w,h].some(v=>v!==null&&(!Number.isFinite(v)||v<1||v>200))) return result('error','Check your measurements','Use a number between 1 and 200 mm for each measured axis.');
 if(w===null&&h===null) return result('','Ready to check','Enter one or both physical measurements after you print.');
 const a=w===null?null:w/80,b=h===null?null:h/120;
 const pct=x=>(x*100).toFixed(1)+'%';const one=a===null||b===null;const avg=one?(a??b):(a+b)/2;
 const desc=(a!==null?'Horizontal '+pct(a):'')+(a!==null&&b!==null?' · ':'')+(b!==null?'Vertical '+pct(b):'')+'. ';
 if(!one&&Math.abs(w-120)<=2&&Math.abs(h-80)<=2){return result('warn','Axes may be swapped',desc+'Measure the horizontal 80 mm line and vertical 120 mm line again. Confirm portrait orientation.');}
 const good=(w===null||Math.abs(w-80)<=.5)&&(h===null||Math.abs(h-120)<=.5);
 if(good){return result('good',one?'Measured axis looks correctly scaled':'Both axes look correctly scaled',desc+(one?'Measure the other axis to check both directions.':'Both measurements are within 0.5 mm of target. Check corner marks and follow carrier requirements before printing real labels.'));}
 if(!one&&Math.abs(a-b)>.01){return result('warn','Uneven scaling detected',desc+'The axes differ by more than 1 percentage point. Re-check the ruler, paper size, orientation and the printer driver; avoid compensating with one custom scale.');}
 return result('warn',avg<1?'Print is coming out smaller':'Print is coming out larger',desc+'Use the exact paper size and 100% / Actual size for the test. Disable Fit or custom scale. Print one more gauge and re-measure.'+(one?' A second measurement helps confirm uniform scaling.':''));
}
