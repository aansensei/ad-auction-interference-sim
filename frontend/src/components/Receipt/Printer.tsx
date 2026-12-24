import type { ReactNode, Ref } from 'react';
import WalletCard from '../WalletCard/WalletCard';
import './Printer.css';

type Props = { children: ReactNode; seen: boolean; finished?: boolean; onFinish?: () => void; walletRef?: Ref<HTMLDivElement> };

// the metal wallet that pushes a receipt out of its slot
export default function Printer({ children, seen, finished = false, onFinish, walletRef }: Props) {
  return <div className={'door-device' + (seen ? ' printing' : '') + (finished ? ' printed' : '')} aria-hidden="true">
    <div ref={walletRef} className="door-wallet"><WalletCard seam={58} line={false} className="receipt-wallet">
      <span className="wallet-engraved">Same Wallet</span><span className="wallet-slot" />
    </WalletCard></div>
    <div className="paper-path"><div className="paper-motion" onAnimationEnd={event => { if (event.animationName === 'receipt-print') onFinish?.(); }}>{children}</div></div>
  </div>;
}
