import { describe, expect, it } from 'vitest';
import { exampleRange, interval, ratioEstimate } from '../src/lib/interval';
import { percent } from '../src/lib/format';

describe('receipt and interactive range', () => {
  it('matches the four Python groups to six decimals', () => {
    const estimate = ratioEstimate([[10,12,9,11],[12,13,10,12]], [[100,120,90,110],[110,118,95,107]]);
    expect(estimate.logLift).toBeCloseTo(.088947, 6);
    expect(estimate.se).toBeCloseTo(.012310, 6);
    expect(estimate.df).toBe(3);
    expect(estimate.lift).toBeCloseTo(.093023, 6);
    const range = interval(estimate.logLift, estimate.se, 3.182446305284263);
    expect(range.low).toBeCloseTo(.051030, 6);
    expect(range.high).toBeCloseTo(.136694, 6);
    expect(range.launch).toBe(true);
  });
  it.each([[0,'+0.5%','+9.7%',true],[1,'+0.1%','+10.1%',true],[2,'−0.1%','+10.4%',false]] as const)('choice %i at 2.2%', (choice, low, high, launch) => {
    const r = exampleRange(choice, 2.2);
    expect(percent(r.low * 100)).toBe(low);
    expect(percent(r.high * 100)).toBe(high);
    expect(r.launch).toBe(launch);
  });
  it.each([[0,2.4,2.5],[1,2.2,2.3],[2,2.1,2.2]])('choice %i changes call', (choice, yes, no) => {
    expect(exampleRange(choice, yes).launch).toBe(true);
    expect(exampleRange(choice, no).launch).toBe(false);
  });
  it('requires a strictly positive low end', () => {
    expect(interval(0, 0, 1.96).launch).toBe(false);
  });
});

