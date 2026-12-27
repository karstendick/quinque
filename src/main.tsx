import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { APP_NAME } from './ui/appName';
import './ui/styles.css';

document.title = APP_NAME;
const root = document.getElementById('root');
if (!root)
  throw new Error('index.html has no #root');
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
