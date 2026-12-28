import { useEffect, useRef, useState } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import TabPill from '../../components/TabPill';
import { useSeen } from '../../motion/useSeen';
import { equations, type EquationKey } from './equations';
import { plain } from './plain';

const numbers: Partial<Record<EquationKey, string>> = {
  rate: String.raw`\hat{r}_1 = \frac{47}{430} = 0.109, \qquad \hat{r}_0 = \frac{42}{420} = 0.100`,
  lift: String.raw`0.0889 = \ln \frac{47 / 430}{42 / 420}, \qquad 9.3\% = e^{0.0889} - 1`,
  se: String.raw`0.0123 = \sqrt{ \frac{4}{3} \times 0.000114 }`,
  interval: String.raw`[\,5.1\%,\ 13.7\%\,] = \exp( 0.0889 \pm 3.182 \times 0.0123 ) - 1`,
  decision: String.raw`5.1\% > 0.5\% \ \Rightarrow\ \delta = 1`,
};

type SymbolInfo = [latex: string, label: string, tokens: string[]];
type Lab = { file: string; code: string; key: SymbolInfo[] };
const labs: Partial<Record<EquationKey, Lab>> = {
  click: { file: 'algorithms/market.py', code: 'u, v = market.U[user_ids], market.V[adv_ids]\nmatch = (u * v).sum(axis=-1) / np.sqrt(u.shape[-1])\nbase_logit = np.log(BASE_CTR / (1 - BASE_CTR))\nctr = 1 / (1 + np.exp(-(base_logit + 0.5 * match)))', key: [
    ['p_{ia}', 'Chance of a click', ['ctr']], ['\\sigma', 'Sigmoid', ['1 / (1 + np.exp']], ['0.05', 'Baseline chance', ['BASE_CTR']], ['\\mathbf{u}_i', 'Visitor taste', ['u']], ['\\mathbf{v}_a', 'Advertiser taste', ['v']], ['k', 'Taste dimensions', ['u.shape[-1]']],
  ] },
  estimand: { file: 'analytics/ground_truth.py', code: 'n_t = int(nt[1].sum())\nn_c = int(nc[0].sum())\ny_t = float(yt[1].sum())\ny_c = float(yc[0].sum())\nreturn (y_t / n_t) / (y_c / n_c) - 1.0', key: [
    ['\\tau', 'Real lift', ['return']], ['R_i', 'Auction revenue', ['y_t', 'y_c']], ['\\mathbf{1}', 'Everyone new', ['yt[1]', 'nt[1]']], ['\\mathbf{0}', 'Everyone old', ['yc[0]', 'nc[0]']], ['N', 'Auctions', ['n_t', 'n_c']],
  ] },
  lift: { file: 'analytics/estimators.py', code: 'y_sum = y.sum(axis=1)\nn_sum = n.sum(axis=1)\nr = y_sum / n_sum\nlog_lift = float(np.log(r[1] / r[0]))\nreturn float(np.exp(self.log_lift) - 1.0)', key: [
    ['\\hat{\\theta}', 'Log lift', ['log_lift']], ['\\hat{\\tau}', 'Measured lift', ['np.exp', '- 1.0']], ['Y_1', 'New revenue', ['y_sum']], ['N_1', 'New auctions', ['n_sum']], ['Y_0', 'Old revenue', ['y_sum']], ['N_0', 'Old auctions', ['n_sum']],
  ] },
  se: { file: 'analytics/estimators.py', code: 'g = y.shape[1]\nlog_lift = float(np.log(r[1] / r[0]))\nz = (y - r[:, None] * n) / y_sum[:, None]\nd = z[1] - z[0]\nse = float(np.sqrt(g / (g - 1) * np.sum(d**2)))', key: [
    ['\\widehat{\\mathrm{SE}}', 'Standard error', ['se']], ['\\hat{\\theta}', 'Log lift', ['log_lift']], ['G', 'Number of groups', ['g']], ['d_g', 'Group influence', ['d']],
  ] },
  interval: { file: 'analytics/inference.py', code: 'q = float(stats.t.ppf(0.5 + level / 2.0, est.df))\nlow = float(np.exp(est.log_lift - q * est.se) - 1.0)\nhigh = float(np.exp(est.log_lift + q * est.se) - 1.0)', key: [
    ['L', 'Low end', ['low']], ['U', 'High end', ['high']], ['\\hat{\\theta}', 'Log lift', ['est.log_lift']], ['t_{0.975,\\,\\nu}', 't critical value', ['q']], ['\\widehat{\\mathrm{SE}}', 'Standard error', ['est.se']],
  ] },
};

const escape = (s: string) => s.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&');
const render = (s: string) => katex.renderToString(s, { displayMode: true, output: 'htmlAndMathml', throwOnError: true, strict: code => code === 'htmlExtension' ? 'ignore' : 'error', trust: context => context.command === '\\htmlClass' });
const cache = new Map<string, string>();
export function markup(s: string) {
  if (!cache.has(s)) cache.set(s, render(s));
  return cache.get(s)!;
}
function decorate(s: string, lab: Lab) {
  const tokens = lab.key.map(([token]) => token);
  return s.replace(new RegExp(tokens.map(escape).join('|'), 'g'), token => '\\htmlClass{sym-' + tokens.indexOf(token) + '}{' + token + '}');
}
function Code({ lab, active }: { lab: Lab; active: number | null }) {
  const tokens = lab.key.flatMap(([, , values], i) => values.map(value => ({ value, i }))).sort((a, b) => b.value.length - a.value.length);
  const regex = new RegExp(tokens.map(({ value }) => ( /^\w/.test(value) ? '\\b' : '') + escape(value) + (/\w$/.test(value) ? '\\b' : '')).join('|'), 'g');
  const parts = [];
  let start = 0;
  for (const m of lab.code.matchAll(regex)) {
    const index = m.index!;
    parts.push(lab.code.slice(start, index));
    const symbols = tokens.filter(t => t.value === m[0]).map(t => t.i);
    parts.push(<span key={index} className={symbols.map(i => 'sym-' + i).join(' ') + (active !== null && symbols.includes(active) ? ' symbol-lit' : '')}>{m[0]}</span>);
    start = index + m[0].length;
  }
  parts.push(lab.code.slice(start));
  return <pre tabIndex={0} aria-label="Matching Python code"><code>{parts}</code></pre>;
}

export default function Equation({ name, note }: { name: EquationKey; note?: string }) {
  const index = equations.findIndex(row => row[1] === name);
  const raw = equations[index][2];
  const lab = labs[name];
  const [numeric, setNumeric] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const [pinned, setPinned] = useState<number | null>(null);
  const [copied, setCopied] = useState('');
  const timer = useRef(0);
  const math = useRef<HTMLDivElement>(null);
  const [ref, seen] = useSeen<HTMLDivElement>(.12);
  const active = hover ?? pinned;
  const latex = numeric ? numbers[name]! : raw;
  const display = lab && !numeric ? decorate(latex, lab) : latex;
  const parts = display.split(/\\qquad\s*/);
  useEffect(() => {
    const elements = math.current?.querySelectorAll('[class*="sym-"]');
    elements?.forEach(el => el.classList.toggle('symbol-lit', active !== null && el.classList.contains('sym-' + active)));
  }, [active, numeric]);
  useEffect(() => () => clearTimeout(timer.current), []);
  async function copy() {
    try { await navigator.clipboard.writeText(latex); setCopied('Copied'); }
    catch { setCopied('Select it'); }
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(''), 2000);
  }
  const sym = (target: EventTarget | null) => {
    const found = target instanceof Element ? target.closest('[class*="sym-"]') : null;
    const match = found?.className.toString().match(/\bsym-(\d+)/);
    return match ? Number(match[1]) : null;
  };
  function toggle(i: number) { setPinned(p => p === i ? null : i); }
  return <div ref={ref} className={'method-equation' + (lab || numbers[name] ? ' equation-lab' : '') + (seen ? ' equation-seen' : '')} data-equation={name}>
    <div className="equation-top"><span className="cap">({index + 1})</span>
      {numbers[name] && <div className="equation-switch" role="group" aria-label="Equation display"><TabPill at={numeric ? 1 : 0} columns={2} /><button type="button" aria-pressed={!numeric} onClick={() => { setNumeric(false); setPinned(null); }}>Letters</button><button type="button" aria-pressed={numeric} onClick={() => { setNumeric(true); setPinned(null); }}>Numbers</button></div>}
      <button type="button" className="equation-copy" onClick={copy} aria-label={'Copy LaTeX, equation ' + (index + 1)}>{copied || 'Copy LaTeX'}</button>
    </div>
    {numeric && <p className="cap equation-example">Made up numbers</p>}
    <div ref={math} tabIndex={0} role="group" aria-label={'Equation ' + (index + 1)} aria-describedby={'plain-' + name} className="equation-box" onPointerMove={e => { if (e.pointerType === 'mouse') setHover(sym(e.target)); }} onPointerLeave={() => setHover(null)} onClick={e => { const i = sym(e.target); if (i !== null) toggle(i); }}>
      <div className="equation-parts" key={latex}>{parts.map((part, i) => <div className="equation-part" key={i} dangerouslySetInnerHTML={{ __html: markup(part) }} />)}</div>
    </div>
    <p className="equation-plain" id={'plain-' + name}>{plain[name]}</p>
    {lab && !numeric && <div className="lab-bottom">
      <div className="lab-key"><p className="cap">Symbol key</p>{lab.key.map(([token, label], i) => <button type="button" key={token} className={active === i ? 'symbol-lit' : ''} aria-pressed={active === i} onPointerEnter={e => { if (e.pointerType === 'mouse') setHover(i); }} onPointerLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} onClick={() => toggle(i)}><span className={'sym-' + i} dangerouslySetInnerHTML={{ __html: markup(token) }} /><span>{label}</span></button>)}</div>
      <div className="lab-code" onPointerMove={e => { if (e.pointerType === 'mouse') setHover(sym(e.target)); }} onPointerLeave={() => setHover(null)} onClick={e => { const i = sym(e.target); if (i !== null) toggle(i); }}><Code lab={lab} active={active} /><a href={'https://github.com/aansensei/ad-auction-interference-sim/blob/main/' + lab.file} target="_blank" rel="noreferrer">{lab.file}</a></div>
    </div>}
    {note && <p className="equation-note cap">{note}</p>}<span className="sr-only" role="status">{copied === 'Copied' ? 'Copied' : ''}</span>
  </div>;
}

