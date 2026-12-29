import type { RegisteredTool } from '../../lib/types';
import { calcMenuPrice } from '../../engines/price';
import { num, type Compute } from '../../lib/types';

const params = {
  primaryLabel: 'Suggested menu price',
  benchmarks: { healthy: [28, 35], warnUpTo: 40 },
  copy: {
    ok: '{v} food cost at this price — inside the healthy 28–35% band for full-service restaurants.',
    warn: '{v} food cost is above the 35% ceiling — nudge the price up or trim the plate.',
    bad: '{v} food cost is in the danger zone — this dish loses money at scale. Reprice now.',
  },
};

const compute: Compute = (values, rows, p) => {
  const total = rows.reduce((s, r) => s + num(r.cost as string), 0);
  return calcMenuPrice(values, total, p);
};

export default {
  slug: 'menu-pricing-calculator',
  industry: 'restaurant',
  name: 'Menu Pricing Calculator',
  tagline: 'Calculate a menu price from your ingredient costs and target food cost percentage. No signup.',
  title: 'Menu Pricing Calculator for Restaurants (Free)',
  description: 'Enter ingredient costs and target food-cost percentage to price a dish. See plate cost and margin in a free restaurant menu pricing calculator.',
  result: { label: 'Suggested menu price', sub: 'Plate cost {cost} · You keep {keep} a plate' },
  fields: [
    { id: 'targetPct', label: 'Target food cost %', kind: 'slider', default: 30, min: 15, max: 45, step: 0.5, hint: 'typical is 28–35%' },
    { id: 'shared', label: 'Sides & garnish share', kind: 'money', default: 0.5, hint: 'plate cost carried by sides' },
    {
      id: 'rounding', label: 'Rounding style', kind: 'select', default: '95',
      options: [
        { value: '95', label: 'Charm pricing — $X.95' },
        { value: '00', label: 'Whole dollars — $X.00' },
        { value: 'none', label: 'Exact — no rounding' },
      ],
    },
  ],
  rows: {
    id: 'ingredients',
    label: 'Ingredients & costs',
    hint: 'wholesale cost per dish',
    columns: [
      { id: 'name', label: 'Ingredient', kind: 'text', placeholder: 'e.g. burger patty' },
      { id: 'cost', label: 'Cost', kind: 'money', placeholder: '0.00' },
    ],
    preset: [
      { name: 'Burger patty, 8 oz', cost: 2.4 },
      { name: 'Brioche bun', cost: 0.65 },
      { name: 'Cheddar, sauce & toppings', cost: 1.35 },
    ],
    addLabel: '+ Add ingredient',
  },
  params,
  compute,
  explain: `
    <h3>How should you price a menu?</h3>
    <p>Food cost is the share of the menu price that goes to ingredients. At <b>30%</b>, a dish that costs you
    $4.90 to plate should sell for about $16.95 — for every dollar a guest pays, roughly 30¢ covers the food and
    the rest covers labor, rent and (hopefully) profit.</p>
    <h3>What goes into a menu cost?</h3>
    <p>A dish's <b>menu cost</b> (the plate cost) is everything that gets consumed when it's fired: the protein,
    the sides, the garnish, the sauce components — portioned at your actual recipe amounts. It deliberately
    excludes labor, rent and utilities; those live in your overhead, and mixing them into the plate cost makes
    menus impossible to compare. Price the plate on ingredients alone, then check the whole menu's health with
    the food-cost bands below.</p>
    <h3>Worked example: pricing a $4.90 plate</h3>
    <p>Use the default ingredients ($4.40) plus $0.50 for sides and garnish. Plate cost: <b>$4.90</b>. Target food cost:
    <b>30%</b> — the middle of the healthy band. The math is plate cost ÷ target percentage: $4.90 ÷ 0.30 =
    $16.33, which rounds up to a <b>$16.95</b> charm price. Now tighten the target to <b>28%</b> for a
    higher-margin section: $4.90 ÷ 0.28 = $17.50, charm-priced at <b>$17.95</b>. The $1 difference leaves $1 more per dish before other costs.
    Actual food cost after rounding moves from about 28.9% ($4.90 ÷ $16.95) to 27.3% ($4.90 ÷ $17.95).
    This is a pricing example, not a guarantee of sales or profit.</p>
    <h3>How do I price a whole restaurant menu?</h3>
    <p>If you buy ingredients in packs, first calculate the actual cost per serving with the
    <a href="/restaurant/recipe-cost-calculator/">Recipe Cost Calculator</a>. Then work out each dish’s selling
    price here using the same target food cost. Use the <a href="/restaurant/menu-profit-sheet/">Menu Profit Sheet</a>
    to compare items across the menu with their sales quantities before changing prices. What remains after
    food cost is not net profit: labor, packaging, rent and other expenses still need to be covered.</p>
    <h3>Should menu prices end in .95?</h3>
    <p>The calculator rounds up to a "charm price" ($X.95) because guests read $14.95 as meaningfully cheaper
    than $15 — while your food cost percentage barely moves.</p>
    <table>
      <thead><tr><th>Food cost %</th><th>What it usually means</th></tr></thead>
      <tbody>
        <tr><td>Under 28%</td><td>Healthy — room to invest in quality or portion size</td></tr>
        <tr><td>28–35%</td><td>Typical for full-service restaurants</td></tr>
        <tr><td>35–40%</td><td>Tight — reprice your top sellers before cutting quality</td></tr>
        <tr><td>Over 40%</td><td>Danger — reprice now or the dish loses money at scale</td></tr>
      </tbody>
    </table>`,
  faq: [
    { q: 'What is a good food cost percentage?', a: 'Most full-service restaurants run 28–35%. Quick-service spots usually sit lower, around 25–30%. What matters more is the trend: a menu creeping from 31% to 36% is a price rise or a supplier problem waiting to be found.' },
    { q: 'Should I price at $X.95 or a whole dollar?', a: 'Charm pricing ($14.95) is the safe default for casual dining. Whole-dollar pricing reads as premium and speeds up payment — some upscale rooms use it deliberately. Test one menu section at a time.' },
    { q: 'Does this include labor and overhead?', a: 'No — this prices by plate cost only. To see whether the price actually pays the bills, run the Break-Even Calculator with your monthly fixed costs.' },
    { q: 'How do I calculate a menu price from food cost?', a: 'Divide the plate cost by the target food-cost percentage, then round to your charm price. A $4.90 plate at a 30% target: $4.90 ÷ 0.30 = $16.33, which prices at $16.95. The calculator above runs that division per dish and applies the $X.95 rounding for you.' },
    { q: 'Is this a menu cost calculator or a menu price calculator?', a: 'Both words describe the same calculation. The menu cost is your plate cost — ingredients plus any shared sides — and the menu price is what the calculator suggests from it. Enter the costs and a target food-cost percentage, and the tool returns the price that protects the band you picked. The default example on this page is exactly that: a $4.40 ingredient list with $0.50 of shared sides makes a $4.90 plate, priced at $16.95 at a 30% target.' },
  ],
  related: ['food-cost-percentage-calculator', 'menu-engineering-matrix', 'break-even-calculator', 'prime-cost-calculator'],
} as RegisteredTool;
