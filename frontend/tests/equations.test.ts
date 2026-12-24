import { expect, it } from 'vitest';
import katex from 'katex';
import fixture from './fixtures/equations.json' with { type: 'json' };
import { equations } from '../src/pages/Methodology/equations';
import { plain } from '../src/pages/Methodology/plain';

it('preserves all 23 source strings and renders strict MathML', () => {
  expect(equations).toEqual(fixture);
  expect(equations).toHaveLength(23);
  for (const [, , latex] of equations) {
    expect(katex.renderToString(latex, { throwOnError:true, strict:'error', output:'htmlAndMathml', trust:context => context.command === '\\htmlClass' })).toContain('<math');
  }
});

it('keeps each plain line short and free of symbols', () => {
  for (const [, name] of equations) {
    expect(plain[name].length, name).toBeLessThanOrEqual(90);
    expect(plain[name], name).not.toMatch(/[\\_^{}\u2013\u2014\u0370-\u03ff]/);
  }
});
