import { useCallback, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from './api';

export function useStatus() {
  return useQuery({
    queryKey: ['status'],
    queryFn: api.status,
    staleTime: 15_000,
    refetchInterval: 60_000,
  });
}

export function useAccount(enabled = true) {
  return useQuery({
    queryKey: ['account'],
    queryFn: () => api.account(),
    enabled,
    staleTime: 60_000,
    retry: false,
  });
}

export function useLocations() {
  return useQuery({
    queryKey: ['locations'],
    queryFn: api.locations,
    staleTime: 60 * 60 * 1000,
  });
}

export function useLists() {
  return useQuery({
    queryKey: ['lists'],
    queryFn: api.lists,
    staleTime: 15_000,
  });
}

/**
 * Small helper for explicit "refresh" actions: bumps a query-key nonce and tells the
 * next queryFn invocation to bypass the server-side cache exactly once.
 */
export function useRefreshControl() {
  const [nonce, setNonce] = useState(0);
  const forceRef = useRef(false);
  const consumeForce = useCallback(() => {
    const value = forceRef.current;
    forceRef.current = false;
    return value;
  }, []);
  const refresh = useCallback(() => {
    forceRef.current = true;
    setNonce((value) => value + 1);
  }, []);
  return { nonce, consumeForce, refresh };
}
