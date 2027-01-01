// Integer nanometres avoid floating boundary decisions. 1 mm = 1,000,000 nm.
export const UNITS={mm:1_000_000,cm:10_000_000,m:1_000_000_000,in:25_400_000,ft:304_800_000} as const;
export type Unit=keyof typeof UNITS;
const LIMIT=1000*UNITS.m, MIN=UNITS.mm;
export const GRID_CAP=5_000;
export type Point={x:number;y:number};
export type Rect={x:number;y:number;w:number;h:number};
export type Bed={width:number;height:number;shape:'rect'|'l';notchWidth?:number;notchHeight?:number;spacing:number;edge:number;obstacle?:Rect;obstacleClearance:number;pattern:'square'|'triangle';direction:'across'|'along'|'compare'};
export type Layout={points:Point[];direction:'across'|'along';alternatives?:{across:number;along:number};step:number};
export const EXAMPLE:Bed={width:120*UNITS.cm,height:240*UNITS.cm,shape:'rect',notchWidth:40*UNITS.cm,notchHeight:70*UNITS.cm,spacing:30*UNITS.cm,edge:15*UNITS.cm,obstacleClearance:10*UNITS.cm,pattern:'triangle',direction:'compare'};
export function parseLength(raw:string,unit:Unit,zero=false):number|null{
 const s=raw.trim();if(!(unit in UNITS)||s.length>24||!(/^(?:\d+(?:\.\d{0,10})?|\.\d{1,10})$/.test(s)))return null;
 const [a,b='']=s.split('.'),den=10n**BigInt(b.length),n=BigInt((a||'0')+b)*BigInt(UNITS[unit]),v=(n*2n+den)/(2n*den);
 return v>BigInt(LIMIT)||v<BigInt(zero?0:MIN)?null:Number(v);
}
// Up to ten display decimals; canonical state is preserved on unit switch.
export function inputLength(n:number,unit:Unit){return (n/UNITS[unit]).toFixed(10).replace(/\.?0+$/,'')||'0'}
export function exactMM(n:number){const sign=n<0?'-':'',v=BigInt(Math.abs(n));return sign+(v/1_000_000n).toString()+(v%1_000_000n?'.'+String(v%1_000_000n).padStart(6,'0').replace(/0+$/,''):'')}
export function displayLength(n:number,unit:Unit){return new Intl.NumberFormat('en-US',{maximumFractionDigits:4}).format(n/UNITS[unit])+' '+unit}
function lengthValid(n:unknown,zero=false):n is number{return typeof n==='number'&&Number.isSafeInteger(n)&&n>=(zero?0:MIN)&&n<=LIMIT}
export function validateBed(b:Bed):string[]{
 const e:string[]=[];if(!lengthValid(b.width)||!lengthValid(b.height))e.push('Enter positive bed width and length between 1 mm and 1,000 m.');
 if(!lengthValid(b.spacing))e.push('Enter positive center-to-center spacing between 1 mm and 1,000 m.');
 if(!lengthValid(b.edge,true)||!lengthValid(b.obstacleClearance,true))e.push('Enter nonnegative center clearances up to 1,000 m.');
 if(b.shape!=='rect'&&b.shape!=='l')e.push('Choose a bed shape.');
 if(b.pattern!=='square'&&b.pattern!=='triangle')e.push('Choose a grid pattern.');
 if(!['across','along','compare'].includes(b.direction))e.push('Choose a row direction.');
 if(b.shape==='l'&&(!lengthValid(b.notchWidth)||!lengthValid(b.notchHeight)||b.notchWidth>=b.width||b.notchHeight>=b.height))e.push('The lower-right notch must be smaller than the outer width and length.');
 if(b.obstacle){const o=b.obstacle;if(!lengthValid(o.x,true)||!lengthValid(o.y,true)||!lengthValid(o.w)||!lengthValid(o.h)||o.x+o.w>b.width||o.y+o.h>b.height)e.push('The obstacle must fit inside the outer bed dimensions.');
 else if(b.shape==='l'&&lengthValid(b.notchWidth)&&lengthValid(b.notchHeight)&&o.x+o.w>b.width-b.notchWidth&&o.y+o.h>b.height-b.notchHeight)e.push('The obstacle cannot extend into the missing corner of the L-shaped bed.');}
 return e;
}
export function boundary(b:Bed):Point[]{
 const w=b.width,h=b.height;if(b.shape==='rect')return [{x:0,y:0},{x:w,y:0},{x:w,y:h},{x:0,y:h}];
 const nx=w-b.notchWidth!,ny=h-b.notchHeight!;
 return [{x:0,y:0},{x:w,y:0},{x:w,y:ny},{x:nx,y:ny},{x:nx,y:h},{x:0,y:h}];
}
function squared(x:number,y:number){return BigInt(x)*BigInt(x)+BigInt(y)*BigInt(y)}
function rectDistanceSquared(p:Point,r:Rect){const dx=Math.max(r.x-p.x,p.x-(r.x+r.w),0),dy=Math.max(r.y-p.y,p.y-(r.y+r.h),0);return squared(dx,dy)}
export function pointAllowed(b:Bed,p:Point):boolean{
 if(!Number.isSafeInteger(p.x)||!Number.isSafeInteger(p.y)||p.x<0||p.y<0||p.x>b.width||p.y>b.height)return false;
 if(b.shape==='l'&&p.x>b.width-b.notchWidth!&&p.y>b.height-b.notchHeight!)return false;
 if(b.edge>0){const poly=boundary(b),threshold=BigInt(b.edge)**2n;for(let i=0;i<poly.length;i++){const a=poly[i],c=poly[(i+1)%poly.length];const r={x:Math.min(a.x,c.x),y:Math.min(a.y,c.y),w:Math.abs(a.x-c.x),h:Math.abs(a.y-c.y)};
 if(rectDistanceSquared(p,r)<threshold)return false;}}
 if(b.obstacle){const dist=rectDistanceSquared(p,b.obstacle);if(dist===0n||dist<BigInt(b.obstacleClearance)**2n)return false;}
 return true;
}
// Ceiling square root is exact even for very large integer spacings.
function ceilSqrt(n:bigint){if(n===0n)return 0n;let lo=0n,hi=1n;while(hi*hi<n)hi*=2n;while(hi-lo>1n){const m=(lo+hi)/2n;if(m*m>=n)hi=m;else lo=m;}return hi}
export function staggerStep(spacing:number){const s=BigInt(spacing),half=s/2n;return Number(ceilSqrt(s*s-half*half))}
function makeGrid(b:Bed,dir:'across'|'along'):Layout{
 const a=dir==='across'?b.width:b.height,c=dir==='across'?b.height:b.width,insideA=a-2*b.edge,insideC=c-2*b.edge;
 const s=b.spacing,step=b.pattern==='triangle'?staggerStep(s):s,half=b.pattern==='triangle'?Math.floor(s/2):0;
 if(insideA<0||insideC<0)return{points:[],direction:dir,step};
 const rows=Math.floor(insideC/step)+1,evenCols=Math.floor(insideA/s)+1,oddCols=insideA>=half?Math.floor((insideA-half)/s)+1:0;
 const candidates=Math.ceil(rows/2)*evenCols+Math.floor(rows/2)*oddCols;
 if(!Number.isSafeInteger(candidates)||candidates>GRID_CAP)throw Error('This grid has more than 5,000 candidate centers. Increase spacing or split the bed into smaller plans. No positions were truncated.');
 const points:Point[]=[];for(let row=0;row<rows;row++){
 const shift=row%2?half:0;for(let col=0;col<(row%2?oddCols:evenCols);col++){const u=b.edge+shift+col*s,v=b.edge+row*step;const p=dir==='across'?{x:u,y:v}:{x:v,y:u};if(pointAllowed(b,p))points.push(p);}}
 // IDs always proceed top-to-bottom, then left-to-right in the SAME displayed origin.
 points.sort((a,c)=>a.y-c.y||a.x-c.x);return{points,direction:dir,step};
}
export function calculatePlantLayout(b:Bed):Layout{
 const e=validateBed(b);if(e.length)throw Error(e.join(' '));
 if(b.pattern==='square')return makeGrid(b,'across');
 if(b.direction!=='compare')return makeGrid(b,b.direction);
 const a=makeGrid(b,'across'),c=makeGrid(b,'along'),best=a.points.length>=c.points.length?a:c;
 return{...best,alternatives:{across:a.points.length,along:c.points.length}};
}
// All coordinates are integer and are emitted from the computed list, not an area estimate.
export function positionsCSV(layout:Layout,unit:Unit){return ['plant_id,x_mm,y_mm,x_display,y_display,display_unit',...layout.points.map((p,i)=>[i+1,exactMM(p.x),exactMM(p.y),inputLength(p.x,unit),inputLength(p.y,unit),unit].join(','))].join('\r\n')+'\r\n'}
export function packEstimate(count:number,rawSize:string,rawPrice:string):{packs:number;costCents?:bigint}|null{
 if(!rawSize.trim()&&!rawPrice.trim())return null;
 if(!/^\d{1,5}$/.test(rawSize.trim())||+rawSize<1||+rawSize>10000)throw Error('Enter a pack size from 1 to 10,000 plants.');
 const packs=Math.ceil(count/Number(rawSize));if(!rawPrice.trim())return{packs};
 const s=rawPrice.trim();if(!/^(?:\d{1,7}(?:\.\d{1,2})?|\.\d{1,2})$/.test(s))throw Error('Enter a nonnegative USD price per pack with at most two decimal places.');
 const [a,b='']=s.split('.'),cents=BigInt(a||'0')*100n+BigInt((b+'00').slice(0,2));if(cents>100_000_000n)throw Error('Pack price must be at most $1,000,000.');
 return{packs,costCents:BigInt(packs)*cents};
}
