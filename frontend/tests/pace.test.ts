import { describe, expect, it } from 'vitest';
import {
  EXAMPLE_BUDGET,
  EXAMPLE_CAMPAIGNS,
  EXAMPLE_HISTORY,
  EXAMPLE_TODAY,
  calculatePace,
  daysInMonth,
  localDayKey,
  type Snapshot,
} from '../src/lib/pace';

describe('pace', () => {
  it('matches the example with history', () => {
    const r = calculatePace(EXAMPLE_BUDGET, EXAMPLE_CAMPAIGNS, EXAMPLE_TODAY, EXAMPLE_HISTORY)!;
    expect(r.daysInMonth).toBe(30);
    expect(r.elapsed).toBe(10);
    expect(r.left).toBe(20);
    expect(r.need).toBeCloseTo(88, 6);
    expect(r.speed).toBeCloseTo(133.3333, 3);
    expect(r.usedHistory).toBe(true);
    expect(r.forecast).toBeCloseTo(3906.6667, 3);
    expect(r.runOutDay).toBe(24);
    expect(r.state).toBe('over');
    expect(r.shareChanges[0].recentSpend).toBeCloseTo(140, 6);
    expect(r.shareChanges[0].change).toBeCloseTo(-126.6667, 3);
    expect(r.shareChanges[1].recentSpend).toBeCloseTo(260, 6);
    expect(r.shareChanges[1].change).toBeCloseTo(126.6667, 3);
    expect(r.hasLargeShareShift).toBe(true);
  });

  it('matches first visit without history', () => {
    const r = calculatePace(EXAMPLE_BUDGET, EXAMPLE_CAMPAIGNS, EXAMPLE_TODAY, [])!;
    expect(r.need).toBeCloseTo(88, 6);
    expect(r.speed).toBeCloseTo(124, 6);
    expect(r.usedHistory).toBe(false);
    expect(r.forecast).toBeCloseTo(3720, 6);
    expect(r.runOutDay).toBe(25);
    expect(r.shareChanges).toEqual([]);
    expect(r.hasLargeShareShift).toBe(false);
  });

  it('handles day 1 as new month', () => {
    const r = calculatePace(3000, [{ id: 'a', name: 'Search', spent: 0 }], new Date(2026, 10, 1))!;
    expect(r.elapsed).toBe(0);
    expect(r.left).toBe(30);
    expect(r.need).toBeCloseTo(100, 6);
    expect(r.state).toBe('new');
    expect(r.speed).toBeNull();
    expect(r.forecast).toBeNull();
    expect(r.runOutDay).toBeNull();
  });

  it('handles the last day of the month', () => {
    const r = calculatePace(3000, [{ id: 'a', name: 'Search', spent: 2600 }], new Date(2026, 10, 30))!;
    expect(r.elapsed).toBe(29);
    expect(r.left).toBe(1);
    expect(r.need).toBeCloseTo(400, 6);
    expect(r.forecast).toBeCloseTo(2600 + 2600 / 29, 6);
    expect(r.state).toBe('under');
  });

  it('handles already empty budget with no negative need', () => {
    const r = calculatePace(3000, [{ id: 'a', name: 'Search', spent: 3450 }], new Date(2026, 10, 11))!;
    expect(r.need).toBe(0);
    expect(r.state).toBe('empty');
    expect(r.runOutDay).toBeNull();
  });

  it('handles February (leap and non-leap) and 31-day months', () => {
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2026, 12)).toBe(31);
    const feb = calculatePace(2800, [{ id: 'a', name: 'Search', spent: 0 }], new Date(2026, 1, 1))!;
    expect(feb.daysInMonth).toBe(28);
    expect(feb.need).toBeCloseTo(100, 6);
    const dec = calculatePace(3100, [{ id: 'a', name: 'Search', spent: 1000 }], new Date(2026, 11, 11))!;
    expect(dec.daysInMonth).toBe(31);
    expect(dec.left).toBe(21);
    expect(dec.need).toBeCloseTo(100, 6);
  });

  it('handles zero speed and on-pace states', () => {
    const zero = calculatePace(3000, [{ id: 'a', name: 'Search', spent: 0 }], new Date(2026, 10, 11))!;
    expect(zero.speed).toBe(0);
    expect(zero.forecast).toBe(0);
    expect(zero.runOutDay).toBeNull();
    expect(zero.state).toBe('under');

    const onPace = calculatePace(3000, [{ id: 'a', name: 'Search', spent: 1000 }], new Date(2026, 10, 11))!;
    expect(onPace.state).toBe('onpace');
    expect(onPace.forecast).toBeCloseTo(3000, 6);
    expect(onPace.runOutDay).toBeNull();
  });

  it('uses the oldest snapshot in the last 7 days, not the newest', () => {
    const history: Snapshot[] = [
      { day: '2026-11-01', budget: 3000, campaigns: [{ id: 'a', name: 'Search', spent: 50 }] },
      { day: '2026-11-04', budget: 3000, campaigns: [{ id: 'a', name: 'Search', spent: 300 }] },
      { day: '2026-11-09', budget: 3000, campaigns: [{ id: 'a', name: 'Search', spent: 900 }] },
    ];
    const r = calculatePace(3000, [{ id: 'a', name: 'Search', spent: 1000 }], new Date(2026, 10, 10), history)!;
    expect(r.baselineDay).toBe('2026-11-04');
    expect(r.windowDays).toBe(6);
    expect(r.speed).toBeCloseTo(700 / 6, 6);
  });

  it('treats a lower total as a correction and ignores older history', () => {
    const history: Snapshot[] = [
      { day: '2026-11-08', budget: 3000, campaigns: [{ id: 'a', name: 'Search', spent: 900 }] },
    ];
    const r = calculatePace(3000, [{ id: 'a', name: 'Search', spent: 700 }], new Date(2026, 10, 11), history)!;
    expect(r.usedHistory).toBe(false);
    expect(r.speed).toBeCloseTo(70, 6);
    expect(r.shareChanges).toEqual([]);
  });

  it('uses local calendar date rather than UTC near midnight', () => {
    const lateLocal = new Date(2026, 10, 10, 23, 55, 0);
    expect(localDayKey(lateLocal)).toBe('2026-11-10');
    const r = calculatePace(3000, [{ id: 'a', name: 'Search', spent: 900 }], lateLocal)!;
    expect(r.dayOfMonth).toBe(10);
    expect(r.elapsed).toBe(9);
    expect(r.left).toBe(21);
  });

  it('does not count a newly added campaign as recent spend', () => {
    const history: Snapshot[] = [{ day: '2026-11-08', budget: 3000, campaigns: [{ id: 'a', name: 'Search', spent: 700 }] }];
    const r = calculatePace(3000, [
      { id: 'a', name: 'Search', spent: 800 },
      { id: 'b', name: 'Video', spent: 500 },
    ], new Date(2026, 10, 11), history)!;
    expect(r.usedHistory).toBe(false);
    expect(r.speed).toBeCloseTo(130, 6);
  });

  it('skips a zero entry after day 1, but trusts one from day 1', () => {
    const zero = (day: string): Snapshot[] => [{ day, budget: 3000, campaigns: [{ id: 'a', name: 'Search', spent: 0 }] }];
    const now = [{ id: 'a', name: 'Search', spent: 300 }];
    expect(calculatePace(3000, now, new Date(2026, 10, 5), zero('2026-11-04'))!.speed).toBeCloseTo(75, 6);
    expect(calculatePace(3000, now, new Date(2026, 10, 5), zero('2026-11-01'))!.usedHistory).toBe(true);
  });

  it('ignores snapshots from previous month after rollover', () => {
    const prev: Snapshot[] = [
      { day: '2026-10-30', budget: 3000, campaigns: [{ id: 'a', name: 'Search', spent: 2800 }] },
    ];
    const r = calculatePace(3000, [{ id: 'a', name: 'Search', spent: 100 }], new Date(2026, 10, 2), prev)!;
    expect(r.usedHistory).toBe(false);
    expect(r.speed).toBeCloseTo(100, 6);
  });
});
