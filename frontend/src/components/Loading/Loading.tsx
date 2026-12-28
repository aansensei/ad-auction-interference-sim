import { useEffect, useState } from 'react';
import { useNavigation } from 'react-router';
import { firstSize, pages, type Page, type Path } from '../../data/pages';
import './Loading.css';

const patience = 350;

// where the reader is going, once the page has kept them waiting long enough to notice
export function useSlowPage(pathname: string) {
  const { state, location } = useNavigation();
  const going = state === 'loading' && location.pathname !== pathname ? location.pathname : '';
  const [slow, setSlow] = useState('');
  useEffect(() => {
    if (!going) { setSlow(''); return; }
    const timer = setTimeout(() => setSlow(going), patience);
    return () => clearTimeout(timer);
  }, [going]);
  return slow === going ? slow : '';
}

// covers the old page with the next one's heading and a wallet that fills
export default function Loading({ path }: { path: string }) {
  const page: Page | undefined = pages[path as Path];
  const look = path === '/play' ? ' dark' : path === '/check' ? ' paper' : '';
  return <div className={'loading-page' + look} role="status">
    {page?.first && <div className="section page" aria-hidden="true"><div className="inner"><p className={firstSize(path)}>{page.first.split('\n').map((line, i) => <span key={line}>{i > 0 && <br />}{line}</span>)}</p></div></div>}
    <div className="loading">
      <div className="loading-card" aria-hidden="true"><div><div className="wallet-card"><div className="wallet-silver" /><div className="wallet-orange" /><div className="wallet-grain" /></div></div></div>
      <p className="cap loading-text"><span>Loading</span><span aria-hidden="true">Still loading. Thanks for waiting.</span></p>
    </div>
  </div>;
}
