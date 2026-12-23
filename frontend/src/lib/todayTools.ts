import { MAX_CAMPAIGNS } from '../data/wallet';
import { formatMonthDay, type Campaign, type PaceResult } from './pace';

export function wholeDollars(value: number): string {
  const abs = Math.abs(value);
  const maxDigits = abs > 0 && abs < 1 ? 2 : 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDigits,
  }).format(value);
}

export function formatTeamMessage(result: PaceResult): string {
  const dateLabel = formatMonthDay(result.year, result.month, result.dayOfMonth);
  const remaining = Math.max(0, result.budget - result.spent);
  const lines = [
    `Same Wallet ad budget check (${dateLabel})`,
    `Monthly budget: ${wholeDollars(result.budget)}`,
    `Spent through yesterday: ${wholeDollars(result.spent)} (${wholeDollars(remaining)} left)`,
  ];
  if (result.state === 'empty') {
    const over = result.spent - result.budget;
    lines.push(over > 0 ? `Status: money is gone (${wholeDollars(over)} over budget)` : 'Status: money is gone');
  } else {
    lines.push(`Daily budget to last the month: ${wholeDollars(result.need)}/day`);
    if (result.state === 'over' && result.runOutDay !== null) {
      const speedLabel = result.usedHistory ? "this week's speed" : "this month's speed";
      lines.push(`At ${speedLabel}: runs out ${formatMonthDay(result.year, result.month, result.runOutDay)}`);
    } else if (result.state === 'under' && result.forecast !== null) {
      lines.push(`At this speed: ${wholeDollars(result.budget - result.forecast)} stays unspent`);
    } else if (result.state === 'onpace') {
      lines.push('Status: on pace');
    } else if (result.state === 'new') {
      lines.push('Status: new month');
    }
  }
  lines.push('Checked with Same Wallet');
  return lines.join('\n');
}

function parseCellNumber(raw: string): number {
  const text = raw.trim().replace(/^[$€£¥]\s*/, '').replace(/\s*[$€£¥]$/, '').replace(/\s+/g, '');
  // 1.240 can be 1240 in Europe or 1.24 in the US, so it is refused instead of guessed
  if (/^[1-9]\d{0,2}\.\d{3}$/.test(text)) return NaN;
  if (/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d*)?$|^\.\d+$/.test(text)) return Number(text.replace(/,/g, ''));
  if (/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(text)) return Number(text.replace(/\./g, '').replace(',', '.'));
  return NaN;
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function countOutsideQuotes(lines: string[], delimiter: string): number {
  let count = 0;
  for (const line of lines) {
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') inQuotes = !inQuotes;
      else if (!inQuotes && ch === delimiter) count++;
    }
  }
  return count;
}

export type ParsedSheetRow = { name: string; spent: number };

export function parseSheet(text: string): { rows: ParsedSheetRow[]; skipped: number; headerSkipped: boolean } {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (lines.length === 0) return { rows: [], skipped: 0, headerSkipped: false };

  const tabs = countOutsideQuotes(lines, '\t');
  const semis = countOutsideQuotes(lines, ';');
  const commas = countOutsideQuotes(lines, ',');
  const delimiter = tabs > 0 ? '\t' : semis > commas ? ';' : ',';

  const parsedLines = lines.map(line => splitDelimitedLine(line, delimiter));
  let start = 0;
  let headerSkipped = false;
  if (parsedLines[0].length >= 2 && Number.isNaN(parseCellNumber(parsedLines[0][1]))) {
    start = 1;
    headerSkipped = true;
  }

  const rows: ParsedSheetRow[] = [];
  let skipped = 0;
  for (let i = start; i < parsedLines.length; i++) {
    const cells = parsedLines[i];
    // Search,$1,240.50 without quotes would read as $1
    const splitNumber = delimiter === ',' && cells.length > 2 && /^\d{3}(?:\.\d*)?$/.test(cells[2]);
    if (cells.length < 2 || !cells[0] || splitNumber) { skipped++; continue; }
    const amount = parseCellNumber(cells[1]);
    if (!Number.isFinite(amount) || amount < 0) { skipped++; continue; }
    rows.push({ name: cells[0], spent: amount });
  }
  return { rows, skipped, headerSkipped };
}

export function previewMergeCampaigns(
  existing: Campaign[],
  imported: ParsedSheetRow[],
  makeId: () => string,
): { merged: Campaign[]; matched: number; added: number; dropped: number } {
  const next = existing.map(c => ({ ...c }));
  const indexByName = new Map(next.map((c, i) => [c.name.trim().toLowerCase(), i]));
  let matched = 0;
  let added = 0;
  let dropped = 0;

  for (const row of imported) {
    const key = row.name.trim().toLowerCase();
    const idx = indexByName.get(key);
    if (idx !== undefined) {
      next[idx].spent = row.spent;
      matched++;
    } else if (next.length < MAX_CAMPAIGNS) {
      indexByName.set(key, next.length);
      next.push({ id: makeId(), name: row.name.trim(), spent: row.spent });
      added++;
    } else {
      dropped++;
    }
  }
  return { merged: next, matched, added, dropped };
}

function escapeIcsText(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll('\n', '\\n').replaceAll(',', '\\,').replaceAll(';', '\\;');
}

export function buildReminderIcs(pageUrl: string, today: Date): string {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  while (start.getDay() === 0 || start.getDay() === 6) start.setDate(start.getDate() + 1);
  const stamp =
    String(start.getFullYear()) +
    String(start.getMonth() + 1).padStart(2, '0') +
    String(start.getDate()).padStart(2, '0');
  const description = escapeIcsText(`Check today's ad budget in Same Wallet: ${pageUrl}`);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Same Wallet//Today Reminder//EN',
    'BEGIN:VEVENT',
    `UID:same-wallet-today-${stamp}@same-wallet`,
    `DTSTAMP:${today.toISOString().replace(/[-:]|\.\d+/g, '')}`,
    // Floating local time (no Z) keeps the reminder at 09:00 in the user's timezone
    `DTSTART:${stamp}T090000`,
    `DTEND:${stamp}T091500`,
    'RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR',
    "SUMMARY:Check today's ad budget",
    `DESCRIPTION:${description}`,
    `URL:${pageUrl}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ];
  return lines.join('\r\n');
}
