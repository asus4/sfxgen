import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/instrument-sans/wdth.css';
import '@fontsource-variable/geist-mono/wght.css';
import './ui/styles/index.css';
import { App } from './ui/App';
import { installTooltips } from './ui/tooltip';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
installTooltips();
