import { useEffect, useRef, useState } from 'react';
import { observeScroll } from '../motion/observeScroll';
import './BackToTop.css';

// a metal button that shows after one screen of scrolling and fills with orange as the page is read
export default function BackToTop() {
  const button = useRef<HTMLButtonElement>(null);
  const fill = useRef<HTMLElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => observeScroll(document.body, (y, { height, viewport }) => {
    setShown(y > viewport);
    const read = Math.min(1, y / Math.max(1, height - viewport));
    if (fill.current) fill.current.style.transform = `scaleY(${read})`;
    // where the footer card reaches under the button, the button sits just above the card
    const card = document.querySelector('.footer-card')?.getBoundingClientRect();
    const lift = card && card.right > window.innerWidth - 64 ? Math.max(0, window.innerHeight - card.top - 8) : 0;
    button.current?.style.setProperty('--lift', `${lift}px`);
  }), []);
  function toTop() {
    scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true });
  }
  return <button ref={button} type="button" className={'to-top' + (shown ? ' to-top-shown' : '')} aria-label="Back to top" onClick={toTop}>
    <i ref={fill} aria-hidden="true" />
    <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 16V4m-5 5 5-5 5 5" /></svg>
  </button>;
}
