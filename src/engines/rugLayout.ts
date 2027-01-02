// Canonical geometry: integer tenths of a millimetre. No assumed mattress dimensions.
export type Unit='in'|'cm';
export const SCALE={in:254,cm:100} as const;
export const MAX=1_000_000;
export type Rect={x:number;y:number;w:number;h:number};
export type Room={w:number;h:number};
export type Door={wall:'top'|'right'|'bottom'|'left';offset:number;width:number;reverse:boolean;gap:number|null;thickness:number|null};
export type Plan={room:Room;bed:Rect;rug:Rect;furniture:Rect[];door:Door|null};
const integral=(n:number)=>Number.isSafeInteger(n)&&Math.abs(n)<=MAX;
export function parseLength(s:string,unit:Unit,allowNegative=false,allowZero=false):number|null{
 if(!/^-?\d+(\.\d{1,4})?$/.test(s.trim()))return null;
 const n=Number(s)*SCALE[unit],v=Math.round(n);
 return integral(v)&&(allowNegative||n>=0)&&(allowZero||v!==0)?v:null;
}
export const formatLength=(n:number,u:Unit)=> (n/SCALE[u]).toFixed(u==='in'?3:2).replace(/\.?0+$/,'')||'0';
export const fmt=(n:number,u:Unit)=>formatLength(n,u)+' '+u;
export const inch=(n:number)=>Math.round(n*254);
export const foot=(n:number)=>inch(12*n);
export function validRect(r:Rect){return [r.x,r.y,r.w,r.h].every(integral)&&r.w>0&&r.h>0}
export function inside(r:Rect,room:Room){return r.x>=0&&r.y>=0&&r.x+r.w<=room.w&&r.y+r.h<=room.h}
export function intersection(a:Rect,b:Rect){return {w:Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)),h:Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y))}}
export function overlap(a:Rect,b:Rect){const i=intersection(a,b);return i.w>0&&i.h>0}
export function rotate(r:Rect):Rect{return {...r,w:r.h,h:r.w}}
export function centered(r:Rect,bed:Rect,gap:number){return {...r,x:Math.round(bed.x+(bed.w-r.w)/2),y:bed.y+gap}}
export function validDoor(d:Door,room:Room){
 const span=d.wall==='top'||d.wall==='bottom'?room.w:room.h;
 const depth=d.wall==='top'||d.wall==='bottom'?room.h:room.w;
 return [d.offset,d.width].every(integral)&&d.offset>=0&&d.width>0&&d.width<=depth&&d.offset<=span&&(d.reverse?d.offset-d.width>=0:d.offset+d.width<=span)&&[d.gap,d.thickness].every(n=>n===null||(integral(n)&&n>=0));
}
export function hinge(d:Door,room:Room){const horizontal=d.wall==='top'||d.wall==='bottom';return {x:horizontal?d.offset:d.wall==='left'?0:room.w,y:horizontal?(d.wall==='top'?0:room.h):d.offset,ux:horizontal?(d.reverse?-1:1):0,uy:horizontal?0:(d.reverse?-1:1),vx:horizontal?0:(d.wall==='left'?1:-1),vy:horizontal?(d.wall==='top'?1:-1):0}}
export function sweepRelation(rect:Rect,d:Door,room:Room):'overlap'|'touch'|'clear'{
 if(!validDoor(d,room))throw Error('Door dimensions must fit the selected wall and room.');
 const h=hinge(d,room);let u0=Infinity,u1=-Infinity,v0=Infinity,v1=-Infinity;
 for(const x of [rect.x,rect.x+rect.w])for(const y of [rect.y,rect.y+rect.h]){
  const u=(x-h.x)*h.ux+(y-h.y)*h.uy,v=(x-h.x)*h.vx+(y-h.y)*h.vy;
  u0=Math.min(u0,u);u1=Math.max(u1,u);v0=Math.min(v0,v);v1=Math.max(v1,v);
 }
 if(u1<0||v1<0||u0>d.width||v0>d.width)return 'clear';
 const u=Math.max(0,u0),v=Math.max(0,v0),distance2=u*u+v*v,r2=d.width*d.width;
 if(distance2>r2)return 'clear';
 if(distance2===r2||u1===u||v1===v)return 'touch';
 return 'overlap';
}
export function analyze(p:Plan){
 const {room,bed,rug,furniture,door}=p;
 if(![room.w,room.h].every(n=>integral(n)&&n>0)||![bed,rug,...furniture].every(validRect))throw Error('Enter valid positive dimensions and valid positions.');
 if(door&&!validDoor(door,room))throw Error('Door leaf must fit along the selected wall and open into the room.');
 const b=intersection(bed,rug);
 const border={left:rug.x,right:room.w-rug.x-rug.w,top:rug.y,bottom:room.h-rug.y-rug.h};
 const extension={left:b.h>0&&rug.x<=bed.x&&rug.x+rug.w>bed.x?Math.max(0,bed.x-rug.x):0,right:b.h>0&&rug.x<bed.x+bed.w&&rug.x+rug.w>=bed.x+bed.w?Math.max(0,rug.x+rug.w-bed.x-bed.w):0,foot:b.w>0&&rug.y<bed.y+bed.h&&rug.y+rug.h>=bed.y+bed.h?Math.max(0,rug.y+rug.h-bed.y-bed.h):0};
 const sweep=door?sweepRelation(rug,door,room):null;
 return {rugInside:inside(rug,room),bedInside:inside(bed,room),furnitureOutside:furniture.map((f,i)=>!inside(f,room)?i:-1).filter(i=>i>=0),border,extension,bedOverlap:b,bedOverlapPercent:Math.round(100*b.w*b.h/(bed.w*bed.h)),furnitureOverlap:furniture.map((f,i)=>overlap(f,rug)?i:-1).filter(i=>i>=0),sweep,thicknessCheck:door&&sweep==='overlap'&&door.gap!==null&&door.thickness!==null?(door.thickness>=door.gap?'review':'belowMeasuredGap'):null};
}
export const PRESETS=[['5 × 7 ft',foot(7),foot(5)],['5 × 8 ft',foot(8),foot(5)],['6 × 9 ft',foot(9),foot(6)],['8 × 10 ft',foot(10),foot(8)],['9 × 12 ft',foot(12),foot(9)],['160 × 230 cm',23000,16000],['200 × 300 cm',30000,20000],['250 × 350 cm',35000,25000]] as const;
export const EXAMPLE={room:{w:foot(12),h:foot(13)},bed:{x:inch(40),y:inch(6),w:inch(64),h:inch(84)},rugs:[{x:inch(12),y:inch(30),w:foot(10),h:foot(8)},{x:0,y:inch(27),w:foot(12),h:foot(9)}] as [Rect,Rect],furniture:[{x:inch(18),y:inch(6),w:inch(20),h:inch(18)}],door:{wall:'bottom',offset:inch(12),width:inch(32),reverse:false,gap:null,thickness:null} as Door};
