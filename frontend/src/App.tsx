import { createBrowserRouter, RouterProvider } from 'react-router';
import Layout from './components/Layout';
import Home from './pages/Home/Home';

const router = createBrowserRouter([{
  element: <Layout />,
  children: [
    { index: true, element: <Home /> },
    { path: 'today', lazy: async () => ({ Component: (await import('./pages/Today/Today')).default }) },
    { path: 'play', lazy: async () => ({ Component: (await import('./pages/Play/Play')).default }) },
    { path: 'check', lazy: async () => ({ Component: (await import('./pages/Check/Check')).default }) },
    { path: 'plan', lazy: async () => ({ Component: (await import('./pages/Plan/Plan')).default }) },
    { path: 'research', lazy: async () => ({ Component: (await import('./pages/Research/Research')).default }) },
    { path: 'about', lazy: async () => ({ Component: (await import('./pages/About/About')).default }) },
    { path: 'authors', lazy: async () => ({ Component: (await import('./pages/Authors/Authors')).default }) },
    { path: '*', lazy: async () => ({ Component: (await import('./pages/NotFound/NotFound')).default }) },
  ],
}]);
export default function App() { return <RouterProvider router={router} />; }
