import type { ReactNode } from 'react';
import { PageMeta } from '../PageMeta';
import Printer from '../Receipt/Printer';
import '../Receipt/Receipt.css';
import './ErrorPage.css';

type Props = { title: string; text: string; code: string; rows: [label: string, value: string][]; children: ReactNode };

export default function ErrorPage({ title, text, code, rows, children }: Props) {
  return <section className="section error-page"><PageMeta title={title.replace(/\.$/, '') + ' | Same Wallet'} description={text} /><meta name="robots" content="noindex" />
    <div className="inner error-panel">
      <div><h1 className="d1" tabIndex={-1}>{title}</h1><p className="lead">{text}</p><div className="actions">{children}</div></div>
      <Printer seen><div className="math-receipt error-receipt">
        <div className="receipt-head"><strong>Same Wallet</strong><span>Error receipt</span></div>
        {rows.map(([label, value]) => <div key={label} className="receipt-row"><span>{label}</span><strong>{value}</strong></div>)}
        <div className="receipt-row error-total"><span>Total</span><strong>{code}</strong></div>
      </div></Printer>
    </div>
  </section>;
}
