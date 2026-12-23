import type { Transition } from 'motion/react';

export const settle = { type: 'spring', bounce: 0, duration: 0.4 } as const satisfies Transition;
export const seam = { type: 'spring', bounce: 0.14, duration: 0.55 } as const satisfies Transition;
export const flip = { type: 'spring', bounce: 0.18, duration: 0.7 } as const satisfies Transition;
export const deal = { type: 'spring', bounce: 0, duration: 0.5 } as const satisfies Transition;
export const press = { type: 'tween', duration: 0.08 } as const satisfies Transition;
