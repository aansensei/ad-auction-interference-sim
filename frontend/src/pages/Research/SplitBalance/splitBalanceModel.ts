import {
  partialRatios,
  partialStops,
  type Early,
  type PartialPart,
  type PartialPoint,
  type PartialRatio,
  type PartialStop,
} from '../../../data/source';
import { percent } from '../../../lib/format';

export const ratioToName: Record<PartialRatio, string> = {
  0.4: 'Tight',
  1.0: 'Medium',
  2.0: 'Loose',
};

export const ratioOrder: PartialRatio[] = [...partialRatios];

export const MAX_BALANCE_ERROR = 20;
export const MAX_TILT_DEG = 13;
export const MAX_RAIL_ERROR = 20;

export function findPartialPoint(
  data: Early,
  ratio: PartialRatio,
  stop: PartialStop,
): PartialPoint {
  const pt = data.partial_split.points.find(
    item => item.budget_ratio === ratio && item.split_wallets === stop,
  );
  if (!pt) throw new Error(`missing partial point: ${ratio} ${stop}`);
  return pt;
}

export function findPartialPart(
  data: Early,
  ratio: PartialRatio,
  stop: PartialStop,
): PartialPart | null {
  return (
    data.partial_split.parts.find(
      item => item.budget_ratio === ratio && item.split_wallets === stop,
    ) ?? null
  );
}

export function partErrors(part: PartialPart) {
  return {
    bigError: Number((part.measured_big_25 - part.true_big_25).toFixed(2)),
    restError: Number((part.measured_rest - part.true_rest).toFixed(2)),
  };
}

export type SlabKind = 'big' | 'rest' | 'total';
export type PanLoad = { points: number; slabs: SlabKind[] };

// errors below zero pull the answer down, errors above zero push it up, one slab is one point
export function panLoads(part: PartialPart | null, bias: number): { low: PanLoad; high: PanLoad } {
  const errors = part && partErrors(part);
  const loads: [SlabKind, number][] = errors
    ? [['rest', errors.restError], ['big', errors.bigError]]
    : [['total', bias]];
  const pan = (side: number): PanLoad => {
    const own = loads.filter(([, value]) => value * side > 0);
    return {
      points: own.reduce((sum, [, value]) => sum + value, 0),
      slabs: own.flatMap(([kind, value]) => Array<SlabKind>(Math.round(Math.abs(value))).fill(kind)),
    };
  };
  return { low: pan(-1), high: pan(1) };
}

export function togetherSentence(bias: number, known: boolean) {
  const size = round1(Math.abs(bias));
  const sum = Number(size) === 0
    ? 'the test is right on average'
    : `the test says ${size} points too ${bias < 0 ? 'little' : 'much'}`;
  return known ? `Together, ${sum}.` : `${sum[0].toUpperCase()}${sum.slice(1)}.`;
}

export function signedBias(point: PartialPoint) {
  return Number((point.lift_pct - point.truth_pct).toFixed(2));
}

export function beamAngleDeg(bias: number) {
  const clamped = Math.max(-MAX_BALANCE_ERROR, Math.min(MAX_BALANCE_ERROR, bias));
  return (clamped / MAX_BALANCE_ERROR) * MAX_TILT_DEG;
}

export function round1(value: number) {
  // shift by a tiny epsilon so exact .x5 decimals like 12.85 round to 12.9
  const mag = (Math.round((Math.abs(value) + 1e-9) * 10) / 10).toFixed(1);
  return Number(mag) === 0 ? '0.0' : value < 0 ? `-${mag}` : mag;
}

export function formatPoints(value: number, signed = false) {
  const abs = round1(Math.abs(value));
  if (!signed) return `${abs} points`;
  if (Number(abs) === 0) return '0.0 pts';
  return `${value < 0 ? '−' : '+'}${abs} pts`;
}

export function stopLabel(stop: PartialStop) {
  if (stop === 0) return 'No wallets split';
  if (stop === 200) return 'Split all 200 wallets';
  return `Split the ${stop} biggest wallets`;
}

export function splitSentence(point: PartialPoint, nonePoint: PartialPoint) {
  if (point.split_wallets === 0) {
    if (point.budget_ratio === 1.0) {
      return `No wallets split: the error is only ${round1(point.error_points)} points. Now split the 25 biggest.`;
    }
    return `No wallets split: the test says ${percent(point.lift_pct, 1)} against truth ${percent(point.truth_pct, 1)} (${round1(point.error_points)} points off).`;
  }
  const from = round1(nonePoint.error_points);
  const to = round1(point.error_points);
  if (point.error_points > nonePoint.error_points) {
    return `${stopLabel(point.split_wallets)}: the error grows from ${from} to ${to} points.`;
  }
  if (point.error_points < nonePoint.error_points) {
    return `${stopLabel(point.split_wallets)}: the error shrinks from ${from} to ${to} points.`;
  }
  return `${stopLabel(point.split_wallets)}: the error stays at ${to} points.`;
}

export function budgetSummarySentence(data: Early, ratio: PartialRatio) {
  if (ratio === 0.4) {
    const hundred = findPartialPoint(data, 0.4, 100);
    const all = findPartialPoint(data, 0.4, 200);
    return `With tight budgets, nothing but splitting all 200 comes close (${round1(all.error_points)} against ${round1(hundred.error_points)} points with 100 split).`;
  }
  if (ratio === 2.0) {
    const fifty = findPartialPoint(data, 2.0, 50);
    const all = findPartialPoint(data, 2.0, 200);
    return `With loose budgets, 50 split wallets are almost as good as all 200 (${round1(fifty.error_points)} against ${round1(all.error_points)} points).`;
  }
  return 'With medium budgets, two large errors pull in opposite directions and hide each other.';
}

export { partialStops };
