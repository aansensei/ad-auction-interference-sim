import { div as MotionDiv } from 'motion/react-m';

import { useEffect, useRef, type ReactNode } from 'react';
import { animate, type MotionValue, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { settle } from '../../motion/springs';
import './WalletCard.css';

type Props = {
  seam?: number | MotionValue<number>;
  lightX?: MotionValue<number>;
  lightY?: MotionValue<number>;
  children?: ReactNode;
  line?: boolean;
  shadow?: boolean;
  smooth?: boolean;
  reverse?: boolean;
  className?: string;
};

export default function WalletCard({ seam = 50, lightX, lightY, children, line = true, shadow = false, smooth = false, reverse = false, className = '' }: Props) {
  const reduced = useReducedMotion();
  const card = useRef<HTMLDivElement>(null);
  const local = useMotionValue(typeof seam === 'number' ? seam : seam.get());
  const position = typeof seam === 'number' ? local : seam;
  const zero = useMotionValue(0);
  const clip = useTransform(position, x => {
    const clamped = Math.max(0, Math.min(100, x));
    return reverse ? `inset(0 ${100 - clamped}% 0 0)` : `inset(0 0 0 ${clamped}%)`;
  });
  const seamLeft = useTransform(position, x => `${x}%`);
  const seamOpacity = useTransform(position, x => x > 0 && x < 100 ? 1 : 0);
  const shineX = useTransform(lightX ?? zero, x => x * 24 + '%');
  const shineY = useTransform(lightY ?? zero, y => y * 24 + '%');
  useEffect(() => {
    if (typeof seam !== 'number') return;
    if (smooth && !reduced && card.current) {
      const finish = () => local.jump(seam);
      const animation = document.hidden ? null : animate(local, seam, settle);
      if (!animation) finish();
      const observer = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) finish();
      });
      observer.observe(card.current);
      const visibility = () => { if (document.hidden) finish(); };
      document.addEventListener('visibilitychange', visibility);
      return () => {
        animation?.stop();
        observer.disconnect();
        document.removeEventListener('visibilitychange', visibility);
      };
    }
    local.set(seam);
  }, [seam, local, smooth, reduced]);
  return <div ref={card} className={`wallet-card ${shadow ? 'wallet-shadow' : ''} ${className}`}>
    <div className="wallet-silver" />
    <MotionDiv className="wallet-orange" style={{ clipPath: clip }} />
    <div className="wallet-grain" />
    <MotionDiv className="wallet-light" style={{ x: shineX, y: shineY }} />
    {line && <MotionDiv className="wallet-seam" style={{ x: seamLeft, opacity: seamOpacity }}><span /></MotionDiv>}
    {children}
  </div>;
}




