import { describe, expect, it } from 'vitest';
import { check } from '../src/lib/check';
import { percent } from '../src/lib/format';
import { receiptLines } from '../src/lib/receipt';
import { firstPaint } from '../seo';
import { pages, type Path } from '../src/data/pages';

describe('large percentages', () => {
  it('are grouped in thousands and keep their sign', () => {
    expect(percent(999999899)).toBe('+999,999,899.0%');
    expect(percent(-1234.56)).toBe('−1,234.6%');
    expect(percent(999.94)).toBe('+999.9%');
    expect(percent(999.96)).toBe('+1,000.0%');
    expect(percent(0.01)).toBe('0.0%');
    expect(percent(19.6)).toBe('+19.6%');
  });
});

describe('the check receipt', () => {
  const values = ['50,000', '50,000', '46,000', '55,000', '0'];

  it('repeats the numbers and the reading of the page', () => {
    const result = check(values[0], values[1], values[2], values[3], values[4])!;
    const receipt = receiptLines(values, result, true);
    expect(receipt.rows.map(row => [row.label, row.value])).toEqual([
      ['Before', '$100,000'], ['During', '$101,000'], ['Growth expected', '0.0%'],
      ['Test reports', '+19.6%'], ['Both groups together', '+1.0%'],
    ]);
    expect(receipt.rows[1].note).toBe('Old $46,000, new $55,000');
    expect(receipt.rows.filter(row => row.accent).map(row => row.label)).toEqual(['Test reports']);
    expect(receipt.verdict).toBe(result.heading);
    expect(receipt.seam).toBe(result.duringSeam);
    expect(receipt.note).toBe('A warning sign, not proof. Example numbers.');
  });

  it('does not call real numbers an example', () => {
    const result = check(values[0], values[1], values[2], values[3], values[4])!;
    expect(receiptLines(values, result, false).note).toBe('A warning sign, not proof.');
  });
});

describe('the loading screen', () => {
  it('shows the heading of the page that was asked for', () => {
    expect(firstPaint('/check')).toContain('<p class="d2">New money, or moved money?</p>');
    expect(firstPaint('/')).toContain('Two versions.<br />One wallet.');
    for (const path of Object.keys(pages) as Path[]) expect(firstPaint(path), path).not.toContain('<h1');
  });

  it('gives the logo a size before any styles arrive', () => { expect(firstPaint('/')).toMatch(/brand-mark" width="30"/); });

  it('shows only the wallet on pages whose heading is not known in advance', () => {
    for (const path of ['/today', '/play', '/methodology'] as Path[]) {
      expect(firstPaint(path), path).toContain('loading-card');
      expect(firstPaint(path), path).not.toMatch(/class="d[12]"/);
    }
  });
});
