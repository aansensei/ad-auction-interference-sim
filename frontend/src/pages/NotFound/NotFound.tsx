import { Link } from 'react-router';
import { PageMeta } from '../../components/PageMeta';
import WalletCard from '../../components/WalletCard/WalletCard';

export default function NotFound() {
  return <section className="section center"><PageMeta title="Page not found" description="This page does not exist. Return to Same Wallet." />
    <h1 className="d2" tabIndex={-1}>Page not found.</h1><p className="lead" style={{ marginTop: 14 }}>Head back to the wallet or try a different page.</p>
    <div style={{ maxWidth: 320, margin: '36px auto' }} aria-hidden="true"><WalletCard seam={50} /></div>
    <Link className="button" to="/" viewTransition>Go home</Link>
  </section>;
}
