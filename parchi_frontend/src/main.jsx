import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './index.css';
import './store/uiStore.js'; // applies the saved theme before the first render
// catches Chrome's beforeinstallprompt, which fires once and early -- before
// React has mounted, so it cannot be caught from inside a component
import './lib/install.js';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
