import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Chrome 61 behavioral detection for Flexbox gap (per css-compatibility.md)
function detectFlexGapSupport(): boolean {
  if (typeof document === 'undefined' || !document.body) return false;
  const flex = document.createElement('div');
  flex.style.position = 'absolute';
  flex.style.visibility = 'hidden';
  flex.style.display = 'flex';
  flex.style.flexDirection = 'column';
  flex.style.rowGap = '1px';
  flex.appendChild(document.createElement('div'));
  flex.appendChild(document.createElement('div'));
  document.body.appendChild(flex);
  const supported = flex.scrollHeight === 1;
  if (flex.parentNode) {
    flex.parentNode.removeChild(flex);
  }
  return supported;
}

function syncAppViewportHeight(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const h = window.visualViewport ? window.visualViewport.height : window.innerHeight;
  document.documentElement.style.setProperty('--app-height', `${Math.round(h)}px`);
}

if (typeof document !== 'undefined') {
  if (detectFlexGapSupport()) {
    document.documentElement.classList.add('supports-flex-gap');
  }
  syncAppViewportHeight();
  window.addEventListener('resize', syncAppViewportHeight);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncAppViewportHeight);
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(<App />);
}
