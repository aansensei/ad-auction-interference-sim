import { div as MotionDiv, span as MotionSpan, strong as MotionStrong } from 'motion/react-m';

import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { animate, type MotionValue, useMotionValue, useMotionValueEvent, useReducedMotion, useSpring, useTransform } from 'motion/react';
import { press, seam, settle } from '../../motion/springs';
import WalletCard from './WalletCard';

export const clampMoved = (value: number) => Math.max(0, Math.min(25, value));
const resistant = (value: number) => {
  const limit = clampMoved(value);
  const excess = value - limit;
  return limit + excess * 3 / (10 + Math.abs(excess));
};
type Drag = { id: number; x: number; y: number; horizontal: boolean; width: number; start: number; time: number; value: number; velocity: number };

export default function InteractiveWallet({ moved, opening = true }: { moved: MotionValue<number>; opening?: boolean }) {
  const reduced = useReducedMotion();
  const rig = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const drag = useRef<Drag | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [held, setHeld] = useState(false);
  const opened = useRef(false);
  const lx = useMotionValue(0);
  const ly = useMotionValue(0);
  const lightX = useSpring(lx, settle);
  const lightY = useSpring(ly, settle);
  const rotateX = useTransform(lightY, y => -7 * y);
  const rotateY = useTransform(lightX, x => 9 * x);
  const value = useTransform(moved, x => Math.round(clampMoved(x)));
  const position = useTransform(moved, x => 50 - x);
  const knob = useTransform(position, x => `${x}%`);
  const old = useTransform(value, x => '$' + (50 - x));
  const next = useTransform(value, x => '$' + (50 + x));

  function stopOpening() {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    moved.stop();
  }
  useEffect(() => {
    if (!opening || !rig.current) return;
    let visible = false;
    function update() {
      if (visible && !document.hidden) {
        if (opened.current || timer.current !== null) return;
        if (reduced) { moved.set(5); opened.current = true; }
        else timer.current = setTimeout(() => {
          timer.current = null; opened.current = true;
          animate(moved, 5, seam);
        }, 500);
      } else {
        if (timer.current !== null) clearTimeout(timer.current);
        timer.current = null;
        if (opened.current) moved.jump(Math.round(clampMoved(moved.get())));
        lx.jump(0); ly.jump(0); lightX.jump(0); lightY.jump(0);
      }
    }
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update(); });
    observer.observe(rig.current);
    document.addEventListener('visibilitychange', update);
    return () => {
      observer.disconnect(); document.removeEventListener('visibilitychange', update);
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = null; moved.stop();
    };
  }, [opening, reduced, moved, lx, ly, lightX, lightY]);

  useMotionValueEvent(value, 'change', x => {
    if (input.current) {
      input.current.value = String(x);
      input.current.setAttribute('aria-valuetext', `New version ${50 + x} dollars, old version ${50 - x} dollars`);
    }
  });

  function down(event: PointerEvent<HTMLDivElement>) {
    if (drag.current || !event.isPrimary || event.button !== 0) return;
    const horizontal = event.pointerType === 'mouse';
    const start = moved.get();
    if (horizontal) { opened.current = true; stopOpening(); }
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, horizontal, width: rig.current!.offsetWidth, start, time: performance.now(), value: start, velocity: 0 };
    if (horizontal) {
      event.currentTarget.setPointerCapture(event.pointerId);
      input.current?.focus({ preventScroll: true });
      lx.set(0); ly.set(0); setHeld(true);
    }
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    if (!d.horizontal) {
      const dx = Math.abs(event.clientX - d.x), dy = Math.abs(event.clientY - d.y);
      if (Math.max(dx, dy) < 6) return;
      if (dy >= dx) { drag.current = null; return; }
      opened.current = true; stopOpening();
      d.horizontal = true; d.start = moved.get(); d.value = d.start;
      event.currentTarget.setPointerCapture(event.pointerId);
      lx.set(0); ly.set(0); setHeld(true);
    }
    const now = performance.now();
    const next = resistant(d.start - (event.clientX - d.x) / d.width * 100);
    if (now > d.time) d.velocity = ((next - d.value) / (now - d.time)) * 1000;
    d.time = now; d.value = next;
    moved.set(next);
  }
  function release(event: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    drag.current = null; setHeld(false);
    if (!d.horizontal) return;
    const target = Math.round(clampMoved(moved.get()));
    const velocity = performance.now() - d.time < 100 ? d.velocity : 0;
    if (reduced) moved.set(target);
    else animate(moved, target, { ...seam, velocity });
  }
  function tilt(event: PointerEvent<HTMLDivElement>) {
    if (reduced || drag.current || event.pointerType !== 'mouse' || !matchMedia('(hover: hover)').matches) return;
    const rect = rig.current!.getBoundingClientRect();
    lx.set(Math.max(-1, Math.min(1, (event.clientX - rect.x - rect.width / 2) / (rect.width / 2))));
    ly.set(Math.max(-1, Math.min(1, (event.clientY - rect.y - rect.height / 2) / (rect.height / 2))));
  }
  return <div ref={rig} className="wallet-rig" onPointerMove={tilt} onPointerLeave={() => { lx.set(0); ly.set(0); }}>
    <MotionDiv className="wallet-tilt" style={{ rotateX: reduced ? 0 : rotateX, rotateY: reduced ? 0 : rotateY }}>
      <WalletCard seam={position} lightX={lightX} lightY={lightY} shadow>
        <MotionSpan className="wallet-engraved wallet-top-left" style={{ maxWidth: "35%" }}>Same Wallet</MotionSpan>
        <span className="wallet-engraved wallet-top-right">$100 a day</span>
        <span className="wallet-engraved wallet-bottom-left"><small>Old version</small><MotionStrong>{old}</MotionStrong></span>
        <span className="wallet-engraved wallet-bottom-right"><small>New version</small><MotionStrong>{next}</MotionStrong></span>
        <MotionDiv className="wallet-knob-track" style={{ x: knob }}><MotionDiv className="wallet-knob" animate={{ scale: held && !reduced ? 1.14 : 1 }} transition={held ? press : settle} aria-hidden="true">
          <svg viewBox="0 0 20 20" fill="none" stroke="#1d1d1f" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m7 5.5-4.5 4.5L7 14.5M13 5.5l4.5 4.5-4.5 4.5" /></svg>
        </MotionDiv></MotionDiv>
        <input ref={input} className="wallet-slider" type="range" min="0" max="25" step="1" defaultValue={value.get()} aria-label="Dollars the new version takes from the old version" aria-valuetext={`New version ${50 + value.get()} dollars, old version ${50 - value.get()} dollars`} onChange={event => { opened.current = true; stopOpening(); moved.set(Number(event.target.value)); }} />
        <div className="wallet-grab" aria-hidden="true" onPointerDown={down} onPointerMove={move} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release} />
      </WalletCard>
    </MotionDiv>
  </div>;
}
