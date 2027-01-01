import { describe, expect, it } from 'vitest';
import snow from './index';
import { snowHandQuote, SNOW_HAND_FIELDS, isPrivateSnowField, isSnowCustomerQuote, snowCustomerQuoteText } from './cost';
const mode = 'hand', slug = snow.slug;
const valid = {mode, handMinutes:'45', handRate:'60', handMinimum:'50', handDeice:'12.34', handLength:'24.5', handWidth:'10'};
describe('user-rate hand shoveling quotes', () => {
  it('computes line items, adds only minimum shortfall and separates deicing',()=>{
    const result=snow.compute(valid,[],snow.params);
    expect(result.primary.value).toBe('$62.34 per visit');
    expect(result.secondary).toEqual([
      {label:'Shoveling labor',value:'$45.00'},
      {label:'Minimum-fee adjustment',value:'$5.00'},
      {label:'De-icing',value:'$12.34'},
      {label:'Approx. rectangular area',value:'245.00 sq ft'}
    ]);
    expect(snowCustomerQuoteText(result,true)).toBe('Hand shoveling quote\nShoveling labor: $45.00\nMinimum-fee adjustment: $5.00\nDe-icing: $12.34\nApprox. rectangular area: 245.00 sq ft\nTotal before tax: $62.34 per visit');
  });
  it('rounds exact half cents nearest, and uses the rounded labor to compare minimum',()=>{
    const v = {...valid, handMinutes:'1', handRate:'0.30',handMinimum:'0.03',handDeice:'0.02'};
    const result = snowHandQuote(v);
    expect(result.secondary?.slice(0,3).map(x=>x.value)).toEqual(['$0.01','$0.02','$0.02']);
    expect(result.primary.value).toBe('$0.05 per visit');
    expect(snowHandQuote({...v,handRate:'0.29',handMinimum:'',handDeice:''}).primary.value).toBe('$0.00 per visit');
  });
  it('optional blank fees/area; area does not affect charge',()=>{
    const v={...valid,handMinimum:'',handDeice:'',handLength:'',handWidth:''};
    expect(snowHandQuote(v).primary.value).toBe('$45.00 per visit');
    expect(snowHandQuote(v).secondary).toHaveLength(3);
    expect(snowHandQuote({...v,handLength:'10000',handWidth:'10000'}).primary.value).toBe('$45.00 per visit');
  });
  it('rejects malformed, negative, overflow, incomplete and zero dimension inputs',()=>{
    for (const field of SNOW_HAND_FIELDS) for(const value of ['-1','Infinity','NaN','1e5','abc','9999999999999999999999']) {
      expect(snowHandQuote({...valid,[field]:value}).verdict.level).toBe('bad');
    }
    for (const overrides of [{handMinutes:'0'},{handMinutes:''},{handMinutes:'1441'},{handRate:''},{handRate:'100001'},{handRate:'12.001'},{handDeice:'1.001'},{handLength:'0'},{handWidth:''}]) {
      const result=snowHandQuote({...valid,...overrides});
      expect(result.verdict.level).toBe('bad');
      expect(snowCustomerQuoteText(result,true)).toBe('');
    }
  });
  it('does not share manual or cost data in URLs; customer text never includes internal costs',()=>{
    expect(isSnowCustomerQuote(slug,valid)).toBe(true);
    for(const field of SNOW_HAND_FIELDS) expect(isPrivateSnowField(slug,field,'1')).toBe(true);
    expect(isPrivateSnowField(slug,'mode','hand')).toBe(true);
    const r=snowHandQuote({...valid, laborRate:'12345.67', targetMargin:'99.99',materials:'1234'});
    expect(JSON.stringify(r)).not.toContain('12345.67');
    const cost=snow.compute({mode:'cost',siteMinutes:'90',travelMinutes:'20',laborRate:'25',materials:'8',otherCosts:'0',targetMargin:'30'},[],snow.params);
    expect(snowCustomerQuoteText(cost,false)).toBe('Snow removal service\n$76.91 per visit');
  });
  it('checks 600 integer-cent/minute independent oracles',()=>{
    for(let i=1;i<=600;i++){
      const mins=i%241+1, hourly=(i*137)%10001, min=(i*79)%16000, deice=(i*13)%1000;
      const v={handMinutes:String(mins),handRate:(hourly/100).toFixed(2),handMinimum:(min/100).toFixed(2),handDeice:(deice/100).toFixed(2)};
      const expected=Math.max(Math.floor((hourly*mins*2+60)/120),min)+deice;
      const r=snowHandQuote(v);
      expect(r.primary.value).toBe('$'+(expected/100).toFixed(2)+' per visit');
    }
  });
});
