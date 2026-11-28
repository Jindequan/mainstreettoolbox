import { describe, expect, it } from 'vitest';
import constructionEst from './index';

describe('construction-cost-estimator', () => {
  it('computes remodel 500 sq ft with 10% contingency', () => {
    const res = constructionEst.compute(
      { projectType: 'remodel', sqft: '500', finishTier: 'standard', contingencyPct: '10' },
      [],
      constructionEst.params
    );
    expect(res.primary.value).toBe('$24,750.00 – $77,000.00');
    expect(res.secondary?.some((s) => s.label === 'Rate per sq ft' && s.value === '$45.00 – $140.00/sq ft')).toBe(true);
  });

  it('applies high-end finish multiplier and clamps out-of-range area', () => {
    const res = constructionEst.compute(
      { projectType: 'addition', sqft: '99999', finishTier: 'high', contingencyPct: '0' },
      [],
      constructionEst.params
    );
    expect(res.primary.value).toBe('$3,415,500.00 – $8,073,000.00');
    expect(res.secondary?.some((s) => s.label === 'Rate per sq ft' && s.value === '$148.50 – $351.00/sq ft')).toBe(true);
  });

  it('keeps SEO title and meta description within SERP bounds', () => {
    expect(constructionEst.title.length).toBeLessThanOrEqual(65);
    expect(constructionEst.description.length).toBeLessThanOrEqual(160);
  });
});
