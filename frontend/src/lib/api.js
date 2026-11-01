import axios from 'axios';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

/**
 * The access token lives only in memory. The refresh token is an httpOnly cookie the
 * browser sends to /auth/* automatically; JavaScript can never read it.
 */
let accessToken = null;
let onSessionExpired = () => {};

export const tokenStore = {
  get: () => accessToken,
  set: (token) => {
    accessToken = token;
  },
  clear: () => {
    accessToken = null;
  },
};

export function setSessionExpiredHandler(fn) {
  onSessionExpired = fn;
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 20_000,
  headers: { 'X-WellSphere-Client': 'web' },
});

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let refreshPromise = null;

/** Single-flight refresh: concurrent 401s share one refresh request. */
export function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const { data } = await axios.post(`${API_BASE_URL}/auth/refresh`, null, {
            withCredentials: true,
            headers: { 'X-WellSphere-Client': 'web' },
          });
          tokenStore.set(data.data.accessToken);
          return data.data;
        } catch (err) {
          // Another tab rotated the cookie at the same moment; retry once with the new cookie.
          if (err.response?.data?.code === 'REFRESH_RACE' && attempt === 0) {
            await sleep(400);
            continue;
          }
          tokenStore.clear();
          throw err;
        }
      }
      return null;
    })().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    const code = error.response?.data?.code;
    if (error.response?.status === 401 && ['TOKEN_EXPIRED', 'TOKEN_INVALID'].includes(code) && !original._retried) {
      original._retried = true;
      try {
        await refreshSession();
        return api(original);
      } catch {
        onSessionExpired();
      }
    }
    return Promise.reject(error);
  },
);

/** Extracts a human-readable message and field errors from an API error. */
export function apiError(error) {
  const data = error?.response?.data;
  if (!error?.response) return { message: 'Network error — check your connection and try again.', errors: [] };
  return { message: data?.message || 'Something went wrong', errors: data?.errors || [], code: data?.code, status: error.response.status };
}

/** Unwraps `{ success, data, meta }` responses. */
export const unwrap = (res) => res.data.data;
export const unwrapPage = (res) => ({ items: res.data.data, meta: res.data.meta });
