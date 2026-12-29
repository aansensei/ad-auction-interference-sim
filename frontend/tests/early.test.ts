import { describe, expect, it } from 'vitest';
import early from '../public/data/early.json' with { type: 'json' };
import { validEarly, type CallKind, type Early } from '../src/data/source';
import {
  budgetLabels,
  findMapRow,
  mapAnswerSentence,
  mapReasonSentence,
  slotGrid,
  totalCounts,
  trayCalls,
  traySummary,
} from '../src/pages/Plan/CallMap/callMapModel';
import {
  beamAngleDeg,
  budgetSummarySentence,
  findPartialPart,
  findPartialPoint,
  panLoads,
  partErrors,
  partialStops,
  ratioOrder,
  round1,
  signedBias,
  splitSentence,
  togetherSentence,
} from '../src/pages/Research/SplitBalance/splitBalanceModel';

const real = early as Early;
const clone = () => structuredClone(real);

describe('validEarly', () => {
  it('accepts the exported early.json', () => {
    expect(validEarly(real)).toBe(true);
  });

  it('rejects a missing design', () => {
    const bad = clone() as unknown as Record<string, unknown>;
    const rows = bad.decision_map as Array<{ designs: Record<string, unknown> }>;
    delete rows[0].designs.switchback;
    expect(validEarly(bad)).toBe(false);
  });

  it('rejects 9 calls instead of 10', () => {
    const bad = clone();
    bad.decision_map[0].designs.naive_user.calls.pop();
    expect(validEarly(bad)).toBe(false);
  });

  it('rejects an unknown call value', () => {
    const bad = clone() as unknown as {
      decision_map: Array<{ designs: { naive_user: { calls: string[] } } }>;
    };
    bad.decision_map[0].designs.naive_user.calls[0] = 'maybe';
    expect(validEarly(bad)).toBe(false);
  });

  it('rejects a missing stop in partial_split', () => {
    const bad = clone();
    bad.partial_split.points = bad.partial_split.points.filter(
      p => !(p.budget_ratio === 1.0 && p.split_wallets === 50),
    );
    expect(validEarly(bad)).toBe(false);
  });
});

describe('callMapModel', () => {
  it('computes the exact totals for all four designs', () => {
    expect(totalCounts(real, 'naive_user')).toMatchObject({ shippedBad: 86, missedGood: 4 });
    expect(totalCounts(real, 'budget_split')).toMatchObject({ shippedBad: 0, missedGood: 84 });
    expect(totalCounts(real, 'switchback')).toMatchObject({ shippedBad: 155, missedGood: 0 });
    expect(totalCounts(real, 'cluster')).toMatchObject({ shippedBad: 0, missedGood: 384 });
  });

  it('keeps shipped_bad and missed_good apart in the answer sentence', () => {
    expect(mapAnswerSentence(real, 'naive_user')).toBe(
      'In 600 simulated tests, Usual A/B shipped 86 updates that did not help and missed 4 that did.',
    );
    expect(mapAnswerSentence(real, 'cluster')).toBe(
      'In 600 simulated tests, Category split shipped 0 updates that did not help and missed 384 that did.',
    );
    expect(mapReasonSentence(real, 'naive_user')).toBe('66 of the 86 bad launches came where wallets follow past spend.');
    expect(mapReasonSentence(real, 'switchback')).toBe('135 of the 155 bad launches came where wallets follow past spend.');
    expect(mapReasonSentence(real, 'budget_split')).toContain('too careful');
  });

  it('reads tight and loose rows without swapping them and preserves seed order', () => {
    const tight = findMapRow(real.decision_map, 'past_spend', 0.4);
    const loose = findMapRow(real.decision_map, 'past_spend', 2.0);
    expect(budgetLabels[tight.budget_ratio]).toBe('Tight (0.4)');
    expect(budgetLabels[loose.budget_ratio]).toBe('Loose (2.0)');
    expect(tight.truth_pct).toBeCloseTo(-0.04, 2);
    expect(loose.truth_pct).toBeCloseTo(4.27, 2);

    const summary = traySummary(tight, 'naive_user');
    expect(summary.calls.slice(0, 5)).toEqual([
      'shipped_bad',
      'shipped_bad',
      'shipped_bad',
      'right',
      'shipped_bad',
    ]);
  });
});

describe('tray layout', () => {
  it('keeps ten markets in one row, in their own order', () => {
    const { height, place } = slotGrid(10);
    expect(height).toBe(32);
    expect(place(9)).toEqual({ x: 117.5, y: 10 });
    expect(trayCalls(['right', 'shipped_bad'])).toEqual(['right', 'shipped_bad']);
  });

  it('puts fifty markets in five rows with the wrong calls first', () => {
    const { card, height, place } = slotGrid(50);
    const spots = Array.from({ length: 50 }, (_, i) => place(i));
    expect(new Set(spots.map(s => `${s.x} ${s.y}`)).size).toBe(50);
    expect(Math.max(...spots.map(s => s.y)) + card.height).toBeLessThanOrEqual(height);
    const calls: CallKind[] = Array.from({ length: 50 }, (_, i) => (i === 49 ? 'shipped_bad' : i === 48 ? 'missed_good' : 'right'));
    expect(trayCalls(calls).slice(0, 3)).toEqual(['shipped_bad', 'missed_good', 'right']);
    expect(calls[0]).toBe('right');
  });
});

describe('splitBalanceModel', () => {
  it('hides parts at 10, 50 and 100 and returns them at 0, 25 and 200', () => {
    for (const ratio of ratioOrder) {
      for (const stop of partialStops) {
        const part = findPartialPart(real, ratio, stop);
        if (stop === 10 || stop === 50 || stop === 100) {
          expect(part).toBeNull();
        } else {
          expect(part).not.toBeNull();
          expect(part?.split_wallets).toBe(stop);
        }
      }
    }
  });

  it('computes errors and beam angle on one scale', () => {
    const zeroPart = findPartialPart(real, 1.0, 0)!;
    const errs = partErrors(zeroPart);
    expect(errs.bigError).toBeCloseTo(-18.45, 2);
    expect(errs.restError).toBeCloseTo(21.81, 2);

    const pt0 = findPartialPoint(real, 1.0, 0);
    const pt25 = findPartialPoint(real, 1.0, 25);
    expect(beamAngleDeg(signedBias(pt25))).toBeGreaterThan(beamAngleDeg(signedBias(pt0)));
  });

  it('puts each error on the pan it pulls and keeps the sum equal to the total error', () => {
    for (const ratio of ratioOrder) {
      for (const stop of partialStops) {
        const bias = signedBias(findPartialPoint(real, ratio, stop));
        const { low, high } = panLoads(findPartialPart(real, ratio, stop), bias);
        expect(low.points).toBeLessThanOrEqual(0);
        expect(high.points).toBeGreaterThanOrEqual(0);
        expect(Math.abs(low.points + high.points - bias)).toBeLessThan(0.025);
      }
    }
    // with tight budgets both errors push up, so both sit on the same pan
    const tight = panLoads(findPartialPart(real, 0.4, 0), 15.7);
    expect(tight.low.slabs).toHaveLength(0);
    expect(tight.high.slabs.filter(kind => kind === 'rest')).toHaveLength(14);
    expect(tight.high.slabs.filter(kind => kind === 'big')).toHaveLength(2);
    expect(panLoads(null, 9.43).high.slabs).toEqual(Array(9).fill('total'));
    expect(togetherSentence(-0.41, true)).toBe('Together, the test says 0.4 points too little.');
    expect(togetherSentence(9.43, false)).toBe('The test says 9.4 points too much.');
  });

  it('writes sentences with the right numbers and direction across budgets and stops', () => {
    for (const ratio of ratioOrder) {
      const none = findPartialPoint(real, ratio, 0);
      for (const stop of partialStops) {
        const pt = findPartialPoint(real, ratio, stop);
        const text = splitSentence(pt, none);
        expect(text).toContain(round1(pt.error_points));
        if (stop === 0) continue;
        expect(text).toContain(round1(none.error_points));
        if (pt.error_points > none.error_points) expect(text).toContain('grows');
        else if (pt.error_points < none.error_points) expect(text).toContain('shrinks');
        else expect(text).toContain('stays at');
      }
    }
    expect(splitSentence(findPartialPoint(real, 1.0, 25), findPartialPoint(real, 1.0, 0))).toBe(
      'Split the 25 biggest wallets: the error grows from 3.6 to 13.1 points.',
    );
    expect(splitSentence(findPartialPoint(real, 1.0, 200), findPartialPoint(real, 1.0, 0))).toBe(
      'Split all 200 wallets: the error shrinks from 3.6 to 0.5 points.',
    );
    expect(budgetSummarySentence(real, 0.4)).toContain('0.2 against 13.8');
    expect(budgetSummarySentence(real, 2.0)).toContain('1.4 against 1.0');
  });
});
