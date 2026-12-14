import {describe,it,expect} from 'vitest';
import {services,quotePosition,priceText,servicePath} from './homeowner-prices';
import images from './homeowner-images.json';
describe('homeowner price catalog',()=>{
 it('has unique pages with licensed images, sourced scope and valid price scenarios',()=>{
  expect(services.length).toBe(8);
  expect(new Set(services.map(servicePath)).size).toBe(8);
  expect(new Set(services.map(x=>x.seoTitle)).size).toBe(8);
  for(const x of services){expect(x.seoTitle.length).toBeLessThanOrEqual(65);expect(x.seoDescription.length).toBeLessThanOrEqual(160);}
  for(const x of services){expect(x.sources.length).toBeGreaterThanOrEqual(2);expect(images[x.slug.replace(/-cost$/,'') as keyof typeof images]?.license).toBeTruthy();expect(x.scenarios[x.defaultScenario]).toBeTruthy();for(const y of x.scenarios){expect(y.low).toBeGreaterThan(0);expect(y.high).toBeGreaterThanOrEqual(y.low);expect(y.basis).toBeTruthy();expect(quotePosition(y.low,y)).toBe('within');expect(quotePosition(y.high,y)).toBe('within');expect(quotePosition(y.low-1,y)).toBe('below');expect(quotePosition(y.high+1,y)).toBe('above');}}
 });
 it('does not classify empty or invalid quotes',()=>{const x=services[0].scenarios[0];for(const n of [0,-1,NaN,Infinity])expect(quotePosition(n,x)).toBe('invalid');expect(priceText(100,150)).toBe('$100–$150');});
});
