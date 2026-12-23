import { useEffect, useRef, useState } from 'react';
import { Outlet, ScrollRestoration, useLocation } from 'react-router';
import Header from './Header';
import Footer from './Footer';
import './Layout.css';

export default function Layout() {
  const { pathname } = useLocation();
  const previous = useRef(pathname);
  const [overBlack, setOverBlack] = useState(false);
  useEffect(() => {
    if (previous.current !== pathname) {
      document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true });
      previous.current = pathname;
    }
    const update = () => {
      const section = document.querySelector('.home-play-door');
      const rect = section?.getBoundingClientRect();
      setOverBlack(Boolean(pathname === '/' && rect && rect.top < 28 && rect.bottom > 28));
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [pathname]);
  const dark = pathname === '/play' || overBlack;
  return <>
    <a className="skip-link" href="#main">Skip to content</a>
    <Header dark={dark} />
    <main id="main" tabIndex={-1}><Outlet /></main>
    <Footer dark={pathname === '/play'} />
    {/* every full page load has key "default", so use the path or pages share one scroll position */}
    <ScrollRestoration getKey={location => location.key === 'default' ? location.pathname : location.key} />
  </>;
}

