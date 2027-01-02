import { Link } from 'react-router';
import { PageMeta } from '../../components/PageMeta';
import { pages } from '../../data/pages';
import WalletCard from '../../components/WalletCard/WalletCard';
import { useSeen } from '../../motion/useSeen';
import AuthorCards from './AuthorCards';
import MoneyMoves from './MoneyMoves';
import BuildMap from './BuildMap';
import './About.css';

const steps = [
  { state: 'done', title: 'A market where budgets run out', text: 'Visitors, auctions, daily budgets and pacing.' },
  { state: 'done', title: 'Every kind of test, 50 markets', text: 'Three budget levels, with matching and with uneven budgets.' },
  { state: 'done', title: 'A test of the tests', text: 'With two identical versions, every kind of test reads close to zero.' },
  { state: 'done', title: 'Map of wrong calls', text: 'Four budget levels and three ways to set budgets. It is on the Plan page.' },
  { state: 'done', title: 'Run it from a web service', text: 'Send a setup, get the results back. It runs on your own computer.' },
  { state: 'now', title: 'Host the service', text: 'Next. Size limits, an access key and one command to start it.' },
];

function Steps() {
  const [ref, seen] = useSeen<HTMLOListElement>(0.6);
  return <ol ref={ref} className={'steps' + (seen ? ' on' : '')}>{steps.map(s => <li key={s.title} className={s.state}><b>{s.title}</b>{s.text}</li>)}</ol>;
}

export default function About() {
  return <section className="section page about-page">
    <PageMeta {...pages['/about']} />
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

      <BuildMap />

      <div className="about-row">
        <h2 className="d3">Where it stands</h2>
        <div>
          <p>The main numbers come from the full simulator: 50,000 visitors, 200 advertisers and 100,000 auctions a day, tested for 14 days. The line under each chart says how many markets it covers.</p>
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
