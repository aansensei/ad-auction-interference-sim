import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent } from 'react';
import WalletCard from '../../components/WalletCard/WalletCard';
import { PageMeta } from '../../components/PageMeta';
import { check } from '../../lib/check';
import { dollars, percent } from '../../lib/format';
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

export default function Check() {
  const [values, setValues] = useState(example);
  const [isExample, setIsExample] = useState(true);
  const [announcement, setAnnouncement] = useState('');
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
  function field(index: number, label: string) {
    return <label><span>{label}</span><input type="text" inputMode="decimal" value={values[index]} onChange={e => update(index, e)} autoComplete="off" spellCheck={false} /></label>;
  }
  return <section className="check-page section page">
    <PageMeta title="New money, or moved money?" description="Check whether a test's revenue win may have come from shared advertiser budgets. Your numbers stay in your browser." />
    <div className="inner">
      <h1 className="d2" tabIndex={-1}>New money, or moved money?</h1>
      <p className="lead page-lead">Enter what each group earned before and during your test, over the same number of days.</p>
      <div className="check-layout">
        <form onSubmit={e => e.preventDefault()}>
          <fieldset><legend>Before</legend><div className="input-group">{field(0, 'Old version')}{field(1, 'New version')}</div></fieldset>
          <fieldset><legend>During</legend><div className="input-group">{field(2, 'Old version')}{field(3, 'New version')}</div></fieldset>
          <fieldset><legend>Growth you expected anyway</legend><div className="input-group">{field(4, 'Percent')}</div></fieldset>
          <div className="check-privacy"><span className="cap">{isExample ? 'These are example numbers. Yours never leave this browser.' : 'Your numbers never leave this browser.'}</span>
            <button type="button" className="clear-button" onClick={() => { setValues(blank); setIsExample(false); }}>Clear</button></div>
        </form>
        <div className="check-result">
          <p className="sr-only" aria-live="polite" role="status">{announcement}</p>
          {result ? <>
            <h2 className="d3">{result.heading}</h2>
            <p className="check-explain">{result.gain > 0 ? `The new version gained ${dollars(result.gain)}. The old version lost ${dollars(result.loss)}.` : 'There is no gain to explain.'}</p>
            <div className="check-cards">
              <figure><div role="img" aria-label={`Before, old version ${result.beforeSeam.toFixed(1)} percent, new version ${(100 - result.beforeSeam).toFixed(1)} percent`}><WalletCard seam={result.beforeSeam} smooth /></div><figcaption><span>Before</span><b>{dollars(result.before)}</b></figcaption></figure>
              <figure><div role="img" aria-label={`During, old version ${result.duringSeam.toFixed(1)} percent, new version ${(100 - result.duringSeam).toFixed(1)} percent`}><WalletCard seam={result.duringSeam} smooth /></div><figcaption><span>During</span><b>{dollars(result.during)}</b></figcaption></figure>
            </div>
            <div className="check-readouts readouts">
              <div><div className="number orange-text" data-testid="check-reported">{percent(result.reported * 100)}</div><p className="cap">What the test reports</p></div>
              <div><div className="number" data-testid="check-total">{percent(result.total * 100)}</div><p className="cap">Both groups together</p></div>
            </div>
          </> : <div className="check-empty"><h2 className="d3">Enter four amounts above zero.</h2><p className="check-explain">Enter the expected growth as a number greater than −100%. Leave it at 0 if unsure.</p></div>}
          <p className="cap check-warning">A warning sign, not proof. Chance or a change in demand can look the same. A test with separate budgets can help tell them apart.</p>
        </div>
      </div>
    </div>
  </section>;
}
