import { describe, expect, it } from 'vitest';
import type { RegisteredTool } from '../../lib/types';
import tool from './index';
import { computeDeadline, VERIFIED_STATES } from './engine';

const registered: RegisteredTool = tool;
const run = (values: Record<string, string>) => registered.compute(values, [], registered.params);

describe('security deposit registered tool', () => {
  it('exposes every verified state and returns the engine deadline', () => {
    expect(registered.fields.find((field) => field.id === 'state')?.options?.map((option) => option.value))
      .toEqual(VERIFIED_STATES);
    for (const state of VERIFIED_STATES) {
      const result = run({ state, vacate: '2026-07-01' });
      const expected = computeDeadline(state, { vacate: '2026-07-01' });
      expect(result.primary.value).toBe(expected.noStatute ? 'No statutory deadline' : expected.deadline);
      expect(result.verdict.text).toBe(expected.penalty);
    }
  });

  it('passes the Florida claim choice and Arizona demand date to the engine', () => {
    expect(run({ state: 'FL', vacate: '2026-02-01', claim: 'yes' }).primary.value).toBe('2026-03-03');
    expect(run({ state: 'FL', vacate: '2026-02-01', claim: 'no' }).primary.value).toBe('2026-02-16');
    expect(run({ state: 'AZ', vacate: '2026-06-20', demand: '2026-07-01' }).primary.value)
      .toBe(computeDeadline('AZ', { vacate: '2026-06-20', demand: '2026-07-01' }).deadline);
  });

  it('handles invalid dates and states without throwing', () => {
    expect(run({ state: 'CA', vacate: '2026-02-30' }).primary.value).toBe('—');
    expect(run({ state: 'XX', vacate: '2026-02-01' }).primary.value).toBe('—');
  });
});
