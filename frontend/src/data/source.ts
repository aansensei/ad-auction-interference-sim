import { useEffect, useState } from 'react';

export const budgets = ['loose', 'medium', 'tight'] as const;
export const designs = ['naive_user', 'budget_split', 'switchback', 'cluster'] as const;
export const leaks = ['low', 'medium', 'high'] as const;
export const durations = [7, 14, 28] as const;
export const walletRules = ['past_spend', 'half_equal', 'equal'] as const;
export const callKinds = ['right', 'shipped_bad', 'missed_good'] as const;
export const mapRatios = [0.4, 0.7, 1.0, 2.0] as const;
export const partialRatios = [0.4, 1.0, 2.0] as const;
export const partialStops = [0, 10, 25, 50, 100, 200] as const;
export const partStops = [0, 25, 200] as const;
export type Budget = typeof budgets[number];
export type Design = typeof designs[number];
export type Leak = typeof leaks[number];
export type Days = typeof durations[number];
export type WalletRule = typeof walletRules[number];
export type CallKind = typeof callKinds[number];
export type MapRatio = typeof mapRatios[number];
export type PartialRatio = typeof partialRatios[number];
export type PartialStop = typeof partialStops[number];
export type PartStop = typeof partStops[number];
export type TestedDesign = 'naive_user' | 'budget_split';
export type ResultRow = { truth: number; naive_user: number; budget_split: number };
export const sliderTests = ['naive_user', 'switchback_4h', 'budget_split'] as const;
export type SliderTest = typeof sliderTests[number];
export type SliderRow = ResultRow & { switchback_4h: number; wrong_calls: Record<SliderTest, number> };
export type BasicResults = { version: 1; source: string; ship_threshold_pct: number; results: Record<Budget, ResultRow> };
export type Results = BasicResults & { seeds: number; results: Record<Budget, SliderRow> };
export type PlanRow = { budget: Budget; leak: Leak; days: Days; design: Design; wrong_decision_rate: number; wrong_decision_se: number; bias_pct: number; rmse_pct: number };
export type Plan = { version: 1; source: string; seeds: number; rows: PlanRow[] };
export type BenchmarkRow = { estimator: string; bias_pct: number; rmse_pct: number; ci_coverage: number; wrong_decision_rate: number };
export type Benchmark = { version: 1; source: string; seeds: number; rows: BenchmarkRow[] };
export type DecisionMapDesign = { lift_pct: number; calls: CallKind[] };
export type DecisionMapRow = { wallets: WalletRule; budget_ratio: MapRatio; truth_pct: number; truth_low_pct: number; truth_high_pct: number; designs: Record<Design, DecisionMapDesign> };
export type PartialPoint = { budget_ratio: PartialRatio; split_wallets: PartialStop; money_pct: number; truth_pct: number; lift_pct: number; error_points: number; worse_than_none: number };
export type PartialPart = { budget_ratio: PartialRatio; split_wallets: PartStop; measured_big_25: number; measured_rest: number; true_big_25: number; true_rest: number };
export type Early = { version: 1; source: string; seeds: number; ship_threshold_pct: number; decision_map: DecisionMapRow[]; partial_split: { total_wallets: number; points: PartialPoint[]; parts: PartialPart[] } };
export type MarketTest = { lift_pct: number[]; launch: boolean[]; wrong: boolean[] };
export type Markets = { version: 1; source: string; seeds: number; budgets: Record<Budget, { truth_pct: number[] } & Record<TestedDesign, MarketTest>> };
export type SourceState<T> = { status: 'loading' } | { status: 'missing' } | { status: 'invalid' } | { status: 'error' } | { status: 'ready'; data: T };

const object = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const nonnegative = (v: unknown) => finite(v) && v >= 0;
const rate = (v: unknown) => finite(v) && v >= 0 && v <= 1;
const nonempty = (v: unknown) => typeof v === 'string' && v.trim().length > 0;
const sourceHeader = (v: Record<string, unknown>) => v.version === 1 && nonempty(v.source);
const hasSeeds = (v: Record<string, unknown>) => finite(v.seeds) && Number.isInteger(v.seeds) && v.seeds > 0;
const includes = (values: readonly unknown[], value: unknown) => values.includes(value);

export function validBasicResults(v: unknown): v is BasicResults {
  if (!object(v) || !sourceHeader(v) || !finite(v.ship_threshold_pct) || !object(v.results)) return false;
  const rows = v.results;
  return budgets.every(b => {
    const row = rows[b];
    return object(row) && finite(row.truth) && finite(row.naive_user) && finite(row.budget_split);
  });
}

export function validResults(v: unknown): v is Results {
  if (!object(v) || !hasSeeds(v)) return false;
  const seeds = v.seeds as number;
  if (!validBasicResults(v)) return false;
  const rows = v.results as Record<Budget, unknown>;
  return budgets.every(b => {
    const row = rows[b];
    if (!object(row) || !finite(row.switchback_4h) || !object(row.wrong_calls)) return false;
    const calls = row.wrong_calls;
    return sliderTests.every(test => {
      const count = calls[test];
      return finite(count) && Number.isInteger(count) && count >= 0 && count <= seeds;
    });
  });
}

export function validPlan(v: unknown): v is Plan {
  if (!object(v) || !sourceHeader(v) || !hasSeeds(v) || !Array.isArray(v.rows)) return false;
  const keys = new Set<string>();
  return v.rows.every(r => {
    if (!object(r) || !includes(budgets, r.budget) || !includes(leaks, r.leak) || !includes(durations, r.days) || !includes(designs, r.design)
      || !rate(r.wrong_decision_rate) || !rate(r.wrong_decision_se) || !finite(r.bias_pct) || !nonnegative(r.rmse_pct)) return false;
    const key = [r.budget, r.leak, r.days, r.design].join('/');
    if (keys.has(key)) return false;
    keys.add(key);
    return true;
  });
}
export function validBenchmark(v: unknown): v is Benchmark {
  return object(v) && sourceHeader(v) && hasSeeds(v) && Array.isArray(v.rows) && v.rows.every(r =>
    object(r) && nonempty(r.estimator) && finite(r.bias_pct) && nonnegative(r.rmse_pct) && rate(r.ci_coverage) && rate(r.wrong_decision_rate));
}

export function validEarly(v: unknown): v is Early {
  if (!object(v) || !sourceHeader(v) || !hasSeeds(v) || !finite(v.ship_threshold_pct)) return false;
  if (!Array.isArray(v.decision_map) || !object(v.partial_split)) return false;
  const seeds = v.seeds as number;
  const mapKeys = new Set<string>();
  const mapOk = v.decision_map.length === walletRules.length * mapRatios.length && v.decision_map.every(r => {
    if (!object(r) || !includes(walletRules, r.wallets) || !includes(mapRatios, r.budget_ratio)
      || !finite(r.truth_pct) || !finite(r.truth_low_pct) || !finite(r.truth_high_pct) || !object(r.designs)) return false;
    const key = `${r.wallets}/${r.budget_ratio}`;
    if (mapKeys.has(key)) return false;
    mapKeys.add(key);
    const rDesigns = r.designs;
    return designs.every(d => {
      const entry = rDesigns[d];
      return object(entry) && finite(entry.lift_pct) && Array.isArray(entry.calls) && entry.calls.length === seeds && entry.calls.every(c => includes(callKinds, c));
    });
  });
  const ps = v.partial_split;
  if (!mapOk || !finite(ps.total_wallets) || !Number.isInteger(ps.total_wallets) || ps.total_wallets <= 0
    || !Array.isArray(ps.points) || !Array.isArray(ps.parts)) return false;
  const ptKeys = new Set<string>();
  const ptsOk = ps.points.length === partialRatios.length * partialStops.length && ps.points.every(p => {
    if (!object(p) || !includes(partialRatios, p.budget_ratio) || !includes(partialStops, p.split_wallets)
      || !finite(p.money_pct) || !finite(p.truth_pct) || !finite(p.lift_pct) || !nonnegative(p.error_points)
      || !finite(p.worse_than_none) || !Number.isInteger(p.worse_than_none) || p.worse_than_none < 0 || p.worse_than_none > seeds) return false;
    const key = `${p.budget_ratio}/${p.split_wallets}`;
    if (ptKeys.has(key)) return false;
    ptKeys.add(key);
    return true;
  });
  const partKeys = new Set<string>();
  const partsOk = ps.parts.length === partialRatios.length * partStops.length && ps.parts.every(p => {
    if (!object(p) || !includes(partialRatios, p.budget_ratio) || !includes(partStops, p.split_wallets)
      || !finite(p.measured_big_25) || !finite(p.measured_rest) || !finite(p.true_big_25) || !finite(p.true_rest)) return false;
    const key = `${p.budget_ratio}/${p.split_wallets}`;
    if (partKeys.has(key)) return false;
    partKeys.add(key);
    return true;
  });
  return ptsOk && partsOk;
}

export function validMarkets(v: unknown): v is Markets {
  if (!object(v) || !sourceHeader(v) || !hasSeeds(v) || !object(v.budgets)) return false;
  const full = (list: unknown, ok: (x: unknown) => boolean) => Array.isArray(list) && list.length === v.seeds && list.every(ok);
  const flag = (x: unknown) => typeof x === 'boolean';
  const blocks = v.budgets;
  return budgets.every(b => {
    const block = blocks[b];
    return object(block) && full(block.truth_pct, finite) && [block.naive_user, block.budget_split].every(t =>
      object(t) && full(t.lift_pct, finite) && full(t.launch, flag) && full(t.wrong, flag));
  });
}

type SourceMap = { results: Results; uneven: BasicResults; plan: Plan; benchmark: Benchmark; early: Early; markets: Markets };
const validators: { [K in keyof SourceMap]: (v: unknown) => v is SourceMap[K] } = { results: validResults, uneven: validBasicResults, plan: validPlan, benchmark: validBenchmark, early: validEarly, markets: validMarkets };

export async function loadSource<K extends keyof SourceMap>(name: K): Promise<SourceState<SourceMap[K]>> {
  let response: Response;
  try { response = await fetch(`/data/${name}.json`, { headers: { Accept: 'application/json' } }); }
  catch { return { status: 'error' }; }
  if (response.status === 404) return { status: 'missing' };
  if (!response.ok) return { status: 'error' };
  try {
    const data: unknown = await response.json();
    const validator = validators[name];
    return validator(data) ? { status: 'ready', data } : { status: 'invalid' };
  } catch { return { status: 'invalid' }; }
}

const settled: { [K in keyof SourceMap]?: SourceState<SourceMap[K]> } = {};
const pending: { [K in keyof SourceMap]?: Promise<SourceState<SourceMap[K]>> } = {};
function getSource<K extends keyof SourceMap>(name: K): Promise<SourceState<SourceMap[K]>> {
  const known: SourceState<SourceMap[K]> | undefined = settled[name];
  if (known?.status === 'ready') return Promise.resolve(known);
  const running: Promise<SourceState<SourceMap[K]>> | undefined = pending[name];
  if (running) return running;
  const request = loadSource(name).then(state => {
    Object.assign(settled, { [name]: state });
    delete pending[name];
    return state;
  });
  Object.assign(pending, { [name]: request });
  return request;
}

// route loader: the page opens at its full height, so Back and reload land in the right place
// a slow network waits 1.5 s at most, then the page opens with its loading text
export const preload = (...names: (keyof SourceMap)[]) => ({
  loader: async () => {
    await Promise.race([Promise.all(names.map(getSource)), new Promise(done => setTimeout(done, 1500))]);
    return null;
  },
  shouldRevalidate: () => false,
});

export function useSource<K extends keyof SourceMap>(name: K) {
  const [state, setState] = useState<SourceState<SourceMap[K]>>(() => settled[name] ?? { status: 'loading' });
  useEffect(() => {
    let active = true;
    getSource(name).then(result => { if (active) setState(result); });
    return () => { active = false; };
  }, [name]);
  return state;
}

export function sourceMessage(status: Exclude<SourceState<unknown>['status'], 'ready'>) {
  if (status === 'loading') return 'Loading results…';
  if (status === 'missing') return 'Not run yet.';
  if (status === 'invalid') return 'The results file is not valid. Check back when it has been corrected.';
  return 'Results could not be loaded. Try refreshing the page.';
}

