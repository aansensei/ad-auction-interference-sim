import { createBrowserRouter, redirect, RouterProvider } from 'react-router';
import Layout from './components/Layout';
import Home from './pages/Home/Home';
import RouteError from './components/ErrorPage/RouteError';
import { preload } from './data/source';

const router = createBrowserRouter([{
  element: <Layout />,
  errorElement: <main><RouteError /></main>,
  // a broken page keeps the header and footer
  children: [{
    errorElement: <RouteError />,
    children: [
      { index: true, element: <Home /> },
      // some local servers open the site at this address
      { path: 'index.html', loader: () => redirect('/') },
      { path: 'today', lazy: async () => ({ Component: (await import('./pages/Today/Today')).default }) },
      { path: 'play', ...preload('results'), lazy: async () => ({ Component: (await import('./pages/Play/Play')).default }) },
      { path: 'check', lazy: async () => ({ Component: (await import('./pages/Check/Check')).default }) },
      { path: 'plan', ...preload('plan', 'results', 'early'), lazy: async () => ({ Component: (await import('./pages/Plan/Plan')).default }) },
      { path: 'research', ...preload('benchmark', 'results', 'early'), lazy: async () => ({ Component: (await import('./pages/Research/Research')).default }) },
      { path: 'methodology', ...preload('results'), lazy: async () => ({ Component: (await import('./pages/Methodology/Methodology')).default }) },
      { path: 'about', lazy: async () => ({ Component: (await import('./pages/About/About')).default }) },
      { path: 'authors', lazy: async () => ({ Component: (await import('./pages/Authors/Authors')).default }) },
      { path: '*', lazy: async () => ({ Component: (await import('./pages/NotFound/NotFound')).default }) },
    ],
  }],
}]);
export default function App() { return <RouterProvider router={router} />; }
