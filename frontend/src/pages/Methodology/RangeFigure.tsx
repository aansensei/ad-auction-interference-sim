import { useEffect, useRef, useState } from 'react';
import { animate, useReducedMotion } from 'motion/react';
import { exampleRange, interval, rangeChoices, shipThreshold } from '../../lib/interval';
import { percent } from '../../lib/format';

const center = Math.log1p(.05);
const width = 880, height = 190, floor = 176;
const position = (v: number) => (v * 100 + 6) / 22;

// Student t shape around the measured lift, drawn on the lift scale
function curve(se: number, df: number) {
  const points = Array.from({ length: 111 }, (_, i) => {
    const lift = -.06 + .22 * i / 110;
    const z = (Math.log1p(lift) - center) / se;
    return (i * width / 110).toFixed(1) + ' ' + (floor - 150 * (1 + z * z / df) ** (-(df + 1) / 2)).toFixed(1);
  });
  return 'M0 ' + floor + 'L' + points.join('L') + 'L' + width + ' ' + floor + 'Z';
}

export default function RangeFigure() {
  const [choice, setChoice] = useState(0);
  const [noise, setNoise] = useState(2);
  const reduced = useReducedMotion();
  const result = exampleRange(choice, noise);
  const target = { t: rangeChoices[choice].t, df: rangeChoices[choice].df };
  const [drawn, setDrawn] = useState<{ t: number; df: number }>(target);
  const last = useRef<{ t: number; df: number }>(target);
  useEffect(() => {
    const from = last.current;
    const to = { t: rangeChoices[choice].t, df: rangeChoices[choice].df };
    const show = (p: number) => { last.current = { t: from.t + (to.t - from.t) * p, df: from.df + (to.df - from.df) * p }; setDrawn(last.current); };
    if (reduced) { show(1); return; }
    const run = animate(0, 1, { duration: .45, ease: [.22, 1, .36, 1], onUpdate: show });
    return () => run.stop();
  }, [choice, reduced]);
  const shown = interval(center, noise / 100, drawn.t);
  const shape = curve(noise / 100, drawn.df);
  const left = position(shown.low) * width, right = position(shown.high) * width;
  const label = percent(result.low * 100) + ' to ' + percent(result.high * 100);
  const call = result.launch ? 'Launch.' : 'Do not launch yet.';
  const [announcement, setAnnouncement] = useState(label + '. ' + call);
  useEffect(() => {
    const timer = window.setTimeout(() => setAnnouncement(label + '. ' + call), 220);
    return () => clearTimeout(timer);
  }, [label, call]);
  return <figure className={'range-figure' + (result.launch ? ' range-launch' : '')}>
    <figcaption><p className="cap">Made up numbers</p><h3 className="d3">Same lift. Different range.</h3><p>Measured lift: +5%. Choose how the test is grouped.</p></figcaption>
    <div className="range-options">{rangeChoices.map((item, i) => <button type="button" key={item.label} aria-pressed={choice === i} onClick={() => setChoice(i)}>{item.label}</button>)}</div>
    <div className="range-chart" aria-hidden="true">
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
        <defs>
          <linearGradient id="range-metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffb27d" /><stop offset=".45" stopColor="#f4741f" /><stop offset="1" stopColor="#c95405" /></linearGradient>
          <linearGradient id="range-silver" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f4f4f5" /><stop offset=".5" stopColor="#b4b6bb" /><stop offset="1" stopColor="#85878d" /></linearGradient>
          <clipPath id="range-inside"><rect x={left} y="0" width={right - left} height={height} /></clipPath>
        </defs>
        <path d={shape} fill="#ffffff1f" />
        <g clipPath="url(#range-inside)"><path className="range-body range-body-silver" d={shape} fill="url(#range-silver)" /><path className="range-body range-body-orange" d={shape} fill="url(#range-metal)" /></g>
        <path d={`M0 ${floor}H${width}`} stroke="#77777c" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="range-zero" style={{ left: position(shipThreshold) * 100 + '%' }}><span>Launch line</span></div>
      <div className="range-edge" style={{ left: position(shown.low) * 100 + '%' }} /><div className="range-edge" style={{ left: position(shown.high) * 100 + '%' }} />
      <div className="range-axis">{[-6, 0, 5, 10, 16].map(v => <span key={v} style={{ left: position(v / 100) * 100 + '%' }}>{percent(v, 0)}</span>)}</div>
    </div>
    <div className="range-answer"><strong>{label}</strong><span className={result.launch ? 'range-call launch' : 'range-call'}>{call}</span></div>
    <label className="range-noise">Standard error <strong>{noise.toFixed(1)}%</strong><input type="range" min=".5" max="4" step=".1" value={noise} onChange={e => setNoise(Number(e.target.value))} /></label>
    <span className="sr-only" role="status">{announcement}</span>
  </figure>;
}
