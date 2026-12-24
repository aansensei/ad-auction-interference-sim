import { LazyMotion, domAnimation } from 'motion/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter/opsz.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/selection.css';
import App from './App';

createRoot(document.getElementById('root')!).render(<StrictMode><LazyMotion features={domAnimation}><App /></LazyMotion></StrictMode>);

