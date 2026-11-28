import { describe, expect, it } from 'vitest';
import constructionEst, { estimateConstructionCost } from './index';

describe('construction-cost-estimator', () => {
  it('computes default remodel 500 sq ft with 10% contingency', () => {
    const res = estimateConstructionCost({ projectType: 'remodel', sqFt: '500', finishLevel: 'standard', contingencyPct: '10' }, constructionEst.params);
    expect(res.lowTotal).toBeCloseTo(55000, 2);
    expect(res.highTotal).toBeCloseTo(137500, 2);
    expect(res.midTotal).toBeCloseTo(96250, 2);
    expect(res.primary.value).toBe('$55,000.00 – $137,500.00');
  });

  it('applies high-end finish multiplier and clamps out-of-range area', () => {
    const res = estimateConstructionCost({ projectType: 'addition', sqFt: '99999', finishLevel: 'high', contingencyPct: '0' }, constructionEst.params);
    expect(res.sqFt).toBe(20000);
    expect(res.lowTotal).toBeCloseTo(150 * 20000 * 1.35, 2);
    expect(res.highTotal).toBeCloseTo(350 * 20000 * 1.35, 2);
  });

  it('keeps SEO title and meta description within SERP bounds', () => {
    expect(constructionEst.title.length).toBeLessThanOrEqual(65);
    expect(constructionEst.description.length).toBeLessThanOrEqual(160);
  });
});
