import { describe, expect, it } from 'vitest';
import { check, parseAmount } from '../src/lib/check';

describe('check', () => {
  it('finds moved money in the example', () => {
    const r = check(50000, 50000, 46000, 55000, 0)!;
    expect(r.reported * 100).toBeCloseTo(19.57, 2);
    expect(r.total * 100).toBeCloseTo(1);
    expect(r.share).toBeCloseTo(.8);
    expect(r.heading).toBe('Most of this win may be moved money.');
  });
  it('recognizes a pure transfer', () => {
    const r = check(50, 50, 45, 55, 0)!;
    expect(r.reported * 100).toBeCloseTo(22.22, 2);
    expect(r.total).toBeCloseTo(0); expect(r.share).toBe(1);
  });
  it('accounts for expected growth', () => {
    const r = check(100, 100, 110, 120, 10)!;
    expect(r.loss).toBeCloseTo(0);
    expect(r.share).toBeCloseTo(0);
    expect(r.heading).toBe('No sign of moved money here.');
  });
  it('detects no growth', () => expect(check(100, 100, 90, 100, 0)!.heading).toBe('The new version did not grow.'));
  it('detects some moved money', () => expect(check(100, 100, 97, 110, 0)!.heading).toBe('Some of this win may be moved money.'));
  it('handles unequal groups', () => {
    const r = check(100, 200, 90, 220, 0)!;
    expect(r.reported).toBeCloseTo(220 / 90 / 2 - 1);
    expect(r.share).toBeCloseTo(.5);
  });
  it.each([0, -1, '', 'text', Infinity])('rejects invalid revenue %s', v => expect(check(v, 100, 90, 110, 0)).toBeNull());
  it('rejects missing or impossible growth', () => { expect(check(50,50,45,55,'')).toBeNull(); expect(check(50,50,45,55,-100)).toBeNull(); });
  it('accepts pasted currency', () => expect(parseAmount('$50,000')).toBe(50000));
});
