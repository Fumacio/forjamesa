import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import Home from './pages/Home.tsx';
import CampaignPage from './pages/CampaignPage.tsx';
import { DialogHost } from './lib/dialogs.tsx';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/c/:id" element={<CampaignPage />} />
        <Route path="*" element={<Home />} />
      </Routes>
      <DialogHost />
    </BrowserRouter>
  </React.StrictMode>,
);
