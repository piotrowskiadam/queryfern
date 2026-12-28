import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export const REDUCE_MOTION_STORAGE_KEY = 'queryfern.reduceMotion.v1';

export function resolveReducedMotion(storedPreference: boolean | null, systemReducedMotion: boolean): boolean {
  return storedPreference === null ? systemReducedMotion : storedPreference;
}

function getSystemReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function readStoredPreference(): boolean | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(REDUCE_MOTION_STORAGE_KEY);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
  } catch {
    // localStorage may be unavailable in private contexts
  }
  return null;
}

function applyReducedMotionAttribute(reduced: boolean): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.reduceMotion = reduced ? 'true' : 'false';
}

interface MotionContextValue {
  reduceMotion: boolean;
  systemReduceMotion: boolean;
  storedPreference: boolean | null;
  setReduceMotion: (value: boolean) => void;
}

const MotionContext = createContext<MotionContextValue | null>(null);

export function MotionProvider({ children }: { children: React.ReactNode }) {
  const [storedPreference, setStoredPreference] = useState<boolean | null>(() => readStoredPreference());
  const [systemReduceMotion, setSystemReduceMotion] = useState<boolean>(() => getSystemReducedMotion());
  const reduceMotion = resolveReducedMotion(storedPreference, systemReduceMotion);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setSystemReduceMotion(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    applyReducedMotionAttribute(reduceMotion);
  }, [reduceMotion]);

  const setReduceMotion = useCallback((value: boolean) => {
    setStoredPreference(value);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(REDUCE_MOTION_STORAGE_KEY, value ? 'true' : 'false');
      }
    } catch {
      // localStorage may be unavailable in private contexts
    }
  }, []);

  const value = useMemo<MotionContextValue>(
    () => ({ reduceMotion, systemReduceMotion, storedPreference, setReduceMotion }),
    [reduceMotion, systemReduceMotion, storedPreference, setReduceMotion],
  );

  return <MotionContext.Provider value={value}>{children}</MotionContext.Provider>;
}

export function useMotionPreference(): MotionContextValue {
  const context = useContext(MotionContext);
  if (!context) throw new Error('useMotionPreference must be used inside MotionProvider');
  return context;
}

export function usePrefersReducedMotion(): boolean {
  return useMotionPreference().reduceMotion;
}
