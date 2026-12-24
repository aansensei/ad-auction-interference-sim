import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import type { Design } from '../data/source';
import { useSeen } from '../motion/useSeen';
import WalletCard from './WalletCard/WalletCard';
import './DesignFigure.css';

// plays when it scrolls in, and again when a mouse enters
export default function DesignFigure({ design, replayOnHover = true }: { design: Design; replayOnHover?: boolean }) {
  const [ref, seen] = useSeen<HTMLDivElement>(0.6);
  const reduced = useReducedMotion();
  const [rewind, setRewind] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const on = seen && !rewind;
  function replay() {
    if (reduced || !seen) return;
    setRewind(true);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setRewind(false), 420);
  }
  return <div ref={ref} className={`design-figure figure-${design}${on ? ' on' : ''}`} aria-hidden="true" onPointerEnter={event => { if (replayOnHover && event.pointerType === 'mouse') replay(); }}>
    {design === 'naive_user' && <WalletCard seam={on ? 38 : 50} smooth />}
    {design === 'budget_split' && [100, 0].map(v => <WalletCard seam={v} key={v} line={false} />)}
    {design === 'switchback' && [100, 0, 100, 0, 100, 0].map((v, i) => <WalletCard seam={v} key={i} line={false} />)}
    {design === 'cluster' && [100, 0, 0, 100].map((v, i) => <WalletCard seam={on ? v : 100} key={i} line={false} smooth />)}
  </div>;
}
