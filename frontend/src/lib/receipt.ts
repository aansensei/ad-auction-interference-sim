import { parseAmount, type check } from './check';
import { dollars, percent } from './format';

export type ReceiptRow = { label: string; value: string; note: string; accent?: boolean };
export type CheckResult = NonNullable<ReturnType<typeof check>>;

// the lines of the receipt, shared by the page and the saved picture
export function receiptLines(values: string[], result: CheckResult, isExample: boolean) {
  const [oldBefore, newBefore, oldDuring, newDuring, growth] = values.map(parseAmount);
  const rows: ReceiptRow[] = [
    { label: 'Before', value: dollars(result.before), note: `Old ${dollars(oldBefore)}, new ${dollars(newBefore)}` },
    { label: 'During', value: dollars(result.during), note: `Old ${dollars(oldDuring)}, new ${dollars(newDuring)}` },
    { label: 'Growth expected', value: percent(growth), note: '' },
    { label: 'Test reports', value: percent(result.reported * 100), note: '', accent: true },
    { label: 'Both groups together', value: percent(result.total * 100), note: '' },
  ];
  return { rows, verdict: result.heading, note: 'A warning sign, not proof.' + (isExample ? ' Example numbers.' : ''), seam: result.duringSeam };
}

export type Receipt = ReturnType<typeof receiptLines>;
