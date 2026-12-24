import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';

// loads a heavy chart only when it is about to be seen, the placeholder keeps its space
export default function NearScreen({ placeholder, children }: { placeholder: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (near || !ref.current) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) setNear(true);
    }, { rootMargin: '250px' });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [near]);
  const space = <div className={placeholder} aria-hidden="true" />;
  return <div ref={ref}>{near ? <Suspense fallback={space}>{children}</Suspense> : space}</div>;
}
