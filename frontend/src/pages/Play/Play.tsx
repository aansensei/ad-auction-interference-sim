import { div as MotionDiv } from 'motion/react-m';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useReducedMotion, useMotionValue, useTransform } from 'motion/react';
import { PageMeta } from '../../components/PageMeta';
import WalletCard from '../../components/WalletCard/WalletCard';
import PressButton from '../../components/PressButton';
import { Axis, axisDomain, Legend } from '../../components/Axis';
import { useSource, sourceMessage, type Results, type SourceState } from '../../data/source';
import { budgetNames, percent } from '../../lib/format';
import { correctAnswer, explanation, rounds, trustingScore } from '../../lib/play';
import { deal, flip } from '../../motion/springs';
import './Play.css';

function Game({ source }: { source: SourceState<Results> }) {
  const prefersReduced = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const reduced = prefersReduced || paused;
  const angle = useMotionValue(0);
  const light = useTransform(angle, [0, 180], [-1, 1]);
  const shine = useTransform(light, x => x * 24 + "%");
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<boolean[]>([]);
  const [visible, setVisible] = useState(false);
  const [copied, setCopied] = useState('');
  const actionsRef = useRef<HTMLDivElement>(null);
  const deckRef = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const ended = index === rounds.length;
  const answered = !ended && answers.length > index;
  const previous = useRef({ index, answered, ended });
  const score = answers.filter(Boolean).length;
  useEffect(() => {
    if (!deckRef.current) return;
    let onscreen = true;
    const update = () => setPaused(document.hidden || !onscreen);
    const observer = new IntersectionObserver(([entry]) => { onscreen = entry.isIntersecting; update(); });
    observer.observe(deckRef.current);
    document.addEventListener('visibilitychange', update);
    update();
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, [source.status, ended]);
  useEffect(() => { if (reduced && answered) setVisible(true); }, [reduced, answered]);
  useEffect(() => {
    if (previous.current.index === index && previous.current.answered === answered && previous.current.ended === ended) return;
    previous.current = { index, answered, ended };
    const frame = requestAnimationFrame(() => {
      if (ended) title.current?.focus({ preventScroll: true });
      else actionsRef.current?.querySelector('button')?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [index, answered, ended]);

  if (source.status !== 'ready') return <div className="play-round">
    <h1 className="d3 center" ref={title} tabIndex={-1}>Ship or not?</h1>
    <p role="status" className="cap center">{sourceMessage(source.status)}</p>
  </div>;
  const data = source.data;

  function answer(ship: boolean) {
    if (answered) return;
    setAnswers(old => [...old, correctAnswer(data, index, ship)]);
    if (reduced) setVisible(true);
  }
  function advance() { angle.set(0); setVisible(false); setIndex(i => i + 1); }
  function restart() { setVisible(false); setCopied(''); setAnswers([]); setIndex(0); }
  async function copy() {
    const value = `Same Wallet: ${score} of ${rounds.length} right calls. ${window.location.href}`;
    try {
      await navigator.clipboard.writeText(value);
      setCopied('Score copied.');
    } catch {
      setCopied('Could not copy automatically. Select the score and copy it.');
    }
  }
  if (ended) return <>
    <h1 className="d3 center" ref={title} tabIndex={-1}>Your score</h1>
    <div className="score center">
      <div className="score-number">{score} of {rounds.length}</div>
      <div className="score-cards" role="img" aria-label={answers.map((ok, i) => `Test ${i + 1}: ${ok ? 'right' : 'wrong'}`).join(', ')}>
        {answers.map((ok, i) => <WalletCard key={i} seam={ok ? 100 : 0} line={false} />)}
      </div>
      <p className="lead">Someone who believed every test would get {trustingScore(data)} of {rounds.length}. The orange cards are the ones you missed.</p>
      <div className="actions play-actions"><PressButton className="light" onClick={copy}>Copy score</PressButton><PressButton className="dark" onClick={restart}>Play again</PressButton></div>
      <p role="status" className="cap copy-status">{copied}</p>
      <Link to="/check" className="score-link" viewTransition>Check a test you already ran</Link>
    </div>
  </>;

  const [budget, design] = rounds[index], row = data.results[budget];
  return <div className="play-round">
    <h1 className="d3 center" tabIndex={-1} ref={title}>Test {index + 1} of {rounds.length}</h1>
    <div className="deck" ref={deckRef}>
      {[2, 1].map(i => <MotionDiv className="deck-under" key={i} aria-hidden="true" animate={{ y: -i * 16, scale: 1 - i * .05, opacity: rounds.length - index - 1 >= i ? 1 : 0 }} transition={reduced ? { duration: 0 } : deal}><WalletCard seam={100} line={false} /></MotionDiv>)}
      <MotionDiv key={index} className="deck-deal shared-wallet" initial={reduced ? false : { y: -22, scale: .94, opacity: .3 }} animate={{ y: 0, scale: 1, opacity: 1 }} transition={reduced ? { duration: 0 } : deal}>
        <MotionDiv className={'flip-card' + (reduced ? ' calm' : '')} animate={{ rotateY: answered && !reduced ? 180 : 0 }} transition={reduced ? { duration: 0 } : flip}
          onUpdate={v => { if (typeof v.rotateY === "number") angle.set(v.rotateY); }} onAnimationComplete={() => { if (answered) setVisible(true); }}>
          <div className="card-front" aria-hidden={answered} style={reduced && answered ? { visibility: 'hidden' } : undefined}>
            <WalletCard seam={100} lightX={light} line={false}>
              <div className="wallet-engraved play-lift"><small>Revenue, new version against old</small><span>{percent(row[design])}</span></div>
              <div className="wallet-engraved play-bottom-left"><small>Budgets</small><b>{budgetNames[budget]}</b></div>
              <div className="wallet-engraved play-bottom-right"><small>Wallets</small><b>{design === 'naive_user' ? 'One, shared' : 'One for each side'}</b></div>
            </WalletCard>
          </div>
          {answered && <MotionDiv className="card-back" initial={reduced ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={reduced ? { duration: 0 } : deal}>
            <MotionDiv className="back-shine" style={{ x: shine }} aria-hidden="true" /><div><p className="cap">The real effect</p><div className="back-number">{percent(row.truth)}</div></div>
            <div><Axis row={row} design={design} domain={axisDomain(data)} active={visible} /><Legend design={design} /></div>
          </MotionDiv>}
        </MotionDiv>
      </MotionDiv>
    </div>
    <div className="actions play-actions" ref={actionsRef}>
      {answered ? <PressButton key="next" className="light" onClick={advance}>{index === rounds.length - 1 ? 'See your score' : 'Next test'}</PressButton> :
        <><PressButton key="ship" className="light" onClick={() => answer(true)}>Ship it</PressButton><PressButton key="dont" className="dark" onClick={() => answer(false)}>Don't ship</PressButton></>}
    </div>
    <div className="play-say" aria-live="polite">
      {answered && <><h2 className="d3">{answers[index] ? 'Good call.' : 'Wrong call.'}</h2><p>{explanation[design][budget]}</p><p className="cap play-source">{data.source}.</p></>}
    </div>
  </div>;
}

export default function Play() {
  const source = useSource('results');
  return <section className="play-page">
    <PageMeta title="Ship or not?" description="Make six launch decisions, then turn over each card to see the true effect." />
    <Game source={source} />
  </section>;
}



