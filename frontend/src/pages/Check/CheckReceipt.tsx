import { useEffect, useMemo, useState } from 'react';
import Printer from '../../components/Receipt/Printer';
import '../../components/Receipt/Receipt.css';
import { receiptLines, type CheckResult } from '../../lib/receipt';
import { receiptImage } from './receiptImage';

const fileName = 'same-wallet-receipt.png';
const today = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

// prints the result out of the wallet and saves it as a picture, all inside the browser
export default function CheckReceipt({ values, result, isExample }: { values: string[]; result: CheckResult; isExample: boolean }) {
  const [open, setOpen] = useState(false);
  const [finished, setFinished] = useState(false);
  const [picture, setPicture] = useState<{ key: string; blob: Blob } | null>(null);
  const [failed, setFailed] = useState(false);
  const receipt = useMemo(() => receiptLines(values, result, isExample), [values, result, isExample]);
  const key = JSON.stringify(receipt);

  // the picture is ready before the tap, because phones only share right after a tap
  useEffect(() => {
    if (!open) return;
    let current = true;
    const timer = setTimeout(() => receiptImage(receipt, today())
      .then(blob => { if (current) { setPicture({ key, blob }); setFailed(false); } })
      .catch(() => { if (current) setFailed(true); }), 200);
    return () => { current = false; clearTimeout(timer); };
  }, [open, key]); // eslint-disable-line react-hooks/exhaustive-deps

  function download(blob: Blob) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function save() {
    if (!picture) return;
    const file = new File([picture.blob], fileName, { type: 'image/png' });
    // touch devices keep pictures through the share sheet, computers through a download
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
      navigator.share({ files: [file] }).catch(error => { if (error.name !== 'AbortError') download(picture.blob); });
    } else download(picture.blob);
  }

  if (!open) return <div className="check-save"><button type="button" className="button outline" onClick={() => setOpen(true)}>Print a receipt</button></div>;
  return <div className="check-save">
    <Printer seen finished={finished} onFinish={() => setFinished(true)} seam={receipt.seam}>
      <div className="math-receipt">
        <div className="receipt-head"><strong>Your A/B test check</strong><span>{today()}</span></div>
        {receipt.rows.map(row => <div className="receipt-row" key={row.label}><span>{row.label}</span><strong className={row.accent ? 'orange-text' : undefined}>{row.value}</strong>{row.note && <small>{row.note}</small>}</div>)}
        <p className="check-receipt-verdict">{receipt.verdict}</p>
        <p className="check-receipt-note">{receipt.note}</p>
      </div>
    </Printer>
    <div className="check-save-actions">
      <button type="button" className="button" disabled={picture?.key !== key} onClick={save}>Save as picture</button>
    </div>
    {failed && <p className="cap" role="status">This browser could not make the picture. A screenshot works too.</p>}
  </div>;
}
