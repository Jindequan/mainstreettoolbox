import { money } from '../../lib/types';
import type { EngineResult } from '../../lib/types';

export const SNOW_COST_FIELDS = new Set(['siteMinutes', 'travelMinutes', 'laborRate', 'materials', 'otherCosts', 'targetMargin']);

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

export function isSnowCostMode(slug: string, values: Record<string, string>): boolean {
  return slug === 'snow-removal-pricing-calculator' && values.mode === 'cost';
}

export function isPrivateSnowField(slug: string, field: string, value: string): boolean {
  return slug === 'snow-removal-pricing-calculator' && (SNOW_COST_FIELDS.has(field) || (field === 'mode' && value === 'cost'));
}
