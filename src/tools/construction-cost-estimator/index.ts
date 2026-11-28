import type { RegisteredTool } from '../../lib/types';
import { clamp, money, num } from '../../lib/types';

export default {
  slug: 'construction-cost-estimator',
  industry: 'construction',
  name: 'Construction Cost Estimator',
  tagline: 'Estimate building or remodeling cost per sq ft by project type and finish tier. Free, no signup.',
  title: 'Construction Cost Estimator (2026 Price per Sq Ft)',
  description: 'Estimate 2026 construction and remodeling costs per sq ft ($100–$350/sq ft standard builds, $45–$140/sq ft remodel/addition). Free, instant, no signup.',
  result: { label: 'Estimated project budget' },
  fields: [
    {
      id: 'projectType',
      label: 'Project type',
      kind: 'select',
      default: 'remodel',
      options: [
        { value: 'remodel', label: 'Interior remodel / renovation' },
        { value: 'addition', label: 'Home addition / extension' },
        { value: 'new-build', label: 'New residential build' },
        { value: 'light-commercial', label: 'Light commercial / shop buildout' },
      ],
    },
    {
      id: 'sqft',
      label: 'Project area (sq ft)',
      kind: 'number',
      default: 600,
      hint: 'total floor or work area in sq ft',
    },
    {
      id: 'finishTier',
      label: 'Finish & spec level',
      kind: 'select',
      default: 'standard',
      options: [
        { value: 'budget', label: 'Budget / builder-grade' },
        { value: 'standard', label: 'Standard / mid-range' },
        { value: 'high', label: 'High-end / custom' },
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
      hint: '10–20% recommended for permits & surprises',
    },
  ],
  params: {
    primaryLabel: 'Estimated project budget',
    estimateTrade: 'general-contractor',
    copy: {
      info: '2026 US construction guidance: interior remodels typically run $45–$140/sq ft, additions $110–$260/sq ft, and standard new builds $150–$320/sq ft before site permits and contingency.',
    },
  },
  compute: (values, _rows, p) => {
    const typeRates: Record<string, { label: string; lo: number; hi: number }> = {
      remodel: { label: 'Interior remodel', lo: 45, hi: 140 },
      addition: { label: 'Home addition', lo: 110, hi: 260 },
      'new-build': { label: 'New residential build', lo: 150, hi: 320 },
      'light-commercial': { label: 'Light commercial buildout', lo: 90, hi: 220 },
    };
    const tierMult: Record<string, number> = {
      budget: 0.85,
      standard: 1.0,
      high: 1.35,
    };

    const spec = typeRates[values.projectType] ?? typeRates.remodel;
    const mult = tierMult[values.finishTier] ?? 1.0;
    const sqft = clamp(num(values.sqft) || 600, 50, 20000);
    const contPct = clamp(num(values.contingencyPct) || 15, 0, 50) / 100;

    const rateLo = spec.lo * mult;
    const rateHi = spec.hi * mult;
    const baseLo = rateLo * sqft;
    const baseHi = rateHi * sqft;
    const totalLo = baseLo * (1 + contPct);
    const totalHi = baseHi * (1 + contPct);

    return {
      primary: {
        label: p.primaryLabel as string,
        value: `${money(totalLo)} – ${money(totalHi)}`,
      },
      secondary: [
        { label: 'Rate per sq ft', value: `${money(rateLo)} – ${money(rateHi)}/sq ft` },
        { label: 'Base construction', value: `${money(baseLo)} – ${money(baseHi)}` },
        { label: `Contingency (${Math.round(contPct * 100)}%)`, value: `${money(totalLo - baseLo)} – ${money(totalHi - baseHi)}` },
      ],
      verdict: {
        level: 'info',
        text: (p.copy as Record<string, string>).info,
      },
    };
  },
  explain: `
    <h3>How much does construction cost per square foot in 2026?</h3>
    <p>Costs depend heavily on whether you are <b>renovating existing space or building new square footage</b>.
    Interior remodels generally land around <b>$45–$140 per sq ft</b>, additions run <b>$110–$260 per sq ft</b>,
    and new residential builds typically span <b>$150–$320 per sq ft</b> before land and utility hookups.</p>
    <h3>Why carry a 10%–20% contingency buffer?</h3>
    <p>Hidden framing or plumbing conditions, permit revisions, and lead-time substitutions routinely shift
    construction budgets mid-job. Carrying a <b>15% contingency</b> protects cash flow without inflating your
    baseline trade pricing.</p>
    <h3>Break down materials, labor, and quotes</h3>
    <p>Use the <a href="/construction/material-cost-estimator/">Material Cost Estimator</a> for takeoff waste factors,
    the <a href="/construction/contractor-hourly-rate-calculator/">Contractor Hourly Rate Calculator</a> for labor billing,
    and the <a href="/estimate-generator/">Free Estimate Generator</a> to build a client-ready PDF proposal.</p>
    <table>
      <thead><tr><th>Project scope</th><th>Typical US range (2026)</th></tr></thead>
      <tbody>
        <tr><td>Interior remodel / renovation</td><td>$45 – $140 / sq ft</td></tr>
        <tr><td>Home addition / extension</td><td>$110 – $260 / sq ft</td></tr>
        <tr><td>Light commercial buildout</td><td>$90 – $220 / sq ft</td></tr>
        <tr><td>New residential build</td><td>$150 – $320 / sq ft</td></tr>
        <tr><td>Recommended contingency</td><td>10% – 20% of base budget</td></tr>
      </tbody>
    </table>`,
  faq: [
    {
      q: 'What is a realistic construction cost per square foot in 2026?',
      a: 'Most US residential remodels run $45–$140/sq ft depending on scope and finish tier, additions run $110–$260/sq ft, and ground-up builds often range from $150–$320+/sq ft excluding land.',
    },
    {
      q: 'Does this estimate include permits, architectural plans, and site work?',
      a: 'No. Treat the output as a fast ballpark budget; municipal permit fees, engineering/architectural drawings, soil/utility trenching, and specialty finishes should be itemized separately.',
    },
    {
      q: 'How can I turn this estimate into a printable client quote?',
      a: 'Click "Build PDF estimate from this quote" in the result card to pre-fill a draft line item in our Free Estimate Generator, adjust quantities or tax, and save as PDF.',
    },
  ],
  related: [
    'material-cost-estimator',
    'contractor-hourly-rate-calculator',
    'drywall-repair-cost-calculator',
    'work-order-generator',
  ],
} as RegisteredTool;
