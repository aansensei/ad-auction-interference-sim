import { useEffect, useState } from 'react';
import { animate, useReducedMotion } from 'motion/react';

type Props = { value: number; format: (value: number) => string; run?: boolean; duration?: number };

// counts from the number on screen to the new one
export default function CountUp({ value, format, run = true, duration = 0.9 }: Props) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(reduced ? value : 0);
  useEffect(() => {
    if (!run) return;
    if (reduced || document.hidden) { setShown(value); return; }
    const animation = animate(shown, value, { duration, ease: [0.22, 1, 0.36, 1], onUpdate: setShown });
    return () => animation.stop();
  }, [value, run, reduced, duration]);
  return <>{format(shown)}</>;
}
