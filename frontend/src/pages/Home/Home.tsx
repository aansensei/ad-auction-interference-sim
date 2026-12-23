import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { Results, SourceState } from '../../data/source';
import { useSource, sourceMessage } from '../../data/source';
import { PageMeta } from '../../components/PageMeta';
import Hero from './Hero';
import { useReducedMotion } from 'motion/react';
import { Doors } from './Scenes';
import { percent } from '../../lib/format';
import './Home.css';
import { useShortLandscape } from '../../motion/useShortLandscape';

const Cut = lazy(() => import('./Cut'));
const ResultsChart = lazy(() => import('./ResultsChart'));

function DeferredResults({ result }: { result: SourceState<Results> }) {
  const target = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) { setReady(true); observer.disconnect(); }
    }, { rootMargin: '600px' });
    if (target.current) observer.observe(target.current);
    return () => observer.disconnect();
  }, []);
  const placeholder = <section className="section home-results center"><h2 className="d2">The usual test holds up only when budgets are loose.</h2></section>;
  return <div ref={target}>{ready ? <Suspense fallback={placeholder}><ResultsChart result={result} /></Suspense> : placeholder}</div>;
}

function DeferredCut({ result }: { result: SourceState<Results> }) {
  const marker = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const reduced = useReducedMotion();
  const short = useShortLandscape();
  useEffect(() => {
    let visible = false;
    function loadWhenVisible() {
      if (scrollY > 0 && visible) {
        setReady(true);
        observer.disconnect();
        window.removeEventListener('scroll', loadWhenVisible);
      }
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      loadWhenVisible();
    });
    if (marker.current) observer.observe(marker.current);
    window.addEventListener('scroll', loadWhenVisible, { passive: true });
    return () => { observer.disconnect(); window.removeEventListener('scroll', loadWhenVisible); };
  }, []);
  const placeholder = <div className={reduced || short ? 'cut-placeholder reduced' : 'cut-placeholder'} />;
  if (result.status !== 'ready' && result.status !== 'loading') return <section className="section center"><p role="status">{sourceMessage(result.status)}</p></section>;
  return <div ref={marker} className="cut-container" data-testid="cut-story">
    {result.status === 'ready' && <p className="sr-only">With medium budgets the usual test reports {percent(result.data.results.medium.naive_user)}, but the real effect is {percent(result.data.results.medium.truth)}. Splitting the wallet brings the reported effect to {percent(result.data.results.medium.budget_split)}. {result.data.source}.</p>}
    {ready && result.status === 'ready' ? <Suspense fallback={placeholder}><Cut data={result.data} /></Suspense> : placeholder}
  </div>;
}

export default function Home() {
  const results = useSource('results');
  return <>
    <PageMeta title="Same Wallet" description="Two versions. One wallet. See how shared advertiser budgets can mislead an A/B test." />
    <Hero />
    <DeferredCut result={results} />
    <Doors data={results.status === 'ready' ? results.data : undefined} />
    <DeferredResults result={results} />
  </>;
}

