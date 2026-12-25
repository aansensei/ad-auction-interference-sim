import { Link } from 'react-router';
import WalletCard from './WalletCard/WalletCard';
import { Brand } from './Header';
import Disclaimer from './Disclaimer';
import { tagline } from '../data/pages';
import './Footer.css';

const REPO = 'https://github.com/aansensei/ad-auction-interference-sim';

export default function Footer({ dark }: { dark: boolean }) {
  return <footer className={'footer' + (dark ? ' footer-dark' : '')}>
    <div className="footer-inner">
      <div className="footer-grid">
        <div className="footer-brand">
          <Brand />
          <p>{tagline}. See how a shared budget can mislead a test.</p>
        </div>
        <nav aria-labelledby="footer-explore">
          <h2 id="footer-explore">Explore</h2>
          <Link to="/" viewTransition>Overview</Link>
          <Link to="/today" viewTransition>Today</Link>
          <Link to="/play" viewTransition>Play</Link>
          <Link to="/check" viewTransition>Check</Link>
          <Link to="/plan" viewTransition>Plan</Link>
          <Link to="/research" viewTransition>Research</Link>
          <Link to="/methodology" viewTransition>Methodology</Link>
        </nav>
        <nav aria-labelledby="footer-project">
          <h2 id="footer-project">Project</h2>
          <Link to="/about" viewTransition>About</Link>
          <a target="_blank" rel="noreferrer" href={REPO}>Source code</a>
          <a target="_blank" rel="noreferrer" href={`${REPO}/issues`}>Report an issue</a>
          <a target="_blank" rel="noreferrer" href={`${REPO}/blob/main/LICENSE`}>MIT License</a>
        </nav>
        <nav aria-labelledby="footer-authors">
          <h2 id="footer-authors">Authors</h2>
          <Link to="/authors" viewTransition>Meet the authors</Link>
          <a target="_blank" rel="noreferrer" href="https://github.com/aansensei">An Nguyen</a>
          <a target="_blank" rel="noreferrer" href="https://github.com/kitgcoat118">Toan Nguyen</a>
        </nav>
      </div>
      <div className="footer-legal">
        <p>&copy; 2026 An Nguyen and Toan Nguyen. Open source under the MIT License.</p>
        <p>Simulated data. It says nothing about any real company.</p>
      </div>
      <Disclaimer />
      <div className="footer-card" aria-hidden="true">
        <WalletCard seam={50}><span className="wallet-engraved footer-word">Same Wallet</span></WalletCard>
      </div>
    </div>
  </footer>;
}
