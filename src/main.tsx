import React, { lazy, Suspense } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import Home from './pages/Home.tsx';
// La mesa (y sus datos de reglas) se baja aparte: la portada carga rápido
const CampaignPage = lazy(() => import('./pages/CampaignPage.tsx'));
import { DialogHost } from './lib/dialogs.tsx';
import './styles.css';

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
