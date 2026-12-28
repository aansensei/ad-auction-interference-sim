import { LazyMotion, domAnimation } from 'motion/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter/opsz.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/selection.css';
import App from './App';

const root = document.getElementById('root')!;

// the loading screen leaves as soon as a page is on screen
const boot = document.getElementById('boot');
if (boot) new MutationObserver((_, observer) => {
  if (!root.querySelector('main > *')) return;
  boot.remove();
  observer.disconnect();
}).observe(root, { childList: true, subtree: true });

createRoot(root).render(<StrictMode><LazyMotion features={domAnimation}><App /></LazyMotion></StrictMode>);

