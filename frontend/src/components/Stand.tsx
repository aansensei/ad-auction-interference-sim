import type { ReactNode } from 'react';
import { useSeen } from '../motion/useSeen';
import './Stand.css';

// a panel starts leaning back and stands up the first time it is seen
export default function Stand({ children }: { children: ReactNode }) {
  const [ref, seen] = useSeen<HTMLDivElement>(0.15);
  return <div ref={ref} className={'stand' + (seen ? ' standing' : '')}><div className="stand-face">{children}</div></div>;
}
