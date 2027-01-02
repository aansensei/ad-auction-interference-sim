import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { intro, items } from '../data/disclaimer';
import './Disclaimer.css';

declare const __DISCLAIMER_DATE__: string;

export default function Disclaimer() {
  const [open, setOpen] = useState(false);
  const top = useRef<HTMLElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // the panel opens below the fold, so the page follows it up until the reader scrolls
  useEffect(() => {
    if (!open) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const gap = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 64;
    const from = scrollY, begin = performance.now();
    let frame = 0;
    const stop = () => cancelAnimationFrame(frame);
    const step = (now: number) => {
      const t = still ? 1 : Math.min(1, Math.max(0, now - begin) / 750);
      const goal = top.current!.getBoundingClientRect().top + scrollY - gap;
      if (goal > from) scrollTo({ top: from + (goal - from) * (1 - (1 - t) ** 3), behavior: 'instant' });
      // on a slow device the panel can still be opening after the scroll time is up
      if (t < 1 || panel.current!.getAnimations().length) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    addEventListener('wheel', stop, { passive: true });
    addEventListener('touchstart', stop, { passive: true });
    return () => { stop(); removeEventListener('wheel', stop); removeEventListener('touchstart', stop); };
  }, [open]);
  return <section ref={top} className={'disclaimer' + (open ? ' open' : '')} aria-labelledby="disclaimer-title">
    <h2>
      <button type="button" aria-expanded={open} aria-controls="disclaimer-panel" onClick={() => setOpen(!open)}>
        <span id="disclaimer-title">Disclaimer</span>
        <span className="disclaimer-short">Student project. Simulated data. Not professional advice.</span>
        <span className="disclaimer-arrow" aria-hidden="true"><svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m5 7.5 5 5 5-5" /></svg></span>
      </button>
    </h2>
    <div ref={panel} id="disclaimer-panel" className="disclaimer-panel" inert={!open}>
      <div className="disclaimer-clip">
        <p className="disclaimer-intro">{intro}</p>
        <div className="disclaimer-items">
          {items.map(([title, text], i) => <div key={title} style={{ '--i': i } as CSSProperties}><h3>{title}</h3><p>{text}</p></div>)}
        </div>
        {__DISCLAIMER_DATE__ && <p className="disclaimer-date">Last updated: {__DISCLAIMER_DATE__}.</p>}
      </div>
    </div>
  </section>;
}
