import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { exampleRange, interval, ratioEstimate, shipThreshold } from '../src/lib/interval';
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
  it.each([[0,'+0.9%','+9.3%',true],[1,'+0.6%','+9.6%',true],[2,'+0.4%','+9.9%',false]] as const)('choice %i at 2.0%', (choice, low, high, launch) => {
    const r = exampleRange(choice, 2);
    expect(percent(r.low * 100)).toBe(low);
    expect(percent(r.high * 100)).toBe(high);
    expect(r.launch).toBe(launch);
  });
  it.each([[0,2.2,2.3],[1,2,2.1],[2,1.9,2]])('choice %i changes call', (choice, yes, no) => {
    expect(exampleRange(choice, yes).launch).toBe(true);
    expect(exampleRange(choice, no).launch).toBe(false);
  });
  it('needs a low end above the launch line', () => {
    expect(interval(Math.log(1.004), 0, 1.96).launch).toBe(false);
    expect(interval(Math.log(1.006), 0, 1.96).launch).toBe(true);
  });
  it('uses the same line as the Python code', () => {
    const python = readFileSync('../analytics/inference.py', 'utf8').match(/^SHIP_THRESHOLD = ([\d.]+)$/m)![1];
    expect(shipThreshold).toBe(Number(python));
    const play = JSON.parse(readFileSync('public/data/results.json', 'utf8'));
    expect(play.ship_threshold_pct).toBeCloseTo(shipThreshold * 100, 9);
  });
});

