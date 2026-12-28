import { useRef } from 'react';
import NavLine from './NavLine';
import { Link, NavLink, useLocation } from 'react-router';
import './Header.css';

const routes = [['/', 'Overview'], ['/today', 'Today'], ['/play', 'Play'], ['/check', 'Check'], ['/plan', 'Plan'], ['/research', 'Research'], ['/about', 'About']];

export function Brand() {
  return <Link className="brand" to="/" viewTransition>
    <svg className="brand-mark" viewBox="0 0 102 72" aria-hidden="true">
      <path className="brand-silver" d="M0 0h21l15 30v42ZM51 0l15 30v42L51 42Z" />
      <path className="brand-orange" d="M36 30 51 0v42L36 72ZM66 30 81 0h21L66 72Z" />
    </svg>
    Same Wallet
  </Link>;
}

export default function Header({ dark, going }: { dark: boolean; going: string }) {
  const { pathname } = useLocation();
  const nav = (path: string, name: string, onClick?: () => void) => pathname === '/methodology' && path === '/research' ? <Link key={path} to={path} aria-current="page" onClick={onClick} viewTransition>{name}</Link> : <NavLink key={path} to={path} onClick={onClick} viewTransition>{name}</NavLink>;
  const menu = useRef<HTMLDialogElement>(null);
  const close = () => menu.current?.close();
  return <header className={'navigation' + (dark ? ' navigation-dark' : '')}>
    <div className="navigation-inner">
      <Brand />
      <nav className="navigation-links" aria-label="Main">
        {routes.map(([path, name]) => nav(path, name))}
        <NavLine at={routes.findIndex(([path]) => path === (going === '/methodology' ? '/research' : going))} />
      </nav>
      <button type="button" className="menu-button" aria-label="Open menu" aria-haspopup="dialog" onClick={() => menu.current?.showModal()}>
        <svg viewBox="0 0 20 20" width="20" height="20" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M2 7h16M2 13h16" /></svg>
      </button>
    </div>
    {/* native dialog: traps focus + closes on Escape by itself */}
    <dialog ref={menu} className="menu" aria-label="Menu">
      <button type="button" className="menu-button" aria-label="Close menu" onClick={close}>
        <svg viewBox="0 0 20 20" width="20" height="20" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M4 4l12 12M16 4 4 16" /></svg>
      </button>
      <nav aria-label="Menu">
        {[...routes, ['/authors', 'Authors']].map(([path, name]) => nav(path, name, close))}
      </nav>
    </dialog>
  </header>;
}
