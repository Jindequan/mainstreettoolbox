import { describe, expect, it } from 'vitest';
import snow from './index';
import { isPrivateSnowField, isSnowCostMode, SNOW_COST_FIELDS, snowCostQuote } from './cost';

const example = {
  mode: 'cost', siteMinutes: '90', travelMinutes: '20', laborRate: '25',
  materials: '8', otherCosts: '0', targetMargin: '30',
};
const slug = 'snow-removal-pricing-calculator';

describe('snow removal cost quotes', () => {
  it('includes round-trip labor and rounds the minimum up to a cent', () => {
    const result = snowCostQuote(example);
    expect(result.primary.value).toBe('$76.91 per visit');
    expect(result.secondary).toEqual([
      { label: 'Labor cost', value: '$45.83' },
      { label: 'Total cost', value: '$53.83' },
      { label: 'Gross profit', value: '$23.08' },
      { label: 'Gross margin', value: '30.00%' },
    ]);
  });

  it('handles exact cent boundaries and values just above them', () => {
    const values = { ...example, siteMinutes: '0', travelMinutes: '0', materials: '0.07' };
    expect(snowCostQuote(values).primary.value).toBe('$0.10 per visit');
    expect(snowCostQuote({ ...values, materials: '0.070000000000000001' }).primary.value).toBe('$0.11 per visit');
    expect(snowCostQuote({ ...values, targetMargin: '0', materials: '0' }).primary.value).toBe('$0.00 per visit');
  });

  it('rejects invalid, negative, non-finite and out-of-range inputs', () => {
    for (const field of SNOW_COST_FIELDS) {
      for (const value of ['', '-1', 'Infinity', 'NaN', '1e309', 'abc']) {
        const result = snowCostQuote({ ...example, [field]: value });
        expect(result.verdict.level).toBe('bad');
        expect(result.primary.value).not.toContain('$');
      }
    }
    for (const targetMargin of ['100', '100.01', '999']) {
      expect(snowCostQuote({ ...example, targetMargin }).verdict.level).toBe('bad');
    }
    expect(snowCostQuote({ ...example, laborRate: '999999999999999999999999' }).verdict.level).toBe('bad');
  });

  it('keeps all three original modes and their prices', () => {
    const compute = (mode: string) => snow.compute({ mode, size: 'medium', hours: '2' }, [], snow.params);
    expect(compute('push').primary.value).toBe('$40.00 – $60.00 per push');
    expect(compute('seasonal').primary.value).toBe('$350.00 – $700.00 per season');
    expect(compute('hourly').primary.value).toBe('$80.00 – $150.00 for 2 hrs on site');
    expect(snow.compute(example, [], snow.params).primary.value).toBe('$76.91 per visit');
  });

  it('excludes private fields and cost mode from shared URLs only for snow', () => {
    expect(isSnowCostMode(slug, example)).toBe(true);
    expect(isSnowCostMode('another-tool', example)).toBe(false);
    for (const field of SNOW_COST_FIELDS) {
      expect(isPrivateSnowField(slug, field, example[field as keyof typeof example])).toBe(true);
      expect(isPrivateSnowField('another-tool', field, '10')).toBe(false);
    }
    expect(isPrivateSnowField(slug, 'mode', 'cost')).toBe(true);
    expect(isPrivateSnowField(slug, 'mode', 'push')).toBe(false);
    expect(isPrivateSnowField(slug, 'size', 'medium')).toBe(false);
  });
});
