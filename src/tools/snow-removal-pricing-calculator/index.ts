import type { RegisteredTool } from '../../lib/types';
import { clamp, money, num } from '../../lib/types';
import { snowCostQuote, snowHandQuote } from './cost';

// 基准来源见 docs/benchmarks-snow-removal.md（2026-09-13，10 来源交叉）。
// 只用 ≥2 一致来源的区间；坡度乘数与 per-inch 附加无一致来源，不进计算（FAQ 提及）。
export default {
  slug: 'snow-removal-pricing-calculator',
  industry: 'lawn',
  name: 'Snow Removal Pricing Calculator for Pros',
  tagline: 'Estimate what to charge for driveway shoveling or plowing by visit, season or hour. No signup.',
  title: 'How Much to Charge for Shoveling Snow & Driveways (2026 Prices)',
  description: 'Per push: $30–40 small, $40–60 medium, $55–75 large driveways; seasonal $350–700. See what to charge for shoveling before the first storm. Free, no signup.',
  result: { label: 'Suggested quote' },
  fields: [
    {
      id: 'mode', label: 'How do you charge?', kind: 'select', default: 'push',
      options: [
        { value: 'push', label: 'Per push (per visit)' },
        { value: 'seasonal', label: 'Seasonal contract' },
        { value: 'hourly', label: 'Hourly (one-offs, shoveling)' },
        { value: 'hand', label: 'Hand shoveling (your rate)' },
        { value: 'cost', label: 'My costs (minimum quote)' },
      ],
    },
    {
      id: 'size', label: 'Driveway size', kind: 'select', default: 'medium',
      options: [
        { value: 'small', label: 'Small (1–2 cars)' },
        { value: 'medium', label: 'Medium (2–3 cars)' },
        { value: 'large', label: 'Large (3+ cars or 150 ft+)' },
      ],
    },
    { id: 'hours', label: 'Hours on site', kind: 'number', default: 2, hint: 'hourly mode only' },
    { id: 'handMinutes', label: 'Estimated shoveling minutes', kind: 'number', default: 60 },
    { id: 'handRate', label: 'Your hourly charge ($)', kind: 'money', default: 50 },
    { id: 'handMinimum', label: 'Minimum visit charge ($)', kind: 'money', placeholder: 'Optional' },
    { id: 'handDeice', label: 'De-icing add-on ($)', kind: 'money', placeholder: 'Optional' },
    { id: 'handLength', label: 'Driveway length (ft)', kind: 'number', placeholder: 'Optional' },
    { id: 'handWidth', label: 'Driveway width (ft)', kind: 'number', placeholder: 'Optional' },
    { id: 'siteMinutes', label: 'Minutes on site', kind: 'number', default: 90 },
    { id: 'travelMinutes', label: 'Round-trip travel minutes', kind: 'number', default: 20 },
    { id: 'laborRate', label: 'Hourly labor cost ($)', kind: 'money', default: 25 },
    { id: 'materials', label: 'Materials per visit ($)', kind: 'money', default: 8 },
    { id: 'otherCosts', label: 'Other costs per visit ($)', kind: 'money', default: 0 },
    { id: 'targetMargin', label: 'Target gross margin (%)', kind: 'number', default: 30 },
  ],
  params: {
    primaryLabel: 'Suggested quote',
    estimateTrade: 'lawn-care-mowing',
    copy: {
      info: '2026 US residential plowing runs $30–75 per push by driveway size; full-season contracts $350–700; hourly shoveling $40–75. Quote a range and put the trigger depth in writing.',
    },
  },
  compute: (values, _rows, p) => {
    if (values.mode === 'cost') return snowCostQuote(values);
    if (values.mode === 'hand') return snowHandQuote(values);
    // 住宅 per-push 三档（Thumbtack/CrewNest/LawnLove/Jobber 交叉）
    const push: Record<string, { lo: number; hi: number }> = {
      small: { lo: 30, hi: 40 },
      medium: { lo: 40, hi: 60 },
      large: { lo: 55, hi: 75 },
    };
    // 整季住宅（InvoiceFly/Angi：$350-700；大坡车道上限另见 explain）
    const seasonal = { lo: 350, hi: 700 };
    // 时薪（TaskRabbit ~$41 均价 / Jobber / LawnLove 人行道 $25-75/hr）
    const hourRate = { lo: 40, hi: 75 };

    const size = push[values.size] ?? push.medium;
    const hours = clamp(num(values.hours), 0.5, 12);
    const mode = values.mode;

    let lo: number, hi: number, unit: string;
    if (mode === 'seasonal') { lo = seasonal.lo; hi = seasonal.hi; unit = 'per season'; }
    else if (mode === 'hourly') { lo = hours * hourRate.lo; hi = hours * hourRate.hi; unit = `for ${hours} hr${hours === 1 ? '' : 's'} on site`; }
    else { lo = size.lo; hi = size.hi; unit = 'per push'; }

    const others = [
      mode !== 'push' && { label: 'Per-push instead', value: `${money(size.lo)} – ${money(size.hi)} per push` },
      mode !== 'seasonal' && { label: 'Seasonal instead', value: `${money(seasonal.lo)} – ${money(seasonal.hi)} per season` },
      mode !== 'hourly' && { label: 'Hourly instead', value: `${money(hourRate.lo)} – ${money(hourRate.hi)} per hour` },
    ].filter(Boolean) as { label: string; value: string }[];

    return {
      primary: { label: p.primaryLabel as string, value: `${money(lo)} – ${money(hi)} ${unit}` },
      secondary: others,
      verdict: { level: 'info', text: (p.copy as Record<string, string>).info },
    };
  },
  explain: `
    <h3>Build a quote from your own costs</h3>
    <p>Select My costs to enter on-site and round-trip time, hourly labor cost, materials and other costs
    for one visit. The minimum quote is total cost divided by one minus your target gross margin,
    rounded up to the next cent. This is your individual cost-based quote.</p>
    <h3>How much should I charge per push?</h3>
    <p>By driveway size. A standard <b>1–2 car driveway runs $30–40 per push</b>; a 2–3 car driveway
    <b>$40–60</b>; and long or 3+ car driveways <b>$55–75 or more</b>. Thumbtack's 2026 estimates land a
    1–2 car driveway near $35 and a 150-footer near $60, which matches what operators report charging.</p>
    <h3>How much should I charge for shoveling driveways?</h3>
    <p>For your own hand-shoveling quote, enter estimated minutes and your hourly charge, then add an optional minimum visit fee and separate de-icing charge. Optional driveway dimensions estimate rectangular area only; you determine labor time. For a market illustration, select Hourly. Two hours at the
    calculator’s $40–75 hourly range gives an illustrative <b>$80–150 quote</b>. If your own labor,
    travel and supplies total $60 and you choose a $90 quote, you have $30 remaining before other
    overhead and tax. That example uses hypothetical costs, not a local market price. Add any separately
    billed de-icing or extra visits to your written estimate. For routine plowing, use the per-push model instead.</p>
    <h3>How much should I charge to plow a driveway?</h3>
    <p>Plowing is quoted per push: <b>$30–75 per driveway push by size</b> ($30–40 for 1–2 cars,
    $40–60 for 2–3 cars, $55–75+ for 150 ft or larger), billed each visit once accumulation passes the
    trigger depth in your contract. For clients who want the whole winter handled, put a
    <b>$350–700 seasonal contract</b> next to the per-push quote — shovel-only sidewalk work prices out
    hourly at $40–75.</p>
    <h3>What is the snow removal pricing formula — per push, seasonal or hourly?</h3>
    <p>Per-push is the default for residential work: simple, and the client only pays when it snows.
    A <b>seasonal contract ($350–700 for a typical driveway)</b> fixes the customer’s bill but shifts
    the risk of a heavy winter to the contractor. Compare expected visits and costs before quoting. Hourly ($40–75) fits
    one-offs, shoveling and sidewalk work where you can't predict the job.</p>
    <h3>What separates a good snow contract from a bad one?</h3>
    <p>The trigger depth. "$X per push" means nothing until it says <b>per push, once accumulation passes
    1–2 inches</b> — otherwise you and the client will disagree about the dusting in November. Put the
    trigger, the turnaround window and what counts as a "push" (plow pass vs. full clear) in writing
    before the first flake.</p>
    <table>
      <thead><tr><th>Quote model</th><th>Typical US range (2026)</th></tr></thead>
      <tbody>
        <tr><td>Per push — small (1–2 cars)</td><td>$30 – $40</td></tr>
        <tr><td>Per push — medium (2–3 cars)</td><td>$40 – $60</td></tr>
        <tr><td>Per push — large (150 ft+)</td><td>$55 – $75+</td></tr>
        <tr><td>Seasonal contract</td><td>$350 – $700</td></tr>
        <tr><td>Hourly / shoveling</td><td>$40 – $75 / hr</td></tr>
      </tbody>
    </table>`,
  faq: [
    { q: 'How much does snow removal cost per push?', a: 'Across 2026 US data, $30–75 per push depending on driveway size: about $35 for a 1–2 car driveway (Thumbtack), $40–60 for 2–3 cars, and $60–75+ for 150-foot or larger drives.' },
    { q: 'How much should I charge to plow a driveway?', a: 'Per push, by driveway size: $30–40 for 1–2 car driveways, $40–60 for 2–3 cars, and $55–75+ for long or 3+ car drives. Bill each visit once accumulation passes the trigger depth in the contract, and show heavy-use clients the seasonal alternative ($350–700) before the first storm.' },
    { q: 'How much is a full-season snow removal contract?', a: 'Typical residential seasonal contracts run $350–700 according to Angi and InvoiceFly 2026 data. Large or steep driveways can run far higher — LawnLove documents slopes exceeding $5,700 per season.' },
    { q: 'Should I charge extra per inch of snow?', a: 'Some operators add a per-inch fee for heavy storms — Angi reports add-ons of $10–30 per inch above the base. If you use one, keep it in the contract; many operators instead bill a heavy-storm push at 1.5× the normal rate. Either way, write it down.' },
    { q: 'What should I charge for hourly snow shoveling?', a: 'US hourly shoveling and sidewalk work runs $40–75; TaskRabbit puts the national average near $41/hour. Hourly fits one-offs — for repeat driveway work, per-push pricing is the norm.' },
    { q: 'Per push or seasonal contract — which should I quote?', a: 'Quote per push ($30–75 depending on driveway size) when pushes are unpredictable; quote seasonal ($350–700 for typical residential drives) when you want revenue locked before the first storm. For a simple revenue comparison, a $500 seasonal quote at $35 per push equals about 14.3 pushes. At 15 pushes, per-push revenue is $525; at 14, it is $490. The customer saves in a heavy winter under a fixed seasonal price, while the contractor bears more visit costs.' },
    { q: 'What is an example snow removal quote for a 2–3 car driveway?', a: 'A 2–3 car driveway sits in the $40–60 per push band. Example: eight separately billable visits at $45 per push would total $360. This is a calculation example, not a forecast of storms or a seasonal quote; use your expected visit count and costs for the full season.' },
    { q: 'What does snow removal actually cost the contractor to provide?', a: 'The biggest fixed line is insurance: general liability for a solo residential operator typically runs $500–1,500 per year (JW Surety Bonds and Kase Insurance both land near $700–850; a dedicated commercial plow truck pushes it toward $3,000+). Per push, the costs that eat margin are fuel and labor — and route density decides whether they stay sane: ten driveways on one street cost far less to serve than ten across town. That is why the same $30–75 per push that is profitable on a dense route can lose money scattered.' },
  ],
  related: ['christmas-light-pricing-calculator', 'sprinkler-blowout-cost-calculator', 'lawn-care-estimate-generator', 'tree-removal-cost-calculator'],
} as RegisteredTool;
