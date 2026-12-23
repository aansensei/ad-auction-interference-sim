import { Link } from 'react-router';
import { PageMeta } from '../../components/PageMeta';
import WalletCard from '../../components/WalletCard/WalletCard';
import './About.css';

export default function About() {
  return <section className="section page about-page">
    <PageMeta title="About" description="Why Same Wallet exists, how it finds the real effect of a test, and what is still being built." />
    <div className="inner">
      <h1 className="d1" tabIndex={-1}>A test can pick <br />the wrong winner.</h1>
      <p className="lead page-lead">Ad platforms try new ideas on half of their users first. Same Wallet shows what goes wrong when both halves spend the same budgets.</p>

      <div className="about-row">
        <h2 className="d3">The problem</h2>
        <p>An advertiser spends all of its $100 every day. During the test, the new version takes some of that money from the old one, so it looks better. Give the new version to everyone and there is nobody left to take from. The gain disappears. In some markets, revenue even falls.</p>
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
        <p>Every simulated result on this site comes from a small toy model with 3 seeds and no confidence intervals. The full simulator is still being built. Plan and the research benchmark will open when it passes its own checks.</p>
      </div>

      <div className="about-row">
        <h2 className="d3">Who made it</h2>
        <p>An Nguyen and Toan Nguyen. <Link to="/authors" viewTransition>Meet the authors</Link> or <a href="https://github.com/aansensei/ad-auction-interference-sim">read the code</a>.</p>
      </div>

      <Link className="button about-play" to="/play" viewTransition>Try six tests</Link>
    </div>
  </section>;
}
