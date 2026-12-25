import { div as MotionDiv, p as MotionP, span as MotionSpan } from 'motion/react-m';
import { useMotionValue, useReducedMotion, useTransform } from 'motion/react';

import InteractiveWallet, { clampMoved } from '../../components/WalletCard/InteractiveWallet';
import { percent } from '../../lib/format';
import { tagline } from '../../data/pages';

export default function Hero() {
  const reduced = useReducedMotion();
  const moved = useMotionValue(reduced ? 5 : 0);
  const value = useTransform(moved, x => Math.round(clampMoved(x)));
  const lift = useTransform(value, x => ((50 + x) / (50 - x) - 1) * 100);
  const first = useTransform(value, x => x ? 'That +' + Math.round(((50 + x) / (50 - x) - 1) * 100) + '%' : 'Two versions.');
  const second = useTransform(value, (x): string => x ? 'was already yours.' : 'One wallet.');
  const sentence = useTransform(value, x => x ? `The new version took $${x} from the old one. The advertiser still spent $100.` : 'Drag the line. Both versions share one $100 budget.');
  const reported = useTransform(lift, x => percent(x));
  return <section className="hero center">
    <div className="inner">
      <div className="hero-title">
        <p className="hero-name">{tagline}</p>
        <h1 className="d1" tabIndex={-1}><MotionSpan>{first}</MotionSpan><br /><MotionSpan>{second}</MotionSpan></h1>
      </div>
      <MotionP className="lead">{sentence}</MotionP>
      <InteractiveWallet moved={moved} />
      <div className="readouts">
        <div><MotionDiv className="number" data-testid="hero-reported">{reported}</MotionDiv><div className="cap">What your A/B test reports</div></div>
        <div><div className="number">$0</div><div className="cap">What you gained</div></div>
        <p className="cap hero-example">An example. Drag the line to change it.</p>
      </div>
    </div>
  </section>;
}



