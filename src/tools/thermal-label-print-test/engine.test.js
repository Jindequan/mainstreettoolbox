import { describe, expect, it } from 'vitest';
import { formats, gauge, exactPDF, diagnose } from './engine.js';

describe('thermal label vector geometry', () => {
  it.each([
    ['inch', 101.6, 152.4, '288 432', '10.8 76.2 m 90.8 76.2 l S', '50.8 16.2 m 50.8 136.2 l S'],
    ['metric', 100, 150, '283.46456693 425.19685039', '10 75 m 90 75 l S', '50 15 m 50 135 l S'],
  ])('exact %s label and gauge', (key, w, h, box, horizontal, vertical) => {
    const f = formats[key];
    const svg = gauge(f), pdf = exactPDF(f);
    expect(svg).toContain(`width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}"`);
    expect(svg).toContain('width="80" height="120"');
    expect(svg).toContain('NO POSTAGE');
    expect(pdf).toContain(`/MediaBox [0 0 ${box}]`);
    expect(pdf).toContain('/Count 1');
    expect(pdf).toContain(horizontal);
    expect(pdf).toContain(vertical);
    expect(pdf).toContain('NO POSTAGE');
    expect(pdf).toContain(f.name === '4x6-inch' ? '4 x 6 IN' : '100 x 150 MM');
    const xref = Number(pdf.match(/startxref\n(\d+)/)[1]);
    expect(pdf.slice(xref, xref + 4)).toBe('xref');
    expect(new TextEncoder().encode(pdf).length).toBe(pdf.length);
  });
});

describe('physical measurement diagnosis', () => {
  it.each([
    [80,120,'Both axes look correctly scaled'],
    [80.5,119.5,'Both axes look correctly scaled'],
    [78.7,118.1,'Print is coming out smaller'],
    [82,123,'Print is coming out larger'],
    [80,108,'Uneven scaling detected'],
    [120,80,'Axes may be swapped'],
    [80,null,'Measured axis looks correctly scaled'],
    [null,120,'Measured axis looks correctly scaled'],
    [0,120,'Check your measurements'],
    [201,120,'Check your measurements'],
    [NaN,120,'Check your measurements'],
    [null,null,'Ready to check'],
  ])('classifies horizontal=%s vertical=%s', (w,h,title) => {
    expect(diagnose(w,h).title).toBe(title);
  });
});
