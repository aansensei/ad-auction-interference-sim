import { useRef, type CSSProperties, type PointerEvent } from 'react';
import { useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react';
import { div as MotionDiv } from 'motion/react-m';
import WalletCard from '../../components/WalletCard/WalletCard';
import { parseAmount } from '../../lib/check';
import { dollars } from '../../lib/format';
import CountUp from '../../motion/CountUp';
import { settle } from '../../motion/springs';

const amount = (text: string) => { const n = parseAmount(text); return Number.isFinite(n) && n > 0 ? n : 0; };

// the old version's share of the two amounts, or nothing until both are known
export function oldShare(oldValue: string, newValue: string) {
  const a = amount(oldValue), b = amount(newValue);
  return a > 0 && b > 0 ? a / (a + b) * 100 : null;
}

type Props = {
  label: string; oldValue: string; newValue: string;
  shown: boolean; // the card fills the first time it is seen
  from?: number | null; // the split to start at and to mark once the seam has moved away from it
  moved?: boolean;
  lit?: 'old' | 'new' | null; // the half whose amount is being typed
};

// an empty wallet that fills as its two amounts are typed, half full while only one is known
export default function FillCard({ label, oldValue, newValue, shown, from = null, moved = true, lit = null }: Props) {
  const reduced = useReducedMotion();
  const a = amount(oldValue), b = amount(newValue), total = a + b;
  const known = Number(a > 0) + Number(b > 0);
  // the seam stays where it was while the card drains
  const last = useRef(50);
  if (total > 0) last.current = a / total * 100;
  const seam = last.current, held = !moved && from !== null;
  const marked = from !== null && known === 2 && moved && Math.abs(from - seam) >= .5;

  const x = useMotionValue(0), y = useMotionValue(0);
  const lightX = useSpring(x, settle), lightY = useSpring(y, settle);
  const rotateX = useTransform(lightY, v => -6 * v), rotateY = useTransform(lightX, v => 8 * v);
  function lean(event: PointerEvent<HTMLElement>) {
    if (reduced || event.pointerType !== 'mouse') return;
    const box = event.currentTarget.getBoundingClientRect();
    x.set((event.clientX - box.left) / box.width * 2 - 1);
    y.set((event.clientY - box.top) / box.height * 2 - 1);
  }
  const rest = () => { x.set(0); y.set(0); };

  return <figure>
    <div className="fill-rig" onPointerMove={lean} onPointerLeave={rest}>
      <MotionDiv role="img" className={'fill-card' + (lit ? ' lit-' + lit : '')} style={{ rotateX, rotateY, '--fill': shown ? known / 2 : 0, '--seam': seam + '%', '--from': (from ?? 50) + '%' } as CSSProperties} aria-label={known < 2 ? `${label}, waiting for ${known ? 'one more amount' : 'two amounts'}` : `${label}, old version ${seam.toFixed(1)} percent, new version ${(100 - seam).toFixed(1)} percent`}>
        <div><WalletCard seam={held ? from : seam} lightX={lightX} lightY={lightY} smooth /><i className="fill-veil" /></div>
        {from !== null && <span className={'fill-mark' + (marked ? ' on' : '') + (from > 60 ? ' flip' : '')}>Before</span>}
      </MotionDiv>
    </div>
    <figcaption><span>{label}</span><b style={{ '--chars': dollars(total).length } as CSSProperties}><CountUp value={total} format={v => dollars(v === total ? v : Math.round(v))} run={shown} /></b></figcaption>
  </figure>;
}
