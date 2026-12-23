import { div as MotionDiv } from 'motion/react-m';
import { Link } from 'react-router';
import { useEffect, useRef } from 'react';
import { useReducedMotion, useMotionValue } from 'motion/react';
import type { Results } from '../../data/source';

import WalletCard from '../../components/WalletCard/WalletCard';

import { percent } from '../../lib/format';
import { observeScroll } from '../../motion/observeScroll';

export function Doors({ data }: { data?: Results }) {
  const target = useRef<HTMLAnchorElement>(null);
  const reduced = useReducedMotion();
  const drift = useMotionValue('-5%');
  useEffect(() => {
    if (reduced || !target.current) return;
    return observeScroll(target.current, (y, { top, height, viewport }, active) => {
      if (!active) return;
      const progress = Math.max(0, Math.min(1, (viewport + y - top) / (viewport + height)));
      drift.set(`${-5 + 10 * progress}%`);
    });
  }, [reduced, drift]);
  return <>
    <Link ref={target} to="/play" className="home-door home-play-door" viewTransition>
      <MotionDiv aria-hidden="true" className="giant-card shared-wallet" style={{ y: reduced ? 0 : drift }}>
        <WalletCard seam={100}>
          <span className="wallet-engraved giant-lift">{data ? percent(data.results.medium.naive_user) : 'Not run yet'}</span>
        </WalletCard>
      </MotionDiv>
      <div className="door-copy"><h2 className="d1">Would you <br />ship it?</h2><span className="button light">Play six tests</span></div>
    </Link>
    <Link to="/check" className="home-door home-check-door" viewTransition>
      <div className="door-copy"><h2 className="d1">Already ran <br />a test?</h2><p className="lead">Four revenue numbers show if the win may be moved money.</p><span className="button">Check it</span></div>
      <div className="lean-cards" aria-hidden="true"><WalletCard seam={50} /><WalletCard seam={43} /></div>
    </Link>
  </>;
}




