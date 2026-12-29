import {
  designs,
  mapRatios,
  walletRules,
  type CallKind,
  type DecisionMapRow,
  type Design,
  type Early,
  type MapRatio,
  type WalletRule,
} from '../../../data/source';
import { designNames, percent } from '../../../lib/format';

export const walletLabels: Record<WalletRule, string> = {
  past_spend: 'Past spend',
  half_equal: 'Half and half',
  equal: 'Equal shares',
};

export const budgetLabels: Record<MapRatio, string> = {
  0.4: 'Tight (0.4)',
  0.7: 'Fairly tight (0.7)',
  1.0: 'Medium (1.0)',
  2.0: 'Loose (2.0)',
};

// words for the picture, the ratio stays in the table
export const budgetWords: Record<MapRatio, string> = {
  0.4: 'Tight',
  0.7: 'Fairly tight',
  1.0: 'Medium',
  2.0: 'Loose',
};

export const shortDesignNames: Record<Design, string> = {
  naive_user: 'Usual A/B',
  budget_split: 'Split budget',
  switchback: 'Switch 4h',
  cluster: 'Category split',
};

export const callLabels: Record<CallKind, string> = {
  right: 'Right call',
  shipped_bad: 'Bad launch',
  missed_good: 'Good one missed',
};

export function parseMapDesign(raw: string | null): Design {
  return raw && designs.includes(raw as Design) ? (raw as Design) : 'naive_user';
}

export function findMapRow(
  rows: DecisionMapRow[],
  wallets: WalletRule,
  ratio: MapRatio,
): DecisionMapRow {
  const row = rows.find(item => item.wallets === wallets && item.budget_ratio === ratio);
  if (!row) throw new Error(`missing decision map row: ${wallets} ${ratio}`);
  return row;
}

export function countCalls(calls: CallKind[]) {
  let right = 0;
  let shippedBad = 0;
  let missedGood = 0;
  for (const call of calls) {
    if (call === 'right') right += 1;
    else if (call === 'shipped_bad') shippedBad += 1;
    else missedGood += 1;
  }
  return { right, shippedBad, missedGood };
}

export function totalCounts(data: Early, design: Design) {
  const allCalls = data.decision_map.flatMap(row => row.designs[design].calls);
  return { ...countCalls(allCalls), total: allCalls.length };
}

export function mapAnswerSentence(data: Early, design: Design) {
  const { shippedBad, missedGood, total } = totalCounts(data, design);
  const name = designNames[design];
  const updates = shippedBad === 1 ? 'update' : 'updates';
  if (shippedBad === 0 && missedGood === 0) return `${name} got all ${total} simulated tests right.`;
  return `In ${total} simulated tests, ${name} shipped ${shippedBad} ${updates} that did not help and missed ${missedGood} that did.`;
}

// where the bad launches happen, or how careful the test is when there are none
export function mapReasonSentence(data: Early, design: Design) {
  const { shippedBad, missedGood } = totalCounts(data, design);
  if (shippedBad > 0) {
    const past = data.decision_map
      .filter(row => row.wallets === 'past_spend')
      .reduce((sum, row) => sum + countCalls(row.designs[design].calls).shippedBad, 0);
    return `${past} of the ${shippedBad} bad launches came where wallets follow past spend.`;
  }
  return missedGood > 0 ? 'It never shipped a bad update. When it was wrong, it was too careful.' : '';
}

export function trayKey(wallets: WalletRule, ratio: MapRatio) {
  return `${wallets}-${ratio}`;
}

export function traySummary(row: DecisionMapRow, design: Design) {
  const entry = row.designs[design];
  const counts = countCalls(entry.calls);
  return {
    walletsLabel: walletLabels[row.wallets],
    budgetLabel: budgetLabels[row.budget_ratio],
    truth: percent(row.truth_pct, 2),
    range: `${percent(row.truth_low_pct, 2)} to ${percent(row.truth_high_pct, 2)}`,
    measured: percent(entry.lift_pct, 2),
    calls: entry.calls,
    counts,
  };
}

const slotColumns = 10;

// few markets stand in one row, many markets make a block with ten in a row
export function slotGrid(count: number) {
  const single = count <= slotColumns;
  const card = { width: 11, height: single ? 20 : 8, round: single ? 2.4 : 2 };
  const step = card.height + 2;
  const top = single ? 10 : 2;
  const lines = Math.max(1, Math.ceil(count / slotColumns));
  return {
    card,
    lift: single ? -9 : 0,
    height: top + lines * step,
    place: (index: number) => ({
      x: (index % slotColumns) * 13 + 0.5,
      y: top + Math.floor(index / slotColumns) * step,
    }),
  };
}

const callOrder: Record<CallKind, number> = { shipped_bad: 0, missed_good: 1, right: 2 };

// in a block the wrong calls come first, so two trays compare at a glance
export function trayCalls(calls: CallKind[]) {
  return calls.length <= slotColumns ? calls : [...calls].sort((a, b) => callOrder[a] - callOrder[b]);
}

export function waveDelayMs(rowIndex: number, colIndex: number, originIndex: number) {
  // radiate the flip from the pressed design tab along the rack
  const originCol = Math.min(mapRatios.length - 1, originIndex);
  const dist = Math.abs(colIndex - originCol) + rowIndex;
  return dist * 34;
}

export { mapRatios, walletRules };
