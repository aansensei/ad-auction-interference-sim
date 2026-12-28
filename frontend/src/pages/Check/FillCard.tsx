import { useRef, type CSSProperties } from 'react';
import WalletCard from '../../components/WalletCard/WalletCard';
import { parseAmount } from '../../lib/check';
import { dollars } from '../../lib/format';

const amount = (text: string) => { const n = parseAmount(text); return Number.isFinite(n) && n > 0 ? n : 0; };

// an empty wallet that fills as its two amounts are typed, half full while only one is known
export default function FillCard({ label, oldValue, newValue }: { label: string; oldValue: string; newValue: string }) {
  const a = amount(oldValue), b = amount(newValue), total = a + b;
  const known = Number(a > 0) + Number(b > 0);
  // the seam stays where it was while the card drains
  const seam = useRef(50);
  if (total > 0) seam.current = a / total * 100;
  const text = dollars(total);
  return <figure>
    <div role="img" className="fill-card" style={{ '--fill': known / 2 } as CSSProperties} aria-label={known < 2 ? `${label}, waiting for ${known ? 'one more amount' : 'two amounts'}` : `${label}, old version ${seam.current.toFixed(1)} percent, new version ${(100 - seam.current).toFixed(1)} percent`}>
      <div><WalletCard seam={seam.current} smooth /></div>
    </div>
    <figcaption><span>{label}</span><b style={{ '--chars': text.length } as CSSProperties}>{text}</b></figcaption>
  </figure>;
}
