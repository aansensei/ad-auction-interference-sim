import { durations, type Early, type MapRatio, type Plan, type BasicResults } from '../../data/source';
import { percent } from '../../lib/format';

export type Row = { label: string; value: number; text: string };
export type Answer = { answer: string; rows: Row[]; note: string };
const gain = (label: string, value: number): Row => ({ label, value, text: percent(value) });

export function unevenBudgets(matched: BasicResults, uneven: BasicResults): Answer {
  const before = matched.results.medium.truth, after = uneven.results.medium.truth;
  return {
    answer: before < 0 && after > 0 ? 'The loss turns into a gain.' : 'The size of the gain.',
    rows: [gain('Matching', before), gain('Uneven', after)],
    note: `Average real change in revenue at medium budgets. With uneven budgets the usual test reads ${percent(uneven.results.medium.naive_user)}, still too high.`,
  };
}

export function longerTest(plan: Plan): Answer {
  const wrong = durations.map(d => Math.round((plan.rows.find(r => r.budget === 'medium' && r.leak === 'low' && r.days === d && r.design === 'naive_user')?.wrong_decision_rate ?? 0) * plan.seeds));
  return {
    answer: wrong[2] < wrong[0] ? 'It helps a little.' : 'No. It stays wrong.',
    rows: durations.map((d, i) => ({ label: `${d} days`, value: wrong[i], text: `${wrong[i]} of ${plan.seeds}` })),
    note: `Wrong calls by the usual test at medium budgets. ${plan.seeds} simulated markets, a small sample.`,
  };
}

export function clickModel(early: Early): Answer {
  const at = (ratio: MapRatio) => early.decision_map.find(r => r.wallets === 'past_spend' && r.budget_ratio === ratio)?.truth_pct ?? 0;
  const [loose, medium, tight] = [at(2), at(1), at(.4)];
  return {
    answer: loose > 0 && medium < 0 ? 'Only while budgets last.' : 'It depends on the budgets.',
    rows: [gain('Loose', loose), gain('Medium', medium), gain('Tight', tight)],
    note: `Average real change in revenue, budgets based on past spending. ${early.seeds} smaller simulated markets.`,
  };
}
