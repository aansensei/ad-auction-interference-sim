import { Link } from 'react-router';
import './Receipt.css';

const rows = [
  ['Old version', '$0.100', '$42 from 420 auctions', 'market'],
  ['New version', '$0.109', '$47 from 430 auctions', 'market'],
  ['Measured lift', '+9.3%', 'New divided by old, minus 1', 'lift'],
  ['95% range', '+5.1% to +13.7%', 'How far chance could move it', 'range'],
  ['Decision', 'Launch', '', 'range'],
] as const;

export default function Receipt({ linked = false }: { linked?: boolean }) {
  return <div className="math-receipt" aria-hidden={linked ? undefined : true}>
    <div className="receipt-head"><strong>Same Wallet</strong><span>Made up numbers</span></div>
    {rows.map(([label, value, note, id]) => {
      const content = <><span>{label}</span><strong>{value}</strong>{note && <small>{note}</small>}</>;
      return linked ? <Link key={label} to={'#' + id} preventScrollReset className="receipt-row">{content}</Link>
        : <div key={label} className="receipt-row">{content}</div>;
    })}
  </div>;
}

