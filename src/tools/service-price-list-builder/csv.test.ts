import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import tool from './index';
import { priceListCSV, priceListCSVCell } from './csv';
describe('price list CSV',()=>{
  it('matches price list display and drops the same incomplete rows',()=>{
    const v={salonName:'Example, LLC'},rows=[{service:'Cut "classic"',duration:60,price:45.12},{service:'',duration:1,price:4},{service:'No price',duration:2,price:0}];
    const r=tool.compute(v,rows,tool.params);
    expect(r.doc?.rows).toEqual([{name:'Cut "classic"',detail:'60 min',value:'$45.12'}]);
    expect(priceListCSV(v,rows)).toBe('\ufeff"Business name","Service","Duration (min)","Price (USD)"\r\n"Example, LLC","Cut ""classic""","60","45.12"\r\n');
  });
  it('quotes commas, quotes and embedded newlines',()=>{
    expect(priceListCSVCell('one,two\n"three"')).toBe('"one,two\n""three"""');
  });
  it('neutralizes formulas, even after whitespace/control prefixes',()=>{
    for (const v of ['=2+2','+SUM(A1)','-1+2','@cmd','  =SUM(A1)','\t=cmd','\r+cmd','\nanything','\u200b@cmd','\ufeff=cmd','＝cmd','＋cmd','－cmd','＠cmd'])
      expect(priceListCSVCell(v)).toBe('"\''+v+'"');
    const csv=priceListCSV({salonName:'=cmd'},[{service:'  @cmd',duration:'+cmd',price:12}]);
    expect(csv).toContain('"\'=cmd","\'  @cmd","\'+cmd","12.00"');
  });
  it('the distinct free sample is produced using the existing public free preset only',()=>{
    const sample=readFileSync(new URL('../../../public/templates/free-handyman-price-list.csv',import.meta.url),'utf8');
    expect(sample).toBe(priceListCSV({salonName:'Example Handyman'},tool.rows!.presets!.handyman));
  });
});
