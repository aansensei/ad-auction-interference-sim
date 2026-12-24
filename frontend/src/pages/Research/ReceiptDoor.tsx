import { useState } from 'react';
import { Link } from 'react-router';
import { useSeen } from '../../motion/useSeen';
import Printer from '../../components/Receipt/Printer';
import Receipt from '../../components/Receipt/Receipt';
import './ReceiptDoor.css';

let printed = false;

export default function ReceiptDoor() {
  const [wallet, seen] = useSeen<HTMLDivElement>(.4);
  const [finished, setFinished] = useState(printed);
  const finish = () => { printed = true; setFinished(true); };
  return <Link to="/methodology" state={{ printed: true }} viewTransition className="receipt-door" onClick={event => {
    if (!event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey) {
      printed = true;
      event.currentTarget.classList.add('printed');
    }
  }}>
    <div className="door-copy"><h2 className="d2">Every number has a receipt.</h2>
      <p>See the formula, the reason and the line of code behind each result.</p>
      <span className="button light">Open the receipt</span>
    </div>
    <Printer seen={seen} finished={finished} onFinish={finish} walletRef={wallet}><Receipt /></Printer>
  </Link>;
}

