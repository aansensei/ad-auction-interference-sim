import { startTransition, useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link, useSearchParams } from 'react-router';
import { designs, type Design, type Early, type MapRatio, type WalletRule } from '../../../data/source';
import { designNames } from '../../../lib/format';
import CountUp from '../../../motion/CountUp';
import { useSeen } from '../../../motion/useSeen';
import {
  budgetLabels,
  budgetWords,
  callLabels,
  countCalls,
  findMapRow,
  mapAnswerSentence,
  mapReasonSentence,
  mapRatios,
  parseMapDesign,
  shortDesignNames,
  slotGrid,
  totalCounts,
  trayCalls,
  trayKey,
  traySummary,
  walletLabels,
  walletRules,
  waveDelayMs,
} from './callMapModel';
import TabPill from '../../../components/TabPill';
import './CallMap.css';

function useIsPhone() {
  const [phone, setPhone] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 680px)').matches,
  );
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 680px)');
    const onChange = () => setPhone(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return phone;
}

export default function CallMap({ data }: { data: Early }) {
  const [params, setParams] = useSearchParams();
  const urlDesign = parseMapDesign(params.get('map'));
  const [design, setDesign] = useState<Design>(urlDesign);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [showTable, setShowTable] = useState(false);
  const [originIndex, setOriginIndex] = useState(() => designs.indexOf(urlDesign));
  const [figureRef, seen] = useSeen<HTMLElement>(0.15);
  const phone = useIsPhone();
  const trayRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    setDesign(urlDesign);
  }, [urlDesign]);

  const totals = totalCounts(data, design);
  const answer = mapAnswerSentence(data, design);
  const reason = mapReasonSentence(data, design);
  const [announcement, setAnnouncement] = useState(answer);
  useEffect(() => {
    const timer = window.setTimeout(() => setAnnouncement(answer), 220);
    return () => window.clearTimeout(timer);
  }, [answer]);

  const activeIndex = designs.indexOf(design);
  const openTray = openKey
    ? data.decision_map.find(row => trayKey(row.wallets, row.budget_ratio) === openKey) ?? null
    : null;
  const openDetail = openTray ? traySummary(openTray, design) : null;

  function chooseDesign(next: Design) {
    setOriginIndex(designs.indexOf(next));
    setDesign(next);
    startTransition(() => {
      const copy = new URLSearchParams(params);
      copy.set('map', next);
      setParams(copy, { replace: true, preventScrollReset: true });
    });
  }

  function closeTray() {
    const last = openKey;
    setOpenKey(null);
    if (last) trayRefs.current[last]?.focus();
  }

  useEffect(() => {
    if (!openKey) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeTray();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });


  function renderTray(wallets: WalletRule, ratio: MapRatio, rowIdx: number, colIdx: number) {
    const row = findMapRow(data.decision_map, wallets, ratio);
    const key = trayKey(wallets, ratio);
    const entry = row.designs[design];
    const counts = countCalls(entry.calls);
    const expanded = openKey === key;
    const { card, lift, height, place } = slotGrid(entry.calls.length);
    const wave = Math.round(waveDelayMs(rowIdx, colIdx, originIndex) * 0.65);
    return (
      <button
        key={key}
        ref={el => { trayRefs.current[key] = el; }}
        type="button"
        className="cm-tray"
        aria-expanded={expanded}
        onClick={() => setOpenKey(expanded ? null : key)}
      >
        <span className="sr-only">{walletLabels[wallets]}, {budgetLabels[ratio]}: </span>
        <svg className={lift ? 'cm-slots' : 'cm-slots is-block'} viewBox={`0 0 130 ${height}`} style={{ '--lift': `${lift}px` } as CSSProperties} aria-hidden="true">
          {trayCalls(entry.calls).map((call, slot) => {
            const cls = call === 'shipped_bad' ? 'is-bad' : call === 'missed_good' ? 'is-missed' : 'is-right';
            const box = { ...place(slot), width: card.width, height: card.height, rx: card.round };
            const delay = wave + (slot % 10) * 8;
            return (
              <g
                key={slot}
                className={`cm-slot ${seen ? cls : 'is-right'}`}
                style={{ '--d': `${delay}ms` } as CSSProperties}
              >
                <rect className="cm-hole" {...box} />
                <rect className="cm-card cm-old" {...box} fill="url(#cm-grad-silver)" />
                <rect className="cm-card cm-new" {...box} fill="url(#cm-grad-orange)" />
              </g>
            );
          })}
        </svg>
        <span className="cm-tray-meta">
          {counts.shippedBad === 0 && counts.missedGood === 0 ? (
            <span className="cm-ok-text">{counts.right} right</span>
          ) : (
            <>
              {counts.shippedBad > 0 && <span className="cm-bad-text">{counts.shippedBad} bad<i> {counts.shippedBad === 1 ? 'launch' : 'launches'}</i></span>}
              {counts.missedGood > 0 && <span className="cm-miss-text">{counts.missedGood} missed</span>}
            </>
          )}
        </span>
      </button>
    );
  }

  return (
    <figure ref={figureRef} className="call-map" aria-labelledby="call-map-title">
      <div className="call-map-head">
        <div>
          <h2 id="call-map-title" className="d3">How often each test fools you.</h2>
          <p className="call-map-answer">{answer}</p>
          <p className="call-map-reason">{reason}</p>
        </div>
        <div className="call-map-totals" aria-hidden="true">
          <div className="call-map-stat">
            <span className="number orange-text"><CountUp value={totals.shippedBad} run={seen} format={value => value.toFixed(0)} /></span>
            <span className="call-map-stat-label">bad launches</span>
          </div>
          <div className="call-map-stat">
            <span className="number"><CountUp value={totals.missedGood} run={seen} format={value => value.toFixed(0)} /></span>
            <span className="call-map-stat-label">good ones missed</span>
          </div>
        </div>
      </div>

      <div className="call-map-legend" aria-hidden="true">
        <span><i className="cm-sample cm-sample-right" />Right call</span>
        <span><i className="cm-sample cm-sample-bad" />Bad launch</span>
        <span><i className="cm-sample cm-sample-missed" />Good one missed</span>
        <span>One card is one market</span>
      </div>

      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
        <defs>
          <linearGradient id="cm-grad-silver" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f4f4f5" />
            <stop offset="1" stopColor="#c2c4c8" />
          </linearGradient>
          <linearGradient id="cm-grad-orange" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ff9a55" />
            <stop offset="1" stopColor="#f26a1b" />
          </linearGradient>
        </defs>
      </svg>

      <div className="cm-rack" role="group" aria-label="Wrong calls by wallet rule and budget">
        <span className="cm-corner">{phone ? 'Budgets' : 'Wallets set by'}</span>
        <span className="cm-axis">{phone ? 'Wallets set by' : 'How much money advertisers have'}</span>
        <span className="cm-corner-gap" />
        {phone
          ? walletRules.map(w => <span key={w} className="cm-col-head">{walletLabels[w]}</span>)
          : mapRatios.map(r => <span key={r} className="cm-col-head">{budgetWords[r]}</span>)}
        {phone
          ? mapRatios.flatMap((ratio, rowIdx) => [
              <span key={`r-${ratio}`} className="cm-row-head">{budgetWords[ratio]}</span>,
              ...walletRules.map((wallets, colIdx) => renderTray(wallets, ratio, rowIdx, colIdx)),
            ])
          : walletRules.flatMap((wallets, rowIdx) => [
              <span key={`w-${wallets}`} className="cm-row-head">{walletLabels[wallets]}</span>,
              ...mapRatios.map((ratio, colIdx) => renderTray(wallets, ratio, rowIdx, colIdx)),
            ])}
      </div>

      {openDetail && (
        <div className="cm-detail" role="region" aria-label="Selected market tray">
          <div className="cm-detail-head">
            <div>
              <h3>{openDetail.walletsLabel}, {openDetail.budgetLabel.toLowerCase()}</h3>
              <p className="cap">{designNames[design]} calls out of {openDetail.calls.length}: {openDetail.counts.shippedBad} bad launches, {openDetail.counts.missedGood} good ones missed, {openDetail.counts.right} right.</p>
            </div>
            <button type="button" className="button dark" onClick={closeTray}>Close</button>
          </div>
          <dl className="cm-detail-stats">
            <div>
              <dt>True lift (lowest to highest)</dt>
              <dd>{openDetail.truth} ({openDetail.range})</dd>
            </div>
            <div>
              <dt>What {designNames[design]} says, on average</dt>
              <dd>{openDetail.measured}</dd>
            </div>
          </dl>
          <ol className={openDetail.calls.length > 10 ? 'cm-detail-cards is-many' : 'cm-detail-cards'}>
            {openDetail.calls.map((call, seed) => {
              const cls = call === 'shipped_bad' ? 'is-bad' : call === 'missed_good' ? 'is-missed' : 'is-right';
              return (
                <li key={seed} className="cm-detail-card">
                  <span className={`cm-detail-chip ${cls}`} aria-hidden="true" />
                  <span>{seed + 1}</span>
                  <span className="sr-only"> {callLabels[call]}</span>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      <div className="cm-controls">
        <div className="cm-tabs" role="group" aria-label="Test design">
          <TabPill at={activeIndex} columns={phone ? 2 : 4} rows={phone ? 2 : 1} />
          {designs.map(item => (
            <button
              key={item}
              type="button"
              aria-pressed={item === design}
              onClick={() => chooseDesign(item)}
            >
              {shortDesignNames[item]}
            </button>
          ))}
        </div>
      </div>

      <div className="cm-foot">
        <figcaption className="cap">
          {data.source}. Tap a tray to see its {data.seeds} markets. <Link to="/methodology#early">How these runs work</Link>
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
        <div className="cm-table-wrap">
          <table className="cm-table">
            <thead>
              <tr>
                <th>Wallets</th>
                <th>Budgets</th>
                <th>True lift (range)</th>
                <th>{designNames[design]}</th>
                <th>Right</th>
                <th>Bad launches</th>
                <th>Good ones missed</th>
              </tr>
            </thead>
            <tbody>
              {data.decision_map.map(row => {
                const info = traySummary(row, design);
                return (
                  <tr key={trayKey(row.wallets, row.budget_ratio)}>
                    <td>{info.walletsLabel}</td>
                    <td>{info.budgetLabel}</td>
                    <td>{info.truth} ({info.range})</td>
                    <td>{info.measured}</td>
                    <td>{info.counts.right}</td>
                    <td>{info.counts.shippedBad}</td>
                    <td>{info.counts.missedGood}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <span className="sr-only" role="status" aria-live="polite">{announcement}</span>
    </figure>
  );
}
