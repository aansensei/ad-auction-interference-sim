import { useMemo, useRef, useState, useEffect } from 'react';
import PressButton from '../../components/PressButton';
import { MAX_CAMPAIGNS } from '../../data/wallet';
import type { Campaign } from '../../lib/pace';
import { parseSheet, previewMergeCampaigns, wholeDollars } from '../../lib/todayTools';

type Props = {
  open: boolean;
  existing: Campaign[];
  onClose: () => void;
  onApply: (merged: Campaign[], summary: string) => void;
  makeId: () => string;
};

export default function PasteDialog({ open, existing, onClose, onApply, makeId }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState('');

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) {
      setText('');
      el.showModal();
    } else if (!open && el.open) {
      el.close();
    }
  }, [open]);

  const parsed = useMemo(() => parseSheet(text), [text]);
  const existingNames = useMemo(
    () => new Set(existing.map(c => c.name.trim().toLowerCase())),
    [existing],
  );
  const preview = useMemo(() => {
    let added = 0;
    const room = MAX_CAMPAIGNS - existing.length;
    const seenNew = new Set<string>();
    return parsed.rows.map(row => {
      const key = row.name.trim().toLowerCase();
      if (existingNames.has(key)) return { ...row, status: 'Update' as const };
      if (seenNew.has(key)) return { ...row, status: 'Update' as const };
      if (added < room) {
        seenNew.add(key);
        added++;
        return { ...row, status: 'Add' as const };
      }
      return { ...row, status: 'Limit' as const };
    });
  }, [parsed.rows, existingNames, existing.length]);

  function apply() {
    const result = previewMergeCampaigns(existing, parsed.rows, makeId);
    const parts = [];
    if (result.matched > 0) parts.push(`updated ${result.matched}`);
    if (result.added > 0) parts.push(`added ${result.added}`);
    if (result.dropped > 0) parts.push(`${result.dropped} skipped over the ${MAX_CAMPAIGNS} campaign limit`);
    onApply(result.merged, parts.length ? `Imported: ${parts.join(', ')}.` : 'Nothing imported.');
    onClose();
  }

  return (
    <dialog ref={dialogRef} className="today-dialog" aria-labelledby="paste-dialog-title" onClose={onClose}>
      <div className="today-dialog-head">
        <h2 id="paste-dialog-title" className="d3">Paste from Sheets</h2>
        <button type="button" className="today-icon-btn" aria-label="Close paste dialog" onClick={onClose}>
          <svg viewBox="0 0 20 20" width="20" height="20" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
            <path d="M4 4l12 12M16 4 4 16" />
          </svg>
        </button>
      </div>
      <p className="cap today-dialog-help">Paste two columns (campaign name and spend) separated by tab, comma or semicolon. Existing campaigns match by name.</p>
      <label className="today-dialog-label" htmlFor="paste-sheet-input">Spreadsheet rows</label>
      <textarea
        id="paste-sheet-input"
        className="today-dialog-text"
        rows={6}
        placeholder={'Campaign\tSpend\nSearch\t$700\nSocial\t540'}
        value={text}
        onChange={e => setText(e.target.value)}
      />
      {(parsed.headerSkipped || parsed.skipped > 0) && (
        <p className="cap today-dialog-note">
          {parsed.headerSkipped ? 'Header row skipped. ' : ''}
          {parsed.skipped > 0 ? `${parsed.skipped} row${parsed.skipped === 1 ? '' : 's'} could not be read. Write amounts like 1240.50.` : ''}
        </p>
      )}
      {preview.length > 0 && (
        <div className="today-preview-wrap">
          <table className="today-preview">
            <thead>
              <tr><th>Campaign</th><th>Spend</th><th>Action</th></tr>
            </thead>
            <tbody>
              {preview.map((row, i) => (
                <tr key={`${row.name}-${i}`}>
                  <td>{row.name}</td>
                  <td>{wholeDollars(row.spent)}</td>
                  <td>{row.status === 'Limit' ? `Over ${MAX_CAMPAIGNS}` : row.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="today-dialog-actions">
        <PressButton onClick={apply} disabled={parsed.rows.length === 0}>Apply</PressButton>
        <PressButton className="light" onClick={onClose}>Cancel</PressButton>
      </div>
    </dialog>
  );
}
