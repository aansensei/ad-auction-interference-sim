import { PageMeta } from '../../components/PageMeta';
import WalletCard from '../../components/WalletCard/WalletCard';
import { useSource, sourceMessage } from '../../data/source';
import { percent } from '../../lib/format';
import './Research.css';

export default function Research() {
  const source = useSource('benchmark');
  return <section className="section page research-page">
    <PageMeta title="Test your estimator" description="Understand how the simulated market finds the real effect, and benchmark experiment designs against it." />
    <div className="research-inner">
      <h1 className="d2" tabIndex={-1}>Test your estimator where the answer is known.</h1>
      <p className="lead page-lead">A real experiment never shows the true effect. A simulated market can run twice, once with each version, so the answer is known.</p>
      <div className="research-code"><pre><code>{'def estimate(metrics, design):\n    ...\n    return lift, ci_low, ci_high'}</code></pre><div aria-hidden="true"><WalletCard seam={50} /></div></div>
      <p>You will get bias, RMSE, interval coverage and the share of wrong decisions. The benchmark opens when the simulator passes its own checks.</p>
      {source.status === 'ready' ? <div className="benchmark-results">
        <h2 className="d3">Estimator results</h2>
        {source.data.rows.length ? <table><thead><tr><th>Estimator</th><th>Bias</th><th>RMSE</th><th>CI coverage</th><th>Wrong calls</th></tr></thead><tbody>{source.data.rows.map((r,i) => <tr key={i}><th scope="row">{r.estimator}</th><td>{percent(r.bias_pct,2)}</td><td>{r.rmse_pct.toFixed(2)}%</td><td>{(r.ci_coverage*100).toFixed(1)}%</td><td>{(r.wrong_decision_rate*100).toFixed(1)}%</td></tr>)}</tbody></table> : <p>Not run yet.</p>}
        <p className="cap">{source.data.source}. {source.data.seeds} seeds.</p>
      </div> : <p className="cap benchmark-status" role="status">{sourceMessage(source.status)}</p>}
      <h2 className="d3">What this does not show</h2>
      <p>The market is synthetic. It explains how shared budgets mislead a test, not how large the error is at a real company. The toy model uses first-price pacing equilibrium with 100 advertisers, 50,000 auctions and 3 seeds. It has no confidence intervals. It assumes the same market can be run with each version for everyone.</p>
      <h2 className="d3">The four designs</h2>
      <dl><div><dt>Usual A/B</dt><dd>Naive user-level randomization. Both groups share advertiser budgets.</dd></div><div><dt>Split budget</dt><dd>Budget-Split. Randomize users and split the wallet.</dd></div><div><dt>Switch every 4 hours</dt><dd>Switchback. The whole market alternates between versions in time blocks.</dd></div><div><dt>Category split</dt><dd>Advertiser Cluster. Randomize groups of advertisers with little competition across groups.</dd></div></dl>
      <h2 className="d3">How Check works</h2>
      <p>We compare revenue during the test with the revenue expected from each group before the test, adjusted for the shared growth rate. The old group's loss as a share of the new group's gain is a warning sign, not proof.</p>
      <ul><li>50% or more: most of the win may be moved money.</li><li>10% to below 50%: some may be moved money.</li><li>Below 10%: no sign in these numbers.</li><li>No positive gain: the new version did not grow.</li></ul>
      <p>These cutoffs are rules of thumb, not statistical tests. Chance or a change in demand can look the same.</p>
      <h2 className="d3">Read the papers</h2>
      <ul className="research-links"><li><a href="https://arxiv.org/abs/2012.08724">Trustworthy Online Marketplace Experimentation with Budget-split Design</a> (Liu, Mao and Kang, 2021)</li><li><a href="https://arxiv.org/abs/2402.07322">Interference Among First-Price Pacing Equilibria: A Bias and Variance Analysis</a> (Liao et al., 2025)</li><li><a href="https://github.com/aansensei/ad-auction-interference-sim">Project repository</a></li></ul>
    </div>
  </section>;
}
