import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  WALLET_KEY,
  clearWallet,
  exportWalletJson,
  loadWallet,
  parseWalletBackup,
  rollMonthIfNeeded,
  saveWallet,
  upsertSnapshot,
} from '../src/data/wallet';
import { buildReminderIcs, formatTeamMessage, parseSheet, previewMergeCampaigns } from '../src/lib/todayTools';
import { EXAMPLE_BUDGET, EXAMPLE_CAMPAIGNS, EXAMPLE_HISTORY, EXAMPLE_TODAY, calculatePace } from '../src/lib/pace';

function mockStorage() {
  const store = new Map<string, string>();
  const storage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => { store.clear(); },
    key: () => null,
    length: 0,
  };
  vi.stubGlobal('window', { localStorage: storage });
  return store;
}

describe('wallet storage', () => {
  beforeEach(() => { vi.unstubAllGlobals(); });

  it('loads empty, saves, replaces same-day snapshot, and deletes', () => {
    const store = mockStorage();
    expect(loadWallet()).toEqual({ status: 'empty' });
    const day1 = new Date(2026, 10, 8);
    let data = upsertSnapshot(null, day1, 3000, [{ id: 's', name: 'Search', spent: 500 }]);
    data = upsertSnapshot(data, day1, 3000, [{ id: 's', name: 'Search', spent: 560 }]);
    expect(data.snapshots).toHaveLength(1);
    expect(data.snapshots[0].campaigns[0].spent).toBe(560);
    expect(saveWallet(data)).toBe(true);
    expect(store.has(WALLET_KEY)).toBe(true);
    expect(loadWallet()).toEqual({ status: 'ok', data });
    expect(clearWallet()).toBe(true);
    expect(loadWallet()).toEqual({ status: 'empty' });
  });

  it('reports corrupt and blocked storage without throwing', () => {
    const store = mockStorage();
    store.set(WALLET_KEY, '{bad json');
    expect(loadWallet()).toEqual({ status: 'error', reason: 'corrupt' });
    store.set(WALLET_KEY, JSON.stringify({ version: 2 }));
    expect(loadWallet()).toEqual({ status: 'error', reason: 'corrupt' });

    vi.stubGlobal('window', {
      localStorage: {
        getItem: () => { throw new Error('blocked'); },
        setItem: () => { throw new Error('blocked'); },
        removeItem: () => { throw new Error('blocked'); },
      },
    });
    expect(loadWallet()).toEqual({ status: 'error', reason: 'blocked' });
    const data = upsertSnapshot(null, new Date(2026, 10, 8), 3000, [{ id: 'a', name: 'Search', spent: 10 }]);
    expect(saveWallet(data)).toBe(false);
    expect(clearWallet()).toBe(false);
  });

  it('rolls over a new month keeping budget and names while clearing spend', () => {
    const old = upsertSnapshot(null, new Date(2026, 9, 28), 3000, [
      { id: 's', name: 'Search', spent: 700 },
      { id: 'o', name: 'Social', spent: 540 },
    ]);
    const same = rollMonthIfNeeded(old, new Date(2026, 9, 31));
    expect(same.rolledOver).toBe(false);
    const next = rollMonthIfNeeded(old, new Date(2026, 10, 1));
    expect(next.rolledOver).toBe(true);
    expect(next.data.budget).toBe(3000);
    expect(next.data.campaigns).toEqual([
      { id: 's', name: 'Search', spent: 0 },
      { id: 'o', name: 'Social', spent: 0 },
    ]);
    expect(next.data.snapshots).toEqual([]);
  });

  it('round-trips backup JSON and rejects invalid backups', () => {
    const data = upsertSnapshot(null, new Date(2026, 10, 8), 3000, [{ id: 's', name: 'Search', spent: 560 }]);
    const json = exportWalletJson(data);
    expect(parseWalletBackup(json)).toEqual(data);
    expect(parseWalletBackup('nope')).toBeNull();
    expect(parseWalletBackup(JSON.stringify({ ...data, budget: -1 }))).toBeNull();
  });
});

describe('today tools', () => {
  it('parses tab, comma, and semicolon sheets with headers, currency, and quotes', () => {
    const csv = 'Campaign,Spend\n"Search, Brand","$1,240.50"\nSocial;ignored\nSocial,$540';
    const parsed = parseSheet(csv);
    expect(parsed.headerSkipped).toBe(true);
    expect(parsed.rows).toEqual([
      { name: 'Search, Brand', spent: 1240.5 },
      { name: 'Social', spent: 540 },
    ]);
    expect(parsed.skipped).toBe(1);

    const tsv = 'Search\t$700\r\nSocial\t540';
    expect(parseSheet(tsv).rows).toEqual([
      { name: 'Search', spent: 700 },
      { name: 'Social', spent: 540 },
    ]);

    const semi = 'Name;Spent\nDisplay;€1,000';
    expect(parseSheet(semi).rows).toEqual([{ name: 'Display', spent: 1000 }]);
  });

  it('reads European amounts and refuses ones with two meanings', () => {
    const spend = (cell: string) => parseSheet(`A\t1\nB\t${cell}`).rows[1]?.spent;
    expect(spend('€1.240,50')).toBe(1240.5);
    expect(spend('1.240.000')).toBe(1240000);
    expect(spend('12,5')).toBe(12.5);
    expect(spend('0.125')).toBe(0.125);
    expect(spend('1.240')).toBeUndefined();
    expect(spend('1,24,0')).toBeUndefined();
    expect(parseSheet('Search,$1,240.50\nSocial,540')).toMatchObject({ rows: [{ name: 'Social', spent: 540 }], skipped: 1 });
  });

  it('merges imported campaigns by name case-insensitively and caps at 12', () => {
    let n = 0;
    const res = previewMergeCampaigns(
      [{ id: 's1', name: 'Search', spent: 100 }],
      [{ name: 'search', spent: 700 }, { name: 'Social', spent: 540 }],
      () => `id-${++n}`,
    );
    expect(res.matched).toBe(1);
    expect(res.added).toBe(1);
    expect(res.merged[0]).toEqual({ id: 's1', name: 'Search', spent: 700 });
    expect(res.merged[1]).toEqual({ id: 'id-1', name: 'Social', spent: 540 });
  });

  it('formats team message and builds weekday 09:00 local ICS', () => {
    const r = calculatePace(EXAMPLE_BUDGET, EXAMPLE_CAMPAIGNS, EXAMPLE_TODAY, EXAMPLE_HISTORY)!;
    const msg = formatTeamMessage(r);
    expect(msg).toContain('$3,000');
    expect(msg).toContain('$1,240');
    expect(msg).toContain('$88/day');
    expect(msg).toContain('November 24');
    expect(msg).toContain('Checked with Same Wallet');

    const ics = buildReminderIcs('https://example.com/today', new Date(2026, 10, 7));
    expect(ics).toContain('DTSTART:20261109T090000\r\n');
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR\r\n');
    expect(ics).toMatch(/DTSTAMP:\d{8}T\d{6}Z\r\n/);
    expect(ics).toContain("SUMMARY:Check today's ad budget\r\n");
    expect(ics).toContain('https://example.com/today');
  });
});
