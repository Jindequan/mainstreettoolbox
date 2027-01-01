import { describe, test, expect } from 'vitest';
import { calculatePTO, calendarPeriods, decimal, round, format, reconcileCSV, parseCSV, issueCSV, csvCell, HEADERS, EXAMPLE, type AccrualInput } from './pto';
const baseline: AccrualInput = {
  opening:'12', used:'8', adjustment:'-2', mode:'annual', rate:'78', annualPeriods:'26',
  countMode:'manual', completed:'10', firstEnd:'2026-01-15', through:'2026-10-01', cadence:'biweekly',
  eligibleHours:'120', rounding:'total', places:2, unit:'hours',hoursPerDay:'8',forecast:false,today:'2026-12-31'
};
const calc=(patch:Partial<AccrualInput>={})=>calculatePTO({...baseline,...patch});
const csv=(...rows:string[])=>HEADERS.join(',')+'\n'+rows.join('\n');
describe('PTO balance and policy',()=>{
  test('annual 78 / 26 × 10 = 30; balance 32',()=>{const v=calc();expect(v.earned).toBe(300000n);expect(format(v.balance)).toBe('32');});
  test('annual total and per-period rounding differ',()=>{expect(format(calc({rate:'80',completed:'26'}).earned)).toBe('80');expect(format(calc({rate:'80',completed:'26',rounding:'period'}).earned)).toBe('80.08');});
  test('fixed per period',()=>expect(format(calc({mode:'period',rate:'2.125',completed:'3',places:3}).earned)).toBe('6.375'));
  test('hourly eligible hours x rate',()=>expect(format(calc({mode:'hourly',rate:'0.0417',eligibleHours:'120',places:4}).earned)).toBe('5.004'));
  test('hourly per-period rounding rejected',()=>expect(()=>calc({mode:'hourly',rounding:'period'})).toThrow(/individual period/));
  test('zero completed',()=>expect(format(calc({completed:'0'}).balance)).toBe('2'));
  test('negative balance and opening preserved',()=>expect(format(calc({opening:'-3.25',used:'20',completed:'0'}).balance)).toBe('-25.25'));
  test('day units and workday',()=>{const r=calc({unit:'days',opening:'1.25',rate:'13',annualPeriods:'26',completed:'1',used:'0.5',adjustment:'0',hoursPerDay:'7.5'});expect(format(r.balance)).toBe('1.25');expect(format(r.hoursEquivalent!)).toBe('9.375');});
  test('forecast explicitly enabled',()=>{expect(()=>calc({through:'2027-01-01'})).toThrow(/forecast/);expect(calc({through:'2027-01-01',forecast:true}).forecast).toBe(true);expect(calc({forecast:true}).forecast).toBe(false);});
  test('fixed period rounding half up',()=>{expect(format(calc({mode:'period',rate:'1.005',completed:'2',rounding:'period'}).earned)).toBe('2.02');expect(format(calc({mode:'period',rate:'1.005',completed:'2'}).earned)).toBe('2.01');});
  test.each([{rate:'-1'},{rate:'1e3'},{rate:'1.12345'},{rate:''},{used:'-1'},{opening:'NaN'},{annualPeriods:'0'},{annualPeriods:'3.5'},{completed:'-1'},{completed:'2.5'},{completed:'10001'},{through:'2026-02-30'},{unit:'days',hoursPerDay:'0'},{unit:'days',hoursPerDay:'25'},{places:5}])('rejects invalid %j',p=>expect(()=>calc(p as Partial<AccrualInput>)).toThrow());
  test('decimal exact and no binary drift',()=>{expect(decimal('0.0001','test')).toBe(1n);expect(format(-12345n)).toBe('-1.2345');expect(round(10050n,1n,2)).toBe(10100n);expect(round(-10050n,1n,2)).toBe(-10100n);});
  test('oracle: 500 exact annual cases with rational half-up',()=>{
    for(let rate=1;rate<=20;rate++)for(let divisor=1;divisor<=25;divisor++){
      const units=rate*10000, count=(rate+divisor)%13, n=units*count, d=divisor*100;
      const expected=BigInt(Math.floor((2*n+d)/(2*d))*100);
      expect(calc({rate:String(rate),annualPeriods:String(divisor),completed:String(count)}).earned).toBe(expected);
    }
  });
});
describe('completed period boundaries',()=>{
  test.each([
    ['2026-01-15','2026-01-14','weekly',0],
    ['2026-01-15','2026-01-15','weekly',1],
    ['2026-01-15','2026-01-22','weekly',2],
    ['2026-01-15','2026-01-28','biweekly',1],
    ['2026-01-15','2026-01-29','biweekly',2],
    ['2024-01-31','2024-02-29','monthly',2],
    ['2024-01-30','2024-03-30','monthly',3],
    ['2024-01-30','2024-03-29','monthly',2],
    ['2026-02-28','2026-03-30','monthly',1],
    ['2026-02-28','2026-03-31','monthly',2],
    ['2026-12-15','2027-01-31','semimonthly',4],
    ['2026-12-31','2027-01-14','semimonthly',1],
    ['2026-12-31','2027-01-15','semimonthly',2],
    ['2024-02-15','2024-02-29','semimonthly',2],
    ['2026-03-01','2026-03-15','biweekly',2],
  ] as const)('%s through %s %s -> %d',(a,b,c,n)=>expect(calendarPeriods(a,b,c)).toBe(n));
  test('invalid calendar dates and unsupported 15th/month end rule',()=>{expect(()=>calendarPeriods('2026-02-29','2026-03-01','monthly')).toThrow();expect(()=>calendarPeriods('2026-01-14','2026-02-01','semimonthly')).toThrow();});
  test('calendar count used in balance',()=>expect(format(calc({mode:'period',rate:'4',firstEnd:'2026-01-15',through:'2026-01-29',countMode:'calendar'}).earned)).toBe('8'));
});
describe('ledger reconciliation',()=>{
  test('example mismatch is genuine',()=>{const r=reconcileCSV(EXAMPLE,'0.01');expect(r.map(v=>v.issues.map(i=>i.kind))).toEqual([[],['closing mismatch'],[]]);expect(r[1].difference).toBe(10000n);});
  test('quoted fields, BOM, CRLF and source line numbers',()=>{
    const data='\uFEFF'+HEADERS.join(',')+'\r\n\r\n"2026-01-01","2026-01-15","1","0.25","0","-0.125","1.125"\r\n';const rows=reconcileCSV(data,'0');expect(rows[0].row).toBe(3);expect(rows[0].issues).toEqual([]);
  });
  test('quoted comma and escaped quote handling',()=>expect(parseCSV('a,b\n"x,y","a""b"\n')[1].cells).toEqual(['x,y','a"b']));
  test('malformed quote/header/no rows fail closed',()=>{expect(()=>parseCSV('a,"b')).toThrow();expect(()=>parseCSV('a,"b"c')).toThrow();expect(()=>reconcileCSV('x,y\n1,2','0')).toThrow();expect(()=>reconcileCSV(HEADERS.join(','),'0')).toThrow();});
  test('missing/duplicate/overlap/invalid and continuity',()=>{
    const rows=reconcileCSV(csv(
      '2026-01-01,2026-01-15,0,2,0,0,2',
      '2026-01-16,2026-01-31,3,2,0,0,5',
      '2026-02-02,2026-02-15,5,2,0,0,7',
      '2026-02-02,2026-02-15,5,2,0,0,7',
      '2026-02-10,2026-02-20,7,2,0,0,9',
      '2026-02-21,2026-02-30,9,2,0,0,11'
    ),'0');
    expect(rows[1].issues.map(i=>i.kind)).toContain('opening mismatch');expect(rows[2].issues.map(i=>i.kind)).toEqual(expect.arrayContaining(['gap','duplicate','overlap']));
    expect(rows[3].issues.map(i=>i.kind)).toContain('duplicate');expect(rows[4].issues.map(i=>i.kind)).toContain('overlap');expect(rows[5].issues.map(i=>i.kind)).toContain('invalid');
  });
  test('unordered rows compared chronologically, output original order',()=>{
    const r=reconcileCSV(csv('2026-01-16,2026-01-31,1,1,0,0,2','2026-01-01,2026-01-15,0,1,0,0,1'),'0');expect(r.every(a=>!a.issues.length)).toBe(true);expect(r[0].row).toBe(2);
  });
  test('tolerance boundary exact',()=>{
    const r=reconcileCSV(csv('2026-01-01,2026-01-31,0,1,0,0,1.01','2026-02-01,2026-02-28,1.02,0,0,0,1.0301'),'0.01');expect(r[0].issues).toEqual([]);expect(r[1].issues.map(i=>i.kind)).toEqual(['closing mismatch']);
  });
  test('incomplete columns and injection remain invalid, raw unsafe text never exported',()=>{
    const r=reconcileCSV(csv('2026-01-01,2026-01-15,=HYPERLINK("evil"),2,0,0,2'.replace('=HYPERLINK("evil")','=1+1'),'2026-01-16,2026-01-31,0,2,0,0'),'0');
    expect(r.every(x=>x.issues.some(i=>i.kind==='invalid'))).toBe(true);const out=issueCSV(r);expect(out).not.toContain('=1+1');expect(out).toContain('Invalid opening.');
    expect(csvCell('=1+1')).toBe('"\'=1+1"');expect(csvCell('  @SUM(1)')).toBe('"\'  @SUM(1)"');expect(csvCell('-3.25')).toBe('"-3.25"');expect(csvCell('a"b')).toBe('"a""b"');
  });
  test('rejects huge files and too many records',()=>{expect(()=>parseCSV('a'.repeat(500001))).toThrow();expect(()=>parseCSV('a\n'.repeat(1002))).toThrow();});
  test('no negative earned/used; adjustment is signed',()=>{const r=reconcileCSV(csv('2026-01-01,2026-01-15,-2,4,1,-1,0','2026-01-16,2026-01-31,0,-1,-1,0,0'),'0');expect(r[0].issues).toEqual([]);expect(r[1].issues).toHaveLength(2);});
  test('a gap can have no balance arithmetic mismatch',()=>{const r=reconcileCSV(csv('2026-01-01,2026-01-15,0,1,0,0,1','2026-01-17,2026-01-31,1,1,0,0,2'),'0');expect(r[1].issues.map(i=>i.kind)).toEqual(['gap']);});
});
