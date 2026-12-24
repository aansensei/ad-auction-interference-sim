import { useState, type CSSProperties } from 'react';
import WalletCard from '../../components/WalletCard/WalletCard';
import { useSeen } from '../../motion/useSeen';
import { markup } from './Equation';

const advertiser = [.8, -.3, .6, .7, .1, -.4, -.5, .9, .4, -.6, -.2, .5, -.4, .1, .7, -.4];
const visitors = [
  [1, -.6, .4, .8, -.3, .2, -.9, 1.1, .6, -.4, .1, .7, -.5, .3, 1, -.8],
  [-.7, .5, -.9, .3, .6, .8, .4, -1, .2, .9, -.6, -.8, .7, -.4, -.5, .1],
  [.9, .7, -.5, 1, .4, -.8, .6, .5, -.9, -.7, .8, .3, .5, -1, .6, .9],
];
const chance = (visitor: number[]) => {
  const match = visitor.reduce((sum, v, i) => sum + v * advertiser[i], 0) / 4;
  return 1 / (1 + Math.exp(-(Math.log(.05 / .95) + .5 * match)));
};

export function TasteFigure() {
  const [ref, seen] = useSeen<HTMLDivElement>();
  const [who, setWho] = useState(0);
  const visitor = visitors[who];
  const row = (values: number[], label: string, metal: string) => <div className="taste-row"><strong>{label}</strong>
    <div className="taste-bars" aria-hidden="true">{values.map((v, i) => <span key={i} className={metal + (v < 0 ? ' negative' : '') + (visitor[i] * advertiser[i] < 0 ? ' disagree' : '')} style={{ '--h': seen ? Math.abs(v) : .05, transitionDelay: i * 14 + 'ms' } as CSSProperties} />)}</div></div>;
  return <div ref={ref} className="taste-figure">
    <div className="taste-top"><p className="cap">Made up numbers. Bright pairs agree, faded pairs do not.</p><button type="button" onClick={() => setWho(n => (n + 1) % visitors.length)}>Next visitor</button></div>
    {row(visitor, 'Visitor taste', 'metal-silver')}
    {row(advertiser, 'Advertiser taste', 'metal-orange')}
    <p className="taste-result"><span>Chance of a click</span><strong role="status">{(chance(visitor) * 100).toFixed(1)}%</strong></p>
  </div>;
}

export function WorldsFigure() {
  const [ref, seen] = useSeen<HTMLDivElement>(.5);
  return <figure ref={ref} className={'worlds-figure' + (seen ? ' worlds-apart' : '')}>
    <span className="worlds-side">Real lift =</span>
    <div className="worlds-fraction">
      <WalletCard seam={0} line={false} className="world world-new"><span className="world-name">Everyone new</span></WalletCard>
      <span className="worlds-bar" />
      <WalletCard seam={100} line={false} className="world world-old"><span className="world-name">Everyone old</span></WalletCard>
    </div>
    <span className="worlds-side">− 1</span>
    <figcaption className="cap">One market, run twice. Revenue on top divided by revenue below.</figcaption>
  </figure>;
}

export function CoverageFigure() {
  const [ref, seen] = useSeen<HTMLDivElement>();
  return <figure ref={ref} className={'coverage-figure' + (seen ? ' figure-seen' : '')}>
    <figcaption><h3 className="d3">20 tests. 19 catch the real effect.</h3><p>One misses. That is what 95% means.</p></figcaption>
    <div className="coverage-chart" aria-hidden="true"><span className="coverage-truth" />{Array.from({ length: 20 }, (_, i) => {
      const miss = i === 13;
      const top = miss ? 66 : 12 + (i * 7 % 29);
      const bottom = miss ? 4 : 10 + (i * 11 % 33);
      return <span key={i} className={miss ? 'miss' : ''} style={{ marginTop: top * 2 + 'px', marginBottom: bottom * 2 + 'px', animationDelay: i * 32 + 'ms' }} />;
    })}</div>
    <p className="cap">Made up numbers. An illustration, not our results. The line is the real effect.</p>
  </figure>;
}

const budgets = [['Loose', 2], ['Medium', 1], ['Tight', .4]] as const;
export function BudgetFigure() {
  const [ref, seen] = useSeen<HTMLDivElement>();
  return <figure ref={ref} className={'budget-figure' + (seen ? ' figure-seen' : '')}>
    <div className="budget-bars">{budgets.map(([name, size], i) => <div key={name}><strong>{name}</strong><div><span className="metal-orange" style={{ width: size * 50 + '%', animationDelay: i * 90 + 'ms' }} /></div><span>{size.toFixed(1)}×</span></div>)}</div>
    <figcaption className="cap">1.0× is what the advertiser would spend with no limit.</figcaption>
  </figure>;
}

const notation = [['\\hat{\\tau}', 'Estimated from a test'], ['\\mathbf{u}', 'A list of numbers'], ['i', 'Auction'], ['a', 'Advertiser'], ['z', '1 new, 0 old'], ['g', 'Group'], ['m', 'Market']];
export function Notation() {
  return <dl className="method-notation">{notation.map(([tex, text]) => <div key={tex}><dt dangerouslySetInnerHTML={{ __html: markup(tex) }} /><dd>{text}</dd></div>)}</dl>;
}
