import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import './styles/tokens.css';
import './styles/shell.css';
import './styles/products.css';
import './styles/commercial-v2.css';
import './styles/cfo-v2.css';
import './styles/canonical-v4.css';
import './styles/premium-shell.css';
import './styles/command-center.css';
import './styles/layout-v5.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
