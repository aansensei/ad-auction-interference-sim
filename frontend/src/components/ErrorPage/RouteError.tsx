import { Link, useLocation } from 'react-router';
import ErrorPage from './ErrorPage';

// shown when a page crashes or its files do not arrive
export default function RouteError() {
  const { pathname } = useLocation();
  const offline = !navigator.onLine;
  return <ErrorPage title={offline ? 'You are offline.' : 'Something broke.'} code={offline ? 'Offline' : 'Error'}
    text={offline ? 'Connect to the internet, then try again.' : 'This page did not load. Trying again often fixes it.'}
    rows={[['Page', pathname], ['Result', 'Did not load'], ['Your numbers', 'Not sent anywhere']]}>
    <button type="button" className="button orange" onClick={() => location.reload()}>Try again</button>
    <Link className="button dark" to="/" reloadDocument>Go home</Link>
    <a className="button dark" href="https://github.com/aansensei/ad-auction-interference-sim/issues" target="_blank" rel="noreferrer">Report it</a>
  </ErrorPage>;
}
