import { localDayKey, parseLocalDay, type Campaign, type Snapshot } from '../lib/pace';

export const WALLET_KEY = 'same-wallet.today.v1';
export const MAX_CAMPAIGNS = 12;

export type WalletData = {
  version: 1;
  budget: number;
  campaigns: Campaign[];
  snapshots: Snapshot[];
};

export type LoadWalletResult =
  | { status: 'empty' }
  | { status: 'ok'; data: WalletData }
  | { status: 'error'; reason: 'blocked' | 'corrupt' };

function isCampaign(v: unknown): v is Campaign {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const c = v as Record<string, unknown>;
  return (
    typeof c.id === 'string' &&
    c.id.length > 0 &&
    typeof c.name === 'string' &&
    typeof c.spent === 'number' &&
    Number.isFinite(c.spent) &&
    c.spent >= 0
  );
}

function isSnapshot(v: unknown): v is Snapshot {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const s = v as Record<string, unknown>;
  return (
    typeof s.day === 'string' &&
    parseLocalDay(s.day) !== null &&
    typeof s.budget === 'number' &&
    Number.isFinite(s.budget) &&
    s.budget > 0 &&
    Array.isArray(s.campaigns) &&
    s.campaigns.length >= 1 &&
    s.campaigns.length <= MAX_CAMPAIGNS &&
    s.campaigns.every(isCampaign)
  );
}

export function validateWallet(v: unknown): v is WalletData {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const d = v as Record<string, unknown>;
  return (
    d.version === 1 &&
    typeof d.budget === 'number' &&
    Number.isFinite(d.budget) &&
    d.budget > 0 &&
    Array.isArray(d.campaigns) &&
    d.campaigns.length >= 1 &&
    d.campaigns.length <= MAX_CAMPAIGNS &&
    d.campaigns.every(isCampaign) &&
    Array.isArray(d.snapshots) &&
    d.snapshots.every(isSnapshot)
  );
}

export function loadWallet(): LoadWalletResult {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(WALLET_KEY);
  } catch {
    return { status: 'error', reason: 'blocked' };
  }
  if (raw === null) return { status: 'empty' };
  try {
    const parsed: unknown = JSON.parse(raw);
    return validateWallet(parsed) ? { status: 'ok', data: parsed } : { status: 'error', reason: 'corrupt' };
  } catch {
    return { status: 'error', reason: 'corrupt' };
  }
}

export function saveWallet(data: WalletData): boolean {
  try {
    window.localStorage.setItem(WALLET_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function clearWallet(): boolean {
  try {
    window.localStorage.removeItem(WALLET_KEY);
    return true;
  } catch {
    return false;
  }
}

export function upsertSnapshot(
  current: WalletData | null,
  today: Date,
  budget: number,
  campaigns: Campaign[],
): WalletData {
  const day = localDayKey(today);
  const entry: Snapshot = {
    day,
    budget,
    campaigns: campaigns.map(c => ({ id: c.id, name: c.name, spent: c.spent })),
  };
  const rest = (current?.snapshots ?? []).filter(s => s.day !== day);
  const snapshots = [...rest, entry].sort((a, b) => a.day.localeCompare(b.day)).slice(-62);
  return {
    version: 1,
    budget,
    campaigns: entry.campaigns,
    snapshots,
  };
}

export function rollMonthIfNeeded(
  data: WalletData,
  today: Date,
): { data: WalletData; rolledOver: boolean } {
  if (data.snapshots.length === 0) return { data, rolledOver: false };
  const currentMonth = localDayKey(today).slice(0, 7);
  const latestDay = data.snapshots.map(s => s.day).sort().at(-1)!;
  if (latestDay.slice(0, 7) >= currentMonth) return { data, rolledOver: false };
  return {
    rolledOver: true,
    data: {
      version: 1,
      budget: data.budget,
      campaigns: data.campaigns.map(c => ({ id: c.id, name: c.name, spent: 0 })),
      snapshots: [],
    },
  };
}

export function exportWalletJson(data: WalletData): string {
  return JSON.stringify(data, null, 2) + '\n';
}

export function parseWalletBackup(text: string): WalletData | null {
  try {
    const parsed: unknown = JSON.parse(text);
    return validateWallet(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
