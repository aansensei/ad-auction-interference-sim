import { lazy, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import Contents from '../../components/Contents';
import Stand from '../../components/Stand';
import { useSeen } from '../../motion/useSeen';
import { PageMeta } from '../../components/PageMeta';
import { pages } from '../../data/pages';
import DesignFigure from '../../components/DesignFigure';
import NearScreen from '../../components/NearScreen';
import CopyBlock from '../../components/CopyBlock';
import CheckScale from './CheckScale';
import TwoWorlds from './TwoWorlds';
import { designs, useSource, sourceMessage } from '../../data/source';
import { designNames, percent } from '../../lib/format';
import { groupScores } from '../../lib/scores';
import ReceiptDoor from './ReceiptDoor';
import './Research.css';

const SplitBalance = lazy(() => import('./SplitBalance/SplitBalance'));
const Findings = lazy(() => import('./Findings'));

type RefItem = { short: string; entry: ReactNode; pdf?: string; learned: string };

// APA 7, sorted by first author
const references: RefItem[] = [
  { short: 'Azevedo et al., 2020', entry: <>Azevedo, E. M., Deng, A., Montiel Olea, J. L., Rao, J., &amp; Weyl, E. G. (2020). A/B testing with fat tails. <i>Journal of Political Economy</i>, <i>128</i>(12). <a target="_blank" rel="noreferrer" href="https://doi.org/10.1086/710607">https://doi.org/10.1086/710607</a></>, learned: 'The value of running an experiment depends on the distribution of the effects being tested.' },
  { short: 'Basse et al., 2016', entry: <>Basse, G. W., Soufiani, H. A., &amp; Lambert, D. (2016). Randomization and the pernicious effects of limited budgets on auction experiments. In <i>Proceedings of the 19th International Conference on Artificial Intelligence and Statistics</i> (Vol. 51, pp. 1412–1420). PMLR. <a target="_blank" rel="noreferrer" href="https://proceedings.mlr.press/v51/basse16b.html">https://proceedings.mlr.press/v51/basse16b.html</a></>, pdf: 'https://arxiv.org/pdf/1605.09171', learned: 'Budgets can badly bias an auction test, and giving each group its own pot of money reduces that. It is an early form of the split wallet.' },
  { short: 'Bojinov et al., 2023', entry: <>Bojinov, I., Simchi-Levi, D., &amp; Zhao, J. (2023). Design and analysis of switchback experiments. <i>Management Science</i>, <i>69</i>(7), 3759–3777. <a target="_blank" rel="noreferrer" href="https://doi.org/10.1287/mnsc.2022.4583">https://doi.org/10.1287/mnsc.2022.4583</a></>, pdf: 'https://arxiv.org/pdf/2009.00148', learned: 'A version can keep having an effect after it is switched off, so the length of each time block matters. That is why we compare blocks of 1, 4 and 12 hours.' },
  { short: 'Conitzer et al., 2022', entry: <>Conitzer, V., Kroer, C., Panigrahi, D., Schrijvers, O., Stier-Moses, N. E., Sodomka, E., &amp; Wilkens, C. A. (2022). Pacing equilibrium in first price auction markets. <i>Management Science</i>, <i>68</i>(12), 8515–8535. <a target="_blank" rel="noreferrer" href="https://doi.org/10.1287/mnsc.2022.4310">https://doi.org/10.1287/mnsc.2022.4310</a></>, pdf: 'https://arxiv.org/pdf/1811.07166', learned: 'When every advertiser paces a budget in first-price auctions, the market settles on one outcome, and it can be computed. Our toy model computes it.' },
  { short: 'Deng et al., 2013', entry: <>Deng, A., Xu, Y., Kohavi, R., &amp; Walker, T. (2013). Improving the sensitivity of online controlled experiments by utilizing pre-experiment data. In <i>Proceedings of the Sixth ACM International Conference on Web Search and Data Mining</i> (pp. 123–132). Association for Computing Machinery. <a target="_blank" rel="noreferrer" href="https://doi.org/10.1145/2433396.2433413">https://doi.org/10.1145/2433396.2433413</a></>, learned: 'Data from before a test can remove luck from its result. This is CUPED in the score table. It does not remove the error from a shared budget.' },
  { short: 'Johari et al., 2024', entry: <>Johari, R., Li, H., Murthy, A., &amp; Weintraub, G. Y. (2024). <i>When does interference matter? Decision-making in platform experiments</i> (arXiv:2410.06580). arXiv. <a target="_blank" rel="noreferrer" href="https://doi.org/10.48550/arXiv.2410.06580">https://doi.org/10.48550/arXiv.2410.06580</a></>, pdf: 'https://arxiv.org/pdf/2410.06580', learned: 'A biased test does not always lead to a bad decision, and removing bias can make a test less sensitive. So we count wrong decisions, not only bias.' },
  { short: 'Liao et al., 2025', entry: <>Liao, L., Kroer, C., Leonenkov, S., Schrijvers, O., Shi, L., Stier-Moses, N., &amp; Zhang, C. (2025). Interference among first-price pacing equilibria: A bias and variance analysis. In <i>The Thirteenth International Conference on Learning Representations</i>. <a target="_blank" rel="noreferrer" href="https://openreview.net/forum?id=6bDJ3CIm5w">https://openreview.net/forum?id=6bDJ3CIm5w</a></>, pdf: 'https://arxiv.org/pdf/2402.07322', learned: 'Budgets cut into very small pieces make a test work worse. Testing inside nearly separate submarkets helps, but any leak between them brings some bias back.' },
  { short: 'Liu et al., 2021', entry: <>Liu, M., Mao, J., &amp; Kang, K. (2021). Trustworthy and powerful online marketplace experimentation with budget-split design. In <i>Proceedings of the 27th ACM SIGKDD Conference on Knowledge Discovery &amp; Data Mining</i> (pp. 3319–3329). Association for Computing Machinery. <a target="_blank" rel="noreferrer" href="https://doi.org/10.1145/3447548.3467193">https://doi.org/10.1145/3447548.3467193</a></>, pdf: 'https://arxiv.org/pdf/2012.08724', learned: 'Splitting both the users and every budget creates two markets that share no money. In their own tests, the usual approach typically overstated the effect.' },
  { short: 'Middleton et al., 2016', entry: <>Middleton, J. A., Scott, M. A., Diakow, R., &amp; Hill, J. L. (2016). Bias amplification and bias unmasking. <i>Political Analysis</i>, <i>24</i>(3), 307–323. <a target="_blank" rel="noreferrer" href="https://doi.org/10.1093/pan/mpw015">https://doi.org/10.1093/pan/mpw015</a></>, learned: 'Removing one of two opposite errors can make the answer worse. That is why splitting only some wallets can be a trap.' },
  { short: 'Chou et al., 2025', entry: <>Chou, W., Gray, C., Kallus, N., Bibaut, A., &amp; Ejdemyr, S. (2025). Evaluating decision rules across many weak experiments. In <i>Proceedings of the 31st ACM SIGKDD Conference on Knowledge Discovery and Data Mining V.2</i> (pp. 4365-4374). <a target="_blank" rel="noreferrer" href="https://doi.org/10.1145/3711896.3737217">https://doi.org/10.1145/3711896.3737217</a></>, learned: 'Compare decision rules across experiments, not only the accuracy of individual estimates.' },
  { short: 'Sudijono et al., 2025', entry: <>Sudijono, T., Ejdemyr, S., Lal, A., &amp; Tingley, M. (2025). Optimizing returns from experimentation programs. In <i>Proceedings of the 26th ACM Conference on Economics and Computation</i> (p. 869). <a target="_blank" rel="noreferrer" href="https://doi.org/10.1145/3736252.3742638">https://doi.org/10.1145/3736252.3742638</a></>, learned: 'Judge an experimentation program by its returns, including the cost of experimentation.' },
].sort((a, b) => a.short.localeCompare(b.short)) as RefItem[];

const parts = [
  ['twice', 'The same day twice'], ['designs', 'The four designs'], ['repair', 'Half a repair'], ['findings', 'What we found next'], ['check', 'How Check works'],
  ['limits', 'What this does not show'], ['estimator', 'Test your estimator'], ['cite', 'Cite this project'], ['references', 'References'],
] as const;

// which part is being read, for the contents menu, and where a menu link lands
function useParts() {
  const { hash, key } = useLocation();
  const [current, setCurrent] = useState<string>(parts[0][0]);
  const [reading, setReading] = useState(false);
  useEffect(() => {
    const nodes = parts.map(([id]) => document.getElementById(id)!);
    const body = document.querySelector('.research-body')!;
    const update = () => {
      const area = body.getBoundingClientRect();
      setReading(area.top < innerHeight * .2 && area.bottom > innerHeight * .5);
      const at = Math.max(110, innerHeight * .32);
      const active = nodes.filter(el => el.getBoundingClientRect().top <= at).at(-1) ?? nodes[0];
      const box = active.getBoundingClientRect();
      setCurrent(active.id);
      body.parentElement!.style.setProperty('--read', Math.min(1, Math.max(0, (at - box.top) / box.height)).toFixed(3));
    };
    addEventListener('scroll', update, { passive: true }); update();
    addEventListener('resize', update);
    return () => { removeEventListener('scroll', update); removeEventListener('resize', update); };
  }, []);
  useEffect(() => {
    const target = hash && document.getElementById(hash.slice(1));
    if (!target) return;
    const frame = requestAnimationFrame(() => {
      target.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
      target.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [hash, key]);
  return { current, reading };
}

const methods = {
  naive_user: 'Naive user-level randomization. Both groups share advertiser budgets.',
  budget_split: 'Budget-Split. Randomize users and split the wallet (Liu et al., 2021).',
  switchback: 'Switchback. The whole market alternates between versions in time blocks (Bojinov et al., 2023).',
  cluster: 'Advertiser Cluster. Randomize groups of advertisers with little competition across groups. The submarket idea comes from Liao et al. (2025).',
};
const quickStart = `git clone https://github.com/aansensei/ad-auction-interference-sim
cd ad-auction-interference-sim
pip install -r requirements.txt
python -m benchmark.make_sample --seeds 10
python -m benchmark.run --estimator benchmark/example_estimator.py`;
const apa = 'Nguyen, C. T. A., & Nguyen, K. T. (2026). Same Wallet: An ad auction A/B test simulator [Computer software]. GitHub. https://github.com/aansensei/ad-auction-interference-sim';
const bibtex = `@software{nguyen2026adauction,
  author = {Nguyen, Cao Thien An and Nguyen, Khanh Toan},
  title  = {{Same Wallet}: An Ad Auction {A/B} Test Simulator},
  year   = {2026},
  url    = {https://github.com/aansensei/ad-auction-interference-sim}
}`;

export default function Research() {
  const source = useSource('benchmark');
  const results = useSource('results');
  const early = useSource('early');
  const { current, reading } = useParts();
  const [dealRef, dealt] = useSeen<HTMLDivElement>(0.3);
  return <section className={'section page research-page' + (reading ? ' reading' : '')}>
    <PageMeta {...pages['/research']} />
    <div className="inner">
      <h1 className="d1" tabIndex={-1}>Live the same <br />day twice.</h1>
      <p className="lead page-lead">A real experiment never shows the true effect. A simulated market can run twice, once with each version, so the answer is known.</p>
      <Contents sections={parts} current={current} reading={reading} />
      <div className="research-body">
        <div className="research-part" id="twice">
          <h2 className="sr-only" tabIndex={-1}>The same day twice</h2>
          {results.status === 'ready' && <Stand><TwoWorlds data={results.data} /></Stand>}
        </div>
        <div className="research-part" id="designs">
          <h2 tabIndex={-1} className="d3 research-title">The four designs</h2>
          <div ref={dealRef} className={'method-grid' + (dealt ? ' dealt' : '')}>{designs.map((d, i) => <article key={d} style={{ '--i': i } as CSSProperties}><DesignFigure design={d} /><div><h3>{designNames[d]}</h3><p>{methods[d]}</p></div></article>)}</div>
        </div>
        <div className="research-part" id="repair">
          {early.status === 'ready' ? <Stand><NearScreen placeholder="balance-space"><SplitBalance data={early.data} /></NearScreen></Stand> : early.status !== 'loading' && <p className="cap early-status" role="status">{sourceMessage(early.status)}</p>}
        </div>
        <div className="research-part" id="findings">
          <h2 tabIndex={-1} className="d2 findings-title">Testing has a price. We measured it.</h2>
          <NearScreen placeholder="findings-space"><Findings /></NearScreen>
        </div>
        <div className="research-part" id="check">
          <div className="research-row">
            <div><h2 tabIndex={-1} className="d3">How Check works</h2><p>How much of the new group's gain did the old group lose?</p></div>
            <div>
              <CheckScale />
              <p>We compare revenue during the test with the revenue expected from each group before the test, adjusted for the shared growth rate. The old group's loss as a share of the new group's gain is a warning sign, not proof.</p>
              <p>If the new version did not grow, there is no win to question. These cutoffs are rules of thumb, not statistical tests. Chance or a change in demand can look the same.</p>
            </div>
          </div>
        </div>
        <div className="research-part" id="limits">
          <div className="research-row">
            <h2 tabIndex={-1} className="d3">What this does not show</h2>
            <p>The market is synthetic. It explains how shared budgets mislead a test, not how large the error is at a real company. Advertisers do not change their budgets or bids because of the test. The main numbers use budgets equal to past spending times a level, and this choice matters: with uneven budgets, the new version earns 1.6% more on average at medium budgets, not less, and gains in 46 of 50 markets. The split wallet chart and the Plan call map come from smaller runs on one kind of market (2,000 users, 200 advertisers, 25,000 auctions a day, 50 seeds), so their sizes will not match the main numbers.</p>
          </div>
          <Stand><ReceiptDoor /></Stand>
        </div>
        <div className="research-part" id="estimator">
          <div className="research-row">
            <div><h2 tabIndex={-1} className="d3">Test your estimator</h2><p>Write one function. The benchmark returns its bias, RMSE, interval coverage and share of wrong decisions.</p></div>
            <div>
              <CopyBlock label="benchmark commands" text={quickStart} />
              <p className="cap">These commands run on small practice data. The scores below come from the full simulator.</p>
              {source.status === 'ready' ? <div className="benchmark-results">
            <h3 className="d3">Estimator results</h3>
            {source.data.rows.length ? <table><thead><tr><th>Method</th><th>Bias</th><th>RMSE</th><th>Coverage</th><th>Wrong</th></tr></thead>{groupScores(source.data.rows).map(g => <tbody key={g.design}>{g.design && <tr className="score-test"><th colSpan={5} scope="rowgroup">{g.design}</th></tr>}{g.rows.map(r => <tr key={r.name}><th scope="row">{r.name}</th><td>{percent(r.bias_pct,2)}</td><td>{r.rmse_pct.toFixed(2)}%</td><td>{(r.ci_coverage*100).toFixed(1)}%</td><td>{(r.wrong_decision_rate*100).toFixed(1)}%</td></tr>)}</tbody>)}</table> : <p>Not run yet.</p>}
            <p>Read the last two columns together. Coverage is how often the 95% range holds the true effect. Wrong is how often the launch call is wrong. A range that is too narrow says launch too easily. It can look right on these markets and fail on the next ones.</p>
            <p className="cap">{source.data.source}. {source.data.seeds} seeds.</p>
          </div> : source.status !== 'missing' && <p className="cap benchmark-status" role="status">{sourceMessage(source.status)}</p>}
            </div>
          </div>
        </div>
        <div className="research-part" id="cite">
          <div className="research-row">
            <div><h2 tabIndex={-1} className="d3">Cite this project</h2><p>If it helps your work, a citation helps ours.</p></div>
            <div className="research-cite"><CopyBlock label="APA citation" text={apa} /><CopyBlock label="BibTeX citation" text={bibtex} /></div>
          </div>
        </div>
        <div className="research-part" id="references">
          <h2 tabIndex={-1} className="d3 research-title">References</h2>
          <p>Shared budgets misleading a test is a known problem. We did not discover it. These are the papers this project learns from.</p>
          <ul className="research-refs">{references.map(r => <li key={r.short}><p className="ref-learned">{r.learned}</p><div><p>{r.entry}</p>{r.pdf && <a target="_blank" rel="noreferrer" className="cap" href={r.pdf}>Free PDF<span className="sr-only"> of {r.short}</span></a>}</div></li>)}</ul>
          <p className="research-code-link"><a target="_blank" rel="noreferrer" href="https://github.com/aansensei/ad-auction-interference-sim">Project code on GitHub</a></p>
        </div>
      </div>
    </div>
  </section>;
}
