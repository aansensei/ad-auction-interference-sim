import { expect, test } from 'vitest';
import early from '../public/data/early.json';
import plan from '../public/data/plan.json';
import results from '../public/data/results.json';
import uneven from '../public/data/uneven.json';
import { validEarly, validPlan, validBasicResults, type Early, type Plan, type BasicResults } from '../src/data/source';
import { clickModel, longerTest, unevenBudgets } from '../src/pages/Home/answersModel';

test('the home page answers follow the data files', () => {
  expect([validBasicResults(uneven), validPlan(plan), validEarly(early)]).toEqual([true, true, true]);
  const budgets = unevenBudgets(results as BasicResults, uneven as BasicResults);
  expect(budgets.answer).toBe('The loss turns into a gain.');
  expect(budgets.rows.map(r => r.text)).toEqual(['−1.9%', '+1.6%']);
  expect(budgets.note).toContain('+5.1%');
  expect(longerTest(plan as Plan).rows.map(r => r.text)).toEqual(['10 of 10', '10 of 10', '10 of 10']);
  expect(clickModel(early as Early).rows.map(r => r.text)).toEqual(['+4.3%', '−2.0%', '0.0%']);
});

test('the words change when the numbers do', () => {
  const swapped = unevenBudgets(uneven as BasicResults, results as BasicResults);
  expect(swapped.answer).toBe('The size of the gain.');
  const better = { ...plan, rows: plan.rows.map(r => r.days === 28 ? { ...r, wrong_decision_rate: 0 } : r) } as Plan;
  expect(longerTest(better).answer).toBe('It helps a little.');
});
