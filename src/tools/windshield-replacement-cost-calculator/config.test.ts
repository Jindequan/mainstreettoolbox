import { describe, expect, it } from 'vitest';
import type { RegisteredTool } from '../../lib/types';
import tool from './index';

const registered: RegisteredTool = tool;
const run = (values: Record<string, string>) => registered.compute(values, [], registered.params);

describe('windshield registered tool', () => {
  it('prices standard replacement and includes the ADAS add-on', () => {
    const standard = run({ service: 'replace', vehicle: 'standard', adas: 'no' });
    const adas = run({ service: 'replace', vehicle: 'standard', adas: 'yes' });
    expect(standard.primary.value).toContain('$200.00 – $500.00');
    expect(adas.primary.value).toContain('$350.00 – $1,100.00');
    expect(adas.secondary?.some((line) => line.label === 'ADAS recalibration add-on')).toBe(true);
  });

  it('prices chips by count and clamps the count', () => {
    expect(run({ service: 'chip', chips: '2', vehicle: 'standard' }).primary.value)
      .toContain('$120.00 – $300.00');
    expect(run({ service: 'chip', chips: '20', vehicle: 'standard' }).primary.value)
      .toContain('$600.00 – $1,500.00');
  });
});
