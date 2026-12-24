import type { EquationKey } from './equations';

// one plain line under each equation, for people who skip the math
export const plain: Record<EquationKey, string> = {
  taste: 'Every visitor and every ad gets 16 random numbers: its taste.',
  click: 'The better the ad fits the visitor, the likelier the click.',
  treatment: 'The new version helps some ads and hurts others. On average, clicks get 5% likelier.',
  auction: 'The highest bid wins, and the winner pays what it bid.',
  estimand: 'Revenue with everyone on the new version, compared with everyone on the old one.',
  interference: 'What one auction earns can depend on what all the others were shown.',
  rate: 'Average revenue per auction, for each version.',
  lift: 'How much more the new version earns per auction.',
  category: 'How much faster the new side grew than the old side.',
  influence: 'How much one group pulls the answer up or down.',
  se: 'How much the answer would wobble if we ran the test again.',
  interval: 'The measured lift, with room for luck on both sides.',
  decision: 'Launch only if even the low end beats half a percent.',
  categorySe: 'The same wobble, measured across categories.',
  bias: 'On average, does the test guess too high or too low?',
  rmse: 'How far off is a typical guess?',
  coverage: 'How often does the range catch the real effect? It should be about 95 times in 100.',
  wrong: 'How often does the test make the wrong call?',
  budget: 'Each budget is 2, 1 or 0.4 times what the advertiser would spend with no limit.',
  pacing: 'Over budget? Bid a little lower. Under budget? Bid a little higher.',
  moved: 'How much of the new group\'s gain came out of the old group.',
  daily: 'What is left, shared evenly over the days left.',
  forecast: 'Where the month ends if spending keeps this speed.',
};
