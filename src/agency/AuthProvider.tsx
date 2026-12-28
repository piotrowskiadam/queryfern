import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { AgencyMe } from '../../shared/types';
import { api, ApiClientError, setCsrfToken } from '../lib/api';
import { t } from '../i18n/translations';

interface AgencyAuthContextValue {
  me: AgencyMe | null;
  role: import('../../shared/types').AgencyRole | null;
  loading: boolean;
  needsSetup: boolean;
  setupTokenRequired: boolean;
  bootError: string | null;
  login: (email: string, password: string) => Promise<AgencyMe>;
  setup: (input: { workspaceName: string; name: string; email: string; password: string; setupToken?: string }) => Promise<AgencyMe>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AgencyAuthContext = createContext<AgencyAuthContextValue | null>(null);

export function AgencyAuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [me, setMe] = useState<AgencyMe | null>(null);
  const [loading, setLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [setupTokenRequired, setSetupTokenRequired] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);

  const loadSetupStatus = useCallback(async () => {
    try {
      const status = await api.authSetupStatus();
      setNeedsSetup(status.needsSetup);
      setSetupTokenRequired(status.setupTokenRequired);
    } catch {
      setNeedsSetup(false);
      setSetupTokenRequired(false);
    }
  }, []);

  const refresh = useCallback(async () => {
    setBootError(null);
    try {
      const current = await api.authMe();
      setCsrfToken(current.csrfToken);
      setMe(current);
      setNeedsSetup(false);
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) {
        setCsrfToken(null);
        setMe(null);
        await loadSetupStatus();
      } else {
        setBootError(error instanceof Error ? error.message : t('Could not reach the Queryfern Agency server.'));
      }
    } finally {
      setLoading(false);
    }
  }, [loadSetupStatus]);

  useEffect(() => {
    void refresh();
    const onUnauthorized = () => {
      setCsrfToken(null);
      setMe(null);
      void loadSetupStatus();
      queryClient.clear();
    };
    window.addEventListener('queryfern:unauthorized', onUnauthorized);
    return () => window.removeEventListener('queryfern:unauthorized', onUnauthorized);
  }, [loadSetupStatus, queryClient, refresh]);

  const login = useCallback(
    async (email: string, password: string) => {
      const current = await api.authLogin({ email, password });
      queryClient.clear();
      setCsrfToken(current.csrfToken);
      setMe(current);
      setNeedsSetup(false);
      setBootError(null);
      return current;
    },
    [queryClient],
  );

  const setup = useCallback(
    async (input: { workspaceName: string; name: string; email: string; password: string; setupToken?: string }) => {
      const current = await api.setup(input);
      queryClient.clear();
      setCsrfToken(current.csrfToken);
      setMe(current);
      setNeedsSetup(false);
      setBootError(null);
      return current;
    },
    [queryClient],
  );

  const logout = useCallback(async () => {
    try {
      await api.authLogout();
    } catch {
      // The session may already be gone; clear local state either way.
    }
    setCsrfToken(null);
    setMe(null);
    setNeedsSetup(false);
    queryClient.clear();
  }, [queryClient]);

  const value = useMemo<AgencyAuthContextValue>(
    () => ({ me, role: me?.role ?? null, loading, needsSetup, setupTokenRequired, bootError, login, setup, logout, refresh }),
    [me, loading, needsSetup, setupTokenRequired, bootError, login, setup, logout, refresh],
  );

  return <AgencyAuthContext.Provider value={value}>{children}</AgencyAuthContext.Provider>;
}

export function useAgencyAuth(): AgencyAuthContextValue {
  const context = useContext(AgencyAuthContext);
  if (!context) throw new Error('useAgencyAuth must be used inside AgencyAuthProvider');
  return context;
}
