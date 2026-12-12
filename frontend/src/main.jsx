import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import Home from './pages/Home';
import Guidance from './pages/Guidance';
import Dashboard from './pages/Dashboard';
import ServiceDesk from './pages/ServiceDesk';
import './index.css';

function ScrollManager() {
  const { hash, key } = useLocation();
  useEffect(() => {
    if (hash) {
      document.getElementById(hash.slice(1))?.scrollIntoView();
    } else {
      window.scrollTo(0, 0);
    }
  }, [hash, key]);
  return null;
}

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <ScrollManager />
    <Routes>
      <Route path="/guidance" element={<Guidance />} />
      <Route path="/servicedesk" element={<ServiceDesk />} />
      <Route path="/dashboard" element={<Dashboard />} />
      <Route path="*" element={<Home />} />
    </Routes>
  </BrowserRouter>
);
