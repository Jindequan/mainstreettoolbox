import {UNITS,EXAMPLE,parseLength,inputLength,exactMM,displayLength,calculatePlantLayout,boundary,positionsCSV,packEstimate,type Bed,type Unit,type Layout} from '../engines/plantSpacing';
const by=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const input=(id:string)=>by<HTMLInputElement>(id);
const form=by<HTMLFormElement>('plant-form');
const svg=document.getElementById('plant-board') as unknown as SVGSVGElement;
const NS='http://www.w3.org/2000/svg';
type Key='width'|'height'|'notchWidth'|'notchHeight'|'spacing'|'edge'|'ox'|'oy'|'ow'|'oh'|'clearance';
const keys:Key[]=['width','height','notchWidth','notchHeight','spacing','edge','ox','oy','ow','oh','clearance'];
const canZero=new Set<Key>(['edge','ox','oy','clearance']);
let unit:Unit='cm',values:Record<Key,number|null>,raw:Record<Key,string>,layout:Layout|null=null,bed:Bed|null=null,selected=0,timer:ReturnType<typeof setTimeout>|undefined;
const fields=new Map<Key,HTMLInputElement>([...form.querySelectorAll<HTMLInputElement>('[data-k]')].map(e=>[e.dataset.k as Key,e]));
const radio=(name:string)=>form.querySelector<HTMLInputElement>('input[name="'+name+'"]:checked')?.value;
function defaults(){
 unit='cm';values={width:EXAMPLE.width,height:EXAMPLE.height,notchWidth:EXAMPLE.notchWidth!,notchHeight:EXAMPLE.notchHeight!,spacing:EXAMPLE.spacing,edge:EXAMPLE.edge,ox:30*UNITS.cm,oy:60*UNITS.cm,ow:30*UNITS.cm,oh:40*UNITS.cm,clearance:10*UNITS.cm};
 raw=Object.fromEntries(keys.map(k=>[k,inputLength(values[k]!,unit)])) as Record<Key,string>;
 by<HTMLSelectElement>('plant-unit').value=unit;form.querySelector<HTMLInputElement>('input[name="shape"][value="rect"]')!.checked=true;form.querySelector<HTMLInputElement>('input[name="pattern"][value="triangle"]')!.checked=true;
 by<HTMLSelectElement>('plant-direction').value='compare';input('plant-obstacle-toggle').checked=false;input('plant-pack-size').value='';input('plant-pack-price').value='';
 syncInputs();syncVisibility();calculate();
}
function syncInputs(){for(const [k,el]of fields){el.value=raw[k];el.setAttribute('aria-invalid',String(values[k]===null))}document.querySelectorAll<HTMLElement>('[data-unit]').forEach(e=>e.textContent='('+unit+')')}
function syncVisibility(){by('plant-notch').hidden=radio('shape')!=='l';by('plant-obstacle').hidden=!input('plant-obstacle-toggle').checked;by('plant-direction-wrap').hidden=radio('pattern')!=='triangle'}
function readBed():Bed{
 const n=(k:Key)=>values[k]??NaN;
 return{width:n('width'),height:n('height'),shape:radio('shape')==='l'?'l':'rect',notchWidth:n('notchWidth'),notchHeight:n('notchHeight'),spacing:n('spacing'),edge:n('edge'),obstacle:input('plant-obstacle-toggle').checked?{x:n('ox'),y:n('oy'),w:n('ow'),h:n('oh')}:undefined,
 obstacleClearance:input('plant-obstacle-toggle').checked?n('clearance'):0,pattern:radio('pattern')==='triangle'?'triangle':'square',direction:by<HTMLSelectElement>('plant-direction').value as Bed['direction']};
}
function quickResult(count:string,valid:boolean=true){const link=by<HTMLAnchorElement>('plant-quick-link');by('plant-quick-count').textContent=count;link.setAttribute('href',valid?'#plant-layout':'#plant-error');link.firstChild!.textContent=valid?'View layout ':'Review input ';}
function setError(msg:string){by('plant-error').textContent=msg;by('plant-error').hidden=!msg}
function setExport(valid:boolean,points=0){by<HTMLButtonElement>('plant-csv').disabled=!valid||points===0;by<HTMLButtonElement>('plant-print').disabled=!valid;by<HTMLButtonElement>('plant-locate-btn').disabled=!valid||points===0;input('plant-point').disabled=!valid||points===0;document.body.classList.toggle('plant-print-blocked',!valid)}
function clearResult(msg:string){layout=null;bed=null;selected=0;setExport(false);by('plant-count').textContent='—';by('plant-meta').textContent='';by('plant-result-message').textContent=msg;by('plant-pack-output').hidden=true;by('plant-dimensions').textContent='';by('plant-coordinate').textContent='Select a plant on the plan.';svg.replaceChildren();svg.style.display='none';by('plant-empty').hidden=false}
function schedule(){clearTimeout(timer);clearResult('Updating layout…');quickResult('Updating…');setError('');timer=setTimeout(calculate,100)}
function calculate(){
 clearTimeout(timer);syncVisibility();setError('');
 try{const b=readBed();const r=calculatePlantLayout(b);bed=b;layout=r;selected=r.points.length?1:0;render();}
 catch(err){clearResult('Enter valid dimensions and spacing to calculate a new plan.');const message=err instanceof Error?err.message:'Could not calculate layout.';setError(message);quickResult(message.includes('5,000')?'Grid too large':'Check inputs',false);}
}
function render(){
 if(!bed||!layout)return;const b=bed,r=layout,count=r.points.length;
 quickResult(count+' plant'+(count===1?'':'s'));by('plant-count').textContent=String(count);by('plant-pattern-label').textContent=b.pattern==='square'?'Square':'Staggered';
 const meta=[displayLength(b.spacing,unit)+' center spacing',displayLength(b.edge,unit)+' edge clearance',b.pattern==='triangle'?('Rows '+(r.direction==='across'?'across width':'along length')):'Square grid'];if(b.obstacle)meta.push(displayLength(b.obstacleClearance,unit)+' obstacle clearance');
 by('plant-meta').replaceChildren(...meta.map(t=>Object.assign(document.createElement('span'),{textContent:t})));
 by('plant-result-message').textContent=count===0?'No centers fit with the entered clearances and grid anchor.':r.alternatives?'Across: '+r.alternatives.across+' · Along: '+r.alternatives.along+'. Showing the larger of these two grids, not a maximum.':'Positions are counted directly from this grid; other arrangements may differ.';
 by('plant-dimensions').textContent=displayLength(b.width,unit)+' wide × '+displayLength(b.height,unit)+' long'+(b.shape==='l'?' · L-shaped':'');
 setExport(true,count);renderPack();draw();showPoint(selected);
}
function renderPack(){
 const box=by('plant-pack-output');if(!layout){box.hidden=true;return;}
 try{const r=packEstimate(layout.points.length,input('plant-pack-size').value,input('plant-pack-price').value);box.hidden=!r;box.style.color='';if(!r)return;
 box.textContent=r.packs+' pack'+(r.packs===1?'':'s')+(r.costCents!==undefined?' · $'+(r.costCents/100n).toLocaleString('en-US')+'.'+String(r.costCents%100n).padStart(2,'0'):'')+' to purchase';}
 catch(err){box.hidden=false;box.style.color='var(--bad)';box.textContent=err instanceof Error?err.message:'Invalid pack inputs.';}
}
const mm=(n:number)=>n/UNITS.mm;
function node<K extends keyof SVGElementTagNameMap>(tag:K,attrs:Record<string,string|number>={},text?:string){const el=document.createElementNS(NS,tag);for(const [k,v]of Object.entries(attrs))el.setAttribute(k,String(v));if(text!==undefined)el.textContent=text;return el}
function draw(){
 if(!bed||!layout)return;const b=bed,r=layout,W=mm(b.width),H=mm(b.height),small=Math.min(W,H),pad=Math.max(small*.085,.1),font=pad*.45,points=boundary(b).map(p=>[mm(p.x),mm(p.y)].join(',')).join(' ');
 svg.style.display='block';by('plant-empty').hidden=true;svg.replaceChildren();svg.setAttribute('viewBox',[-pad,-pad,W+2*pad,H+2*pad].join(' '));
 const defs=node('defs'),clip=node('clipPath',{id:'plant-bed-clip'});clip.append(node('polygon',{points}));defs.append(clip);svg.append(defs,node('polygon',{points,class:'bed-outline'}));
 if(b.obstacle){const o=b.obstacle,c=mm(b.obstacleClearance);if(c>0)svg.append(node('rect',{x:mm(o.x)-c,y:mm(o.y)-c,width:mm(o.w)+2*c,height:mm(o.h)+2*c,rx:c,fill:'#e7ccae','fill-opacity':.75,stroke:'#aa7952','stroke-dasharray':'4 3','vector-effect':'non-scaling-stroke','clip-path':'url(#plant-bed-clip)'}));svg.append(node('rect',{x:mm(o.x),y:mm(o.y),width:mm(o.w),height:mm(o.h),fill:'#9a846c',stroke:'#6d604f','stroke-width':1.2,'vector-effect':'non-scaling-stroke'}))}
 svg.append(node('text',{x:0,y:-font*.8,'font-size':font},'0,0'),node('text',{x:W/2,y:-font*.8,'font-size':font,'text-anchor':'middle'},displayLength(b.width,unit)+' across'),node('text',{x:W+font*.5,y:H/2,'font-size':font,transform:'rotate(90 '+(W+font*.5)+' '+H/2+')','text-anchor':'middle'},displayLength(b.height,unit)+' along'));
 const radius=Math.max(.01,Math.min(mm(b.spacing)*.13,small*.022));
 r.points.forEach((p,i)=>{const marker=node('circle',{cx:mm(p.x),cy:mm(p.y),r:radius,class:'plant-marker','data-plant':i+1,'aria-label':'Plant '+(i+1)});marker.append(node('title',{},'Plant '+(i+1)+': X '+inputLength(p.x,unit)+' '+unit+', Y '+inputLength(p.y,unit)+' '+unit));svg.append(marker);
 if(r.points.length<=60)svg.append(node('text',{x:mm(p.x),y:mm(p.y)-radius*1.4,'font-size':Math.min(font,radius*1.5),'text-anchor':'middle'},String(i+1)));});
}
function showPoint(i:number){
 if(!layout||i<1||i>layout.points.length||!Number.isInteger(i)){selected=0;by('plant-coordinate').textContent=layout&&!layout.points.length?'No plant centers in this plan.':'Enter an existing plant number.';input('plant-point').setAttribute('aria-invalid',String(Boolean(layout?.points.length)));svg.querySelectorAll('.plant-marker.selected').forEach(el=>el.classList.remove('selected'));return;}
 selected=i;const p=layout.points[i-1];input('plant-point').value=String(i);input('plant-point').removeAttribute('aria-invalid');svg.querySelectorAll<SVGCircleElement>('.plant-marker').forEach(el=>el.classList.toggle('selected',el.dataset.plant===String(i)));
 by('plant-coordinate').textContent='Plant '+i+' · X '+inputLength(p.x,unit)+' '+unit+' · Y '+inputLength(p.y,unit)+' '+unit+(unit!=='mm'?' ('+exactMM(p.x)+', '+exactMM(p.y)+' mm)':'');
}
for(const [k,el]of fields)el.addEventListener('input',()=>{raw[k]=el.value;values[k]=parseLength(el.value,unit,canZero.has(k));el.setAttribute('aria-invalid',String(values[k]===null));schedule()});
by<HTMLSelectElement>('plant-unit').addEventListener('change',e=>{unit=(e.target as HTMLSelectElement).value as Unit;for(const k of keys)if(values[k]!==null)raw[k]=inputLength(values[k]!,unit);syncInputs();if(layout&&bed)render();else calculate()});
form.querySelectorAll<HTMLInputElement>('input[name="shape"],input[name="pattern"],#plant-obstacle-toggle').forEach(el=>el.addEventListener('change',()=>{syncVisibility();calculate()}));
by<HTMLSelectElement>('plant-direction').addEventListener('change',calculate);
input('plant-pack-size').addEventListener('input',renderPack);input('plant-pack-price').addEventListener('input',renderPack);
form.addEventListener('submit',e=>{e.preventDefault();calculate()});
by('plant-example').addEventListener('click',defaults);
svg.addEventListener('click',e=>{const marker=(e.target as Element).closest('[data-plant]');if(marker)showPoint(Number(marker.getAttribute('data-plant')))});
by('plant-locate-btn').addEventListener('click',()=>showPoint(Number(input('plant-point').value)));
input('plant-point').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();showPoint(Number(input('plant-point').value))}});
by('plant-csv').addEventListener('click',()=>{if(!layout||!layout.points.length)return;const url=URL.createObjectURL(new Blob([positionsCSV(layout,unit)],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='plant-spacing-positions.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)});
by('plant-print').addEventListener('click',()=>{if(layout)window.print()});window.addEventListener('beforeprint',()=>document.body.classList.toggle('plant-print-blocked',!layout));
defaults();
