import { describe, expect, it } from 'vitest';
import { searchTools } from './toolSearchEngine.js';
import { toolCatalog, industries } from '../data/tool-catalog';
describe('all-site local tool search',()=>{
  it.each([
    ['shipping label','/tools/thermal-label-print-test/'],
    ['4×6','/tools/thermal-label-print-test/'],
    ['100x150','/tools/thermal-label-print-test/'],
    ['commercial cleaning quote','/cleaning/commercial-cleaning-contract-quote/'],
    ['FBA box','/tools/amazon-fba-box-content-converter/'],
    ['food cost calculator','/food-cost-calculator/'],
    ['landlord','/landlord/'],
    ['contractor actual worksheet','/construction/quote-vs-actual/'],
    ['booth rent','/salon/booth-rent-commission-calculator/'],
    ['p7m invoice','/tools/p7m/fatturapa-invoice-reader/'],
  ])('finds %s', (query,href)=>expect(searchTools(toolCatalog,query,20).some(t=>t.href===href)).toBe(true));
  it('ranks exact title above longer titles',()=>expect(searchTools(toolCatalog,'Food Cost Calculator')[0].href).toBe('/food-cost-calculator/'));
  it('returns no entries for empty or unknown terms',()=>{expect(searchTools(toolCatalog,'')).toEqual([]);expect(searchTools(toolCatalog,'qzxqzxqzx')).toEqual([]);});
  it('all industry cards point to catalog entries and unique actual paths',()=>{
    const paths=new Set(toolCatalog.map(t=>t.href));
    expect(paths.size).toBe(toolCatalog.length);
    for(const i of industries){expect(paths.has(i.href)).toBe(true);for(const l of i.links)expect(paths.has(l.href)).toBe(true);}
  });
});
