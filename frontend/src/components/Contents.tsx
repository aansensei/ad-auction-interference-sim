import { useEffect, useRef, type CSSProperties } from 'react';
import { Link } from 'react-router';
import './Contents.css';

type Props = { sections: readonly (readonly [id: string, label: string])[]; current: string; reading: boolean };

// wide screens get one metal ball in the margin that fills as you read, smaller ones a floating pill that opens a sheet
export default function Contents({ sections, current, reading }: Props) {
  const sheet = useRef<HTMLDialogElement>(null);
  const index = Math.max(0, sections.findIndex(([id]) => id === current));
  useEffect(() => {
    const wide = matchMedia('(min-width: 1180px)');
    const close = () => { if (wide.matches) sheet.current?.close(); };
    wide.addEventListener('change', close);
    return () => wide.removeEventListener('change', close);
  }, []);
  function toTop() {
    sheet.current?.close();
    scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true });
  }
  return <>
    <nav className="method-rail" aria-label="On this page"><ol>{sections.map(([id, label], i) =>
      <li key={id} className={i < index ? 'rail-read' : undefined}><Link to={'#' + id} preventScrollReset aria-current={current === id ? 'location' : undefined}><i className="metal-ball" aria-hidden="true" /><span className="rail-label">{label}</span></Link></li>)}</ol></nav>
    <button type="button" className={'contents-pill' + (reading ? ' pill-shown' : '')} aria-haspopup="dialog" onClick={() => sheet.current?.showModal()}>
      <i className="metal-ball" aria-hidden="true" style={{ '--at': index, '--of': sections.length } as CSSProperties} />
      <span aria-hidden="true">{index + 1}<i> / {sections.length}</i></span>
      <span className="sr-only">Contents, section {index + 1} of {sections.length}</span>
    </button>
    <dialog ref={sheet} className="contents-sheet" aria-labelledby="contents-title" onClick={event => { if (event.target === event.currentTarget) sheet.current?.close(); }}>
      <div className="contents-inner">
        <div className="contents-head"><h2 id="contents-title">Contents</h2>
          <button type="button" className="contents-close" aria-label="Close contents" onClick={() => sheet.current?.close()}><svg viewBox="0 0 20 20" width="20" height="20" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M4 4l12 12M16 4 4 16" /></svg></button></div>
        <ol>{sections.map(([id, label], i) => <li key={id}><Link to={'#' + id} preventScrollReset aria-current={current === id ? 'location' : undefined} onClick={() => sheet.current?.close()}><span aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>{label}{current === id && <i className="metal-ball" aria-hidden="true" />}</Link></li>)}</ol>
        <button type="button" className="contents-top" onClick={toTop}>Back to top</button>
      </div>
    </dialog>
  </>;
}
