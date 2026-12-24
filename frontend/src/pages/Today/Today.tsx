import { div as MotionDiv } from 'motion/react-m';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router';
import { useReducedMotion } from 'motion/react';
import WalletCard from '../../components/WalletCard/WalletCard';
import PressButton from '../../components/PressButton';
import { PageMeta } from '../../components/PageMeta';
import CountUp from '../../motion/CountUp';
import { settle } from '../../motion/springs';
import { parseAmount } from '../../lib/check';
import {
  EXAMPLE_BUDGET,
  EXAMPLE_CAMPAIGNS,
  EXAMPLE_HISTORY,
  EXAMPLE_TODAY,
  calculatePace,
  formatMonthDay,
  lastUpdatedLabel,
  localDayKey,
  parseLocalDay,
  type Campaign,
  type PaceResult,
} from '../../lib/pace';
import {
  MAX_CAMPAIGNS,
  clearWallet,
  exportWalletJson,
  loadWallet,
  parseWalletBackup,
  rollMonthIfNeeded,
  saveWallet,
  upsertSnapshot,
  type WalletData,
} from '../../data/wallet';
import { buildReminderIcs, formatTeamMessage, wholeDollars } from '../../lib/todayTools';
import PasteDialog from './PasteDialog';
import './Today.css';

type DraftCampaign = { id: string; name: string; spentText: string };

const GOOGLE_ADS_HELP = 'https://support.google.com/google-ads/answer/6385083';

function formatInput(value: string, caret: number) {
  const raw = value.replace(/,/g, '');
  if (!/^\$?\d*(?:\.\d*)?$/.test(raw)) return { text: value, caret };
  const [integer, fraction] = raw.split('.');
  const text = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (fraction === undefined ? '' : '.' + fraction);
  const logical = value.slice(0, caret).replace(/,/g, '').length;
  let next = 0;
  let count = 0;
  while (next < text.length && count < logical) {
    if (text[next] !== ',') count++;
    next++;
  }
  return { text, caret: next };
}

function toInputText(amount: number): string {
  return formatInput(String(amount), String(amount).length).text;
}

function makeCampaignId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `c-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function toDrafts(campaigns: Campaign[]): DraftCampaign[] {
  return campaigns.map(c => ({ id: c.id, name: c.name, spentText: toInputText(c.spent) }));
}

function downloadFile(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function parseNonNeg(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const n = parseAmount(trimmed);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
}

function headlineSummary(result: PaceResult): string {
  const need = wholeDollars(result.need);
  if (result.state === 'empty') {
    const over = result.spent - result.budget;
    return over > 0
      ? `The money is gone. You are ${wholeDollars(over)} over your ${wholeDollars(result.budget)} budget. Pause ads or raise the budget.`
      : `The money is gone. You have spent all ${wholeDollars(result.budget)}. Pause ads or raise the budget.`;
  }
  if (result.state === 'new') return `A new month. Start with ${need} a day.`;
  if (result.state === 'over' && result.runOutDay !== null) {
    const speed = result.usedHistory ? "this week's speed" : "this month's speed";
    const date = formatMonthDay(result.year, result.month, result.runOutDay);
    return `Spend ${need} a day. At ${speed}, the money is gone on ${date}. Lower the daily budget to ${need} and it lasts the month.`;
  }
  if (result.state === 'under' && result.forecast !== null) {
    return `Spend ${need} a day. At this speed, ${wholeDollars(result.budget - result.forecast)} stays unspent. Raise the daily budget to ${need} to use it all.`;
  }
  return `Spend ${need} a day. You are on pace. Keep about ${need} a day.`;
}

function toCampaigns(drafts: DraftCampaign[]): Campaign[] {
  return drafts.map(d => ({ id: d.id, name: d.name.trim() || 'Campaign', spent: parseNonNeg(d.spentText) }));
}

const BLOCKED = 'Storage is blocked in this browser. Numbers will not be kept.';

function initState(today: Date) {
  const loaded = loadWallet();
  if (loaded.status === 'ok') {
    const { data, rolledOver } = rollMonthIfNeeded(loaded.data, today);
    if (rolledOver) saveWallet(data);
    return { isExample: false, wallet: data as WalletData | null, budgetText: toInputText(data.budget), drafts: toDrafts(data.campaigns), storageNotice: '' };
  }
  const notice = loaded.status === 'empty' ? ''
    : loaded.reason === 'blocked' ? BLOCKED
    : 'Saved data could not be read. Numbers will not be kept until you save again.';
  return { isExample: true, wallet: null, budgetText: toInputText(EXAMPLE_BUDGET), drafts: toDrafts(EXAMPLE_CAMPAIGNS), storageNotice: notice };
}

// a tab left open overnight starts again on the new day, so yesterday's entry is not overwritten
export default function Today() {
  const [day, setDay] = useState(() => localDayKey(new Date()));
  useEffect(() => {
    const check = () => setDay(localDayKey(new Date()));
    const timer = setInterval(check, 60_000);
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  return <TodayPage key={day} />;
}

function TodayPage() {
  const [today] = useState(() => new Date());
  const [initial] = useState(() => initState(today));
  const [isExample, setIsExample] = useState(initial.isExample);
  const [wallet, setWallet] = useState<WalletData | null>(initial.wallet);
  const [budgetText, setBudgetText] = useState(initial.budgetText);
  const [drafts, setDrafts] = useState<DraftCampaign[]>(initial.drafts);
  const [storageNotice, setStorageNotice] = useState(initial.storageNotice);
  const [statusMessage, setStatusMessage] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [pasteOpen, setPasteOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [labelsUnder, setLabelsUnder] = useState(false);

  const reduced = useReducedMotion();
  const wrapRef = useRef<HTMLDivElement>(null);
  const budgetRef = useRef<HTMLInputElement>(null);
  const restoreRef = useRef<HTMLInputElement>(null);
  const selection = useRef<{ element: HTMLInputElement; caret: number } | null>(null);
  const focusBudgetAfterClear = useRef(false);

  useLayoutEffect(() => {
    const pending = selection.current;
    if (pending) {
      pending.element.setSelectionRange(pending.caret, pending.caret);
      selection.current = null;
    }
    if (focusBudgetAfterClear.current) {
      focusBudgetAfterClear.current = false;
      budgetRef.current?.focus();
    }
  }, [budgetText, drafts, isExample]);

  const parsedBudget = parseAmount(budgetText);
  const parsedCampaigns = useMemo<Campaign[]>(() => toCampaigns(drafts), [drafts]);
  const lastSavedDay = wallet?.snapshots.at(-1)?.day ?? null;
  const newMonth = wallet !== null && lastSavedDay === null;
  const stale = lastSavedDay !== null && lastSavedDay !== localDayKey(today);
  const untouched = drafts.every(d => !d.spentText.trim());

  // the answer belongs to the day the spend was typed, or old totals look like days with no spend
  const asOf = useMemo(() => {
    if (isExample) return EXAMPLE_TODAY;
    const saved = stale ? parseLocalDay(lastSavedDay!) : null;
    if (saved) return new Date(saved.year, saved.month - 1, saved.day);
    return newMonth ? new Date(today.getFullYear(), today.getMonth(), 1) : today;
  }, [isExample, stale, lastSavedDay, newMonth, today]);

  const result = useMemo(() => {
    if (untouched && asOf.getDate() > 1) return null;
    return calculatePace(parsedBudget, parsedCampaigns, asOf, isExample ? EXAMPLE_HISTORY : wallet?.snapshots ?? []);
  }, [isExample, untouched, parsedBudget, parsedCampaigns, asOf, wallet]);

  const spentPct = result ? Math.max(0, Math.min(100, (result.spent / result.budget) * 100)) : 0;
  const expectedPct = result ? Math.max(0, Math.min(100, (result.expected / result.budget) * 100)) : 0;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => {
      const width = el.getBoundingClientRect().width;
      const scale = (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16;
      const leftPx = width * spentPct / 100;
      const rightPx = width * (100 - spentPct) / 100;
      setLabelsUnder(leftPx < 120 * scale || rightPx < 135 * scale);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [spentPct]);

  const summaryText = result
    ? headlineSummary(result)
    : 'Enter a monthly budget above zero and spend amounts of zero or more.';

  useEffect(() => {
    const timer = setTimeout(() => setAnnouncement(summaryText), 400);
    return () => clearTimeout(timer);
  }, [summaryText]);

  // the example can be played with, but it is never saved
  function change(nextBudgetText: string, nextDrafts: DraftCampaign[], base: WalletData | null = wallet, save = !isExample) {
    setBudgetText(nextBudgetText);
    setDrafts(nextDrafts);
    const budget = parseAmount(nextBudgetText);
    const campaigns = toCampaigns(nextDrafts);
    if (!save || !Number.isFinite(budget) || budget <= 0 || campaigns.some(c => !Number.isFinite(c.spent))) return;
    const next = upsertSnapshot(base, today, budget, campaigns);
    setWallet(next);
    setStorageNotice(saveWallet(next) ? '' : BLOCKED);
  }

  function startOwnNumbers() {
    focusBudgetAfterClear.current = true;
    setIsExample(false);
    setWallet(null);
    setBudgetText('');
    setDrafts([{ id: makeCampaignId(), name: 'Campaign 1', spentText: '' }]);
    setStatusMessage('');
  }

  function typed(event: ChangeEvent<HTMLInputElement>): string {
    const el = event.currentTarget;
    const formatted = formatInput(el.value, el.selectionStart ?? el.value.length);
    selection.current = { element: el, caret: formatted.caret };
    return formatted.text;
  }

  function editRow(id: string, patch: Partial<DraftCampaign>) {
    change(budgetText, drafts.map(d => d.id === id ? { ...d, ...patch } : d));
  }

  function addCampaign() {
    if (drafts.length >= MAX_CAMPAIGNS) return;
    change(budgetText, [...drafts, { id: makeCampaignId(), name: `Campaign ${drafts.length + 1}`, spentText: '' }]);
  }

  async function copyForTeam() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(formatTeamMessage(result));
      setStatusMessage('Copied for the team.');
    } catch {
      setStatusMessage('Could not copy. Select and copy the summary manually.');
    }
  }

  function downloadReminder() {
    const ics = buildReminderIcs(window.location.href, today);
    downloadFile('same-wallet-reminder.ics', ics, 'text/calendar;charset=utf-8');
    setStatusMessage('Reminder downloaded.');
  }

  function handleBackup() {
    if (!wallet || isExample) {
      setStatusMessage('Enter your own numbers before backing up.');
      return;
    }
    downloadFile('same-wallet-backup.json', exportWalletJson(wallet), 'application/json');
    setStatusMessage('Backup downloaded.');
  }

  async function handleRestore(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const parsed = parseWalletBackup(await file.text());
      if (!parsed) {
        setStatusMessage('That backup file is not valid.');
        return;
      }
      const { data, rolledOver: didRoll } = rollMonthIfNeeded(parsed, today);
      setIsExample(false);
      setWallet(data);
      setBudgetText(toInputText(data.budget));
      setDrafts(toDrafts(data.campaigns));
      setStorageNotice(saveWallet(data) ? '' : BLOCKED);
      setStatusMessage(didRoll ? 'Backup restored for the new month.' : 'Backup restored.');
    } catch {
      setStatusMessage('Could not read that backup file.');
    }
  }

  function handleDeleteConfirmed() {
    const ok = clearWallet();
    setWallet(null);
    setIsExample(true);
    setBudgetText(toInputText(EXAMPLE_BUDGET));
    setDrafts(toDrafts(EXAMPLE_CAMPAIGNS));
    setConfirmDelete(false);
    setStorageNotice(ok ? '' : BLOCKED);
    setStatusMessage('Saved data deleted.');
  }

  function applyPasted(merged: Campaign[], summary: string) {
    // pasted rows are the user's own, so the example budget and campaigns go away
    if (isExample) {
      // after the dialog gives focus back to its button
      setTimeout(() => budgetRef.current?.focus());
      setIsExample(false);
      change('', toDrafts(merged), null, true);
      setStatusMessage(summary + ' Now add your monthly budget.');
      return;
    }
    change(budgetText, toDrafts(merged));
    setStatusMessage(summary);
  }

  const shareById = new Map(result?.shareChanges.map(s => [s.id, s]) ?? []);
  const markAlign = expectedPct < 18 ? 'mark-left' : expectedPct > 82 ? 'mark-right' : '';
  const remaining = result ? Math.max(0, result.budget - result.spent) : 0;

  return (
    <section className="today-page section page">
      <PageMeta
        title="Today"
        description="Check whether your monthly ad budget will last the month and what daily budget to set today. Saved only in your browser."
      />
      <div className="inner">
        <p className="sr-only" aria-live="polite" role="status">{announcement}</p>

        {isExample && (
          <div className="today-banner">
            <span className="today-badge">Example numbers (November 11)</span>
            <PressButton className="today-use-btn" onClick={startOwnNumbers}>Use my numbers</PressButton>
          </div>
        )}
        {newMonth && (
          <p className="today-notice" role="status">
            New month started. Your budget and campaign names are kept, last month's spend is cleared. Type this month's spend to see today's number.
          </p>
        )}
        {stale && (
          <div className="today-notice" role="status">
            <p><b>This answer is from {formatMonthDay(asOf.getFullYear(), asOf.getMonth() + 1, asOf.getDate())}.</b> Type the spend through yesterday to see today's.</p>
            <PressButton className="light today-same" onClick={() => change(budgetText, drafts)}>Nothing changed</PressButton>
          </div>
        )}

        {result ? (
          <>
            <h1 className="today-title" tabIndex={-1}>
              {result.state === 'empty'
                ? 'The money is gone.'
                : <>Spend <CountUp value={Math.round(result.need) === 0 && result.need > 0 ? result.need : Math.round(result.need)} format={wholeDollars} /> a day.</>}
            </h1>
            <p className="lead today-lead">
              {result.state === 'over' && result.runOutDay !== null && (
                <>At {result.usedHistory ? "this week's speed" : "this month's speed"}, <b>the money is gone on {formatMonthDay(result.year, result.month, result.runOutDay)}.</b> Lower the daily budget to {wholeDollars(result.need)} and it lasts the month.</>
              )}
              {result.state === 'under' && result.forecast !== null && (
                <>At this speed, <b>{wholeDollars(result.budget - result.forecast)} stays unspent.</b> Raise the daily budget to {wholeDollars(result.need)} to use it all.</>
              )}
              {result.state === 'onpace' && (
                <><b>You are on pace.</b> Keep about {wholeDollars(result.need)} a day.</>
              )}
              {result.state === 'empty' && (
                result.spent > result.budget
                  ? <>You are <b>{wholeDollars(result.spent - result.budget)} over</b> your {wholeDollars(result.budget)} budget. Pause ads or raise the budget.</>
                  : <>You have spent all <b>{wholeDollars(result.budget)}</b>. Pause ads or raise the budget.</>
              )}
              {result.state === 'new' && (
                <><b>A new month.</b> Start with {wholeDollars(result.need)} a day.</>
              )}
            </p>

            <div className="today-card-wrap" ref={wrapRef}>
              <WalletCard seam={spentPct} reverse smooth shadow line={false} className="today-card">
                {!labelsUnder && (
                  <>
                    <p className="today-money today-spent">
                      <span>Spent</span>
                      <b>{wholeDollars(result.spent)}</b>
                    </p>
                    <p className="today-money today-left">
                      <span>Left of {wholeDollars(result.budget)}</span>
                      <b>{wholeDollars(remaining)}</b>
                    </p>
                  </>
                )}
              </WalletCard>
              <MotionDiv
                className="today-mark"
                initial={reduced ? false : { left: '0%' }}
                animate={{ left: `${expectedPct}%` }}
                transition={reduced ? { duration: 0 } : settle}
                aria-hidden="true"
              >
                <span className={markAlign}>Should be here</span>
              </MotionDiv>
            </div>
            {labelsUnder && (
              <div className="today-money-under">
                <p><span>Spent</span><b>{wholeDollars(result.spent)}</b></p>
                <p className="right"><span>Left of {wholeDollars(result.budget)}</span><b>{wholeDollars(remaining)}</b></p>
              </div>
            )}
          </>
        ) : (
          <>
            <h1 className="today-title" tabIndex={-1}>{parsedBudget > 0 ? 'Now your spend.' : 'Enter your budget.'}</h1>
            <p className="lead today-lead">{parsedBudget > 0 ? 'Type what each campaign spent this month, through yesterday.' : 'Add a monthly budget above zero, then what each campaign spent through yesterday.'}</p>
          </>
        )}

        {result && <Link className="cap calculation-link" to="/methodology#today">How this is calculated</Link>}
        <div className="today-actions">
          <PressButton className={isExample ? 'light' : ''} onClick={copyForTeam} disabled={!result}>Copy for the team</PressButton>
          <PressButton className="light" onClick={() => setPasteOpen(true)}>Paste from Sheets</PressButton>
          <PressButton className="light" onClick={downloadReminder}>Remind me each morning</PressButton>
        </div>

        <div className="today-section-head">
          <h2>Spent this month, through yesterday</h2>
          {lastSavedDay && <p className="cap">{lastUpdatedLabel(lastSavedDay, today)}</p>}
        </div>

        <div className="today-budget-row">
          <label htmlFor="today-budget">Monthly budget</label>
          <input
            ref={budgetRef}
            id="today-budget"
            type="text"
            inputMode="decimal"
            value={budgetText}
            onChange={e => change(typed(e), drafts)}
            autoComplete="off"
            spellCheck={false}
          />
          <p className="cap">Shared by all campaigns. Saved only in this browser.</p>
        </div>

        <div className="today-campaigns">
          {drafts.map((row, idx) => {
            const share = shareById.get(row.id);
            const roundedChange = share ? Math.round(share.change) : 0;
            const gained = roundedChange > 0;
            return (
              <div key={row.id} className="today-row">
                <input
                  className="today-name"
                  type="text"
                  aria-label={`Campaign ${idx + 1} name`}
                  value={row.name}
                  onChange={e => editRow(row.id, { name: e.target.value })}
                />
                <input
                  className="today-spend"
                  type="text"
                  inputMode="decimal"
                  aria-label={`${row.name || `Campaign ${idx + 1}`} spend`}
                  value={row.spentText}
                  onChange={e => editRow(row.id, { spentText: typed(e) })}
                  autoComplete="off"
                  spellCheck={false}
                />
                <div className="today-row-meta">
                  {share ? (
                    <p className={gained ? 'today-up' : ''}>
                      {wholeDollars(share.recentSpend)} in the last {share.days} {share.days === 1 ? 'day' : 'days'},{' '}
                      {roundedChange === 0
                        ? 'on its usual share.'
                        : gained
                          ? `${wholeDollars(Math.abs(share.change))} above its usual share. It gained share.`
                          : `${wholeDollars(Math.abs(share.change))} below its usual share.`}
                    </p>
                  ) : (
                    <p className="cap">Through yesterday</p>
                  )}
                  <button
                    type="button"
                    className="today-remove"
                    aria-label={`Remove ${row.name || `campaign ${idx + 1}`}`}
                    disabled={drafts.length <= 1}
                    onClick={() => change(budgetText, drafts.filter(d => d.id !== row.id))}
                  >
                    Remove
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="today-add-row">
          <PressButton className="light" onClick={addCampaign} disabled={drafts.length >= MAX_CAMPAIGNS}>
            Add campaign
          </PressButton>
          {drafts.length >= MAX_CAMPAIGNS && <span className="cap">Maximum {MAX_CAMPAIGNS} campaigns.</span>}
        </div>

        {result?.hasLargeShareShift && (
          <p className="today-shift-warning">
            These campaigns share one wallet. If you are testing one against the other,{' '}
            <Link to="/check" className="today-inline-link">check the result first</Link>.
          </p>
        )}

        <div className="today-data-bar">
          <PressButton className="light" onClick={handleBackup} disabled={isExample || !wallet}>Back up</PressButton>
          <PressButton className="light" onClick={() => restoreRef.current?.click()}>Restore</PressButton>
          <input ref={restoreRef} type="file" accept=".json,application/json" aria-label="Restore backup file" tabIndex={-1} className="sr-only" onChange={handleRestore} />
          {confirmDelete ? (
            <>
              <PressButton onClick={handleDeleteConfirmed}>Confirm delete</PressButton>
              <PressButton className="light" onClick={() => setConfirmDelete(false)}>Cancel</PressButton>
            </>
          ) : (
            <button type="button" className="today-delete" onClick={() => setConfirmDelete(true)} disabled={!wallet}>
              Delete my data
            </button>
          )}
        </div>

        {statusMessage && <p className="cap today-status" role="status">{statusMessage}</p>}
        {storageNotice && <p className="today-storage-error" role="alert">{storageNotice}</p>}

        <p className="cap today-privacy">
          Saved only in this browser.{isExample ? ' Example numbers.' : ''}
        </p>
        <p className="cap today-note">
          Ad{' '}
          <a href={GOOGLE_ADS_HELP} target="_blank" rel="noreferrer" className="today-inline-link">platforms</a>{' '}
          can spend more than the daily budget on a single day.
        </p>
      </div>

      <PasteDialog
        open={pasteOpen}
        existing={isExample ? [] : parsedCampaigns}
        onClose={() => setPasteOpen(false)}
        onApply={applyPasted}
        makeId={makeCampaignId}
      />
    </section>
  );
}
