import { getStaticExportBlob, handleStaticRequest } from './staticEngine';

const TOKEN_KEY = 'hp_auth_token';
const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const isGithubPages = typeof window !== 'undefined' && window.location.hostname.endsWith('github.io');
let forceStatic =
  import.meta.env.VITE_STATIC_DEMO === 'true' ||
  (!API_BASE && isGithubPages);

export function isStaticMode() {
  return forceStatic;
}

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setStoredToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function apiFetch(url, options = {}) {
  if (forceStatic) {
    const res = await handleStaticRequest(url, options);
    if (typeof window !== 'undefined' && Array.isArray(res?.notifications) && res.notifications.length > 0) {
      window.dispatchEvent(new CustomEvent('hp-notifications-arrived', { detail: res.notifications }));
    }
    return res;
  }

  const token = getStoredToken();
  const headers = {
    ...(options.body && !(options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  try {
    const res = await fetch(`${API_BASE}${url}`, {
      ...options,
      headers,
      body:
        options.body && typeof options.body !== 'string' && !(options.body instanceof FormData)
          ? JSON.stringify(options.body)
          : options.body,
    });

    const contentType = res.headers.get('content-type') || '';
    if (res.status === 404 && !contentType.includes('application/json')) {
      forceStatic = true;
      return handleStaticRequest(url, options);
    }

    if (contentType.includes('application/json')) {
      const data = await res.json();
      if (!res.ok) {
        const error = new Error(data.message || `Request failed (${res.status})`);
        error.status = res.status;
        throw error;
      }
      if (typeof window !== 'undefined' && Array.isArray(data?.notifications) && data.notifications.length > 0) {
        window.dispatchEvent(new CustomEvent('hp-notifications-arrived', { detail: data.notifications }));
      }
      return data;
    }

    if (!res.ok) {
      throw new Error(`Request failed (${res.status})`);
    }
    return res;
  } catch (err) {
    if (!API_BASE && isGithubPages && !err.status) {
      forceStatic = true;
      return handleStaticRequest(url, options);
    }
    throw err;
  }
}

export async function downloadExportFile(format, filename) {
  let blob;
  if (forceStatic) {
    blob = getStaticExportBlob(format);
  } else {
    const res = await fetch(`${API_BASE}/api/transactions/export/${format}`, {
      headers: { Authorization: `Bearer ${getStoredToken()}` },
    });
    if (!res.ok) throw new Error('Export failed');
    blob = await res.blob();
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
