import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useReducedMotion } from 'motion/react';
import { observeScroll } from '../../motion/observeScroll';
import './Why.css';

const words = 'Ad platforms trust the A/B test. But when two versions spend the same budgets, the winner may only be taking money from the loser. After launch, nobody can see what would have happened instead. So we built a market that can live the same day twice.'.split(' ');

const doors = [
  { to: '/today', who: 'You run ads', what: "See today's daily budget and whether your money lasts the month." },
  { to: '/plan', who: 'You design tests', what: 'Compare four ways to split a market before you start.' },
  { to: '/research', who: 'You build estimators', what: 'Score yours where the real effect is known.' },
];

export default function Why() {
  const text = useRef<HTMLParagraphElement>(null);
  const reduced = useReducedMotion();
  const [lit, setLit] = useState(0);
  useEffect(() => {
    if (reduced || !text.current) return;
    return observeScroll(text.current, (y, { top, height, viewport }) => {
      // starts near the bottom of the screen, ends a little above the middle
      const progress = (y + viewport * 0.85 - top) / (height + viewport * 0.35);
      setLit(Math.round(Math.max(0, Math.min(1, progress)) * words.length));
    });
  }, [reduced]);
  return <section className="section home-why"><div className="inner">
    <h2 className="why-title">Why we built it</h2>
    <p ref={text} className="why-text">{words.map((word, i) => <span key={i} className={reduced || i < lit ? 'lit' : ''}>{word} </span>)}</p>
    <div className="why-doors">
      {doors.map(d => <Link key={d.to} to={d.to} viewTransition><b>{d.who}</b><span>{d.what}</span>
        <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 10h14M11 4l6 6-6 6" /></svg>
      </Link>)}
    </div>
  </div></section>;
}
