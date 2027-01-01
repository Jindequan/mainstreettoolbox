/** Fixed-point PTO arithmetic, independent of browser locale, payroll vendors and employment rules. */
export const SCALE = 10000n;
export const MAX_ROWS = 1000;
export const MAX_CSV_CHARS = 500000;
const DAY = 86400000;
export const HEADERS = ['period_start','period_end','opening','earned','used','adjustment','closing'] as const;
export const EXAMPLE = 'period_start,period_end,opening,earned,used,adjustment,closing\n2026-11-01,2026-11-14,12,4,2,0,14\n2026-11-15,2026-11-28,14,4,3,0,16\n2026-11-29,2026-12-12,16,4,1,-1,18';
export function decimal(value: string, label: string, signed = false): bigint {
  const v = value.trim();
  if (!/^[+-]?(?:\d{1,7}(?:\.\d{1,4})?|\.\d{1,4})$/.test(v)) throw Error(label + ' must be a decimal with up to four places.');
  const negative = v.startsWith('-');
  const [whole, fraction = ''] = v.replace(/^[+-]/,'').split('.');
  const n = BigInt(whole || '0') * SCALE + BigInt(fraction.padEnd(4,'0') || '0');
  if (negative && !signed && n !== 0n) throw Error(label + ' cannot be negative.');
  return negative ? -n : n;
}
export function format(n: bigint, places = 4): string {
  const negative = n < 0n;
  const a = negative ? -n : n;
  const frac = (a % SCALE).toString().padStart(4,'0').slice(0,places).replace(/0+$/,'');
  return (negative ? '-' : '') + (a / SCALE).toString() + (frac ? '.' + frac : '');
}
export function round(n: bigint, d: bigint, places: number): bigint {
  if (d <= 0n || !Number.isInteger(places) || places < 0 || places > 4) throw Error('Invalid rounding rule.');
  const step = 10n ** BigInt(4 - places), denominator = d * step;
  const abs = n < 0n ? -n : n;
  const rounded = (2n * abs + denominator) / (2n * denominator) * step;
  return n < 0n ? -rounded : rounded;
}
function dateValue(v: string, label: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || v < '1900-01-01' || v > '2199-12-31') throw Error(label + ' must be a valid date (1900–2199).');
  const ms = Date.parse(v + 'T00:00:00Z');
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0,10) !== v) throw Error(label + ' must be a valid date.');
  return ms;
}
export function dateISO(ms: number): string {return new Date(ms).toISOString().slice(0,10);}
export function localToday(d = new Date()): string {
  return String(d.getFullYear()).padStart(4,'0')+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
type Cadence = 'weekly'|'biweekly'|'monthly'|'semimonthly';
export function calendarPeriods(firstEnd: string, through: string, cadence: Cadence): number {
  const first = dateValue(firstEnd,'First period end'), end = dateValue(through,'Through date');
  const f = new Date(first);
  const day = f.getUTCDate();
  const lastOf = (year:number, month:number) => new Date(Date.UTC(year,month+1,0)).getUTCDate();
  const last = day === lastOf(f.getUTCFullYear(),f.getUTCMonth());
  if (cadence === 'semimonthly' && day !== 15 && !last) throw Error('Twice-monthly periods must end on the 15th or month-end.');
  if (!['weekly','biweekly','monthly','semimonthly'].includes(cadence)) throw Error('Choose a valid period schedule.');
  if (end < first) return 0;
  if (cadence === 'weekly' || cadence === 'biweekly') return Math.floor((end-first)/(DAY*(cadence==='weekly'?7:14)))+1;
  let total = 0;
  for (let i=0;i<7200;i++) {
    let cursor: number;
    if (cadence==='monthly') {
      const m=f.getUTCMonth()+i, y=f.getUTCFullYear();
      cursor=Date.UTC(y,m,last?lastOf(y,m):Math.min(day,lastOf(y,m)));
    } else {
      const step=i+(day===15?0:1), m=f.getUTCMonth()+Math.floor(step/2), y=f.getUTCFullYear();
      cursor=Date.UTC(y,m,step%2===0?15:lastOf(y,m));
    }
    if(cursor>end) break;
    total++;
  }
  return total;
}
export type AccrualInput = {
  opening:string; used:string; adjustment:string;
  mode:'annual'|'period'|'hourly'; rate:string;
  annualPeriods:string; countMode:'manual'|'calendar'; completed:string;
  firstEnd:string; through:string; cadence:Cadence; eligibleHours:string;
  rounding:'period'|'total'; places:number;
  unit:'hours'|'days'; hoursPerDay:string; forecast:boolean; today:string;
};
export function calculatePTO(v:AccrualInput){
  const opening=decimal(v.opening,'Opening balance',true), used=decimal(v.used,'PTO used'), adjustment=decimal(v.adjustment,'Adjustment',true), rate=decimal(v.rate,'Accrual rate');
  if(!['annual','period','hourly'].includes(v.mode) || !['hours','days'].includes(v.unit) || !['period','total'].includes(v.rounding)) throw Error('Choose a valid calculation policy.');
  if(!Number.isInteger(v.places)||v.places<0||v.places>4) throw Error('Choose 0–4 decimal places.');
  const today=dateValue(v.today,'Today'), through=dateValue(v.through,'Through date');
  if(through>today&&!v.forecast) throw Error('For a future date, enable forecast.');
  const workday=v.unit==='days'?decimal(v.hoursPerDay,'Hours per day'):0n;
  if(v.unit==='days'&&(workday<=0n||workday>24n*SCALE))throw Error('Hours per day must be greater than 0 and no more than 24.');
  // All entered opening/usage/adjustment/rate amounts use the chosen unit. Eligible hours always use actual hours.
  let count:number|null=null, earned:bigint, rawNumerator:bigint, rawDenominator=1n;
  if(v.mode==='hourly'){
    const eligible=decimal(v.eligibleHours,'Eligible hours worked');
    if(v.rounding==='period')throw Error('Per-period rounding requires individual period hours; use total rounding here.');
    rawNumerator=rate*eligible;rawDenominator=SCALE;
    earned=round(rawNumerator,rawDenominator,v.places);
  }else{
    if(v.countMode==='manual'){
      if(!/^\d{1,5}$/.test(v.completed.trim()))throw Error('Completed periods must be a whole number from 0 to 10000.');
      count=Number(v.completed);if(count>10000)throw Error('Completed periods must not exceed 10000.');
    }else if(v.countMode==='calendar'){
      count=calendarPeriods(v.firstEnd,v.through,v.cadence);
    }else throw Error('Choose a completed period method.');
    let perDen=1n;
    if(v.mode==='annual'){
      if(!/^\d{1,3}$/.test(v.annualPeriods.trim())||Number(v.annualPeriods)<1||Number(v.annualPeriods)>366)throw Error('Periods per year must be a whole number from 1 to 366.');
      perDen=BigInt(v.annualPeriods);
    }
    rawNumerator=rate*BigInt(count);rawDenominator=perDen;
    earned=v.rounding==='period'?round(rate,perDen,v.places)*BigInt(count):round(rawNumerator,rawDenominator,v.places);
  }
  const balance=opening+earned-used+adjustment;
  return {opening,earned,used,adjustment,balance,count,forecast:through>today,unit:v.unit,hoursEquivalent:v.unit==='days'?round(balance*workday,SCALE,4):null};
}
type RecordCSV={row:number; cells:string[]};
export function parseCSV(text:string):RecordCSV[]{
  if(text.length>MAX_CSV_CHARS)throw Error('CSV is too large (maximum 500,000 characters).');
  let s=text.replace(/^\uFEFF/,''),field='',cells:string[]=[],rows:RecordCSV[]=[],quoted=false,closed=false,line=1,row=1;
  const pushField=()=>{cells.push(field);field='';closed=false;};
  const pushRow=()=>{pushField();if(cells.some(c=>c.trim()))rows.push({row,cells});cells=[];if(rows.length>MAX_ROWS+1)throw Error('CSV supports up to 1,000 periods.');};
  for(let i=0;i<s.length;i++){
    const c=s[i];
    if(quoted){
      if(c==='"'){if(s[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}
      else{field+=c;if(c==='\n')line++;}
      continue;
    }
    if(c==='\r'||c==='\n'){
      if(c==='\r'&&s[i+1]==='\n')i++;
      pushRow();line++;row=line;continue;
    }
    if(c===','){pushField();continue;}
    if(closed)throw Error('Unexpected character after quoted CSV field on row '+row+'.');
    if(c==='"'){if(field.length)throw Error('Unexpected quote on CSV row '+row+'.');quoted=true;continue;}
    field+=c;
  }
  if(quoted)throw Error('Unclosed quoted CSV field on row '+row+'.');
  if(field.length||cells.length||closed)pushRow();
  return rows;
}
export type Issue='invalid'|'duplicate'|'overlap'|'gap'|'opening mismatch'|'closing mismatch';
export type LedgerRow={row:number; start:string;end:string;opening:bigint|null;earned:bigint|null;used:bigint|null;adjustment:bigint|null;closing:bigint|null;expected:bigint|null;difference:bigint|null;issues:{kind:Issue;message:string}[]};
export function reconcileCSV(text:string,toleranceText:string):LedgerRow[]{
  const tolerance=decimal(toleranceText,'Tolerance');
  if(tolerance>SCALE)throw Error('Tolerance must be between 0 and 1 unit.');
  const [header,...data]=parseCSV(text);
  if(!header||header.cells.length!==HEADERS.length||!HEADERS.every((h,i)=>header.cells[i].trim().toLowerCase()===h))throw Error('Use exactly the seven template columns, in order.');
  if(!data.length)throw Error('Add at least one pay period.');
  const mapped=data.map(({row,cells})=>{
    const out:LedgerRow={row,start:'',end:'',opening:null,earned:null,used:null,adjustment:null,closing:null,expected:null,difference:null,issues:[]};
    let start:number|null=null,end:number|null=null;
    const add=(kind:Issue,message:string)=>out.issues.push({kind,message});
    if(cells.length!==HEADERS.length){add('invalid','Expected seven cells.');return{out,start,end};}
    try{start=dateValue(cells[0].trim(),'Period start');out.start=dateISO(start);}catch{add('invalid','Invalid period start.');}
    try{end=dateValue(cells[1].trim(),'Period end');out.end=dateISO(end);}catch{add('invalid','Invalid period end.');}
    if(start!==null&&end!==null&&end<start){add('invalid','Period ends before it starts.');start=null;end=null;}
    for(const [i,key] of ['opening','earned','used','adjustment','closing'].entries()){
      const k=key as 'opening'|'earned'|'used'|'adjustment'|'closing';
      try{out[k]=decimal(cells[i+2],k,k==='opening'||k==='adjustment'||k==='closing');}catch{add('invalid','Invalid '+k+'.');}
    }
    if(out.opening!==null&&out.earned!==null&&out.used!==null&&out.adjustment!==null&&out.closing!==null){
      out.expected=out.opening+out.earned-out.used+out.adjustment;
      out.difference=out.closing-out.expected;
      if(abs(out.difference)>tolerance)add('closing mismatch','Reported closing differs from calculated closing.');
    }
    return{out,start,end};
  });
  const ordered=mapped.filter(r=>r.start!==null&&r.end!==null).sort((a,b)=>a.start!-b.start!||a.end!-b.end!||a.out.row-b.out.row);
  const groups=new Map<string,typeof ordered>();
  for(const r of ordered){const key=r.start+':'+r.end;const group=groups.get(key)||[];group.push(r);groups.set(key,group);}
  for(const group of groups.values())if(group.length>1)for(const r of group)r.out.issues.push({kind:'duplicate',message:'Duplicate date range.'});
  let prev:typeof ordered[number]|undefined;
  for(const r of ordered){
    if(prev){
      if(r.start!<=prev.end!){
        if(r.start!==prev.start||r.end!==prev.end){
          r.out.issues.push({kind:'overlap',message:'Period overlaps row '+prev.out.row+'.'});
          if(!prev.out.issues.some(i=>i.kind==='overlap'))prev.out.issues.push({kind:'overlap',message:'Period overlaps row '+r.out.row+'.'});
        }
      }else if(r.start!>prev.end!+DAY){
        r.out.issues.push({kind:'gap',message:'Missing dates '+dateISO(prev.end!+DAY)+' to '+dateISO(r.start!-DAY)+'.'});
      }else if(!prev.out.issues.some(i=>i.kind==='duplicate'||i.kind==='overlap')&&!r.out.issues.some(i=>i.kind==='duplicate'||i.kind==='overlap')&&prev.out.closing!==null&&r.out.opening!==null&&abs(r.out.opening-prev.out.closing)>tolerance){
        r.out.issues.push({kind:'opening mismatch',message:'Opening differs from row '+prev.out.row+' closing.'});
      }
    }
    if(!prev||r.end!>prev.end!)prev=r;
  }
  return mapped.map(r=>r.out);
}
const abs=(n:bigint)=>n<0n?-n:n;
// Never export raw CSV cells. Escape all fields and neutralize any formula-like text.
export function csvCell(value:string):string{
  const safe=/^[\s\uFEFF]*[=+@-]/.test(value)&&!/^[-+]?\d+(\.\d+)?$/.test(value)? "'"+value:value;
  return '"'+safe.replace(/"/g,'""')+'"';
}
export function issueCSV(rows:LedgerRow[]):string{
  const header=['source_row','period_start','period_end','expected_closing','reported_closing','difference','issue','detail'];
  const lines=[header,...rows.flatMap(r=>r.issues.map(i=>[String(r.row),r.start,r.end,r.expected===null?'':format(r.expected),r.closing===null?'':format(r.closing),r.difference===null?'':format(r.difference),i.kind,i.message]))];
  return lines.map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';
}
