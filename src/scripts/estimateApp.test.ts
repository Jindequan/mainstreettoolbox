import { describe, expect, it, vi } from 'vitest';
import { hydrateEstimateDraft, type EstimateState } from './estimateApp';

const line = { id: 'quote-1', desc: 'Snow removal', note: '$40–60 per push', qty: 1, price: 50 };

describe('estimate draft hydration', () => {
  it('initializes the first calculator handoff, preserving its line', () => {
    const s = hydrateEstimateDraft({ lines: [line] })!;
    expect(s.biz).toEqual({ name: '', phone: '', email: '', address: '', logo: '' });
    expect(s.client).toEqual({ name: '', contact: '', address: '' });
    expect(s.estNo).toMatch(/^EST-/);
    expect(s.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(s.expires).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(s.lines).toEqual([line]);
    expect(s.lines[0].price).toBe(50);
  });

  it('fills a partial draft without losing its fields or falsy values', () => {
    const s = hydrateEstimateDraft({
      lines: [line], biz: { name: 'Example business', phone: '', address: null },
      client: { name: 'Example client' }, notes: '', discountPct: 0,
      showSignature: false, estNo: 'EST-EXAMPLE', expires: '',
    })!;
    expect(s.biz).toEqual({ name: 'Example business', phone: '', email: '', address: '', logo: '' });
    expect(s.client).toEqual({ name: 'Example client', contact: '', address: '' });
    expect(s.notes).toBe('');
    expect(s.discountPct).toBe(0);
    expect(s.showSignature).toBe(false);
    expect(s.estNo).toBe('EST-EXAMPLE');
    expect(s.expires).toBe('');
    expect(s.lines).toEqual([line]);
  });

  it('preserves a complete draft exactly, including identity, payment details and existing lines', () => {
    const s: EstimateState = {
      trade: 'lawn-care-mowing', biz: { name: 'Example business', phone: '000', email: 'test@example.invalid', address: 'Example', logo: '' },
      client: { name: 'Example client', contact: '', address: '' },
      estNo: 'EST-EXAMPLE-2', date: '2026-12-29', expires: '2027-01-29',
      lines: [line, { ...line, id: 'quote-2', desc: 'Sidewalk', price: 20 }],
      discountPct: 5, taxPct: 2, deposit: 10, notes: 'Example terms', showSignature: false,
    };
    expect(hydrateEstimateDraft(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });

  it.each([
    ['2026-12-29', '2027-01-28'],
    ['2027-01-31', '2027-03-02'],
    ['2028-01-31', '2028-03-01'],
    ['2027-03-01', '2027-03-31'],
    ['2027-10-20', '2027-11-19'],
  ])('adds 30 calendar days to partial date %s, preserving the issue date', (date, expires) => {
    expect(hydrateEstimateDraft({ lines: [line], date })).toMatchObject({ date, expires });
  });

  it('gives the first handoff a 30-calendar-day expiry across year-end', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-12-29T12:00:00Z'));
      expect(hydrateEstimateDraft({ lines: [line] })).toMatchObject({
        date: '2026-12-29', expires: '2027-01-28',
      });
      // Existing explicit date/expiry, including an empty date, is not overwritten.
      expect(hydrateEstimateDraft({ lines: [line], date: '', expires: '' })).toMatchObject({
        date: '', expires: '',
      });
      expect(hydrateEstimateDraft({ lines: [line], date: '2027-02-30' })).toMatchObject({
        date: '2027-02-30', expires: '2027-01-28',
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('rejects an absent or unusable draft cleanly', () => {
    expect(hydrateEstimateDraft(null)).toBeNull();
    expect(hydrateEstimateDraft({})).toBeNull();
    expect(hydrateEstimateDraft({ lines: [] })).toBeNull();
    expect(hydrateEstimateDraft({ lines: 'not lines' })).toBeNull();
  });
});
