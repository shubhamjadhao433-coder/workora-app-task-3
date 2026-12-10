import { createRoot } from 'react-dom/client';
import App from './App';

const rootEl = document.getElementById('root');
createRoot(rootEl).render(
  <div className="app-shell">
    <App />
  </div>
);
