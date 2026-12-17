import { describe, expect, it } from 'vitest';
import {
  calcCateringQuote,
  calcFoodCost,
  calcPourCost,
  startupTotals,
  POUR_BANDS,
  FOOD_COST_BAND,
} from './restaurantCalc';

describe('calcFoodCost', () => {
  it('flags a healthy full-service dish inside the 28–35% band', () => {
    const r = calcFoodCost(4.9, 16.95);
    expect(r.valid).toBe(true);
    expect(r.foodCostPct).toBeCloseTo(28.91, 1);
    expect(r.position).toBe('in-band');
    expect(r.level).toBe('ok');
    expect(r.grossProfit).toBeCloseTo(12.05, 2);
    expect(r.targetPrice).toBeCloseTo(16.33, 2);
  });

  it('warns above 35% and flags danger above 40%', () => {
    expect(calcFoodCost(6.0, 16.0).position).toBe('above'); // 37.5%
    expect(calcFoodCost(6.0, 16.0).level).toBe('warn');
    expect(calcFoodCost(7.0, 16.0).position).toBe('far-above'); // 43.75%
    expect(calcFoodCost(7.0, 16.0).level).toBe('bad');
  });

  it('marks very low food cost as low (check underpricing/portion)', () => {
    expect(calcFoodCost(3.0, 16.0).position).toBe('low');
    expect(FOOD_COST_BAND).toEqual([28, 35]);
  });

  it('handles non-positive inputs without NaN', () => {
    const r = calcFoodCost(0, 16);
    expect(r.valid).toBe(false);
    expect(r.foodCostPct).toBe(0);
    expect(r.level).toBe('info');
  });
});

describe('calcPourCost', () => {
  it('costs a 750 ml bottle at a 1.5 oz pour', () => {
    const r = calcPourCost({ bottleCost: 28, bottleMl: 750, pourOz: 1.5, menuPrice: 11, category: 'spirits' });
    expect(r.valid).toBe(true);
    expect(r.bottleOz).toBeCloseTo(25.36, 1);
    expect(r.poursPerBottle).toBeCloseTo(16.9, 1);
    expect(r.costPerPour).toBeCloseTo(1.66, 2);
    expect(r.pourCostPct).toBeCloseTo(15.06, 1);
    expect(r.position).toBe('in-band');
    expect(r.targetPrice).toBeCloseTo(9.2, 1);
  });

  it('flags an over-poured cocktail as above band', () => {
    // $2.60 cost / $10 price = 26% > 22% ceiling
    const r = calcPourCost({ bottleCost: 40, bottleMl: 750, pourOz: 1.7, menuPrice: 10, category: 'spirits' });
    expect(r.pourCostPct).toBeGreaterThan(22);
    expect(['above', 'far-above']).toContain(r.position);
    expect(r.targetPrice).toBeGreaterThan(10);
  });

  it('applies a waste allowance to cost per pour', () => {
    const clean = calcPourCost({ bottleCost: 30, bottleMl: 750, pourOz: 1.5, menuPrice: 12, category: 'spirits' });
    const wasteful = calcPourCost({ bottleCost: 30, bottleMl: 750, pourOz: 1.5, menuPrice: 12, category: 'spirits', wastePct: 10 });
    expect(wasteful.costPerPour).toBeCloseTo(clean.costPerPour / 0.9, 2);
  });

  it('uses the right category bands', () => {
    const wine = calcPourCost({ bottleCost: 15, bottleMl: 750, pourOz: 5, menuPrice: 12, category: 'wine' });
    // 5 oz pours -> 5.07 pours; cost/pour ~$2.96; 24.7% -> below wine band (28–40)
    expect(wine.position).toBe('below');
    expect(POUR_BANDS.wine.lo).toBe(28);
    const draft = calcPourCost({ bottleCost: 0, bottleMl: 0, pourOz: 0, menuPrice: 0, category: 'draft' });
    expect(draft.valid).toBe(false);
  });
});

describe('calcCateringQuote', () => {
  it('prices a 50-guest event at a 30% margin', () => {
    const r = calcCateringQuote({
      guests: 50,
      foodCostPerGuest: 8.5,
      staffCount: 2,
      hoursPerStaff: 6,
      hourlyRate: 18,
      otherCosts: 150,
      marginPct: 30,
    });
    expect(r.foodCost).toBe(425);
    expect(r.laborCost).toBe(216);
    expect(r.totalCost).toBe(791);
    expect(r.price).toBeCloseTo(1130, 0);
    expect(r.pricePerGuest).toBeCloseTo(22.6, 1);
    expect(r.profit).toBeCloseTo(339, 0);
    expect(r.deposit).toBeCloseTo(565, 0);
  });

  it('handles zero guests as invalid', () => {
    const r = calcCateringQuote({
      guests: 0,
      foodCostPerGuest: 8,
      staffCount: 1,
      hoursPerStaff: 4,
      hourlyRate: 18,
      otherCosts: 0,
      marginPct: 25,
    });
    expect(r.valid).toBe(false);
    expect(r.pricePerGuest).toBe(0);
  });
});

describe('startupTotals', () => {
  it('sums lines and adds contingency', () => {
    const r = startupTotals([{ cost: 1000 }, { cost: 2000 }, { cost: -5 }, { cost: NaN }], 10);
    expect(r.subtotal).toBe(3000);
    expect(r.contingency).toBe(300);
    expect(r.total).toBe(3300);
  });

  it('clamps contingency between 0 and 100%', () => {
    expect(startupTotals([{ cost: 100 }], -5).total).toBe(100);
    expect(startupTotals([{ cost: 100 }], 250).contingency).toBe(100);
  });
});
