import AsyncStorage from '@react-native-async-storage/async-storage';
import {API_CONFIG} from './config';
import {storeSession, clearSession} from './session';

let refreshPromise: Promise<boolean> | null = null;

export const refreshAccessToken = async (): Promise<boolean> => {
  if (refreshPromise) {
    return refreshPromise;
  }
  refreshPromise = (async () => {
    try {
      const refreshTokenValue = await AsyncStorage.getItem('refreshToken');
      if (!refreshTokenValue) return false;
      const response = await fetch(`${API_CONFIG.AUTH_BASE_URL}/auth/v1/refreshToken`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({token: refreshTokenValue}),
      });
      if (!response.ok) return false;
      const data = await response.json();
      if (!data['accessToken']) return false;
      await storeSession({
        userId: data['userId'],
        accessToken: data['accessToken'],
        refreshToken: data['token'] || refreshTokenValue,
      });
      return true;
    } catch {
      return false;
    } finally {
      // Allow next refresh after this one settles
      setTimeout(() => {
        refreshPromise = null;
      }, 500);
    }
  })();
  return refreshPromise;
};

const rawFetch = async (url: string, options: RequestInit = {}): Promise<Response> => {
  const accessToken = await AsyncStorage.getItem('accessToken');
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  return fetch(url, {...options, headers});
};

/** Authenticated fetch that silently refreshes the JWT access token (1-min lifetime) on 401/403 and retries once. */
export const authFetch = async (url: string, options: RequestInit = {}): Promise<Response> => {
  let response = await rawFetch(url, options);
  if ((response.status === 401 || response.status === 403) && !url.includes('/auth/v1/')) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      response = await rawFetch(url, options);
    } else {
      await clearSession();
    }
  }
  return response;
};

export const readJson = async (response: Response): Promise<any> => {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};
