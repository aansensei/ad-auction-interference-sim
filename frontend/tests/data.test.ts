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
it('validates test-only plan and benchmark files', () => {
  expect(validPlan(plan)).toBe(true);
  expect(validBenchmark(benchmark)).toBe(true);
  expect(validPlan({ ...plan, rows: [{ ...plan.rows[0], wrong_decision_rate: 8 }] })).toBe(false);
  expect(validBenchmark({ ...benchmark, rows: [{ ...benchmark.rows[0], ci_coverage: -1 }] })).toBe(false);
});
