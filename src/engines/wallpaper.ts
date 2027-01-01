// Lengths are integer micrometres, so unit conversions do not change strip counts.
export type Unit = 'cm' | 'in';
export type Match = 'random' | 'straight' | 'unsupported';
export const MAX_WALLS = 24;
const MAX_LENGTH = 1_000_000_000; // 1 km, far above residential measurements
const MAX_STRIPS = 2000;
const MAX_ROLLS = 300;
export function toLength(value: number, unit: Unit): number {
  return Math.round(value * (unit === 'cm' ? 10000 : 25400));
}
export function fromLength(value: number, unit: Unit): number {
  return value / (unit === 'cm' ? 10000 : 25400);
}
export type Wall = { width: number; height: number; sideAllowance: number };
export type Input = {
  walls: Wall[]; rollWidth: number; rollLength: number; trim: number;
  match: Match; repeat: number; alignedStart: boolean; spare: number; price?: number;
};
export type Cut = { wall: number; strip: number; start: number; length: number };
export type Roll = { cuts: Cut[]; reserve: number; used: number; remaining: number };
export type WallPlan = { wall: number; count: number; length: number; pitch: number; capacity: number };
export type Plan = {
  ok: true; walls: WallPlan[]; rolls: Roll[]; strips: number; reserve: number;
  baseRolls: number; spareRolls: number; orderRolls: number; cost?: number;
} | { ok: false; message: string; code: 'invalid' | 'unsupported' | 'too-large' | 'too-short' };
const error = (code: Extract<Plan,{ok:false}>['code'], message: string): Plan => ({ ok:false, code, message });
const length = (x: number, allowZero = false) => Number.isSafeInteger(x) && x >= (allowZero ? 0 : 1) && x <= MAX_LENGTH;

export function planWallpaper(input: Input): Plan {
  if (input.match === 'unsupported') return error('unsupported', 'Half-drop, offset, unknown matches and pre-cut murals need the supplier’s cutting instructions. No reliable roll estimate is available here.');
  if (input.match !== 'random' && input.match !== 'straight') return error('invalid', 'Choose a supported pattern match.');
  if (!Array.isArray(input.walls) || input.walls.length < 1 || input.walls.length > MAX_WALLS ||
      !length(input.rollWidth) || !length(input.rollLength) || !length(input.trim,true) ||
      !Number.isSafeInteger(input.spare) || input.spare < 0 || input.spare > 50 ||
      (input.price !== undefined && (!Number.isSafeInteger(input.price) || input.price < 0 || input.price > 100_000_000))) {
    return error('invalid', 'Enter valid roll dimensions, trim allowance, walls and spare rolls.');
  }
  if (input.match === 'straight' && !length(input.repeat)) return error('invalid', 'Enter the positive vertical pattern repeat from the label.');
  const reserve = input.match === 'straight' && !input.alignedStart ? input.repeat : 0;
  const wallPlans: WallPlan[] = [];
  let strips = 0;
  // Group equal cut heights only. Different heights are not assumed to reuse offcuts.
  const groups = new Map<number, WallPlan[]>();
  for (const [wall, item] of input.walls.entries()) {
    if (!length(item.width) || !length(item.height) || !length(item.sideAllowance,true)) return error('invalid', 'Enter a positive width and height for every wall and a non-negative side allowance.');
    const count = Math.ceil((item.width + item.sideAllowance) / input.rollWidth);
    const cutLength = item.height + input.trim;
    const pitch = input.match === 'straight' ? Math.ceil(cutLength / input.repeat) * input.repeat : cutLength;
    const available = input.rollLength - reserve - cutLength;
    if (available < 0) return error('too-short', `Wall ${wall+1}: a full strip plus the selected starting allowance does not fit this roll. Verify roll length, trim and pattern position with your supplier.`);
    const capacity = 1 + Math.floor(available / pitch);
    strips += count;
    if (strips > MAX_STRIPS) return error('too-large', 'This project exceeds the printable plan limit. Split it into smaller areas.');
    const p = { wall, count, length: cutLength, pitch, capacity };
    wallPlans.push(p);
    const group = groups.get(cutLength) ?? [];
    group.push(p);
    groups.set(cutLength, group);
  }
  const rolls: Roll[] = [];
  for (const group of groups.values()) {
    const {length: cutLength, pitch, capacity} = group[0];
    const cuts = group.flatMap(p => Array.from({length:p.count}, (_, i) => ({wall:p.wall, strip:i+1})));
    if (rolls.length + Math.ceil(cuts.length/capacity) > MAX_ROLLS) return error('too-large', 'This project exceeds the printable roll limit. Split it into smaller areas.');
    for (let i=0;i<cuts.length;i+=capacity) {
      const rollCuts = cuts.slice(i,i+capacity).map((cut,index) => ({...cut,start:reserve+index*pitch,length:cutLength}));
      const last = rollCuts[rollCuts.length-1];
      const used = last.start+last.length;
      rolls.push({cuts:rollCuts,reserve,used,remaining:input.rollLength-used});
    }
  }
  const baseRolls = rolls.length;
  const orderRolls = baseRolls+input.spare;
  return {ok:true,walls:wallPlans,rolls,strips,reserve,baseRolls,spareRolls:input.spare,orderRolls,
    ...(input.price === undefined ? {} : {cost:orderRolls*input.price})};
}
