import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type Ref, type RefObject } from 'react';
import { Link } from 'react-router';
import { animate, useReducedMotion } from 'motion/react';
import type { Early, PartialRatio, PartialStop } from '../../../data/source';
import { percent } from '../../../lib/format';
import { flip } from '../../../motion/springs';
import CountUp from '../../../motion/CountUp';
import { useSeen } from '../../../motion/useSeen';
import {
  beamAngleDeg,
  budgetSummarySentence,
  findPartialPart,
  findPartialPoint,
  formatPoints,
  MAX_RAIL_ERROR,
  panLoads,
  partialStops,
  ratioOrder,
  ratioToName,
  round1,
  signedBias,
  splitSentence,
  togetherSentence,
  type PanLoad,
} from './splitBalanceModel';
import TabPill from '../../../components/TabPill';
import './SplitBalance.css';

const slabSlots = Array.from({ length: 22 }, (_, index) => index);
const groupNames = { big: 'The 25 biggest', rest: 'The other 175', total: 'The total, parts not measured' } as const;

function useHalfSpan(stageRef: RefObject<HTMLDivElement | null>) {
  const [halfSpan, setHalfSpan] = useState(220);
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => {
      const width = stage.clientWidth;
      setHalfSpan(width <= 520 ? Math.max(66, (width - 146) / 2) : Math.min(250, (width - 216) / 2));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [stageRef]);
  return halfSpan;
}

function Pan({ load, side, shown, panRef }: { load: PanLoad; side: 'low' | 'high'; shown: boolean; panRef: Ref<HTMLDivElement> }) {
  return (
    <div ref={panRef} className="balance-pan" aria-hidden="true">
      <div className="balance-hang">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M50 0 4 100M50 0l46 100" /></svg>
        <div className="balance-stack">
          {slabSlots.map(index => (
            <i
              key={index}
              className={shown && load.slabs[index] ? `slab slab-${load.slabs[index]}` : 'slab slab-off'}
              style={{ '--i': index } as CSSProperties}
            />
          ))}
        </div>
      </div>
      <span className="balance-tray" />
      {load.points !== 0 && <>
        <strong>{formatPoints(load.points, true)}</strong>
        <span className="balance-side">{side === 'low' ? 'pulls it down' : 'pushes it up'}</span>
      </>}
    </div>
  );
}

export default function SplitBalance({ data }: { data: Early }) {
  const [ratio, setRatio] = useState<PartialRatio>(1.0);
  const [stop, setStop] = useState<PartialStop>(0);
  const [showTable, setShowTable] = useState(false);
  const reduced = useReducedMotion();

  const [stageRef, seen] = useSeen<HTMLDivElement>(0.45);
  const beamRef = useRef<HTMLDivElement | null>(null);
  const leftPanRef = useRef<HTMLDivElement | null>(null);
  const rightPanRef = useRef<HTMLDivElement | null>(null);
  const stopRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const halfSpan = useHalfSpan(stageRef);

  const point = findPartialPoint(data, ratio, stop);
  const nonePoint = findPartialPoint(data, ratio, 0);
  const part = findPartialPart(data, ratio, stop);
  const bias = signedBias(point);
  const loads = panLoads(part, bias);
  const together = togetherSentence(bias, !!part);
  const targetAngle = seen ? beamAngleDeg(bias) : 0;
  const angleRef = useRef(0);

  const answer = splitSentence(point, nonePoint);
  const regime = budgetSummarySentence(data, ratio);
  const [announcement, setAnnouncement] = useState(`${answer} ${regime}`);
  useEffect(() => {
    const timer = window.setTimeout(() => setAnnouncement(`${answer} ${regime}`), 220);
    return () => window.clearTimeout(timer);
  }, [answer, regime]);

  useEffect(() => {
    const apply = (deg: number) => {
      angleRef.current = deg;
      const rad = (deg * Math.PI) / 180;
      const dx = Math.cos(rad) * halfSpan;
      const dy = Math.sin(rad) * halfSpan;
      if (beamRef.current) {
        beamRef.current.style.width = `${(halfSpan * 2 + 12).toFixed(1)}px`;
        beamRef.current.style.marginLeft = `${(-(halfSpan + 6)).toFixed(1)}px`;
        beamRef.current.style.transform = `rotate(${deg.toFixed(3)}deg)`;
      }
      if (leftPanRef.current) leftPanRef.current.style.transform = `translate(${(-dx).toFixed(2)}px, ${(-dy).toFixed(2)}px)`;
      if (rightPanRef.current) rightPanRef.current.style.transform = `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px)`;
    };
    if (reduced) {
      apply(targetAngle);
      return;
    }
    apply(angleRef.current);
    const run = animate(angleRef.current, targetAngle, { ...flip, delay: 0.12, onUpdate: apply });
    return () => run.stop();
  }, [targetAngle, halfSpan, reduced]);

  function onStopKey(event: KeyboardEvent, index: number) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const delta = event.key === 'ArrowRight' ? 1 : -1;
    const nextIndex = Math.max(0, Math.min(partialStops.length - 1, index + delta));
    setStop(partialStops[nextIndex]);
    stopRefs.current[nextIndex]?.focus();
  }

  return (
    <figure className="balance-chart" aria-labelledby="balance-title">
      <div className="balance-head">
        <div>
          <h2 id="balance-title" className="d3">Half a repair can hurt.</h2>
          <p className="balance-answer">{answer}</p>
          <p className="balance-regime">{regime}</p>
        </div>
        <div className="balance-readout" aria-hidden="true">
          <div>
            <span className="number orange-text"><CountUp value={point.lift_pct} run={seen} format={percent} /></span>
            <span className="cap">Test says</span>
          </div>
          <div>
            <span className="number"><CountUp value={point.truth_pct} run={seen} format={percent} /></span>
            <span className="cap">Truth</span>
          </div>
        </div>
      </div>

      <div className="balance-key" aria-hidden="true">
        {(part ? ['big', 'rest'] as const : ['total'] as const).map(kind => (
          <span key={kind}><i className={`slab slab-${kind}`} />{groupNames[kind]}</span>
        ))}
      </div>
      <div
        ref={stageRef}
        className="balance-stage"
        role="img"
        aria-label={`A balance. ${formatPoints(loads.low.points, true)} pulls the answer down. ${formatPoints(loads.high.points, true)} pushes it up. ${together}`}
      >
        <span className="balance-scale" aria-hidden="true">1 bar = 1 point</span>
        <span className="balance-truth-bar" aria-hidden="true" />
        <span className="balance-truth-label" aria-hidden="true">Truth</span>
        <div ref={beamRef} className="balance-beam" aria-hidden="true"><i /></div>
        <span className="balance-pivot" aria-hidden="true" />
        <Pan load={loads.low} side="low" shown={seen} panRef={leftPanRef} />
        <Pan load={loads.high} side="high" shown={seen} panRef={rightPanRef} />
        <p className="balance-together" aria-hidden="true">{together}</p>
      </div>

      <div className="balance-rail">
        <p className="cap">Average distance from the truth, in points</p>
        <div className="balance-stops" role="group" aria-label="Number of split wallets">
          {partialStops.map((wallets, idx) => {
            const p = findPartialPoint(data, ratio, wallets);
            const scale = Math.max(0.06, Math.min(1, p.error_points / MAX_RAIL_ERROR));
            const lowErr = p.error_points < 1.0;
            return (
              <button
                key={wallets}
                ref={el => { stopRefs.current[idx] = el; }}
                type="button"
                className={`balance-stop${lowErr ? ' is-zero-err' : ''}`}
                aria-pressed={stop === wallets}
                onClick={() => setStop(wallets)}
                onKeyDown={event => onStopKey(event, idx)}
              >
                <span className="balance-stop-val">{round1(p.error_points)}</span>
                <span className="sr-only"> points off truth, </span>
                <span className="balance-stem-wrap" aria-hidden="true">
                  <span className="balance-stem" style={{ transform: `scaleY(${scale.toFixed(3)})` }} />
                </span>
                <span className="balance-stop-lbl">{wallets}</span>
                <span className="sr-only"> wallets split</span>
              </button>
            );
          })}
        </div>
        <p className="cap">Biggest wallets split, out of {data.partial_split.total_wallets}</p>
      </div>

      <div className="balance-budget-tabs" role="group" aria-label="Budget level">
        <TabPill at={ratioOrder.indexOf(ratio)} columns={ratioOrder.length} />
        {ratioOrder.map(item => (
          <button
            key={item}
            type="button"
            aria-pressed={ratio === item}
            onClick={() => setRatio(item)}
          >
            {ratioToName[item]}
          </button>
        ))}
      </div>

      <div className="balance-foot">
        <figcaption className="cap">
          {data.source}. <Link to="/methodology#early">How these runs work</Link>
        </figcaption>
        <button
          type="button"
          className="button dark"
          aria-expanded={showTable}
          onClick={() => setShowTable(open => !open)}
        >
          {showTable ? 'Hide the numbers' : 'Show the numbers'}
        </button>
      </div>

      {showTable && (
        <div className="balance-table-wrap">
          <table className="balance-table">
            <thead>
              <tr>
                <th>Budgets</th>
                <th>Wallets split</th>
                <th>Money share</th>
                <th>Truth</th>
                <th>Test says</th>
                <th>Distance</th>
                <th>Worse than 0</th>
                <th>Big 25 (meas / true)</th>
                <th>Other 175 (meas / true)</th>
              </tr>
            </thead>
            <tbody>
              {data.partial_split.points.map(pt => {
                const pr = findPartialPart(data, pt.budget_ratio, pt.split_wallets);
                return (
                  <tr key={`${pt.budget_ratio}-${pt.split_wallets}`}>
                    <td>{ratioToName[pt.budget_ratio]}</td>
                    <td>{pt.split_wallets}</td>
                    <td>{pt.money_pct.toFixed(1)}%</td>
                    <td>{percent(pt.truth_pct, 2)}</td>
                    <td>{percent(pt.lift_pct, 2)}</td>
                    <td>{pt.error_points.toFixed(2)} pts</td>
                    <td>{pt.worse_than_none} of {data.seeds}</td>
                    <td>{pr ? `${percent(pr.measured_big_25, 2)} / ${percent(pr.true_big_25, 2)}` : 'Not measured'}</td>
                    <td>{pr ? `${percent(pr.measured_rest, 2)} / ${percent(pr.true_rest, 2)}` : 'Not measured'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="balance-notes">
        <p>The distance is measured in each market first, then averaged. So it can be larger than the gap between the two averages above.</p>
        <p>The size is wrong here, not the decision. The new version really was better in all {data.seeds * ratioOrder.length} runs, so every test that shipped it was right to.</p>
        <p>Two errors that hide each other are a known problem in statistics, called bias unmasking (<a target="_blank" rel="noreferrer" href="https://doi.org/10.1093/pan/mpw015">Middleton et al., 2016</a>). This is what it looks like when only some ad budgets are split.</p>
      </div>
      <span className="sr-only" role="status" aria-live="polite">{announcement}</span>
    </figure>
  );
}
