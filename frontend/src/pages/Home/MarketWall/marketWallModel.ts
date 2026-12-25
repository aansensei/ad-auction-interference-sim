import type { Budget, Markets, TestedDesign } from '../../../data/source';

export type Side = 'test' | 'truth';
export type View = { budget: Budget; design: TestedDesign; side: Side };
export type Face = { value: number; look: 'launch' | 'wait' | 'empty' };

// a card stays metal when the test was right, and turns into an empty slot when it was wrong
export function face(data: Markets, view: View, i: number): Face {
  const block = data.budgets[view.budget], test = block[view.design];
  const look = view.side === 'truth' && test.wrong[i] ? 'empty' : test.launch[i] ? 'launch' : 'wait';
  return { value: view.side === 'truth' ? block.truth_pct[i] : test.lift_pct[i], look };
}
const count = (values: boolean[]) => values.filter(Boolean).length;
export const launches = (data: Markets, budget: Budget, design: TestedDesign) => count(data.budgets[budget][design].launch);
export const wrongCalls = (data: Markets, budget: Budget, design: TestedDesign) => count(data.budgets[budget][design].wrong);
