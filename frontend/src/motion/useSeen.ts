import { useRef } from 'react';
import { useInView, useReducedMotion } from 'motion/react';

// true once enough of the element is on screen, or right away with reduced motion
export function useSeen<T extends HTMLElement>(amount = 0.35) {
  const ref = useRef<T>(null);
  const inView = useInView(ref, { once: true, amount });
  const reduced = useReducedMotion();
  return [ref, inView || !!reduced] as const;
}
