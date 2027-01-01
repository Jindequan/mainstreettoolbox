import {describe,it,expect} from 'vitest';
import {UNITS,EXAMPLE,GRID_CAP,parseLength,inputLength,exactMM,validateBed,pointAllowed,staggerStep,calculatePlantLayout,positionsCSV,packEstimate,type Unit,type Bed,type Point} from './plantSpacing';
const cm=(n:number)=>n*UNITS.cm,mm=(n:number)=>n*UNITS.mm;
const b=(overrides:Partial<Bed>={}):Bed=>({...EXAMPLE,...overrides});
const pt=(x:number,y:number):Point=>({x:cm(x),y:cm(y)});
describe('actual plant center geometry',()=>{
 it('exact unit conversions and invalid decimals; round trips integer nanometres in every unit',()=>{
  expect(parseLength('1','ft')).toBe(304800000);expect(parseLength('12','in')).toBe(304800000);expect(parseLength('30.48','cm')).toBe(304800000);expect(parseLength('.3048','m')).toBe(304800000);expect(parseLength('304.8','mm')).toBe(304800000);
  for(const x of ['','-1','1e3','NaN','Infinity','0','0.00001','1000001'])expect(parseLength(x,'mm')).toBeNull();
  expect(parseLength('0','cm',true)).toBe(0);
  let seed=17;for(let i=0;i<500;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const n=1_000_000+seed;for(const unit of Object.keys(UNITS) as Unit[])expect(parseLength(inputLength(n,unit),unit)).toBe(n);}
  expect(exactMM(1234567890)).toBe('1234.56789');
 });
 it('known rectangular grid with actual centers, including exact boundary contact',()=>{
  const l=calculatePlantLayout(b({pattern:'square'}));expect(l.points).toHaveLength(32);expect(l.points[0]).toEqual(pt(15,15));expect(l.points.at(-1)).toEqual(pt(105,225));
  const zero=calculatePlantLayout(b({width:cm(30),height:cm(30),edge:0,spacing:cm(30),pattern:'square'}));expect(zero.points).toEqual([pt(0,0),pt(30,0),pt(0,30),pt(30,30)]);
 });
 it('staggered rows compare both directions and never fall below entered center distance',()=>{
  const l=calculatePlantLayout(b());expect(l.alternatives).toEqual({across:32,along:30});expect(l.direction).toBe('across');expect(l.points).toHaveLength(32);
  for(const spacing of [1_000_001,300000000,1000000001,999999999999]){
   const s=BigInt(spacing),a=BigInt(Math.floor(spacing/2)),step=BigInt(staggerStep(spacing));expect(a*a+step*step>=s*s).toBe(true);expect(a*a+(step-1n)**2n<s*s).toBe(true);
  }
  expect(calculatePlantLayout(b({direction:'along'})).points).toHaveLength(30);
 });
 it('L-shaped notch exclusions and Euclidean concave corner clearance',()=>{
  const l=b({shape:'l',notchWidth:cm(40),notchHeight:cm(70),edge:cm(10),pattern:'square'});
  expect(pointAllowed(l,pt(81,171))).toBe(false);expect(pointAllowed(l,pt(80,170))).toBe(false);expect(pointAllowed(l,pt(70,220))).toBe(true);expect(pointAllowed(l,pt(71,220))).toBe(false);
  expect(pointAllowed(l,pt(74,162))).toBe(true); // 6-8-10 corner distance
  expect(pointAllowed(l,pt(75,162))).toBe(false);expect(pointAllowed(l,pt(100,160))).toBe(true);expect(pointAllowed(l,pt(100,161))).toBe(false);
  const noClear={...l,edge:0};expect(pointAllowed(noClear,pt(80,170))).toBe(true);expect(pointAllowed(noClear,pt(100,170))).toBe(true);expect(pointAllowed(noClear,pt(80,210))).toBe(true);expect(pointAllowed(noClear,pt(81,171))).toBe(false);
  expect(validateBed({...l,notchWidth:l.width})).not.toEqual([]);
 });
 it('obstacle interior, all four edges and round corner clearance',()=>{
  const bo=b({edge:0,obstacle:{x:cm(30),y:cm(60),w:cm(30),h:cm(40)},obstacleClearance:cm(10)});
  for(const p of [[20,80],[70,80],[45,50],[45,110],[24,52],[66,108]])expect(pointAllowed(bo,pt(p[0],p[1]))).toBe(true);
  for(const p of [[21,80],[69,80],[45,51],[45,109],[25,52],[65,108],[30,60],[45,80]])expect(pointAllowed(bo,pt(p[0],p[1]))).toBe(false);
  const zero={...bo,obstacleClearance:0};expect(pointAllowed(zero,pt(30,60))).toBe(false);expect(pointAllowed(zero,pt(29,60))).toBe(true);
  expect(validateBed({...bo,shape:'l',notchWidth:cm(40),notchHeight:cm(70),obstacle:{x:cm(75),y:cm(160),w:cm(25),h:cm(25)}})).not.toEqual([]);
  expect(validateBed({...bo,obstacle:{x:cm(119),y:0,w:cm(2),h:cm(2)}})).not.toEqual([]);
 });
 it('zero centers is valid, grid cap refuses without truncation, exact cap accepted',()=>{
  expect(calculatePlantLayout(b({width:mm(10),height:mm(10),edge:mm(6)})).points).toEqual([]);
  expect(calculatePlantLayout(b({width:mm(49),height:mm(99),spacing:mm(1),edge:0,pattern:'square'})).points).toHaveLength(GRID_CAP);
  expect(()=>calculatePlantLayout(b({width:mm(50),height:mm(99),spacing:mm(1),edge:0,pattern:'square'}))).toThrow(/No positions were truncated/);
  expect(()=>calculatePlantLayout(b({spacing:0}))).toThrow(/spacing/);
 });
 it('CSV preserves actual source coordinates and pack round-up uses exact cents',()=>{
  const l=calculatePlantLayout(b({pattern:'square'})),rows=positionsCSV(l,'in').trim().split('\r\n');expect(rows).toHaveLength(l.points.length+1);expect(rows[1].split(',').slice(0,3)).toEqual(['1','150','150']);
  expect(packEstimate(32,'6','12.34')).toEqual({packs:6,costCents:7404n});expect(packEstimate(0,'6','0')).toEqual({packs:0,costCents:0n});expect(packEstimate(32,'','')).toBeNull();expect(()=>packEstimate(32,'0','1')).toThrow();expect(()=>packEstimate(32,'6','1.001')).toThrow();expect(()=>packEstimate(32,'6','-1')).toThrow();
 });
 it('200 seeded cases checked against independent geometric and lattice enumeration',()=>{
  let seed=93143;const rand=(n:number)=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n};
  for(let t=0;t<200;t++){const width=cm(20+rand(70)),height=cm(20+rand(70)),shape=t%2?'l':'rect',notchWidth=cm(4+rand(7)),notchHeight=cm(4+rand(7)),spacing=cm(8+rand(11)),edge=cm(rand(9)),obstacle=t%3===0?{x:cm(2),y:cm(2),w:cm(4),h:cm(5)}:undefined,obstacleClearance=cm(rand(5)),pattern=t%3?'triangle':'square',direction=t%5?'across':'along';
   const p=b({width,height,shape,notchWidth,notchHeight,spacing,edge,obstacle,obstacleClearance,pattern,direction}),l=calculatePlantLayout(p);
   const dist=(x:number,y:number,ax:number,ay:number,bx:number,by:number)=>{const vx=bx-ax,vy=by-ay,den=vx*vx+vy*vy,u=den?Math.min(1,Math.max(0,((x-ax)*vx+(y-ay)*vy)/den)):0;return Math.hypot(x-ax-u*vx,y-ay-u*vy)};
   const poly=p.shape==='rect'?[[0,0],[width,0],[width,height],[0,height]]:[[0,0],[width,0],[width,height-notchHeight],[width-notchWidth,height-notchHeight],[width-notchWidth,height],[0,height]];
   const allowed=(x:number,y:number)=>{if(x<0||y<0||x>width||y>height||(shape==='l'&&x>width-notchWidth&&y>height-notchHeight))return false;
    if(Math.min(...poly.map((a,i)=>dist(x,y,a[0],a[1],poly[(i+1)%poly.length][0],poly[(i+1)%poly.length][1])))+1e-5<edge)return false;
    if(obstacle){const dx=Math.max(obstacle.x-x,0,x-obstacle.x-obstacle.w),dy=Math.max(obstacle.y-y,0,y-obstacle.y-obstacle.h);if(dx===0&&dy===0||Math.hypot(dx,dy)+1e-5<obstacleClearance)return false;}return true};
   const across=l.direction==='across',U=across?width:height,V=across?height:width,step=pattern==='square'?spacing:Math.ceil(Math.sqrt(spacing**2-Math.floor(spacing/2)**2)),expected:Point[]=[];
   for(let j=0,v=edge;v<=V-edge;v+=step,j++)for(let u=edge+(pattern==='triangle'&&j%2?Math.floor(spacing/2):0);u<=U-edge;u+=spacing){const x=across?u:v,y=across?v:u;if(allowed(x,y))expected.push({x,y});}
   expected.sort((a,b)=>a.y-b.y||a.x-b.x);expect(l.points).toEqual(expected);
   for(let i=0;i<l.points.length;i++)for(let j=0;j<i;j++)expect(Math.hypot(l.points[i].x-l.points[j].x,l.points[i].y-l.points[j].y)+1e-5).toBeGreaterThanOrEqual(spacing);
  }
 });
});
