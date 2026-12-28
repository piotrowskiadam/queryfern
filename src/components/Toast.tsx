import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';

type ToastKind = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  message: string;
  kind: ToastKind;
}

interface ToastContextValue {
  toast: (message: string, kind?: ToastKind) => void;
}

const ToastContext = createContext<ToastContextValue>({ toast: () => undefined });

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const [items, setItems] = useState<ToastItem[]>([]);
  const counter = useRef(0);

  const dismiss = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    (message: string, kind: ToastKind = 'info') => {
      counter.current += 1;
      const id = counter.current;
      setItems((current) => [...current.slice(-2), { id, message, kind }]);
      window.setTimeout(() => dismiss(id), kind === 'error' ? 6500 : 4200);
    },
    [dismiss],
  );

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed bottom-5 right-5 z-[120] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2" aria-live="polite">
        {items.map((item) => {
          const Icon = item.kind === 'success' ? CheckCircle2 : item.kind === 'error' ? AlertCircle : Info;
          const duration = item.kind === 'error' ? 6500 : 4200;
          return (
            <div
              key={item.id}
              className="animate-slide-up pointer-events-auto relative flex items-start gap-3 overflow-hidden rounded-2xl border border-white/10 bg-contrast px-4 pb-3.5 pt-3.5 text-[13px] leading-snug text-contrast-text shadow-[var(--shadow-pop)]"
            >
              <Icon
                size={17}
                className={`mt-0.5 shrink-0 animate-icon-pop ${
                  item.kind === 'success' ? 'text-lime' : item.kind === 'error' ? 'text-coral' : 'text-sky'
                }`}
              />
              <span className="flex-1">{item.message}</span>
              <button onClick={() => dismiss(item.id)} className="focus-ring mt-0.5 rounded-md p-0.5 text-white/55 transition hover:text-white" aria-label={t('Dismiss notification')}>
                <X size={15} />
              </button>
              <span
                aria-hidden="true"
                className={`animate-toast-progress pointer-events-none absolute inset-x-0 bottom-0 h-[2px] opacity-55 ${
                  item.kind === 'success' ? 'bg-lime' : item.kind === 'error' ? 'bg-coral' : 'bg-sky'
                }`}
                style={{ animationDuration: `${duration}ms` }}
              />
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
