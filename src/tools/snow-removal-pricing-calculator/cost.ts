import { money } from '../../lib/types';
import type { EngineResult } from '../../lib/types';

export const SNOW_COST_FIELDS = new Set(['siteMinutes', 'travelMinutes', 'laborRate', 'materials', 'otherCosts', 'targetMargin']);
export const SNOW_HAND_FIELDS = new Set(['handMinutes', 'handRate', 'handMinimum', 'handDeice', 'handLength', 'handWidth']);

// Decimal fractions keep the final ceiling exact even at a cent boundary.
type Fraction = { n: bigint; d: bigint };
const add = (a: Fraction, b: Fraction): Fraction => ({ n: a.n * b.d + b.n * a.d, d: a.d * b.d });
const mul = (a: Fraction, b: Fraction): Fraction => ({ n: a.n * b.n, d: a.d * b.d });
const divide = (a: Fraction, b: Fraction): Fraction => ({ n: a.n * b.d, d: a.d * b.n });
const number = (a: Fraction): number => Number(a.n) / Number(a.d);

function decimal(value: string | undefined): Fraction | null {
  const s = value?.trim() ?? '';
  if (s.length > 40 || !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)) return null;
  const [whole = '0', fraction = ''] = s.split('.');
  return { n: BigInt((whole || '0') + fraction), d: 10n ** BigInt(fraction.length) };
}

export function snowCostQuote(values: Record<string, string>): EngineResult {
  const site = decimal(values.siteMinutes);
  const travel = decimal(values.travelMinutes);
  const rate = decimal(values.laborRate);
  const materials = decimal(values.materials);
  const other = decimal(values.otherCosts);
  const margin = decimal(values.targetMargin);
  const invalid = (): EngineResult => ({
    primary: { label: 'Minimum quote', value: 'Enter valid costs' },
    verdict: { level: 'bad', text: 'Enter nonnegative decimal costs and times, and a target gross margin from 0% to below 100%.' },
  });
  if (!site || !travel || !rate || !materials || !other || !margin || margin.n >= 100n * margin.d) return invalid();

  const labor = divide(mul(add(site, travel), rate), { n: 60n, d: 1n });
  const cost = add(add(labor, materials), other);
  const quote = divide(mul(cost, { n: 100n, d: 1n }), { n: 100n * margin.d - margin.n, d: margin.d });
  const cents = (quote.n * 100n + quote.d - 1n) / quote.d;
  if (cents > BigInt(Number.MAX_SAFE_INTEGER)) return invalid();
  const price = Number(cents) / 100;
  const totalCost = number(cost);
  const profit = price - totalCost;
  return {
    primary: { label: 'Minimum quote', value: '$' + (cents / 100n).toLocaleString('en-US') + '.' + String(cents % 100n).padStart(2, '0') + ' per visit' },
    secondary: [
      { label: 'Labor cost', value: money(number(labor)) },
      { label: 'Total cost', value: money(totalCost) },
      { label: 'Gross profit', value: money(profit) },
      { label: 'Gross margin', value: price > 0 ? (profit / price * 100).toFixed(2) + '%' : '—' },
    ],
    verdict: { level: 'info', text: 'Minimum price for one visit. Copy price and the estimate include your quote without the cost breakdown.' },
  };
}

const zero = { n: 0n, d: 1n };
function bounded(value: string | undefined, max: number, optional = false, precision?: number): Fraction | null {
  if (!value?.trim() && optional) return zero;
  const v = decimal(value);
  if (!v || v.n > BigInt(max) * v.d || (precision !== undefined && v.d > 10n ** BigInt(precision))) return null;
  return v;
}
const centsNearest = (x: Fraction) => (x.n * 200n + x.d) / (2n * x.d);
const formatCents = (c: bigint) => '$' + (c / 100n).toLocaleString('en-US') + '.' + String(c % 100n).padStart(2, '0');

export function snowHandQuote(values: Record<string, string>): EngineResult {
  const time = bounded(values.handMinutes, 1440);
  const rate = bounded(values.handRate, 100000, false, 2);
  const minimum = bounded(values.handMinimum, 100000, true, 2);
  const deice = bounded(values.handDeice, 100000, true, 2);
  const hasDimensions = Boolean(values.handLength?.trim() || values.handWidth?.trim());
  const length = bounded(values.handLength, 10000, !hasDimensions);
  const width = bounded(values.handWidth, 10000, !hasDimensions);
  const invalid = (text: string): EngineResult => ({
    primary: { label: 'Hand shoveling quote', value: 'Enter valid quote inputs' },
    verdict: { level: 'bad', text },
  });
  if (!time || time.n === 0n || !rate || !minimum || !deice)
    return invalid('Enter positive minutes (up to 1,440) and nonnegative USD rates or fees (up to $100,000, at most two decimal places).');
  if (!length || !width || (hasDimensions && (length.n === 0n || width.n === 0n)))
    return invalid('Enter both positive driveway dimensions (up to 10,000 ft each), or leave both blank.');

  // Round customer labor to the nearest cent, then apply minimum fee before separate add-ons.
  const labor = centsNearest(divide(mul(time, rate), { n: 60n, d: 1n }));
  const min = centsNearest(minimum);
  const topUp = min > labor ? min - labor : 0n;
  const addOn = centsNearest(deice);
  const total = labor + topUp + addOn;
  const lines: { label: string; value: string }[] = [
    { label: 'Shoveling labor', value: formatCents(labor) },
    { label: 'Minimum-fee adjustment', value: formatCents(topUp) },
    { label: 'De-icing', value: formatCents(addOn) },
  ];
  if (hasDimensions) {
    const area = centsNearest(mul(length, width));
    lines.push({ label: 'Approx. rectangular area', value: (area / 100n).toLocaleString('en-US') + '.' + String(area % 100n).padStart(2, '0') + ' sq ft' });
  }
  return {
    primary: { label: 'Hand shoveling quote', value: formatCents(total) + ' per visit' },
    secondary: lines,
    verdict: { level: 'info', text: 'Your customer quote before tax. Area is optional and does not determine time or price.' },
  };
}

export function isSnowHandMode(slug: string, values: Record<string, string>): boolean {
  return slug === 'snow-removal-pricing-calculator' && values.mode === 'hand';
}

export function isSnowCustomerQuote(slug: string, values: Record<string, string>): boolean {
  return isSnowCostMode(slug, values) || isSnowHandMode(slug, values);
}

export function snowCustomerQuoteText(result: EngineResult, hand: boolean): string {
  if (result.verdict.level === 'bad') return '';
  return [
    hand ? 'Hand shoveling quote' : 'Snow removal service',
    ...(hand ? (result.secondary ?? []).map(line => line.label + ': ' + line.value) : []),
    (hand ? 'Total before tax: ' : '') + result.primary.value,
  ].join('\n');
}

export function isSnowCostMode(slug: string, values: Record<string, string>): boolean {
  return slug === 'snow-removal-pricing-calculator' && values.mode === 'cost';
}

export function isPrivateSnowField(slug: string, field: string, value: string): boolean {
  return slug === 'snow-removal-pricing-calculator' && (SNOW_COST_FIELDS.has(field) || SNOW_HAND_FIELDS.has(field) || (field === 'mode' && (value === 'cost' || value === 'hand')));
}
