import { useEffect, useRef, useState } from 'react';
import './CopyBlock.css';

export default function CopyBlock({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  async function copy() {
    try { await navigator.clipboard.writeText(text); setState('copied'); }
    catch { setState('failed'); }
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState('idle'), 2000);
  }
  return <div className="copy-block">
    <pre tabIndex={0} aria-label={label}><code>{text}</code></pre>
    <button type="button" onClick={copy} aria-label={`Copy ${label}`}>{state === 'copied' ? 'Copied' : state === 'failed' ? 'Select it' : 'Copy'}</button>
    <span className="sr-only" role="status">{state === 'copied' ? 'Copied' : ''}</span>
  </div>;
}
