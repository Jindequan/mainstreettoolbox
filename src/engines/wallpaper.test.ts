import { describe, expect, it } from 'vitest';
import { planWallpaper, toLength, fromLength, type Input, type Plan } from './wallpaper';
const cm=(n:number)=>toLength(n,'cm');
const wall=(width:number,height:number,side=0)=>({width:cm(width),height:cm(height),sideAllowance:cm(side)});
const setup=(overrides:Partial<Input>={}):Input=>({walls:[wall(320,260)],rollWidth:cm(53),rollLength:cm(1000),trim:cm(10),match:'random',repeat:0,alignedStart:false,spare:0,...overrides});
const success=(plan:Plan)=>{expect(plan.ok).toBe(true);if(plan.ok===false) throw Error(plan.message);return plan;};
describe('wallpaper cut plan',()=>{
  it('matches Wallpaper Trader published random match example',()=>{
    const p=success(planWallpaper(setup()));
    expect([p.strips,p.walls[0].length,p.walls[0].capacity,p.baseRolls]).toEqual([7,cm(270),3,3]);
    expect(p.rolls.map(r=>r.remaining)).toEqual([cm(190),cm(190),cm(730)]);
  });
  it('matches Becca Who published multheight straight example',()=>{
    const p=success(planWallpaper(setup({walls:[wall(450,240,5),wall(360,200,5)],rollWidth:cm(52),trim:cm(15),match:'straight',repeat:cm(52)})));
    expect(p.walls.map(w=>[w.count,w.length,w.pitch,w.capacity])).toEqual([[9,cm(255),cm(260),3],[8,cm(215),cm(260),3]]);
    expect([p.baseRolls,p.strips]).toEqual([6,17]);
  });
  it('matches Wells Interiors example strip and roll counts',()=>{
    const p=success(planWallpaper(setup({walls:[wall(1580,265)],rollWidth:cm(52),trim:0,match:'straight',repeat:cm(65)})));
    expect([p.strips,p.walls[0].pitch,p.walls[0].capacity,p.baseRolls]).toEqual([31,cm(325),3,11]);
  });
  it('matches James Dunlop example counts, but uses documented conservative phase model',()=>{
    const p=success(planWallpaper(setup({walls:[wall(350,250)],rollWidth:cm(52),trim:cm(30),match:'straight',repeat:cm(52),spare:1})));
    expect([p.strips,p.walls[0].capacity,p.baseRolls,p.orderRolls]).toEqual([7,3,3,4]);
  });
  it('keeps each corner independent, shares only equivalent cut lengths',()=>{
    const p=success(planWallpaper(setup({walls:[wall(25,200),wall(25,200)],rollWidth:cm(53)})));
    expect(p.strips).toBe(2);expect(p.baseRolls).toBe(1);
    expect(p.rolls[0].cuts.map(c=>c.wall)).toEqual([0,1]);
    expect(success(planWallpaper(setup({walls:[wall(25,200),wall(25,201)]}))).baseRolls).toBe(2);
  });
  it('does not fit a second strip when the roll is short',()=>{
    const input=setup({walls:[wall(100,22)],rollWidth:cm(50),rollLength:cm(67),trim:cm(3),match:'straight',repeat:cm(12)});
    const p=success(planWallpaper(input));
    expect(p.rolls[0].cuts.map(c=>c.start)).toEqual([cm(12)]);
    expect(p.baseRolls).toBe(2);
  });
  it('calculates exact final cut avoiding unnecessary tail repeat',()=>{
    const input=setup({walls:[wall(100,22)],rollWidth:cm(50),rollLength:cm(73),trim:cm(3),match:'straight',repeat:cm(12)});
    const p=success(planWallpaper(input));
    expect(p.baseRolls).toBe(1);expect(p.rolls[0].remaining).toBe(0);
    expect(p.rolls[0].cuts.map(c=>c.start)).toEqual([cm(12),cm(48)]);
    expect(success(planWallpaper({...input,rollLength:cm(73)-1})).baseRolls).toBe(2);
    expect(success(planWallpaper({...input,rollLength:cm(61),alignedStart:true})).baseRolls).toBe(1);
  });
  it('does not invent a half-drop estimate or allow blank/zero repeat',()=>{
    expect(planWallpaper(setup({match:'unsupported'}))).toMatchObject({ok:false,code:'unsupported'});
    expect(planWallpaper(setup({match:'straight',repeat:0}))).toMatchObject({ok:false,code:'invalid'});
    expect(planWallpaper(setup({rollLength:cm(20)}))).toMatchObject({ok:false,code:'too-short'});
    expect(planWallpaper(setup({walls:[wall(0,25)]}))).toMatchObject({ok:false,code:'invalid'});
    expect(planWallpaper(setup({walls:[{...wall(10,20),height:NaN}]}))).toMatchObject({ok:false,code:'invalid'});
    expect(planWallpaper(setup({rollLength:Infinity}))).toMatchObject({ok:false,code:'invalid'});
    expect(planWallpaper(setup({walls:[wall(10000,10)],rollWidth:1}))).toMatchObject({ok:false,code:'too-large'});
  });
  it('preserves micrometres across unit conversions and prices only purchased rolls',()=>{
    for(const v of [1,cm(1),cm(53),cm(1005),25400,124577913]) {
      expect(toLength(Number(fromLength(v,'in').toFixed(8)),'in')).toBe(v);
      expect(toLength(Number(fromLength(v,'cm').toFixed(8)),'cm')).toBe(v);
    }
    const p=success(planWallpaper(setup({spare:1,price:2599})));
    expect([p.orderRolls,p.cost]).toEqual([4,10396]);
  });
  it('keeps every generated roll within physical length and every strip unique',()=>{
    for(let n=1;n<=80;n++) {
      const input=setup({walls:[wall(100+n*7,180+n%13),wall(200+n,180+n%9)],match:'straight',repeat:cm(10+n%55),alignedStart:n%2===0});
      const p=success(planWallpaper(input));
      const identities=p.rolls.flatMap(r=>{
        expect(r.used+r.remaining).toBe(input.rollLength);
        expect(r.remaining).toBeGreaterThanOrEqual(0);
        expect(r.cuts.every((c,i)=>c.start+c.length<=input.rollLength && (!i || r.cuts[i-1].start+r.cuts[i-1].length<=c.start))).toBe(true);
        return r.cuts.map(c=>c.wall+':'+c.strip);
      });
      expect(identities.length).toBe(p.strips);expect(new Set(identities).size).toBe(p.strips);
    }
  });
});
