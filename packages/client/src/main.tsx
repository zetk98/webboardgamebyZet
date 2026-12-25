import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { installGameAppGuards } from './utils/gameAppGuard';
import './index.css';

installGameAppGuards();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
