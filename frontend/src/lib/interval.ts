export function ratioEstimate(y: [number[], number[]], n: [number[], number[]]) {
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  const Y = y.map(sum);
  const N = n.map(sum);
  const r = Y.map((value, z) => value / N[z]);
  const g = y[0].length;
  const logLift = Math.log(r[1] / r[0]);
  const d = y[0].map((value, i) => (y[1][i] - r[1] * n[1][i]) / Y[1] - (value - r[0] * n[0][i]) / Y[0]);
  const se = Math.sqrt(g / (g - 1) * sum(d.map(value => value ** 2)));
  return { logLift, se, df: g - 1, lift: Math.expm1(logLift) };
}

// same line as SHIP_THRESHOLD in analytics/inference.py
export const shipThreshold = .005;

export function interval(logLift: number, se: number, t: number) {
  const low = Math.expm1(logLift - t * se);
  const high = Math.expm1(logLift + t * se);
  return { low, high, launch: low > shipThreshold };
}

export const rangeChoices = [
  { label: '100 visitor groups', t: 1.984217, df: 99 },
  { label: '14 days', t: 2.160369, df: 13 },
  { label: '20 categories', t: 2.262157, df: 9 },
] as const;

export const exampleRange = (choice: number, noise: number) => interval(Math.log1p(.05), noise / 100, rangeChoices[choice].t);

