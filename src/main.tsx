import React, { lazy, Suspense } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import Home from './pages/Home.tsx';
import type { Monster } from '../shared/types.ts';
import { DialogHost } from './lib/dialogs.tsx';
import './styles.css';

// La mesa, sus datos de reglas y el bestiario se bajan aparte: la portada carga rápido
const CampaignPage = lazy(async () => {
  const [page, more, srd] = await Promise.all([import('./pages/CampaignPage.tsx'), import('../shared/srdMore.json'), import('../shared/srd.ts')]);
  srd.addSrd(more.default as Monster[]);
  return page;
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route
          path="/c/:id"
          element={
            <Suspense fallback={<div className="center-screen muted">Cargando la mesa…</div>}>
              <CampaignPage />
            </Suspense>
          }
        />
        <Route path="*" element={<Home />} />
      </Routes>
      <DialogHost />
    </BrowserRouter>
  </React.StrictMode>,
);
