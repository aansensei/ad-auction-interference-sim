type Input = number | string;

export function parseAmount(input: Input): number {
  if (typeof input === 'number') return input;
  const value = input.trim().replace(/^\$\s*/, '').replace(/,/g, '');
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) return NaN;
  return Number(value);
}

// what to say under a field, or nothing while it is fine or still being typed
export function fieldNote(text: string, growth: boolean, left: boolean): string {
  if (/[^\d\s.,$+-]/.test(text)) return growth ? 'Use digits only, like 5.' : 'Use digits only, like 50,000.';
  if (!left) return '';
  if (!text.trim()) return growth ? 'Enter 0 if unsure.' : 'Enter an amount.';
  const value = parseAmount(text);
  if (Number.isNaN(value)) return growth ? 'Use digits only, like 5.' : 'Use digits only, like 50,000.';
  if (growth) return value <= -100 ? 'Must be greater than −100.' : '';
  return value <= 0 ? 'Must be above zero.' : '';
}

export function check(oldBefore: Input, newBefore: Input, oldDuring: Input, newDuring: Input, growthPct: Input) {
  const a = parseAmount(oldBefore), b = parseAmount(newBefore), c = parseAmount(oldDuring), d = parseAmount(newDuring);
  const g = parseAmount(growthPct) / 100;
  if (![a, b, c, d].every(x => Number.isFinite(x) && x > 0) || !Number.isFinite(g) || g <= -1) return null;
  const expectedOld = a * (1 + g), expectedNew = b * (1 + g);
  const gain = d - expectedNew, loss = Math.max(0, expectedOld - c);
  const reported = (d / c) / (b / a) - 1;
  const total = (c + d) / (expectedOld + expectedNew) - 1;
  const share = gain > 0 ? Math.min(1, loss / gain) : 0;
  if (![expectedOld, expectedNew, gain, loss, reported, total, share, a + b, c + d].every(Number.isFinite)) return null;
  const heading = gain <= 0 ? 'The new version did not grow.' :
    share >= 0.5 ? 'Most of this win may be moved money.' :
    share >= 0.1 ? 'Some of this win may be moved money.' :
    'No sign of moved money here.';
  return { expectedOld, expectedNew, gain, loss, reported, total, share, heading, before: a + b, during: c + d, beforeSeam: a / (a + b) * 100, duringSeam: c / (c + d) * 100 };
}
