import { expect, it } from 'vitest';
import results from '../public/data/results.json';
import { budgets, type Results } from '../src/data/source';
import { sliderAnswer, sliderMarks, sliderScale } from '../src/pages/Home/budgetSliderModel';

const data = results as Results;

it('uses one scale for all measured stops', () => {
  const scale = sliderScale(data);
  for (const budget of budgets) for (const mark of sliderMarks) {
    const value = data.results[budget][mark];
    expect(scale.at(value)).toBeGreaterThan(0);
    expect(scale.at(value)).toBeLessThan(100);
  }
  expect(scale.at(data.results.medium.truth)).toBeLessThan(scale.at(0));
  expect(scale.at(data.results.medium.naive_user)).toBeGreaterThan(scale.at(0));
});

it('answers from the numbers rather than the budget name', () => {
  const { loose, medium, tight } = data.results;
  const threshold = data.ship_threshold_pct;
  expect(sliderAnswer(loose, threshold)).toBe('The usual A/B test says ship it. Revenue really would rise.');
  expect(sliderAnswer(medium, threshold)).toBe('The usual A/B test says ship it. Revenue would fall.');
  expect(sliderAnswer(tight, threshold)).toContain('too small to ship');
  expect(sliderAnswer({ ...medium, naive_user: -2 }, threshold)).toContain('The usual A/B test says wait.');
  expect(sliderAnswer({ ...loose, naive_user: 0 }, threshold)).toContain('Revenue would rise enough to ship.');
});
