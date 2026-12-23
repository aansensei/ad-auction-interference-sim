import type { Budget, TestedDesign, Results } from '../data/source';

export const rounds: readonly (readonly [Budget, TestedDesign])[] = [
  ['loose', 'naive_user'], ['medium', 'naive_user'], ['loose', 'budget_split'],
  ['tight', 'naive_user'], ['medium', 'budget_split'], ['tight', 'budget_split'],
];

export const shouldShip = (lift: number, threshold: number) => lift > threshold;

export function correctAnswer(data: Results, round: number, ship: boolean) {
  const [budget] = rounds[round];
  return ship === shouldShip(data.results[budget].truth, data.ship_threshold_pct);
}
export function verdict(data: Results, budget: Budget, design: TestedDesign) {
  const row = data.results[budget];
  const says = shouldShip(row[design], data.ship_threshold_pct), real = shouldShip(row.truth, data.ship_threshold_pct);
  if (says === real) return 'Right call';
  if (!says) return 'Would drop a real gain';
  return row.truth < 0 ? 'Would ship a loss' : 'Would ship no gain';
}
export function trustingScore(data: Results) {
  return rounds.reduce((score, [budget, design], i) => score + Number(correctAnswer(data, i, shouldShip(data.results[budget][design], data.ship_threshold_pct))), 0);
}

export const explanation: Record<TestedDesign, Record<Budget, string>> = {
  naive_user: {
    loose: 'Advertisers had money to spare, so the new version did not have to take any.',
    medium: 'Both versions spent the same wallets. The win you saw was partly the other side losing.',
    tight: 'Advertisers spent everything they had either way. The money only changed sides.',
  },
  budget_split: {
    loose: 'Each side had its own wallet, so the test caught the gain.',
    medium: 'Each side had its own wallet, so the test caught the loss.',
    tight: 'Each side had its own wallet, and the test showed that almost nothing changed.',
  },
};
