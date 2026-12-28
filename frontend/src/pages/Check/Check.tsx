import { Link } from 'react-router';
import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent, type CSSProperties } from 'react';
import WalletCard from '../../components/WalletCard/WalletCard';
import { PageMeta } from '../../components/PageMeta';
import { pages } from '../../data/pages';
import { check } from '../../lib/check';
import { dollars, percent } from '../../lib/format';
import CheckReceipt from './CheckReceipt';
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
  const [announcement, setAnnouncement] = useState('');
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
    return <label><span>{label}</span><input ref={el => { fields.current[index] = el; }} type="text" inputMode="decimal" enterKeyHint={index === 4 ? 'done' : 'next'} value={values[index]} style={fit(values[index])} maxLength={index < 4 ? 18 : 8} onChange={e => update(index, e)} onKeyDown={e => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      if (index === 4) e.currentTarget.blur();
      else fields.current[index + 1]?.focus();
    }} autoComplete="off" spellCheck={false} /></label>;
  }
  function toggleSign() {
    setValues(old => old.map((v, i) => i !== 4 ? v : v.startsWith('-') ? v.slice(1) : '-' + v.replace(/^\+/, '')));
    setIsExample(false);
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
            <button type="button" className="clear-button" onClick={() => { setValues(blank); setIsExample(false); }}>Clear</button></div>
        </form>
        <div className="check-result">
          <p className="sr-only" aria-live="polite" role="status">{announcement}</p>
          {result ? <>
            <h2 className="d3">{result.heading}</h2>
            <p className="check-explain">{result.gain > 0 ? `The new version gained ${dollars(result.gain)}. The old version lost ${dollars(result.loss)}.` : 'There is no gain to explain.'}</p>
            <div className="check-cards">
              <figure><div role="img" aria-label={`Before, old version ${result.beforeSeam.toFixed(1)} percent, new version ${(100 - result.beforeSeam).toFixed(1)} percent`}><WalletCard seam={result.beforeSeam} smooth /></div><figcaption><span>Before</span><b style={fit(dollars(result.before))}>{dollars(result.before)}</b></figcaption></figure>
              <figure><div role="img" aria-label={`During, old version ${result.duringSeam.toFixed(1)} percent, new version ${(100 - result.duringSeam).toFixed(1)} percent`}><WalletCard seam={result.duringSeam} smooth /></div><figcaption><span>During</span><b style={fit(dollars(result.during))}>{dollars(result.during)}</b></figcaption></figure>
            </div>
            <div className="check-readouts readouts">
              <div><div className="number orange-text" style={fit(percent(result.reported * 100))} data-testid="check-reported">{percent(result.reported * 100)}</div><p className="cap">What the test reports</p></div>
              <div><div className="number" style={fit(percent(result.total * 100))} data-testid="check-total">{percent(result.total * 100)}</div><p className="cap">Both groups together</p></div>
            </div>
            <CheckReceipt values={values} result={result} isExample={isExample} />
          </> : <div className="check-empty"><h2 className="d3">Enter four amounts above zero.</h2><p className="check-explain">Enter the expected growth as a number greater than −100%. Leave it at 0 if unsure.</p></div>}
          <Link className="cap calculation-link" to="/methodology#check">How this is calculated</Link>
          <p className="cap check-warning">A warning sign, not proof. Chance or a change in demand can look the same. A test with separate budgets can help tell them apart.</p>
        </div>
      </div>
    </div>
  </section>;
}
