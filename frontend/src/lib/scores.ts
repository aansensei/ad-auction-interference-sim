import type { Benchmark } from '../data/source';
import { designNames } from './format';

type Row = Benchmark['rows'][number];

const methodNames: Record<string, string> = {
  ours: 'This project',
  cuped: 'With CUPED',
  example_estimator: 'Daily pairs',
};

// the benchmark names a row "method on design"; the table shows one group per design
export function groupScores(rows: Row[]) {
  const groups: { design: string; rows: (Row & { name: string })[] }[] = [];
  for (const row of rows) {
    const [method, key = ''] = row.estimator.split(' on ');
    const design = designNames[key as keyof typeof designNames] ?? key;
    let group = groups.find(g => g.design === design);
    if (!group) groups.push(group = { design, rows: [] });
    group.rows.push({ ...row, name: methodNames[method] ?? method });
  }
  return groups;
}
