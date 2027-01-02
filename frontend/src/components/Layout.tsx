import { useEffect, useRef, useState } from 'react';
import { Outlet, ScrollRestoration, useLocation } from 'react-router';
import Header from './Header';
import Footer from './Footer';
import BackToTop from './BackToTop';
import Loading, { useSlowPage } from './Loading/Loading';
import './Layout.css';
import { observeScroll } from '../motion/observeScroll';

export default function Layout() {
  const { pathname } = useLocation();
  const previous = useRef(pathname);
  const [overBlack, setOverBlack] = useState(false);
  const slow = useSlowPage(pathname);
  useEffect(() => {
    if (previous.current !== pathname) {
      document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true });
      previous.current = pathname;
    }
    const section = pathname === '/' ? document.querySelector<HTMLElement>('.home-play-door') : null;
    if (!section) { setOverBlack(false); return; }
    return observeScroll(section, (y, { top, height }) => {
      setOverBlack(top < y + 28 && top + height > y + 28);
    });
  }, [pathname]);
  const dark = slow ? slow === '/play' : pathname === '/play' || overBlack;
  return <>
    <a className="skip-link" href="#main">Skip to content</a>
    <Header dark={dark} going={slow || pathname} />
    <main id="main" tabIndex={-1} aria-busy={slow ? true : undefined}><Outlet /></main>
    {slow && <Loading path={slow} />}
    <Footer dark={pathname === '/play'} />
    <BackToTop />
    {/* every full page load has key "default", so use the path or pages share one scroll position */}
    <ScrollRestoration getKey={location => location.key === 'default' ? location.pathname : location.key} />
  </>;
}

