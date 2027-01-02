import {describe,it,expect} from 'vitest';
import {parseLength,formatLength,inch,foot,rotate,inside,intersection,overlap,sweepRelation,hinge,validDoor,analyze,centered,EXAMPLE,type Door,type Rect} from './rugLayout';
const room={w:10000,h:12000};
const door:Door={wall:'top',offset:2000,width:3000,reverse:false,gap:100,thickness:80};
const bed={x:2000,y:1000,w:4000,h:5000};
describe('measured rug geometry',()=>{
 it('uses physical unit sizes, roundtrips all lengths and rejects invalid dimensions',()=>{
  expect(inch(1)).toBe(254);expect(foot(1)).toBe(3048);expect(parseLength('2.54','cm')).toBe(254);expect(parseLength('1','in')).toBe(254);
  for(let i=1;i<10000;i+=7)for(const u of ['in','cm'] as const)expect(parseLength(formatLength(i,u),u)).toBe(i);
  for(const s of ['','NaN','1e4','-1','0','999999999999','12.5.1'])expect(parseLength(s,'cm')).toBeNull();
  expect(parseLength('-0.0001','cm',false,true)).toBeNull();expect(parseLength('-4','in',true,true)).toBe(-1016);expect(parseLength('0','cm',true,true)).toBe(0);
 });
 it('rotates only dimensions, preserves anchor and supports exact boundary contact',()=>{
  const r={x:1000,y:2000,w:9000,h:10000};expect(inside(r,room)).toBe(true);
  expect(inside({...r,w:r.w+1},room)).toBe(false);expect(inside({...r,x:-1},room)).toBe(false);
  expect(rotate(rotate(r))).toEqual(r);expect(rotate(r)).toEqual({...r,w:r.h,h:r.w});expect(centered(r,bed,500)).toEqual({...r,x:-500,y:1500});
 });
 it('reports actual bed overlap and extension only if rug crosses bed edge, not unsafe furniture overlap',()=>{
  const p=analyze({room,bed,rug:{x:1000,y:3000,w:6000,h:6000},furniture:[{x:1500,y:4500,w:1000,h:1000}],door:null});
  expect(p.rugInside).toBe(true);expect(p.bedOverlap).toEqual({w:4000,h:3000});expect(p.bedOverlapPercent).toBe(60);expect(p.extension).toEqual({left:1000,right:1000,foot:3000});expect(p.furnitureOverlap).toEqual([0]);
  const touch=analyze({room,bed,rug:{x:0,y:6000,w:10000,h:1000},furniture:[],door:null});
  expect(touch.bedOverlapPercent).toBe(0);expect(touch.extension).toEqual({left:0,right:0,foot:0});
  expect(overlap(bed,{x:6000,y:1000,w:100,h:100})).toBe(false);expect(intersection(bed,{x:6000,y:1000,w:100,h:100}).w).toBe(0);
 });
 it('classifies sweep interior, tangency, empty quadrant and valid hinge offsets for every wall/direction',()=>{
  expect(sweepRelation({x:2000,y:0,w:100,h:100},door,room)).toBe('overlap');
  expect(sweepRelation({x:5000,y:0,w:100,h:100},door,room)).toBe('touch');
  expect(sweepRelation({x:5001,y:0,w:100,h:100},door,room)).toBe('clear');
  expect(sweepRelation({x:1900,y:10,w:100,h:100},door,room)).toBe('touch');
  expect(sweepRelation({x:1900,y:10,w:99,h:100},door,room)).toBe('clear');
  expect(validDoor({...door,offset:9500},room)).toBe(false);expect(validDoor({...door,offset:1000,reverse:true},room)).toBe(false);
  for(const wall of ['top','bottom','left','right'] as const)for(const reverse of [false,true]){
   const d={...door,wall,reverse,offset:5000};const h=hinge(d,room);
   const square=(u:number,v:number,size:number):Rect=>{
    const a={x:h.x+h.ux*u+h.vx*v,y:h.y+h.uy*u+h.vy*v},b={x:h.x+h.ux*(u+size)+h.vx*(v+size),y:h.y+h.uy*(u+size)+h.vy*(v+size)};
    return{x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:size,h:size}
   };
   expect(sweepRelation(square(500,500,100),d,room)).toBe('overlap');expect(sweepRelation(square(3000,0,100),d,room)).toBe('touch');expect(sweepRelation(square(3100,0,100),d,room)).toBe('clear');
  }
 });
 it('matches independent rectangle-to-quarter-disc oracle on 1600 randomized rectangles',()=>{
  let seed=91;const rand=(n:number)=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n};
  for(let i=0;i<1600;i++){
   const r={x:rand(8000)-1000,y:rand(5000)-1000,w:rand(1500)+1,h:rand(1500)+1};
   // independently evaluate distance to hinge on intersection with fixed quarter's bounding box.
   const xa=Math.max(r.x,2000),xb=Math.min(r.x+r.w,5000),ya=Math.max(r.y,0),yb=Math.min(r.y+r.h,3000);
   const n=(xa-2000)**2+ya**2,eligible=xa<=xb&&ya<=yb;
   const expected=!eligible||n>9_000_000?'clear':n===9_000_000||xa===xb||ya===yb?'touch':'overlap';
   expect(sweepRelation(r,door,room)).toBe(expected);
  }
 });
 it('does not treat clearance as proof and explicitly fails invalid door, room and zero sizes',()=>{
  const p={room,bed,rug:{x:2000,y:0,w:1000,h:1000},furniture:[],door};
  expect(analyze(p).thicknessCheck).toBe('belowMeasuredGap');
  expect(analyze({...p,door:{...door,thickness:100}}).thicknessCheck).toBe('review');
  expect(analyze({...p,door:{...door,thickness:null}}).thicknessCheck).toBeNull();
  expect(()=>analyze({...p,door:{...door,width:0}})).toThrow();
  expect(()=>analyze({...p,room:{w:0,h:12000}})).toThrow();
  expect(()=>analyze({...p,rug:{...p.rug,h:0}})).toThrow();
  expect(EXAMPLE.rugs.map(r=>analyze({room:EXAMPLE.room,bed:EXAMPLE.bed,rug:r,furniture:[],door:null}).rugInside)).toEqual([true,true]);
 });
});
