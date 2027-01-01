import { div as MotionDiv, p as MotionP } from 'motion/react-m';
import { useEffect, useRef, type PointerEvent } from 'react';
import { animate, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform } from 'motion/react';
import { Link, useLocation } from 'react-router';
import { PageMeta } from '../../components/PageMeta';
import { flip, seam, settle } from '../../motion/springs';
import { useSeen } from '../../motion/useSeen';
import './NotFound.css';

const lead = 'We opened the whole wallet. This page is not in it.';
const initialOpening = 62;
const travel = .23;
const clamp = (value: number, min = 0, max = 100) => Math.max(min, Math.min(max, value));
const resistant = (value: number) => {
  const limit = clamp(value), excess = value - limit;
  return limit + excess * 4 / (12 + Math.abs(excess));
};
const valueText = (value: number) => `Wallet ${value} percent open. Nothing inside.`;

type Drag = { id: number; x: number; y: number; start: number; direction: number; distance: number; horizontal: boolean; time: number; value: number; velocity: number };

function EmptyWallet({ pathname }: { pathname: string }) {
  const reduced = !!useReducedMotion();
  const [rig, seen] = useSeen<HTMLDivElement>();
  const input = useRef<HTMLInputElement>(null);
  const drag = useRef<Drag | null>(null);
  const active = useRef(false);
  const started = useRef(reduced);
  const target = useRef(initialOpening);
  const opening = useMotionValue(reduced ? initialOpening : 0);
  const rotateX = useMotionValue(reduced ? 0 : 10);
  const rotateY = useMotionValue(reduced ? 0 : -12);
  const lightX = useMotionValue(0);
  const lightY = useMotionValue(0);
  const pass = useMotionValue(-85);
  const passOpacity = useMotionValue(0);
  const lineOpacity = useMotionValue(reduced ? 1 : 0);
  const silverX = useTransform(opening, value => `${-clamp(value, -4, 104) * travel}%`);
  const orangeX = useTransform(opening, value => `${clamp(value, -4, 104) * travel}%`);
  const rounded = useTransform(opening, value => Math.round(clamp(value)));
  const shineX = useTransform(lightX, value => value + '%');
  const shineY = useTransform(lightY, value => value + '%');
  const passX = useTransform(pass, value => value + '%');

  function finishEntrance() {
    started.current = true;
    rotateX.jump(0); rotateY.jump(0);
    pass.jump(85); passOpacity.jump(0); lineOpacity.jump(1);
  }

  useEffect(() => {
    if (!rig.current) return;
    const box = rig.current.getBoundingClientRect();
    const visibleWidth = Math.max(0, Math.min(box.right, innerWidth) - Math.max(box.left, 0));
    const visibleHeight = Math.max(0, Math.min(box.bottom, innerHeight) - Math.max(box.top, 0));
    let visible = visibleWidth * visibleHeight >= box.width * box.height * .35;
    function update() {
      active.current = visible && !document.hidden;
      if (!active.current) {
        if (started.current) {
          opening.jump(drag.current ? clamp(opening.get()) : target.current);
          finishEntrance();
        }
        lightX.jump(0); lightY.jump(0);
        return;
      }
      if (!seen || started.current) return;
      started.current = true;
      if (reduced) { opening.jump(initialOpening); finishEntrance(); return; }
      animate(rotateX, 0, flip); animate(rotateY, 0, flip);
      passOpacity.set(1);
      animate(pass, 85, { ...flip, delay: .15 });
      animate(passOpacity, 0, { ...settle, delay: .48 });
      animate(opening, initialOpening, { ...seam, delay: .55 });
      animate(lineOpacity, 1, { ...settle, delay: .96 });
    }
    const observer = new IntersectionObserver(([entry]) => { visible = entry.intersectionRatio >= .35; update(); }, { threshold: .35 });
    observer.observe(rig.current);
    update();
    document.addEventListener('visibilitychange', update);
    return () => {
      observer.disconnect(); document.removeEventListener('visibilitychange', update);
      for (const value of [opening, rotateX, rotateY, lightX, lightY, pass, passOpacity, lineOpacity]) value.stop();
    };
  }, [seen, reduced, rig, opening, rotateX, rotateY, lightX, lightY, pass, passOpacity, lineOpacity]);

  useMotionValueEvent(rounded, 'change', value => {
    if (input.current) {
      input.current.value = String(value);
      input.current.setAttribute('aria-valuetext', valueText(value));
    }
  });

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (drag.current || !event.isPrimary || event.button !== 0) return;
    const box = event.currentTarget.getBoundingClientRect();
    const start = opening.get();
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, start, direction: event.clientX < box.left + box.width / 2 ? -1 : 1,
      distance: box.width * travel, horizontal: event.pointerType === 'mouse', time: performance.now(), value: start, velocity: 0 };
    if (drag.current.horizontal) {
      opening.stop(); finishEntrance();
      event.currentTarget.setPointerCapture(event.pointerId);
      input.current?.focus({ preventScroll: true });
      lightX.jump(0); lightY.jump(0);
    }
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const held = drag.current;
    if (!held) {
      if (!active.current || !started.current || reduced || event.pointerType !== 'mouse' || !matchMedia('(hover: hover)').matches) return;
      if (lineOpacity.get() < .99) return;
      const box = event.currentTarget.getBoundingClientRect();
      const x = clamp((event.clientX - box.left) / box.width * 2 - 1, -1, 1);
      const y = clamp((event.clientY - box.top) / box.height * 2 - 1, -1, 1);
      animate(rotateX, -7 * y, settle); animate(rotateY, 9 * x, settle);
      animate(lightX, 24 * x, settle); animate(lightY, 24 * y, settle);
      return;
    }
    if (held.id !== event.pointerId) return;
    if (!held.horizontal) {
      const dx = Math.abs(event.clientX - held.x), dy = Math.abs(event.clientY - held.y);
      if (Math.max(dx, dy) < 6) return;
      if (dy >= dx) { drag.current = null; return; }
      opening.stop(); finishEntrance();
      held.horizontal = true; held.start = opening.get(); held.value = held.start;
      event.currentTarget.setPointerCapture(event.pointerId);
      lightX.jump(0); lightY.jump(0);
    }
    const now = performance.now();
    const next = resistant(held.start + held.direction * (event.clientX - held.x) / held.distance * 100);
    if (now > held.time) held.velocity = (next - held.value) / (now - held.time) * 1000;
    held.time = now; held.value = next;
    opening.set(next);
  }

  function release(event: PointerEvent<HTMLDivElement>) {
    const held = drag.current;
    if (!held || held.id !== event.pointerId) return;
    drag.current = null;
    if (!held.horizontal) return;
    target.current = Math.round(clamp(opening.get()));
    const velocity = performance.now() - held.time < 100 && event.type === 'pointerup' ? held.velocity : 0;
    if (reduced || !active.current) opening.jump(target.current);
    else animate(opening, target.current, { ...seam, velocity });
  }

  function flatten() {
    if (!active.current || reduced || drag.current || lineOpacity.get() < .99) return;
    for (const value of [rotateX, rotateY, lightX, lightY]) animate(value, 0, settle);
  }

  return <div className="not-found-visual">
    <div ref={rig} className="empty-wallet" onPointerMove={move} onPointerLeave={flatten}>
      <MotionDiv className="empty-wallet-tilt" style={{ rotateX, rotateY }} aria-hidden="true">
        <svg className="empty-wallet-number" viewBox="0 0 240 120" aria-hidden="true">
          <text x="120" y="88" textAnchor="middle" textLength="210" lengthAdjust="spacingAndGlyphs" className="empty-wallet-recess">404</text>
          <text x="120" y="87" textAnchor="middle" textLength="210" lengthAdjust="spacingAndGlyphs">404</text>
        </svg>
        {[{ name: 'silver', x: silverX, text: 'Same Wallet' }, { name: 'orange', x: orangeX, text: '$0.00' }].map(half =>
          <MotionDiv key={half.name} className="empty-wallet-half" style={{ x: half.x }}>
            <div className={`empty-wallet-metal ${half.name}`}>
              <div className="empty-wallet-grain" />
              <MotionDiv className="empty-wallet-light" style={{ x: shineX, y: shineY }} />
              <MotionDiv className="empty-wallet-pass" style={{ x: passX, opacity: passOpacity }} />
              <span className="empty-wallet-engraving">{half.text}</span>
            </div>
          </MotionDiv>)}
      </MotionDiv>
      <div className="empty-wallet-grab" aria-hidden="true" onPointerDown={startDrag} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release} />
    </div>
    <div className="empty-wallet-control">
      <label htmlFor="wallet-opening">Open the wallet</label>
      <input ref={input} id="wallet-opening" type="range" min="0" max="100" step="1" defaultValue={rounded.get()} aria-valuetext={valueText(rounded.get())} onChange={event => {
        const value = Number(event.target.value);
        finishEntrance(); target.current = value; opening.jump(value);
      }} />
    </div>
    <MotionP className="cap not-found-charge" style={{ opacity: lineOpacity }}>You asked for {pathname}. Charged <strong>$0.00</strong>.</MotionP>
  </div>;
}

export default function NotFound() {
  const { pathname } = useLocation();
  return <section className="section not-found-page">
    <PageMeta title="Page not found | Same Wallet" description={lead} /><meta name="robots" content="noindex" />
    <div className="inner not-found-panel">
      <div className="not-found-intro"><h1 className="d1" tabIndex={-1}>Page not found.</h1><p className="lead">{lead}</p></div>
      <EmptyWallet pathname={pathname} />
      <div className="actions not-found-actions">
        <Link className="button light" to="/" viewTransition>Go home</Link>
        <Link className="button dark" to="/play" viewTransition>Play a round</Link>
      </div>
    </div>
  </section>;
}
