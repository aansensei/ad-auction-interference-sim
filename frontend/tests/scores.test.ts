import { expect, it } from 'vitest';
import benchmark from '../public/data/benchmark.json';
import { validBenchmark } from '../src/data/source';
import { groupScores } from '../src/lib/scores';

const row = { estimator: 'mine', bias_pct: 0, rmse_pct: 0, ci_coverage: 1, wrong_decision_rate: 0 };

it('groups the published scores by test, with plain names', () => {
  expect(validBenchmark(benchmark)).toBe(true);
  const groups = groupScores(benchmark.rows);
  expect(groups.map(g => g.design)).toEqual(['Usual A/B', 'Split budget']);
  expect(groups[0].rows.map(r => r.name)).toEqual(['This project', 'With CUPED', 'Daily pairs']);
  expect(groups.flatMap(g => g.rows)).toHaveLength(benchmark.rows.length);
});

it('keeps names it does not know', () => {
  expect(groupScores([row])).toEqual([{ design: '', rows: [{ ...row, name: 'mine' }] }]);
  expect(groupScores([{ ...row, estimator: 'mine on switchback_1h' }])[0].design).toBe('switchback_1h');
});
