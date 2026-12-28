import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import { ToastProvider } from './components/Toast';
import { MotionProvider } from './lib/motion';
import { ThemeProvider } from './lib/ThemeProvider';
import { queryClient } from './lib/queryClient';
import { AgencyAuthProvider } from './agency/AuthProvider';
import { AgencyApp } from './agency/AgencyApp';

export function mountAgency(): void {
  document.title = 'Queryfern Agency — Keyword research';
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <MotionProvider>
            <ThemeProvider>
              <ToastProvider>
                <AgencyAuthProvider>
                  <AgencyApp />
                </AgencyAuthProvider>
              </ToastProvider>
            </ThemeProvider>
          </MotionProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </React.StrictMode>,
  );
}
