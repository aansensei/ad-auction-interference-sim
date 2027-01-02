import { expect, it } from 'vitest';
import markets from '../public/data/markets.json';
import results from '../public/data/results.json';
import { budgets, validMarkets, type Markets } from '../src/data/source';
import { face, launches, wrongCalls } from '../src/pages/Home/MarketWall/marketWallModel';

const real = markets as Markets;

it('accepts the exported markets and rejects broken ones', () => {
  expect(validMarkets(real)).toBe(true);
  expect(validMarkets({ ...real, seeds: 49 })).toBe(false);
  const short = structuredClone(real);
  short.budgets.tight.naive_user.wrong.pop();
  expect(validMarkets(short)).toBe(false);
  const text = structuredClone(real) as unknown as { budgets: { loose: { truth_pct: unknown[] } } };
  text.budgets.loose.truth_pct[3] = '5.6';
  expect(validMarkets(text)).toBe(false);
});

it('agrees with the averages in results.json', () => {
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
  for (const b of budgets) {
    const row = results.results[b], block = real.budgets[b];
    expect(Math.abs(mean(block.truth_pct) - row.truth)).toBeLessThan(0.011);
    expect(Math.abs(mean(block.naive_user.lift_pct) - row.naive_user)).toBeLessThan(0.011);
    expect(Math.abs(mean(block.budget_split.lift_pct) - row.budget_split)).toBeLessThan(0.011);
    expect(row.wrong_calls.naive_user).toBe(wrongCalls(real, b, 'naive_user'));
    expect(row.wrong_calls.budget_split).toBe(wrongCalls(real, b, 'budget_split'));
  }
});

it('counts calls and marks a wrong one as an empty card', () => {
  expect(budgets.map(b => wrongCalls(real, b, 'naive_user'))).toEqual([0, 50, 50]);
  expect(budgets.map(b => wrongCalls(real, b, 'budget_split'))).toEqual([0, 0, 0]);
  expect(launches(real, 'medium', 'naive_user')).toBe(50);
  const view = { budget: 'medium', design: 'naive_user' } as const;
  expect(face(real, { ...view, side: 'test' }, 0)).toEqual({ value: 6.19, look: 'launch' });
  expect(face(real, { ...view, side: 'truth' }, 0).look).toBe('empty');
  expect(face(real, { ...view, design: 'budget_split', side: 'truth' }, 0).look).toBe('wait');
});
