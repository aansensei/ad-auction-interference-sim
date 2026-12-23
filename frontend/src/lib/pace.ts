export type Campaign = { id: string; name: string; spent: number };

export type Snapshot = {
  day: string; // local YYYY-MM-DD
  budget: number;
  campaigns: Campaign[];
};

export type PaceState = 'over' | 'under' | 'onpace' | 'empty' | 'new';

export type ShareChange = {
  id: string;
  name: string;
  recentSpend: number;
  change: number;
  days: number;
};

export type PaceResult = {
  monthKey: string;
  year: number;
  month: number;
  daysInMonth: number;
  dayOfMonth: number;
  elapsed: number;
  left: number;
  budget: number;
  spent: number;
  expected: number;
  need: number;
  speed: number | null;
  usedHistory: boolean;
  windowDays: number;
  forecast: number | null;
  runOutDay: number | null;
  state: PaceState;
  shareChanges: ShareChange[];
  hasLargeShareShift: boolean;
  baselineDay: string | null;
};

export const EXAMPLE_TODAY = new Date(2026, 10, 11);
export const EXAMPLE_BUDGET = 3000;
export const EXAMPLE_CAMPAIGNS: Campaign[] = [
  { id: 'search', name: 'Search', spent: 700 },
  { id: 'social', name: 'Social', spent: 540 },
];
export const EXAMPLE_HISTORY: Snapshot[] = [
  {
    day: '2026-11-08',
    budget: 3000,
    campaigns: [
      { id: 'search', name: 'Search', spent: 560 },
      { id: 'social', name: 'Social', spent: 280 },
    ],
  },
];

export function localDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function localMonthKey(date: Date): string {
  return localDayKey(date).slice(0, 7);
}

export function parseLocalDay(key: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(year, month - 1, day);
  if (check.getFullYear() !== year || check.getMonth() !== month - 1 || check.getDate() !== day) {
    return null;
  }
  return { year, month, day };
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function formatMonthDay(year: number, month: number, day: number): string {
  return new Date(year, month - 1, day).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
}

export function calendarDayDiff(fromKey: string, toKey: string): number | null {
  const a = parseLocalDay(fromKey);
  const b = parseLocalDay(toKey);
  if (!a || !b) return null;
  // Date.UTC is used only on already-local calendar numbers so DST cannot shift the difference by 1 hour
  return Math.round((Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day)) / 86_400_000);
}

export function lastUpdatedLabel(lastDayKey: string, today: Date): string {
  const diff = calendarDayDiff(lastDayKey, localDayKey(today));
  if (diff === 0) return 'Last updated today';
  if (diff === 1) return 'Last updated yesterday';
  if (diff !== null && diff > 1) return `Last updated ${diff} days ago`;
  const parsed = parseLocalDay(lastDayKey);
  return parsed ? `Last updated ${formatMonthDay(parsed.year, parsed.month, parsed.day)}` : '';
}

const total = (campaigns: Campaign[]) => campaigns.reduce((sum, c) => sum + c.spent, 0);

function sameCampaignIds(a: Campaign[], b: Campaign[]): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  const ids = new Set(a.map(c => c.id));
  return b.every(c => ids.has(c.id));
}

export function calculatePace(
  budget: number,
  campaigns: Campaign[],
  today: Date,
  history: Snapshot[] = [],
): PaceResult | null {
  if (!Number.isFinite(budget) || budget <= 0 || campaigns.length === 0) return null;
  if (campaigns.some(c => !Number.isFinite(c.spent) || c.spent < 0)) return null;

  const year = today.getFullYear();
  const month = today.getMonth() + 1;
  const dayOfMonth = today.getDate();
  const mKey = localMonthKey(today);
  const dTotal = daysInMonth(year, month);
  const elapsed = dayOfMonth - 1;
  const left = dTotal - elapsed;
  const spent = total(campaigns);
  const expected = budget * elapsed / dTotal;
  const need = Math.max(0, budget - spent) / left;

  const candidates = history
    .map(snap => ({ snap, parsed: parseLocalDay(snap.day) }))
    .filter((entry): entry is { snap: Snapshot; parsed: { year: number; month: number; day: number } } => {
      if (!entry.parsed) return false;
      if (entry.snap.day.slice(0, 7) !== mKey) return false;
      const oldE = entry.parsed.day - 1;
      if (oldE >= elapsed || elapsed - oldE > 7) return false;
      // a campaign added later brings its whole month of spend, which is not recent spend
      if (!sameCampaignIds(campaigns, entry.snap.campaigns)) return false;
      // 0 after day 1 usually means nobody typed the spend yet
      return oldE === 0 || total(entry.snap.campaigns) > 0;
    })
    .sort((a, b) => a.parsed.day - b.parsed.day);

  const oldest = candidates[0];
  const oldSpent = oldest ? total(oldest.snap.campaigns) : 0;
  // A lower total means a past entry was corrected, so ignore it for speed and share
  const validHistory = Boolean(oldest && spent >= oldSpent);

  let speed: number | null = null;
  let usedHistory = false;
  let windowDays = elapsed;
  let baselineDay: string | null = null;

  if (elapsed > 0) {
    if (validHistory && oldest) {
      const oldE = oldest.parsed.day - 1;
      windowDays = elapsed - oldE;
      speed = (spent - oldSpent) / windowDays;
      usedHistory = true;
      baselineDay = oldest.snap.day;
    } else {
      speed = spent / elapsed;
    }
  }

  const forecast = speed === null ? null : spent + speed * left;
  const runOutDay =
    forecast !== null && spent < budget && speed !== null && speed > 0 && forecast > budget
      ? elapsed + 1 + Math.floor((budget - spent) / speed)
      : null;

  const state: PaceState =
    spent >= budget ? 'empty' :
    elapsed === 0 ? 'new' :
    forecast !== null && forecast > 1.05 * budget ? 'over' :
    forecast !== null && forecast < 0.95 * budget ? 'under' :
    'onpace';

  let shareChanges: ShareChange[] = [];
  let hasLargeShareShift = false;
  if (validHistory && oldest && oldSpent > 0) {
    const oldById = new Map(oldest.snap.campaigns.map(c => [c.id, c.spent]));
    const recentTotal = spent - oldSpent;
    shareChanges = campaigns.map(c => {
      const prev = oldById.get(c.id)!;
      const oldShare = prev / oldSpent;
      return {
        id: c.id,
        name: c.name,
        recentSpend: c.spent - prev,
        change: c.spent - spent * oldShare,
        days: windowDays,
      };
    });
    hasLargeShareShift = recentTotal > 0 && shareChanges.some(s => Math.abs(s.change) > 0.1 * recentTotal);
  }

  return {
    monthKey: mKey,
    year,
    month,
    daysInMonth: dTotal,
    dayOfMonth,
    elapsed,
    left,
    budget,
    spent,
    expected,
    need,
    speed,
    usedHistory,
    windowDays,
    forecast,
    runOutDay,
    state,
    shareChanges,
    hasLargeShareShift,
    baselineDay,
  };
}
