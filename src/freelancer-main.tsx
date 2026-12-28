import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { ToastProvider } from './components/Toast';
import { MotionProvider } from './lib/motion';
import { ThemeProvider } from './lib/ThemeProvider';
import { I18nProvider } from './i18n/I18nProvider';
import { queryClient } from './lib/queryClient';

export function mountFreelancer(): void {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <MotionProvider>
            <ThemeProvider>
              <I18nProvider>
                <ToastProvider>
                <App />
                </ToastProvider>
              </I18nProvider>
            </ThemeProvider>
          </MotionProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </React.StrictMode>,
  );
}
