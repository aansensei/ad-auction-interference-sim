import { Link } from 'react-router';
import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent, type CSSProperties } from 'react';
import { PageMeta } from '../../components/PageMeta';
import { pages } from '../../data/pages';
import { check, fieldNote } from '../../lib/check';
import { dollars, percent } from '../../lib/format';
import CheckReceipt from './CheckReceipt';
import CountUp from '../../motion/CountUp';
import { useSeen } from '../../motion/useSeen';
import FillCard, { oldShare } from './FillCard';
import './Check.css';

const example = ['50,000', '50,000', '46,000', '55,000', '0'];
const blank = ['', '', '', '', ''];

function formatRevenue(value: string, caret: number) {
  const raw = value.replace(/,/g, '');
  if (!/^\$?[+-]?\d*(?:\.\d*)?$/.test(raw)) return { text: value, caret };
  const [integer, fraction] = raw.split('.');
  const text = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (fraction === undefined ? '' : '.' + fraction);
  const logical = value.slice(0, caret).replace(/,/g, '').length;
  let next = 0, count = 0;
  while (next < text.length && count < logical) { if (text[next] !== ',') count++; next++; }
  return { text, caret: next };
}

// the style sheet shrinks a long value until it fits its box
const fit = (text: string) => ({ '--chars': text.length }) as CSSProperties;

export default function Check() {
  const [values, setValues] = useState(example);
  const [isExample, setIsExample] = useState(true);
  // a note waits until the reader leaves the field, unless the text can never become a number
  const [left, setLeft] = useState<number[]>([]);
  const [cleared, setCleared] = useState<{ values: string[]; isExample: boolean } | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [active, setActive] = useState<number | null>(null);
  // the cards fill first, then the money moves
  const [cards, shown] = useSeen<HTMLDivElement>(0.4);
  const [moved, setMoved] = useState(false);
  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => setMoved(true), 1000);
    return () => clearTimeout(timer);
  }, [shown]);
  const lit = (card: number) => active === null || Math.floor(active / 2) !== card ? null : active % 2 ? 'new' as const : 'old' as const;
  const fields = useRef<Array<HTMLInputElement | null>>([]);
  const selection = useRef<{ element: HTMLInputElement; caret: number } | null>(null);
  const result = check(values[0], values[1], values[2], values[3], values[4]);
  const summary = result ? `${result.heading} Test reports ${percent(result.reported * 100)}. Both groups together ${percent(result.total * 100)}.` : 'Enter four amounts above zero and an expected change greater than minus 100 percent.';
  useEffect(() => {
    const timer = setTimeout(() => setAnnouncement(summary), 350);
    return () => clearTimeout(timer);
  }, [summary]);
  useLayoutEffect(() => {
    const pending = selection.current;
    if (pending) { pending.element.setSelectionRange(pending.caret, pending.caret); selection.current = null; }
  }, [values]);
  function update(index: number, event: ChangeEvent<HTMLInputElement>) {
    const element = event.currentTarget;
    const formatted = index < 4 ? formatRevenue(element.value, element.selectionStart ?? element.value.length) : { text: element.value, caret: element.selectionStart ?? element.value.length };
    selection.current = { element, caret: formatted.caret };
    setValues(old => old.map((v, i) => i === index ? formatted.text : v));
    setIsExample(false);
    setCleared(null);
  }
  useEffect(() => {
    const viewport = window.visualViewport;
    const reveal = () => {
      const field = document.activeElement;
      if (field instanceof HTMLInputElement && fields.current.includes(field)) field.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };
    viewport?.addEventListener('resize', reveal);
    return () => viewport?.removeEventListener('resize', reveal);
  }, []);
  function field(index: number, label: string) {
    const note = fieldNote(values[index], index === 4, left.includes(index));
    return <div className="check-field"><label><span>{label}</span><input ref={el => { fields.current[index] = el; }} type="text" inputMode="decimal" enterKeyHint={index === 4 ? 'done' : 'next'} value={values[index]} style={fit(values[index])} maxLength={index < 4 ? 18 : 8} aria-invalid={note ? true : undefined} aria-describedby={note ? 'check-note-' + index : undefined} onChange={e => update(index, e)} onFocus={() => setActive(index)} onBlur={() => { setActive(null); setLeft(old => old.includes(index) ? old : [...old, index]); }} onKeyDown={e => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      if (index === 4) e.currentTarget.blur();
      else fields.current[index + 1]?.focus();
    }} autoComplete="off" spellCheck={false} /></label>
      {note && <p className="field-note" id={'check-note-' + index}><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><circle cx="8" cy="8" r="7.25" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M8 4.2v4.6M8 11.6v.1" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>{note}</p>}</div>;
  }
  function toggleSign() {
    setValues(old => old.map((v, i) => i !== 4 ? v : v.startsWith('-') ? v.slice(1) : '-' + v.replace(/^\+/, '')));
    setIsExample(false);
    setCleared(null);
  }
  function clearOrUndo() {
    if (cleared) { setValues(cleared.values); setIsExample(cleared.isExample); setCleared(null); }
    else { setCleared({ values, isExample }); setValues(blank); setIsExample(false); }
    setLeft([]);
  }
  return <section className="check-page section page">
    <PageMeta {...pages['/check']} />
    <div className="inner">
      <h1 className="d2" tabIndex={-1}>New money, or moved money?</h1>
      <p className="lead page-lead">Enter what each group earned before and during your test, over the same number of days.</p>
      <div className="check-layout">
        <form onSubmit={e => e.preventDefault()}>
          <fieldset><legend>Before</legend><div className="input-group">{field(0, 'Old version')}{field(1, 'New version')}</div></fieldset>
          <fieldset><legend>During</legend><div className="input-group">{field(2, 'Old version')}{field(3, 'New version')}</div></fieldset>
          <fieldset><legend>Growth you expected anyway</legend><div className="input-group percent-group">{field(4, 'Percent')}<button type="button" className="sign-button" aria-label={values[4].startsWith('-') ? 'Make growth positive' : 'Make growth negative'} onPointerDown={e => { if (document.activeElement === fields.current[4]) e.preventDefault(); }} onClick={toggleSign}>±</button></div></fieldset>
          <div className="check-privacy"><span className="cap">{isExample ? 'These are example numbers. Yours never leave this browser.' : 'Your numbers never leave this browser.'}</span>
            <button type="button" className="clear-button" disabled={!cleared && values.every(v => v === '')} onClick={clearOrUndo}>{cleared ? 'Undo' : 'Clear'}</button></div>
        </form>
        <div className="check-result">
          <p className="sr-only" aria-live="polite" role="status">{announcement}</p>
          <h2 className="d3 check-verdict" key={result ? result.heading : ''}>{result ? result.heading : 'Enter four amounts above zero.'}</h2>
          <p className="check-explain">{!result ? 'Enter the expected growth as a number greater than −100%. Leave it at 0 if unsure.' : result.gain > 0 ? `The new version gained ${dollars(result.gain)}. The old version lost ${dollars(result.loss)}.` : 'There is no gain to explain.'}</p>
          <div className="check-cards" ref={cards}>
            <FillCard label="Before" oldValue={values[0]} newValue={values[1]} shown={shown} lit={lit(0)} />
            <FillCard label="During" oldValue={values[2]} newValue={values[3]} shown={shown} from={oldShare(values[0], values[1])} moved={moved} lit={lit(1)} />
          </div>
          {result && <>
            <div className="check-readouts readouts">
              <div><div className="number orange-text" style={fit(percent(result.reported * 100))} data-testid="check-reported"><CountUp value={result.reported * 100} format={percent} run={shown} /></div><p className="cap">What the test reports</p></div>
              <div><div className="number" style={fit(percent(result.total * 100))} data-testid="check-total"><CountUp value={result.total * 100} format={percent} run={shown} /></div><p className="cap">Both groups together</p></div>
            </div>
            <CheckReceipt values={values} result={result} isExample={isExample} />
          </>}
          <Link className="cap calculation-link" to="/methodology#check">How this is calculated</Link>
          <p className="cap check-warning">A warning sign, not proof. Chance or a change in demand can look the same. A test with separate budgets can help tell them apart.</p>
        </div>
      </div>
    </div>
  </section>;
}
