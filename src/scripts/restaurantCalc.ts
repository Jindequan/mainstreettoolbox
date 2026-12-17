// 餐饮垂直线计算内核（纯函数） — 供 /food-cost-calculator/、/bar-pour-cost-calculator/、
// /catering-pricing-calculator/、/restaurant-startup-costs-spreadsheet/ 与
// /how-much-does-a-food-truck-cost/ 的客户端脚本共用，vitest 覆盖。

const ML_PER_OZ = 29.5735;

/* ---------------- Food cost ---------------- */

export const FOOD_COST_BAND: readonly [number, number] = [28, 35];

export type BandLevel = 'info' | 'ok' | 'warn' | 'bad';

export interface FoodCostResult {
  valid: boolean;
  foodCostPct: number;
  grossProfit: number;
  targetPrice: number;
  level: BandLevel;
  position: 'invalid' | 'low' | 'in-band' | 'above' | 'far-above';
}

export function calcFoodCost(plateCost: number, menuPrice: number, targetPct = 30): FoodCostResult {
  const valid = Number.isFinite(plateCost) && Number.isFinite(menuPrice) && plateCost > 0 && menuPrice > 0;
  if (!valid) {
    return { valid: false, foodCostPct: 0, grossProfit: 0, targetPrice: 0, level: 'info', position: 'invalid' };
  }
  const pct = (plateCost / menuPrice) * 100;
  const target = Math.min(90, Math.max(1, targetPct)) / 100;
  let position: FoodCostResult['position'];
  let level: BandLevel;
  if (pct < FOOD_COST_BAND[0]) {
    position = 'low';
    level = 'ok';
  } else if (pct <= FOOD_COST_BAND[1]) {
    position = 'in-band';
    level = 'ok';
  } else if (pct <= 40) {
    position = 'above';
    level = 'warn';
  } else {
    position = 'far-above';
    level = 'bad';
  }
  return {
    valid: true,
    foodCostPct: pct,
    grossProfit: menuPrice - plateCost,
    targetPrice: plateCost / target,
    level,
    position,
  };
}

/* ---------------- Bar pour cost ---------------- */

export type PourCategory = 'spirits' | 'draft' | 'wine';

export const POUR_BANDS: Record<PourCategory, { lo: number; hi: number; target: number; label: string }> = {
  spirits: { lo: 15, hi: 22, target: 18, label: 'Spirits & cocktails' },
  draft: { lo: 20, hi: 28, target: 24, label: 'Draft beer' },
  wine: { lo: 28, hi: 40, target: 34, label: 'Wine by the glass' },
};

export interface PourCostInput {
  bottleCost: number;
  bottleMl: number;
  pourOz: number;
  menuPrice: number;
  category: PourCategory;
  wastePct?: number;
}

export interface PourCostResult {
  valid: boolean;
  bottleOz: number;
  poursPerBottle: number;
  costPerPour: number;
  pourCostPct: number;
  targetPrice: number;
  profitPerDrink: number;
  level: BandLevel;
  position: 'invalid' | 'below' | 'in-band' | 'above' | 'far-above';
  band: { lo: number; hi: number; target: number };
}

export function calcPourCost(input: PourCostInput): PourCostResult {
  const band = POUR_BANDS[input.category];
  const waste = Math.min(50, Math.max(0, input.wastePct ?? 0));
  const valid =
    input.bottleCost > 0 &&
    input.bottleMl > 0 &&
    input.pourOz > 0 &&
    input.menuPrice > 0 &&
    Number.isFinite(input.bottleCost + input.bottleMl + input.pourOz + input.menuPrice);
  if (!valid) {
    return {
      valid: false,
      bottleOz: 0,
      poursPerBottle: 0,
      costPerPour: 0,
      pourCostPct: 0,
      targetPrice: 0,
      profitPerDrink: 0,
      level: 'info',
      position: 'invalid',
      band,
    };
  }
  const bottleOz = input.bottleMl / ML_PER_OZ;
  const poursPerBottle = bottleOz / input.pourOz;
  const usablePours = poursPerBottle * (1 - waste / 100);
  const costPerPour = input.bottleCost / usablePours;
  const pct = (costPerPour / input.menuPrice) * 100;
  let position: PourCostResult['position'];
  let level: BandLevel;
  if (pct < band.lo) {
    position = 'below';
    level = 'ok';
  } else if (pct <= band.hi) {
    position = 'in-band';
    level = 'ok';
  } else if (pct <= band.hi + 5) {
    position = 'above';
    level = 'warn';
  } else {
    position = 'far-above';
    level = 'bad';
  }
  return {
    valid: true,
    bottleOz,
    poursPerBottle,
    costPerPour,
    pourCostPct: pct,
    targetPrice: costPerPour / (band.target / 100),
    profitPerDrink: input.menuPrice - costPerPour,
    level,
    position,
    band,
  };
}

/* ---------------- Catering pricing ---------------- */

export interface CateringInput {
  guests: number;
  foodCostPerGuest: number;
  staffCount: number;
  hoursPerStaff: number;
  hourlyRate: number;
  otherCosts: number;
  marginPct: number;
}

export interface CateringResult {
  valid: boolean;
  foodCost: number;
  laborCost: number;
  otherCosts: number;
  totalCost: number;
  profit: number;
  price: number;
  pricePerGuest: number;
  costPerGuest: number;
  deposit: number;
}

export function calcCateringQuote(input: CateringInput): CateringResult {
  const staffCount = Math.max(0, input.staffCount);
  const hoursPerStaff = Math.max(0, input.hoursPerStaff);
  const hourlyRate = Math.max(0, input.hourlyRate);
  const otherCosts = Math.max(0, input.otherCosts);
  const margin = Math.min(85, Math.max(0, input.marginPct));
  const foodCost = input.guests * input.foodCostPerGuest;
  const laborCost = staffCount * hoursPerStaff * hourlyRate;
  const totalCost = foodCost + laborCost + otherCosts;
  const valid = input.guests > 0 && totalCost > 0 && Number.isFinite(totalCost);
  if (!valid) {
    return {
      valid: false,
      foodCost: Math.max(0, foodCost),
      laborCost,
      otherCosts,
      totalCost: Math.max(0, totalCost),
      profit: 0,
      price: 0,
      pricePerGuest: 0,
      costPerGuest: 0,
      deposit: 0,
    };
  }
  const price = totalCost / (1 - margin / 100);
  return {
    valid: true,
    foodCost,
    laborCost,
    otherCosts,
    totalCost,
    profit: price - totalCost,
    price,
    pricePerGuest: price / input.guests,
    costPerGuest: totalCost / input.guests,
    deposit: price * 0.5,
  };
}

/* ---------------- Startup budget ---------------- */

export interface CostLine {
  cost: number;
}

export function startupTotals(lines: CostLine[], contingencyPct: number): { subtotal: number; contingency: number; total: number } {
  const subtotal = lines.reduce((sum, l) => sum + (Number.isFinite(l.cost) && l.cost > 0 ? l.cost : 0), 0);
  const pct = Math.min(100, Math.max(0, contingencyPct));
  const contingency = subtotal * (pct / 100);
  return { subtotal, contingency, total: subtotal + contingency };
}

/* ---------------- Formatting helpers ---------------- */

export const fmtMoney = (v: number, digits = 2): string =>
  '$' + (Number.isFinite(v) ? v : 0).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const fmtPct = (v: number, digits = 1): string => `${(Number.isFinite(v) ? v : 0).toFixed(digits)}%`;
