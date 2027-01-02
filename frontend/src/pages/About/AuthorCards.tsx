import { useState, type CSSProperties } from 'react';
import WalletCard from '../../components/WalletCard/WalletCard';
import { useSeen } from '../../motion/useSeen';
import an from './an.webp';
import toan from './toan.svg';
import './AuthorCards.css';

type Author = { first: string; last: string; study: string; built: string; bio?: string; photo?: string; links: [string, string][] };

// a third person is one more entry, the fan and the graphite card are ready
const authors: Author[] = [
  {
    first: 'An', last: 'Nguyen', study: 'Data Science and Economics (Math\u00a0Emphasis)', photo: an,
    built: 'Experiment design, statistics and this website.',
    bio: 'From Ho Chi Minh City, now in Madison, Wisconsin.',
    links: [['Portfolio', 'https://aansensei.dev'], ['LinkedIn', 'https://www.linkedin.com/in/cao-thien-an-nguyen'], ['GitHub', 'https://github.com/aansensei']],
  },
  {
    first: 'Toan', last: 'Nguyen', study: 'Computer Science and Mathematics', photo: toan,
    built: 'Auctions, budget pacing and the simulator.',
    bio: 'Student at UW Madison.',
    links: [['GitHub', 'https://github.com/kitgcoat118']],
  },
];
const metals = ['silver', 'orange', 'graphite'];

function Turn() {
  return <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8a6.5 6.5 0 0 1 12-1M16 3v4h-4M16 12a6.5 6.5 0 0 1-12 1M4 17v-4h4" /></svg>;
}

function Card({ author, metal, place }: { author: Author; metal: string; place: number }) {
  const [turned, setTurned] = useState(false);
  const name = `${author.first} ${author.last}`;
  return <li className={`author-card ${metal}${turned ? ' turned' : ''}`} style={{ '--place': place } as CSSProperties}>
    <div className="author-flip">
      <div className="author-face author-front" inert={turned}>
        <WalletCard seam={metal === 'orange' ? 0 : 100} line={false}>
          <div className="author-inside">
            {author.photo ? <img src={author.photo} width="96" height="96" alt="" /> : <span className="author-initials" aria-hidden="true">{author.first[0]}{author.last[0]}</span>}
            <h3>{author.first}<br />{author.last}</h3>
            <p>{author.study}</p>
          </div>
        </WalletCard>
      </div>
      <div className="author-face author-back" inert={!turned}>
        <WalletCard seam={metal === 'orange' ? 0 : 100} line={false}>
          <div className="author-inside">
            <p className="author-built">{author.built}</p>
            {author.bio && <p>{author.bio}</p>}
            <div className="author-links">{author.links.map(([label, href]) => <a target="_blank" rel="noreferrer" key={label} href={href} aria-label={`${name} on ${label}, opens in a new tab`}>{label}<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 14 14 6M7 6h7v7" /></svg></a>)}</div>
          </div>
        </WalletCard>
      </div>
    </div>
    <button type="button" className="author-turn" aria-pressed={turned} aria-label={`Turn over the card of ${name}`} onClick={() => setTurned(!turned)}><Turn /></button>
  </li>;
}

export default function AuthorCards() {
  const [ref, seen] = useSeen<HTMLUListElement>(0.35);
  return <ul ref={ref} className={'author-cards' + (seen ? ' on' : '')}>
    {authors.map((a, i) => <Card key={a.first} author={a} metal={metals[i % metals.length]} place={i - (authors.length - 1) / 2} />)}
  </ul>;
}
