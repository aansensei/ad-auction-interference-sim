import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';

// the orange line under the open tab, it runs along the menu when the tab changes
export default function NavLine({ at }: { at: number }) {
  const line = useRef<HTMLSpanElement>(null);
  const [place, setPlace] = useState({ at: -1, left: 0, right: 0, className: '' });
  useLayoutEffect(() => {
    const nav = line.current!.parentElement!;
    function measure() {
      const tab = nav.querySelectorAll('a')[at];
      setPlace(old => {
        // on a page without a tab the line closes where it was
        const left = tab ? tab.offsetLeft : (old.left + old.right) / 2;
        const right = tab ? left + tab.offsetWidth : left;
        if (old.at === at && old.left === left && old.right === right) return old;
        // it only runs between two tabs, not on the first paint or when the window changes size
        const className = old.at === at ? '' : old.right === 0 ? '' : left >= old.left ? ' run to-right' : ' run';
        return { at, left, right, className };
      });
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [at]);
  return <span ref={line} aria-hidden="true" className={'nav-line' + place.className} style={{ '--line-l': place.left + 'px', '--line-r': place.right + 'px' } as CSSProperties} />;
}
