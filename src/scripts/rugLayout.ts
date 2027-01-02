import {EXAMPLE,PRESETS,SCALE,MAX,parseLength,formatLength,fmt,rotate,centered,analyze,hinge,type Unit,type Rect,type Plan,type Room,type Door} from '../engines/rugLayout';
const by=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const form=by<HTMLFormElement>('rug-controls');
const inputs=new Map([...form.querySelectorAll<HTMLInputElement>('[data-k]')].map(el=>[el.dataset.k!,el]));
const select=by<HTMLSelectElement>('rug-unit');
const svgs=[0,1].map(i=>document.getElementById('rug-board-'+i) as unknown as SVGSVGElement);
const state=new Map<string,number|null>();
const NS='http://www.w3.org/2000/svg';
let unit:Unit='in',last:Plan[]|null=null,drag:{i:number;id:number;x:number;y:number;startX:number;startY:number;view:string;font:number}|null=null;
const flags=[...form.querySelectorAll<HTMLInputElement>('[data-furniture-toggle]')];
const presets=[...form.querySelectorAll<HTMLSelectElement>('[data-preset]')];
const toggle=by<HTMLInputElement>('rug-door-toggle');
const wall=by<HTMLSelectElement>('rug-door-wall'),dir=by<HTMLSelectElement>('rug-door-direction');
const optional=(k:string)=>k==='doorGap'||k==='doorThickness';
const position=(k:string)=>k.endsWith('X')||k.endsWith('Y');
function write(k:string,n:number|null){state.set(k,n);const el=inputs.get(k)!;el.value=n===null?'':formatLength(n,unit);el.removeAttribute('aria-invalid')}
function writeRect(prefix:string,r:Rect){for(const [k,v] of Object.entries({X:r.x,Y:r.y,W:r.w,H:r.h}))write(prefix+k,v)}
function rect(prefix:string):Rect{const n=(s:string)=>state.get(prefix+s)??NaN;return{x:n('X'),y:n('Y'),w:n('W'),h:n('H')}}
function currentRoom():Room{return{w:state.get('roomW')??NaN,h:state.get('roomH')??NaN}}
function door():Door|null{if(!toggle.checked)return null;const n=(k:string)=>state.get(k)??NaN;const gap=state.get('doorGap'),thick=state.get('doorThickness');return{wall:wall.value as Door['wall'],offset:n('doorOffset'),width:n('doorWidth'),reverse:dir.value==='reverse',gap:inputs.get('doorGap')!.value.trim()?gap??NaN:null,thickness:inputs.get('doorThickness')!.value.trim()?thick??NaN:null}}
function syncVisibility(){flags.forEach((f,i)=>form.querySelector<HTMLElement>('[data-furniture-fields="'+i+'"]')!.hidden=!f.checked);by('rug-door-fields').hidden=!toggle.checked}
function setUnits(){document.querySelectorAll<HTMLElement>('[data-unit]').forEach(e=>e.textContent='('+unit+')')}
function reset(){
 unit='in';select.value=unit;write('roomW',EXAMPLE.room.w);write('roomH',EXAMPLE.room.h);writeRect('bed',EXAMPLE.bed);
 EXAMPLE.rugs.forEach((r,i)=>writeRect('rug'+i,r));presets[0].value='3';presets[1].value='4';
 const f2={...EXAMPLE.furniture[0],x:EXAMPLE.bed.x+EXAMPLE.bed.w+500};
 writeRect('f0',EXAMPLE.furniture[0]);writeRect('f1',f2);flags.forEach(f=>f.checked=false);toggle.checked=false;wall.value=EXAMPLE.door.wall;dir.value='forward';write('doorOffset',EXAMPLE.door.offset);write('doorWidth',EXAMPLE.door.width);write('doorGap',null);write('doorThickness',null);
 form.querySelectorAll('details').forEach(e=>e.open=false);setUnits();syncVisibility();render()
}
function node<K extends keyof SVGElementTagNameMap>(tag:K,attrs:Record<string,string|number>={},label?:string){const e=document.createElementNS(NS,tag);for(const [k,v]of Object.entries(attrs))e.setAttribute(k,String(v));if(label!==undefined)e.textContent=label;return e}
function render(){
 syncVisibility();
 try{
  const room=currentRoom(),bed=rect('bed'),furniture=flags.flatMap((f,i)=>f.checked?[rect('f'+i)]:[]),d=door();
  const plans=[0,1].map(i=>({room,bed,furniture,door:d,rug:rect('rug'+i)}));
  const result=plans.map(p=>analyze(p));last=plans;
  by('rug-room-caption').textContent=fmt(room.w,unit)+' wide × '+fmt(room.h,unit)+' long · shared scale';
  // Both panels use identical viewBox, including all out-of-bounds items.
  const objects=plans.flatMap(p=>[p.rug,p.bed,...p.furniture]);
  const loX=Math.min(0,...objects.map(r=>r.x)),loY=Math.min(0,...objects.map(r=>r.y)),hiX=Math.max(room.w,...objects.map(r=>r.x+r.w)),hiY=Math.max(room.h,...objects.map(r=>r.y+r.h));
  const pad=Math.max(Math.max(hiX-loX,hiY-loY)*.07,100),font=pad*.45;
  const view=drag?.view??[loX-pad,loY-pad,hiX-loX+pad*2,hiY-loY+pad*2].join(' ');
  plans.forEach((p,i)=>{
   const r=result[i];by('rug-size-'+i).textContent=formatLength(p.rug.w,unit)+' × '+formatLength(p.rug.h,unit)+' '+unit;
   const badge=by('rug-fit-'+i);badge.textContent=r.rugInside?'Inside room':'Outside room';badge.dataset.warn=String(!r.rugInside);
   const metrics=[['Left of bed',fmt(r.extension.left,unit)],['Right of bed',fmt(r.extension.right,unit)],['At bed foot',fmt(r.extension.foot,unit)],['Bed on rug',r.bedOverlapPercent+'%']];
   by('rug-metrics-'+i).replaceChildren(...metrics.map(([k,v])=>{const e=document.createElement('div');e.append(Object.assign(document.createElement('span'),{textContent:k}),Object.assign(document.createElement('strong'),{textContent:v}));return e}));
   const advice:HTMLElement[]=[];const add=(t:string,w=false)=>advice.push(Object.assign(document.createElement('p'),{textContent:t,className:w?'warn':''}));
   if(!r.rugInside)add('Rug extends beyond the room boundary.',true);else add('Floor borders L/R/T/B: '+[r.border.left,r.border.right,r.border.top,r.border.bottom].map(n=>formatLength(n,unit)).join(' / ')+' '+unit+'.');
   if(!r.bedInside)add('Bed frame extends outside room; check its position.',true);
   if(r.furnitureOutside.length)add('At least one furniture footprint extends outside the room.',true);
   if(r.furnitureOverlap.length)add('Rug under '+r.furnitureOverlap.length+' furniture footprint'+(r.furnitureOverlap.length>1?'s':'')+' (may be intentional).');
   if(r.sweep==='overlap'){add('Rug overlaps modeled door sweep; verify the actual door and floor clearance.',true);if(r.thicknessCheck==='review')add('Rug + pad thickness meets/exceeds measured gap.',true);else if(r.thicknessCheck==='belowMeasuredGap')add('Entered thickness is below your measured gap; verify throughout the sweep.')}
   else if(r.sweep==='touch')add('Rug touches the modeled door-sweep edge; measure the actual gap.',true);
   else if(r.sweep==='clear')add('No overlap with the modeled door sweep.');
   by('rug-advice-'+i).replaceChildren(...advice);draw(p,i,view,drag?.font??font)
  });
  by('rug-error').hidden=true;by<HTMLButtonElement>('rug-print').disabled=false;document.body.classList.remove('rug-print-blocked');
 }catch(err){last=null;by('rug-error').hidden=false;by('rug-error').textContent=err instanceof Error?err.message:'Enter valid dimensions.';by<HTMLButtonElement>('rug-print').disabled=true;document.body.classList.add('rug-print-blocked');
  for(let i=0;i<2;i++){svgs[i].replaceChildren();svgs[i].style.display='none';by('rug-empty-'+i).hidden=false;by('rug-size-'+i).textContent='—';by('rug-fit-'+i).textContent='Check inputs';by('rug-fit-'+i).dataset.warn='true';by('rug-metrics-'+i).replaceChildren();by('rug-advice-'+i).replaceChildren()}
 }
 document.querySelectorAll<HTMLButtonElement>('[data-move],[data-rotate],[data-center]').forEach(b=>b.disabled=!last);
}
function draw(p:Plan,i:number,view:string,font:number){
 const svg=svgs[i];svg.style.display='block';by('rug-empty-'+i).hidden=true;svg.replaceChildren();svg.setAttribute('viewBox',view);
 const {room,bed,rug,furniture,door}=p;const rectNode=(r:Rect,cls:string,extra:Record<string,string|number>={})=>node('rect',{x:r.x,y:r.y,width:r.w,height:r.h,class:cls,...extra});
 svg.append(rectNode({x:0,y:0,w:room.w,h:room.h},'room-outline'));
 const shape=rectNode(rug,'rug-shape',{'data-rug-shape':String(i),'data-b':String(i===1),'aria-label':'Rug '+(i+1)+': '+fmt(rug.w,unit)+' × '+fmt(rug.h,unit)});shape.append(node('title',{},'Drag rug '+(i===0?'A':'B')));svg.append(shape);
 svg.append(rectNode(bed,'bed-shape'));
 furniture.forEach(f=>svg.append(rectNode(f,'furniture-shape')));
 if(door){
  const h=hinge(door,room),r=door.width,ax=h.x+h.ux*r,ay=h.y+h.uy*r,bx=h.x+h.vx*r,byy=h.y+h.vy*r,sweep=h.ux*h.vy-h.uy*h.vx>0?1:0;
  svg.append(node('path',{d:'M '+h.x+' '+h.y+' L '+ax+' '+ay+' A '+r+' '+r+' 0 0 '+sweep+' '+bx+' '+byy+' Z',class:'door-shape'}));
 }
 const label=(x:number,y:number,s:string)=>node('text',{x,y,'text-anchor':'middle','font-size':font},s);
 svg.append(label(room.w/2,-font*.7,fmt(room.w,unit)),label(bed.x+bed.w/2,bed.y+bed.h/2,'Bed'),label(rug.x+rug.w/2,rug.y+rug.h-font*.6,'Rug '+(i===0?'A':'B')));
 svg.append(node('text',{x:room.w+font*.5,y:room.h/2,'font-size':font,'text-anchor':'middle',transform:'rotate(90 '+(room.w+font*.5)+' '+room.h/2+')'},fmt(room.h,unit)));
}
for(const [k,el]of inputs)el.addEventListener('input',()=>{
 let value=optional(k)&&!el.value.trim()?null:parseLength(el.value,unit,position(k),position(k)||optional(k)||k==='doorOffset');
 state.set(k,value);el.setAttribute('aria-invalid',String(value===null&&!(optional(k)&&!el.value.trim())));
 const match=/^rug([01])[WH]$/.exec(k);if(match)presets[Number(match[1])].value='custom';
 render()
});
select.addEventListener('change',()=>{unit=select.value as Unit;for(const [k,n]of state)if(n!==null)write(k,n);setUnits();render()});
presets.forEach((s,i)=>s.addEventListener('change',()=>{if(s.value==='custom')return;const p=PRESETS[Number(s.value)];if(!p)return;write('rug'+i+'W',p[1]);write('rug'+i+'H',p[2]);render()}));
flags.forEach(f=>f.addEventListener('change',render));[toggle,wall,dir].forEach(e=>e.addEventListener('change',render));
form.addEventListener('submit',e=>{e.preventDefault();render()});
document.querySelectorAll<HTMLButtonElement>('[data-center]').forEach(b=>b.addEventListener('click',()=>{const i=Number(b.dataset.center);if(!last)return;writeRect('rug'+i,centered(rect('rug'+i),rect('bed'),rect('rug'+i).y-rect('bed').y));render()}));
document.querySelectorAll<HTMLButtonElement>('[data-rotate]').forEach(b=>b.addEventListener('click',()=>{if(!last)return;const i=Number(b.dataset.rotate);writeRect('rug'+i,rotate(rect('rug'+i)));render()}));
document.querySelectorAll<HTMLButtonElement>('[data-move]').forEach(b=>b.addEventListener('click',()=>{if(!last)return;const [v,d]=b.dataset.move!.split(':'),i=Number(v),r=rect('rug'+i),step=SCALE[unit];r.x+=d==='left'?-step:d==='right'?step:0;r.y+=d==='up'?-step:d==='down'?step:0;if(Math.abs(r.x)<=MAX&&Math.abs(r.y)<=MAX){writeRect('rug'+i,r);render()}}));
svgs.forEach((svg,i)=>{
 const point=(e:PointerEvent)=>{const m=svg.getScreenCTM();return m?new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse()):null};
 svg.addEventListener('pointerdown',e=>{if(!last||!(e.target instanceof SVGElement)||!e.target.closest('[data-rug-shape]')||e.button!==0)return;const p=point(e);if(!p)return;const r=rect('rug'+i);drag={i,id:e.pointerId,x:r.x,y:r.y,startX:p.x,startY:p.y,view:svg.getAttribute('viewBox')!,font:Number(svg.querySelector('text')?.getAttribute('font-size')||100)};svg.setPointerCapture(e.pointerId);e.preventDefault()});
 // Freeze initial transform during gesture: expanding viewBox must not move the pointer origin.
 let matrix:DOMMatrix|null=null;svg.addEventListener('gotpointercapture',()=>{matrix=svg.getScreenCTM()?.inverse()??null});
 svg.addEventListener('pointermove',e=>{if(!drag||drag.i!==i||drag.id!==e.pointerId)return;const p=matrix?new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix):point(e);if(!p)return;const x=Math.max(-MAX,Math.min(MAX,Math.round(drag.x+p.x-drag.startX))),y=Math.max(-MAX,Math.min(MAX,Math.round(drag.y+p.y-drag.startY)));write('rug'+i+'X',x);write('rug'+i+'Y',y);render()});
 const end=(e:PointerEvent)=>{if(drag?.id===e.pointerId){drag=null;matrix=null;render()}};
 svg.addEventListener('pointerup',end);svg.addEventListener('pointercancel',end);svg.addEventListener('lostpointercapture',end);
});
by('rug-reset').addEventListener('click',reset);by('rug-print').addEventListener('click',()=>{if(last)window.print()});
window.addEventListener('beforeprint',()=>document.body.classList.toggle('rug-print-blocked',!last));
reset();
