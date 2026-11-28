import type { RegisteredTool } from '../../lib/types';
import { clamp, money, num } from '../../lib/types';

export default {
  slug: 'construction-cost-estimator',
  industry: 'construction',
  name: 'Construction Cost Estimator',
  tagline: 'Sq ft, scope and finish tier in seconds — ballpark bid math before you write the estimate. No signup.',
  title: 'Construction Cost Estimator (2026 Per Sq Ft & Bid)',
  description: 'Estimate 2026 construction & remodeling costs by sq ft, project scope, and finish tier ($100–$350+/sq ft). Free calculator + PDF quote handoff.',
  result: { label: 'Estimated project cost' },
  fields: [
    {
      id: 'sqft',
      label: 'Project area (sq ft)',
      kind: 'number',
      default: 400,
      hint: 'e.g., 250–600 sq ft addition/remodel or 1,500+ sq ft build',
    },
    {
      id: 'scope',
      label: 'Project type',
      kind: 'select',
      default: 'remodel',
      options: [
        { value: 'remodel', label: 'Interior remodel / renovation' },
        { value: 'addition', label: 'Room or home addition' },
        { value: 'newbuild', label: 'New residential build' },
        { value: 'buildout', label: 'Small commercial / shop build-out' },
      ],
    },
    {
      id: 'tier',
      label: 'Finish & spec tier',
      kind: 'select',
      default: 'standard',
      options: [
        { value: 'economy', label: 'Budget / basic spec' },
        { value: 'standard', label: 'Standard / mid-range (most common)' },
        { value: 'high', label: 'High-end / custom finishes' },
      ],
    },
    {
      id: 'contingencyPct',
      label: 'Contingency buffer',
      kind: 'slider',
      default: 15,
      min: 5,
      max: 30,
      step: 5,
      unit: '%',
      hint: '10–20% standard for hidden framing, permits & price shifts',
    },
  ],
  params: {
    primaryLabel: 'Estimated project cost',
    estimateTrade: 'general-contractor',
    copy: {
      info: '2026 US construction benchmarks vary widely by scope and finish: interior remodels often run ~$75–$225/sq ft, additions ~$120–$300+/sq ft, and new builds ~$150–$350+/sq ft depending on labor, permits, and site access.',
    },
  },
  compute: (values, _rows, p) => {
    const sqft = clamp(num(values.sqft) || 400, 50, 20000);
    const scopeRates: Record<string, { label: string; baseLo: number; baseHi: number }> = {
      remodel: { label: 'Interior remodel', baseLo: 85, baseHi: 195 },
      addition: { label: 'Home addition', baseLo: 135, baseHi: 275 },
      newbuild: { label: 'New build', baseLo: 165, baseHi: 325 },
      buildout: { label: 'Commercial build-out', baseLo: 95, baseHi: 220 },
    };
    const tierMult: Record<string, { lo: number; hi: number }> = {
      economy: { lo: 0.85, hi: 0.92 },
      standard: { lo: 1.0, hi: 1.12 },
      high: { lo: 1.25, hi: 1.55 },
    };
    const scope = scopeRates[values.scope] ?? scopeRates.remodel;
    const tier = tierMult[values.tier] ?? tierMult.standard;
    const buf = 1 + clamp(num(values.contingencyPct) || 15, 0, 50) / 100;

    const rateLo = scope.baseLo * tier.lo;
    const rateHi = scope.baseHi * tier.hi;
    const baseLo = sqft * rateLo;
    const baseHi = sqft * rateHi;
    const withBufLo = baseLo * buf;
    const withBufHi = baseHi * buf;

    return {
      primary: {
        label: p.primaryLabel as string,
        value: `${money(withBufLo)} – ${money(withBufHi)}`,
      },
      secondary: [
        { label: 'Rate / sq ft', value: `${money(rateLo)} – ${money(rateHi)}/sq ft` },
        { label: 'Before buffer', value: `${money(baseLo)} – ${money(baseHi)}` },
        { label: 'Scope', value: `${scope.label} · ${sqft.toLocaleString('en-US')} sq ft` },
      ],
      verdict: {
        level: 'info',
        text: (p.copy as Record<string, string>).info,
      },
    };
  },
  explain: `
    <h3>How much does construction cost per square foot in 2026?</h3>
    <p>Costs depend on whether you are <b>remodeling existing space, adding square footage, or building from the ground up</b>.
    Permits, site prep, structural changes, and finish selections can swing a per-square-foot number by 30–50%.</p>
    <h3>Why carry a 10–20% contingency buffer?</h3>
    <p>Behind walls and under slabs, hidden wiring, outdated plumbing, or uneven framing show up after demo starts.
    Building a visible contingency allowance into your bid protects your margin without turning every change order into a fight.</p>
    <h3>Combine with trade-specific calculators before sending a formal bid</h3>
    <p>Pair this high-level total with our <a href="/construction/material-cost-estimator/">Material Cost Estimator</a>,
    <a href="/construction/contractor-hourly-rate-calculator/">Contractor Hourly Rate Calculator</a>,
    <a href="/construction/drywall-repair-cost-calculator/">Drywall Repair Cost Calculator</a>, or
    <a href="/construction/painting-estimate-calculator/">Painting Estimate Calculator</a> to verify line items.</p>
    <table>
      <thead><tr><th>Project type</th><th>Typical US range (2026)</th></tr></thead>
      <tbody>
        <tr><td>Interior remodel (per sq ft)</td><td>$85 – $218 / sq ft</td></tr>
        <tr><td>Home / room addition (per sq ft)</td><td>$135 – $308 / sq ft</td></tr>
        <tr><td>New residential build (per sq ft)</td><td>$165 – $364 / sq ft</td></tr>
        <tr><td>Commercial / shop build-out (per sq ft)</td><td>$95 – $246 / sq ft</td></tr>
        <tr><td>Recommended contingency buffer</td><td>10% – 20%</td></tr>
      </tbody>
    </table>`,
  faq: [
    {
      q: 'How do I turn a square-foot construction estimate into a real contractor bid?',
      a: 'Use the square-foot total as a sanity check first, then break out labor hours, materials + waste allowance, permits, and exclusions line by line so the client sees exactly what is included.',
    },
    {
      q: 'What is usually excluded from a basic per-square-foot construction number?',
      a: 'Land acquisition, utility tap fees, architectural/engineering drawings, municipal permit surcharges, and owner-supplied specialty fixtures are often priced separately unless explicitly included in your scope.',
    },
    {
      q: 'Should I present a single number or a range on an early estimate?',
      a: 'Before site walk-through and final plans, a range with clear assumptions sets realistic expectations and prevents scope creep.',
    },
  ],
  related: [
    'material-cost-estimator',
    'contractor-hourly-rate-calculator',
    'drywall-repair-cost-calculator',
    'work-order-generator',
  ],
} as RegisteredTool;
