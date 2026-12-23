import { div as MotionDiv, h2 as MotionH2 } from 'motion/react-m';
import { useEffect, useRef } from 'react';
import { useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from 'motion/react';
import WalletCard from '../../components/WalletCard/WalletCard';
import type { Results } from '../../data/source';
import { percent } from '../../lib/format';
import { settle } from '../../motion/springs';
import './Cut.css';
import { observeScroll } from '../../motion/observeScroll';
import { useShortLandscape } from '../../motion/useShortLandscape';

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => x * x * (3 - 2 * x);

export function CutObject({ progress }: { progress: MotionValue<number> }) {
  const gap = useTransform(progress, p => ease(clamp((p - .46) / .34)));
  const seam = useTransform(progress, p => 50 - 8 * ease(clamp(p / .34)) * (1 - clamp((p - .40) / .06)));
  const joined = useTransform(progress, p => p <= .46 ? 1 : 0);
  const parted = useTransform(progress, p => p <= .46 ? 0 : 1);
  const left = useTransform(gap, k => `translateX(${-7 * k}%) rotate(${-3 * k}deg)`);
  const right = useTransform(gap, k => `translateX(${7 * k}%) rotate(${3 * k}deg)`);
  const leftRadius = useTransform(gap, k => `inset(0 round 28px ${28 * k}px ${28 * k}px 28px)`);
  const rightRadius = useTransform(gap, k => `inset(0 round ${28 * k}px 28px 28px ${28 * k}px)`);
  const scale = useTransform(gap, k => 1 - .07 * k);
  return <MotionDiv className="cut-object" style={{ scale }}>
    <MotionDiv className="cut-whole" style={{ opacity: joined }}><WalletCard seam={seam} /></MotionDiv>
    <MotionDiv className="cut-halves" style={{ opacity: parted }}>
      <MotionDiv className="cut-half left" style={{ transform: left, clipPath: leftRadius }}><WalletCard seam={100} line={false} /></MotionDiv>
      <MotionDiv className="cut-half right" style={{ transform: right, clipPath: rightRadius }}><WalletCard seam={50} line={false} /></MotionDiv>
    </MotionDiv>
  </MotionDiv>;
}
function CutStage({ progress, data }: { progress: MotionValue<number>; data: Results }) {
  const row = data.results.medium;
  const heading = useTransform(progress, (p): string => p > .45 ? 'So cut the wallet.' : 'The line can move.');
  const reported = useTransform(progress, p => percent(p > .45 ? row.budget_split : row.naive_user));
  const color = useTransform(progress, p => p > .45 ? 'var(--ink)' : 'var(--orange-text)');
  return <div className="cut-stage" aria-hidden="true">
    <MotionH2 className="d1">{heading}</MotionH2>
    <CutObject progress={progress} />
    <div className="cut-readouts">
      <div><MotionDiv className="number" style={{ color }} data-testid="cut-reported">{reported}</MotionDiv><p className="cap">The test says</p></div>
      <div><div className="number">{percent(row.truth)}</div><p className="cap">The real effect</p></div>
    </div>
    <p className="cap cut-source">Medium budgets. {data.source}.</p>
  </div>;
}
function StaticCut({ data }: { data: Results }) {
  const start = useMotionValue(.34), end = useMotionValue(1);
  return <div className="cut-static"><CutStage progress={start} data={data} /><CutStage progress={end} data={data} /></div>;
}

export default function Cut({ data }: { data: Results }) {
  const reduced = useReducedMotion();
  const short = useShortLandscape();
  const still = reduced || short;
  const target = useRef<HTMLElement>(null);
  const progress = useSpring(0, settle);
  useEffect(() => {
    if (still || !target.current) return;
    return observeScroll(target.current, (y, { top, height, viewport }, active) => {
      const p = clamp((y - top) / Math.max(1, height - viewport));
      if (active) progress.set(p);
      else if (progress.get() !== p) progress.jump(p);
    });
  }, [still, progress]);
  return <section className={still ? 'cut-story reduced' : 'cut-story'} ref={target}>
    {still ? <StaticCut data={data} /> : <CutStage progress={progress} data={data} />}
  </section>;
}
