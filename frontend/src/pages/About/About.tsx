import { Link } from 'react-router';
import { PageMeta } from '../../components/PageMeta';
import WalletCard from '../../components/WalletCard/WalletCard';
import { useSeen } from '../../motion/useSeen';
import AuthorCards from './AuthorCards';
import MoneyMoves from './MoneyMoves';
import './About.css';

const steps = [
  { state: 'done', title: 'Auctions and users', text: 'Built and tested.' },
  { state: 'now', title: 'Daily budgets', text: 'Next. This is what makes the versions share a wallet.' },
  { state: '', title: 'Every design, many seeds', text: 'Then Plan and the research benchmark open with full results.' },
];

function Steps() {
  const [ref, seen] = useSeen<HTMLOListElement>(0.6);
  return <ol ref={ref} className={'steps' + (seen ? ' on' : '')}>{steps.map(s => <li key={s.title} className={s.state}><b>{s.title}</b>{s.text}</li>)}</ol>;
}

export default function About() {
  return <section className="section page about-page">
    <PageMeta title="About" description="Why Same Wallet exists, how it finds the real effect of a test, and what is still being built." />
    <div className="inner">
      <h1 className="d1" tabIndex={-1}>A test can pick <br />the wrong winner.</h1>
      <p className="lead page-lead">Ad platforms try new ideas on half of their users first. Same Wallet shows what goes wrong when both halves spend the same budgets.</p>

      <div className="about-row">
        <h2 className="d3">The problem</h2>
        <div>
          <p>An advertiser spends all of its $100 every day. During the test, the new version takes some of that money from the old one, so it looks better. Give the new version to everyone and there is nobody left to take from. The gain disappears. In some markets, revenue even falls.</p>
          <MoneyMoves />
        </div>
      </div>

      <div className="about-row">
        <h2 className="d3">How we find the real effect</h2>
        <div>
          <p>A real platform cannot live the same day twice. A market built in code can. We run it once with the old version for everyone and once with the new version for everyone. The difference is the real effect, and every test is judged against it.</p>
          <div className="about-worlds">
            <figure><WalletCard seam={100} line={false} /><figcaption className="cap">Everyone gets the old version</figcaption></figure>
            <figure><WalletCard seam={0} line={false} /><figcaption className="cap">Everyone gets the new version</figcaption></figure>
          </div>
        </div>
      </div>

      <div className="about-row">
        <h2 className="d3">Where it stands</h2>
        <div>
          <p>Every simulated result on this site comes from a small toy model with 3 seeds and no confidence intervals. The full simulator is still being built.</p>
          <Steps />
        </div>
      </div>

      <div className="about-people">
        <h2 className="d2">Who made it</h2>
        <AuthorCards />
        <div className="about-end">
          <Link className="button" to="/play" viewTransition>Try six tests</Link>
          <a target="_blank" rel="noreferrer" className="button light" href="https://github.com/aansensei/ad-auction-interference-sim">Read the code</a>
        </div>
      </div>
    </div>
  </section>;
}
