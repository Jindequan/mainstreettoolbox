import { planWallpaper,toLength,fromLength,MAX_WALLS,type Input,type Unit,type Match,type Plan } from '../engines/wallpaper';
const form=document.querySelector<HTMLFormElement>('#wp-form')!;
const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const walls=$('wp-walls');
const template=$<HTMLTemplateElement>('wp-wall-template');
const field=(id:string)=>$<HTMLInputElement>(id);
const select=(id:string)=>$<HTMLSelectElement>(id);
const btn=(id:string)=>$<HTMLButtonElement>(id);
let unit:Unit='cm';
let attempted=false;
let valid=false;
let measuredUse=false;
const num=(n:number)=>new Intl.NumberFormat('en-US',{maximumFractionDigits:8}).format(n);
const pretty=(n:number)=>num(fromLength(n,unit))+' '+unit;
const value=(n:number)=>toLength(n,unit);
const display=(n:number,u:Unit)=>String(Number(fromLength(n,u).toFixed(8)));
const len=(id:string)=>value(field(id).valueAsNumber);
const setText=(id:string,text:string|number)=>{$(id).textContent=String(text);};
const track=(event:string)=>{
  // The site-wide existing analytics lifecycle decides whether gtag exists.
  // Intentionally no values, dimensions or costs in analytics.
  const gtag=(window as Window & {gtag?:(command:string,event:string,parameters:Record<string,string>)=>void}).gtag;
  gtag?.('event',event,{tool_slug:'wallpaper-calculator'});
};
function updateWallLabels(){
  const rows=Array.from(walls.querySelectorAll<HTMLElement>('.wp-wall'));
  rows.forEach((row,index)=>{
    const title='Wall '+(index+1);
    row.setAttribute('aria-label',title);
    row.querySelector('strong')!.textContent=title;
    const remove=row.querySelector<HTMLButtonElement>('.wp-remove')!;
    remove.hidden=rows.length===1;
    remove.setAttribute('aria-label','Remove '+title);
  });
  btn('wp-add').disabled=rows.length>=MAX_WALLS;
}
function addWall(width?:number,height?:number){
  const row=template.content.cloneNode(true) as DocumentFragment;
  row.querySelectorAll<HTMLElement>('[data-unit]').forEach(el=>el.textContent=unit);
  if(width!==undefined) row.querySelector<HTMLInputElement>('[name=width]')!.value=display(width,unit);
  if(height!==undefined) row.querySelector<HTMLInputElement>('[name=height]')!.value=display(height,unit);
  walls.append(row);
  updateWallLabels();
}
function getInput():Input{
  const cost=field('wp-price');
  const price=cost.value.trim()===''?undefined:Math.round(cost.valueAsNumber*100);
  // Reject prices with more than two decimals instead of silently rounding.
  const validPrice=price===undefined || (Number.isFinite(cost.valueAsNumber) && cost.valueAsNumber>=0 && Math.abs(cost.valueAsNumber*100-price)<0.000001);
  return {
    walls:Array.from(walls.querySelectorAll<HTMLElement>('.wp-wall')).map(row=>({
      width:value(row.querySelector<HTMLInputElement>('[name=width]')!.valueAsNumber),
      height:value(row.querySelector<HTMLInputElement>('[name=height]')!.valueAsNumber),
      sideAllowance:value(row.querySelector<HTMLInputElement>('[name=side]')!.valueAsNumber)
    })),
    rollWidth:len('wp-roll-width'),rollLength:len('wp-roll-length'),trim:len('wp-trim'),
    match:select('wp-match').value as Match,repeat:len('wp-repeat'),
    alignedStart:select('wp-phase').value==='aligned',
    spare:field('wp-spare').valueAsNumber,price:validPrice?price:NaN
  };
}
type Successful=Extract<Plan,{ok:true}>;
function renderRolls(plan:Successful,input:Input){
  const parts:HTMLElement[]=[];
  for(const [index,roll] of plan.rolls.entries()){
    const article=document.createElement('article');
    article.className='wp-roll-card';
    const label=document.createElement('div');
    label.className='wp-roll-head';
    const title=document.createElement('strong');
    title.textContent='Roll '+(index+1)+' · '+roll.cuts.length+' '+(roll.cuts.length===1?'strip':'strips');
    const remainder=document.createElement('span');
    remainder.textContent='Unused length: '+pretty(roll.remaining);
    label.append(title,remainder);
    article.append(label);
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 1000 25');
    svg.setAttribute('preserveAspectRatio','none');
    svg.setAttribute('aria-hidden','true');
    const rect=(x:number,w:number,color:string)=>{
      if(w<=0)return;
      const r=document.createElementNS('http://www.w3.org/2000/svg','rect');
      r.setAttribute('x',String(x/input.rollLength*1000));
      r.setAttribute('width',String(w/input.rollLength*1000));
      r.setAttribute('height','25');r.setAttribute('fill',color);
      svg.append(r);
    };
    rect(0,input.rollLength,'#eee9de');
    rect(0,roll.reserve,'#d8bf8a');
    let prevEnd=roll.reserve;
    for(const cut of roll.cuts){
      rect(prevEnd,cut.start-prevEnd,'#d8bf8a');
      rect(cut.start,cut.length,'#687746');
      // Draw a hairline to distinguish adjacent strips without distorting geometry.
      if(cut.start>0){
        const line=document.createElementNS('http://www.w3.org/2000/svg','line');
        const x=String(cut.start/input.rollLength*1000);
        line.setAttribute('x1',x);line.setAttribute('x2',x);
        line.setAttribute('y1','0');line.setAttribute('y2','25');
        line.setAttribute('stroke','#fff');line.setAttribute('stroke-width','1');
        line.setAttribute('vector-effect','non-scaling-stroke');svg.append(line);
      }
      prevEnd=cut.start+cut.length;
    }
    article.append(svg);
    const captions=document.createElement('p');
    captions.className='wp-cut-labels';
    const cutLength=roll.cuts[0].length;
    const list=roll.cuts.map(c=>'W'+(c.wall+1)+'–'+c.strip).join(', ');
    const gaps=roll.used-roll.reserve-cutLength*roll.cuts.length;
    captions.textContent=pretty(cutLength)+' each · '+list+(roll.reserve?' · Start reserve '+pretty(roll.reserve):'')+(gaps?' · Match gaps '+pretty(gaps):'');
    article.append(captions);
    parts.push(article);
  }
  $('wp-rolls').replaceChildren(...parts);
  $('wp-wall-summary').replaceChildren(...plan.walls.map(p=>{
    const item=document.createElement('div');
    const strong=document.createElement('strong');
    strong.textContent='Wall '+(p.wall+1)+' · '+p.count+' '+(p.count===1?'strip':'strips');
    const line=document.createElement('span');
    const measured=input.walls[p.wall];
    line.textContent=pretty(measured.width)+' × '+pretty(measured.height)+' · Cut '+pretty(p.length)+(input.match==='straight'?' · Match step '+pretty(p.pitch):'')+(measured.sideAllowance?' · Extra width '+pretty(measured.sideAllowance):'');
    item.append(strong,line);return item;
  }));
  setText('wp-plan-context','Roll '+pretty(input.rollWidth)+' × '+pretty(input.rollLength)+' · '+(input.match==='straight'?'Straight match; repeat '+pretty(input.repeat):'Random / free match')+' · Total trim per strip '+pretty(input.trim)+' · '+plan.baseRolls+' planned rolls; '+plan.spareRolls+' extra.');
}
function calculate(explicit=false){
  let input=getInput();
  // Native numeric input can hold invalid negative or sub-precision values;
  // preserve sign checks before micrometre normalization.
  const invalid=Array.from(form.querySelectorAll<HTMLInputElement>('input[data-length]')).some(el=>{
    if(el.closest('[hidden]'))return false;
    const v=el.valueAsNumber, min=Number(el.min);
    return !Number.isFinite(v) || v<min;
  });
  if(invalid && input.match!=='unsupported')input={...input,rollWidth:NaN};
  const plan=planWallpaper(input);
  attempted=true;valid=plan.ok;
  $('wp-placeholder').hidden=true;
  $('wp-error').hidden=plan.ok;
  $('wp-summary-result').hidden=!plan.ok;
  $('wp-plan').hidden=!plan.ok;
  if(plan.ok===false){
    setText('wp-error',plan.message);setText('wp-status','');
    if(explicit&&matchMedia('(max-width:760px)').matches)$('wp-error').focus();
    $('wp-rolls').replaceChildren();$('wp-wall-summary').replaceChildren();return;
  }
  setText('wp-order',plan.orderRolls);setText('wp-base',plan.baseRolls);
  setText('wp-extra',plan.spareRolls);setText('wp-strips',plan.strips);
  $('wp-cost-row').hidden=plan.cost===undefined;
  if(plan.cost!==undefined)setText('wp-cost',new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}).format(plan.cost/100));
  setText('wp-advice',plan.spareRolls===0?'No spare rolls included. Consider an extra roll from the same dye lot.':'Includes '+plan.spareRolls+' spare '+(plan.spareRolls===1?'roll.':'rolls.')+' Verify the supplier’s allowance.');
  renderRolls(plan,input);
  setText('wp-status',plan.orderRolls+' rolls to order. '+plan.strips+' full-height strips.');
  if(explicit&&matchMedia('(max-width:760px)').matches)$('wp-summary-heading').focus();
  if(!measuredUse){track('tool_used');measuredUse=true;}
}
function updateMatch(){
  const match=select('wp-match').value;
  $('wp-pattern').hidden=match!=='straight';
  $('wp-unsupported').hidden=match!=='unsupported';
}
function changed(){
  updateMatch();
  if(attempted)calculate();
}
form.addEventListener('submit',event=>{event.preventDefault();calculate(true);});
form.addEventListener('input',event=>{
  const target=event.target;
  if(target instanceof HTMLInputElement&&target.name==='unit'){
    const next=target.value as Unit;
    if(next!==unit){
      form.querySelectorAll<HTMLInputElement>('input[data-length]').forEach(el=>{
        const original=el.valueAsNumber;
        if(Number.isFinite(original))el.value=display(toLength(original,unit),next);
      });
      unit=next;
      form.querySelectorAll<HTMLElement>('[data-unit]').forEach(el=>el.textContent=unit);
    }
  }
  changed();
});
form.addEventListener('change',changed);
btn('wp-add').addEventListener('click',()=>{
  if(walls.children.length>=MAX_WALLS)return;
  addWall();changed();
  (walls.lastElementChild?.querySelector<HTMLInputElement>('[name=width]'))?.focus();
});
walls.addEventListener('click',event=>{
  const target=event.target;
  if(!(target instanceof HTMLButtonElement)||!target.classList.contains('wp-remove')||walls.children.length<=1)return;
  target.closest('.wp-wall')?.remove();updateWallLabels();changed();btn('wp-add').focus();
});
btn('wp-reset').addEventListener('click',()=>{
  form.reset();unit='cm';walls.replaceChildren();
  form.querySelectorAll<HTMLElement>('[data-unit]').forEach(el=>el.textContent=unit);
  addWall(toLength(320,'cm'),toLength(260,'cm'));
  attempted=false;valid=false;
  updateMatch();$('wp-summary-result').hidden=true;$('wp-error').hidden=true;$('wp-plan').hidden=true;$('wp-placeholder').hidden=false;
  $('wp-rolls').replaceChildren();$('wp-wall-summary').replaceChildren();setText('wp-status','');
});
btn('wp-print').addEventListener('click',()=>{if(valid){track('wallpaper_print_intent');window.print();}});
updateWallLabels();updateMatch();
