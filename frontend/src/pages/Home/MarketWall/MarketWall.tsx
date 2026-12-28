import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react';
import { useReducedMotion } from 'motion/react';
import { budgets, type Budget, type Markets, type Results, type TestedDesign } from '../../../data/source';
import { budgetNames, designNames, percent } from '../../../lib/format';
import TabPill from '../../../components/TabPill';
import CountUp from '../../../motion/CountUp';
import { useSeen } from '../../../motion/useSeen';
import { face, launches, wrongCalls, type View } from './marketWallModel';
import './MarketWall.css';

const tests: TestedDesign[] = ['naive_user', 'budget_split'];
const start: View = { budget: 'medium', design: 'naive_user', side: 'test' };

// two faces per card: a change is written on the hidden face, then the card turns
type Point = { x: number; y: number };
type Wall = { turn: number; faces: [View, View]; from: Point; quick: boolean };
const corner: Point = { x: 0, y: 0 };

export default function MarketWall({ data, results }: { data: Markets; results: Results }) {
  const reduced = useReducedMotion();
  const [ref, seen] = useSeen<HTMLDivElement>(0.45);
  const [wall, setWall] = useState<Wall>({ turn: 0, faces: [start, start], from: corner, quick: false });
  const touched = useRef(false);
  const light = useRef<HTMLDivElement>(null);
  const view = wall.faces[wall.turn % 2];

  // the wave begins at this point of the wall, 0 to 1 both ways
  // the first turn tells the story slowly, a turn the reader asked for is quick
  function change(next: Partial<View>, from: Point, quick: boolean) {
    setWall(w => {
      const turn = w.turn + 1, faces: [View, View] = [...w.faces];
      faces[turn % 2] = { ...w.faces[w.turn % 2], ...next };
      return { turn, faces, from, quick };
    });
  }
  function pick(next: Partial<View>, from: Point) {
    touched.current = true;
    change(next, from, true);
  }
  useEffect(() => {
    if (!seen || touched.current) return;
    const timer = window.setTimeout(() => { if (!touched.current) change({ side: 'truth' }, corner, false); }, reduced ? 0 : 1500);
    return () => clearTimeout(timer);
  }, [seen, reduced]);

  function place(event: MouseEvent<HTMLElement> | PointerEvent<HTMLElement>): Point {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
  }
  function shine(event: PointerEvent<HTMLElement>) {
    if (event.pointerType !== 'mouse' || !light.current) return;
    const { x, y } = place(event);
    light.current.style.transform = `translate(${(x - 0.5) * 100}%, ${(y - 0.5) * 100}%)`;
  }
  const truth = view.side === 'truth', other = truth ? 'test' : 'truth';
  const wrong = wrongCalls(data, view.budget, view.design), launch = launches(data, view.budget, view.design);
  const row = results.results[view.budget];
  const said = truth ? `of ${data.seeds} calls were wrong.` : `of ${data.seeds} tests said launch.`;
  const note = truth
    ? `On average the test said ${percent(row[view.design])}. The truth was ${percent(row.truth)}.`
    : 'Each card is one simulated market, with the gain its test reported.';
  return <div ref={ref} className={'market-wall' + (seen ? ' on' : '')}>
    <p className="sr-only" aria-live="polite">{truth ? wrong : launch} {said} {note}</p>
    <div className="wall-answer" aria-hidden="true">
      <p className="wall-count"><CountUp value={truth ? wrong : launch} format={v => String(Math.round(v))} run={seen} /></p>
      <div><p className="wall-said">{said}</p><p className="wall-note">{note}</p></div>
    </div>

    <div className="wall-stage" onClick={event => pick({ side: other }, place(event))} onPointerMove={shine}>
      <div className={'wall-cards' + (wall.quick ? ' quick' : '')} style={{ '--x': wall.from.x, '--y': wall.from.y } as CSSProperties} role="img" aria-label={`${data.seeds} cards, one for each market. The test said launch in ${launch}. It was wrong in ${wrong}.`}>
        {data.budgets.medium.truth_pct.map((_, i) => <div className="wall-card" key={i} style={{ '--i': i } as CSSProperties}>
          <div className="wall-spin" style={{ transform: `rotateY(${wall.turn * 180}deg)` }}>
            {wall.faces.map((v, side) => { const f = face(data, v, i); return <span key={side} className={f.look}>{percent(f.value)}</span>; })}
          </div>
        </div>)}
      </div>
      <div className="wall-light" aria-hidden="true"><div ref={light} /></div>
    </div>

    <div className="wall-controls">
      <Tabs label="Budgets" names={budgets.map(b => budgetNames[b])} at={budgets.indexOf(view.budget)} pick={(i, from) => pick({ budget: budgets[i] as Budget }, from)} />
      <Tabs label="Test" names={tests.map(d => designNames[d])} at={tests.indexOf(view.design)} pick={(i, from) => pick({ design: tests[i] }, from)} />
      <button type="button" className="button light" onClick={() => pick({ side: other }, { x: 1, y: 1 })}>{truth ? 'See what the test said' : 'See the truth'}</button>
    </div>

    <div className="wall-key cap">
      <span><i className="launch" />Test said launch</span><span><i className="wait" />Test said wait</span><span><i className="empty" />The test was wrong</span><span className="wall-hint">Press the wall to turn it.</span>
    </div>
  </div>;
}

function Tabs({ label, names, at, pick }: { label: string; names: string[]; at: number; pick: (i: number, from: Point) => void }) {
  return <div className="wall-tabs" role="group" aria-label={label} style={{ '--n': names.length } as CSSProperties}>
    <TabPill at={at} columns={names.length} />
    {names.map((name, i) => <button type="button" key={name} aria-pressed={i === at} onClick={() => { if (i !== at) pick(i, { x: label === 'Budgets' ? 0.1 : 0.45, y: 1 }); }}>{name}</button>)}
  </div>;
}
