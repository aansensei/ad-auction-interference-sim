import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import { sourceMessage, useSource, type SourceState } from '../../data/source';
import { useSeen } from '../../motion/useSeen';
import { clickModel, longerTest, unevenBudgets, type Answer, type Row } from './answersModel';
import './Answers.css';

function Bars({ rows, wrong }: { rows: Row[]; wrong: boolean }) {
  const values = rows.map(r => r.value), low = Math.min(0, ...values);
  const size = Math.max(0, ...values) - low || 1, zero = -low / size * 100;
  return <dl className={'answer-bars' + (wrong ? ' wrong' : '')} style={{ '--zero': zero + '%' } as CSSProperties}>
    {rows.map((r, i) => <div key={r.label}>
      <dt>{r.label}</dt>
      <dd><span>{r.text}</span><i aria-hidden="true"><b className={r.value < 0 ? 'below' : ''} style={{ left: Math.min(zero, zero + r.value / size * 100) + '%', width: Math.abs(r.value) / size * 100 + '%', '--i': i } as CSSProperties} /></i></dd>
    </div>)}
  </dl>;
}

export default function Answers() {
  const [ref, seen] = useSeen<HTMLUListElement>(0.2);
  const matched = useSource('results'), uneven = useSource('uneven'), plan = useSource('plan'), early = useSource('early');
  const cards: { question: string; needs: SourceState<unknown>[]; made: Answer | false; to: string; link: string; wrong?: boolean }[] = [
    { question: 'What if budgets do not match past spending?', needs: [matched, uneven], made: matched.status === 'ready' && uneven.status === 'ready' && unevenBudgets(matched.data, uneven.data), to: '/research#limits', link: 'Read the limits' },
    { question: 'Would a longer test fix it?', needs: [plan], made: plan.status === 'ready' && longerTest(plan.data), to: '/plan', link: 'Try other lengths', wrong: true },
    { question: 'Does a better click model earn more revenue?', needs: [early], made: early.status === 'ready' && clickModel(early.data), to: '/plan', link: 'See other budget rules' },
  ];
  return <ul className={'answers' + (seen ? ' on' : '')} ref={ref}>
    {cards.map(({ question, needs, made, to, link, wrong = false }) => {
      const missing = needs.find((s): s is Exclude<SourceState<unknown>, { status: 'ready' }> => s.status !== 'ready');
      return <li key={question}>
        <p className="answer-question">{question}</p>
        {made ? <><p className="answer-line">{made.answer}</p><Bars rows={made.rows} wrong={wrong} /><p className="cap">{made.note}</p><Link className="cap calculation-link" to={to}>{link}</Link></>
          : missing && <p className="cap">{sourceMessage(missing.status)}</p>}
      </li>;
    })}
  </ul>;
}
