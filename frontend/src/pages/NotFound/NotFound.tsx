import { Link, useLocation } from 'react-router';
import ErrorPage from '../../components/ErrorPage/ErrorPage';

export default function NotFound() {
  const { pathname } = useLocation();
  return <ErrorPage title="Page not found." text="We checked the whole wallet. This page is not in it." code="404" rows={[['Page', pathname], ['Found', 'Nothing'], ['Charged', '$0.00']]}>
    <Link className="button orange" to="/" viewTransition>Go home</Link>
    <Link className="button dark" to="/play" viewTransition>Play a round</Link>
  </ErrorPage>;
}
