import 'katex/dist/katex.min.css';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import type { OPiApi } from '../shared/app';
import { App } from './App';

declare global {
  interface Window {
    oPi: OPiApi;
  }
}

void window.oPi.getState().then((state) => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App initialState={state} />
    </StrictMode>,
  );
});
