import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, apiError, unwrap, unwrapPage } from './api';

/**
 * GET helper. `paged: true` returns `{ items, meta }` for paginated endpoints.
 * Params are part of the cache key so filters/pages cache independently.
 */
export function useApi(key, url, { params, paged = false, enabled = true, ...options } = {}) {
  return useQuery({
    queryKey: params ? [...key, params] : key,
    queryFn: async () => {
      const res = await api.get(url, { params: params ? stripEmpty(params) : undefined });
      return paged ? unwrapPage(res) : unwrap(res);
    },
    enabled: Boolean(url) && enabled,
    ...options,
  });
}

/**
 * Mutation helper that toasts the server message (or `success`) and invalidates query keys.
 * `fn` receives the mutate variables and must return the axios promise.
 */
export function useAction(fn, { invalidate = [], success, silent = false, onSuccess, onError } = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars) => {
      const res = await fn(vars);
      return { data: res?.data?.data, message: res?.data?.message };
    },
    onSuccess: async (result, vars) => {
      await Promise.all(invalidate.map((queryKey) => qc.invalidateQueries({ queryKey })));
      if (!silent) toast.success(typeof success === 'function' ? success(result.data, vars) : success || result.message || 'Saved');
      onSuccess?.(result.data, vars);
    },
    onError: (err, vars) => {
      if (onError) onError(err, vars);
      else toast.error(apiError(err).message);
    },
  });
}

/** Public platform flags (announcement banner, registration, Google sign-in). Shared cache across the app. */
export function usePlatformConfig() {
  return useQuery({ queryKey: ['platform-config'], queryFn: async () => unwrap(await api.get('/platform/config')), staleTime: 5 * 60_000 });
}

function stripEmpty(params) {
  return Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null));
}

/** Converts a YYYY-MM-DD date input into a midday timestamp so it never drifts across days. */
export const dayToISO = (day) => (day ? new Date(`${day}T12:00:00`).toISOString() : undefined);

/** Converts a stored timestamp back to a YYYY-MM-DD value for date inputs (in a timezone). */
export function isoToDay(value, timeZone) {
  if (!value) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: timeZone || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(value));
}
