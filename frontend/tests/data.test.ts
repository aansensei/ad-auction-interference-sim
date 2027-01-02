import { expect, it } from 'vitest';
import results from '../public/data/results.json';
import { validResults, validPlan, validBenchmark } from '../src/data/source';
import { trustingScore, shouldShip } from '../src/lib/play';
import plan from './fixtures/plan.json';
import benchmark from './fixtures/benchmark.json';

it('validates the results and computes the trusting score', () => {
  expect(validResults(results)).toBe(true);
  if (validResults(results)) expect(trustingScore(results)).toBe(4);
  expect(shouldShip(.5, .5)).toBe(false);
  expect(validResults({ ...results, version: 2 })).toBe(false);
});
it('requires all slider measurements and integer counts within the seed count', () => {
  const withMedium = (row: unknown) => ({ ...results, results: { ...results.results, medium: row } });
  const row = results.results.medium;
  expect(validResults(withMedium({ ...row, switchback_4h: undefined }))).toBe(false);
  expect(validResults(withMedium({ ...row, wrong_calls: { ...row.wrong_calls, switchback_4h: 49.5 } }))).toBe(false);
  expect(validResults(withMedium({ ...row, wrong_calls: { ...row.wrong_calls, naive_user: results.seeds + 1 } }))).toBe(false);
  expect(validResults(withMedium({ ...row, wrong_calls: { naive_user: 0, budget_split: 0 } }))).toBe(false);
  expect(validResults({ ...results, seeds: 0 })).toBe(false);
});
it('validates test-only plan and benchmark files', () => {
  expect(validPlan(plan)).toBe(true);
  expect(validBenchmark(benchmark)).toBe(true);
  expect(validPlan({ ...plan, rows: [{ ...plan.rows[0], wrong_decision_rate: 8 }] })).toBe(false);
  expect(validBenchmark({ ...benchmark, rows: [{ ...benchmark.rows[0], ci_coverage: -1 }] })).toBe(false);
});
