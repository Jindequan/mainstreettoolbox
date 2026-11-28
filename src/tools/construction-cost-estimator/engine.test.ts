import { describe, expect, it } from 'vitest';
import constructionEst from './index';

const p = constructionEst.params;

describe('construction-cost-estimator', () => {
  it('computes default interior remodel estimate with 15% contingency', () => {
    const r = constructionEst.compute({ projectType: 'remodel', sqft: 600, finishTier: 'standard', contingencyPct: 15 }, [], p);
    expect(r.primary.value).toBe('$31,050.00 – $96,600.00');
    expect(r.secondary?.[0].value).toBe('$45.00 – $140.00/sq ft');
  });

  it('applies finish tier multiplier and clamps out-of-range inputs', () => {
    const r = constructionEst.compute({ projectType: 'new-build', sqft: 20, finishTier: 'high', contingencyPct: 90 }, [], p);
    expect(r.primary.value).toBe('$15,187.50 – $32,400.00');
  });

  it('keeps meta title and description concise for SERP', () => {
    expect(constructionEst.title.length).toBeLessThanOrEqual(65);
    expect(constructionEst.description.length).toBeLessThanOrEqual(160);
  });
});
