import { div as MotionDiv } from 'motion/react-m';
import { scaleLinear } from 'd3-scale';
import { useReducedMotion } from 'motion/react';
import type { ResultRow, Results, TestedDesign } from '../data/source';
import { budgets } from '../data/source';
import { percent } from '../lib/format';
import { settle } from '../motion/springs';
import './Axis.css';

export function axisDomain(data: Results): [number, number] {
  const values = budgets.flatMap(b => {
    const row = data.results[b];
    return [row.truth, row.naive_user, row.budget_split];
  });
  return [Math.min(0, ...values) - 1.5, Math.max(0, ...values) + 1.5];
}
type Mark = { kind: 'truth' | 'usual' | 'split'; value: number };

export function Axis({ row, domain, design, active = true, inView = false }: { row: ResultRow; domain: [number, number]; design?: TestedDesign; active?: boolean; inView?: boolean }) {
  const reduced = useReducedMotion();
  const scale = scaleLinear().domain(domain).range([4, 96]).clamp(true);
  const marks: Mark[] = [
    ...(design !== 'budget_split' ? [{ kind: 'usual' as const, value: row.naive_user }] : []),
    ...(design !== 'naive_user' ? [{ kind: 'split' as const, value: row.budget_split }] : []),
    { kind: 'truth', value: row.truth },
  ];
  const label = marks.map(mark => `${mark.kind === 'truth' ? 'True effect' : mark.kind === 'usual' ? 'Usual A/B' : 'Split budget'} ${percent(mark.value)}`).join(', ');
  return <div className="axis" role="img" aria-label={label}>
    <span className="axis-zero" style={{ left: scale(0) + '%' }} aria-hidden="true" />
    {marks.map(mark => {
      const start = scale(0) + '%', end = scale(mark.value) + '%';
      return <MotionDiv className="axis-mark-track" key={mark.kind} aria-hidden="true"
        initial={reduced ? false : { x: start }}
        animate={inView && !reduced ? undefined : { x: active || reduced ? end : start }}
        whileInView={inView ? { x: end } : undefined} viewport={{ once: true }}
        transition={reduced ? { duration: 0 } : settle}>
        <span className={'mark ' + mark.kind} />
      </MotionDiv>;
    })}
  </div>;
}

export function Legend({ design }: { design?: TestedDesign }) {
  return <div className="axis-legend cap">
    <span><i className="mark truth" aria-hidden="true" />{design ? 'Real' : 'True effect'}</span>
    {design !== 'budget_split' && <span><i className="mark usual" aria-hidden="true" />{design ? 'Your test' : 'Usual A/B test'}</span>}
    {design !== 'naive_user' && <span><i className="mark split" aria-hidden="true" />{design ? 'Your test' : 'Split budget test'}</span>}
  </div>;
}

