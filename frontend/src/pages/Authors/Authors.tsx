import { useState } from 'react';
import { PageMeta } from '../../components/PageMeta';
import WalletCard from '../../components/WalletCard/WalletCard';
import './Authors.css';

const authors = [
  { first: 'An', github: 'aansensei', side: 'left', seam: 56, work: 'Experiment design, statistics and this website.' },
  { first: 'Toan', github: 'kitgcoat118', side: 'right', seam: 44, work: 'Auctions, budget pacing and the simulator.' },
];

export default function Authors() {
  // seam leans away from the half you point at, so that half grows
  const [seam, setSeam] = useState(50);
  return <section className="section page authors-page">
    <PageMeta title="Authors" description="An Nguyen and Toan Nguyen, the two people behind Same Wallet." />
    <div className="inner center">
      <h1 className="d1" tabIndex={-1}>Two authors.<br />One wallet.</h1>
      <div className="authors-card">
        <WalletCard seam={seam} smooth shadow>
          {authors.map(a => <a target="_blank" rel="noreferrer" key={a.github} className={`author-half ${a.side}`} href={`https://github.com/${a.github}`}
            onPointerEnter={event => { if (event.pointerType === 'mouse' && matchMedia('(hover: hover)').matches) setSeam(a.seam); }} onPointerLeave={event => { if (event.pointerType === 'mouse') setSeam(50); }} onFocus={() => setSeam(a.seam)} onBlur={() => setSeam(50)}>
            <span className="author-name">{a.first} <br />Nguyen</span>
            <span className="author-github">{a.github}<span className="sr-only"> on GitHub</span></span>
          </a>)}
        </WalletCard>
      </div>
      <div className="authors-work">{authors.map(a => <p key={a.github}><b>{a.first}</b>{a.work}</p>)}</div>
    </div>
  </section>;
}
