import { budgets, sliderTests, type Results, type SliderRow } from '../../data/source';

export const sliderMarks = ['truth', ...sliderTests] as const;
export const sliderLabels = {
  truth: 'True effect',
  naive_user: 'Naive A/B says',
  switchback_4h: 'Switchback (4 hours) says',
  budget_split: 'Budget split says',
} as const;

export function sliderScale(data: Results) {
  const values = budgets.flatMap(b => sliderMarks.map(mark => data.results[b][mark]));
  const low = Math.floor(Math.min(0, ...values)) - 1, high = Math.ceil(Math.max(0, ...values)) + 1;
  return { low, high, at: (value: number) => 100 * (value - low) / (high - low) };
}

export function sliderAnswer(row: SliderRow, threshold: number) {
  const ship = row.naive_user > threshold, gain = row.truth > threshold;
  if (ship && gain) return 'The usual A/B test says ship it. Revenue really would rise.';
  if (ship && row.truth < 0) return 'The usual A/B test says ship it. Revenue would fall.';
  if (ship) return 'The usual A/B test says ship it. The real gain is too small to ship.';
  if (gain) return 'The usual A/B test says wait. Revenue would rise enough to ship.';
  return 'The usual A/B test says wait. There is no gain large enough to ship.';
}
