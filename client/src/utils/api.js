import { clearPreviewSandboxDb, getStaticExportBlob, handleStaticRequest, resetPreviewSandboxDb } from './staticEngine';

const TOKEN_KEY = 'hp_auth_token';
const PREVIEW_KEY = 'hp_guest_preview';
const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const isGithubPages = typeof window !== 'undefined' && window.location.hostname.endsWith('github.io');
let forceStatic =
  import.meta.env.VITE_STATIC_DEMO === 'true' ||
  (!API_BASE && isGithubPages);

export function isStaticMode() {
  return forceStatic;
}

export function isPreviewMode() {
  return typeof localStorage !== 'undefined' && localStorage.getItem(PREVIEW_KEY) === '1';
}

export function setPreviewMode(enabled, { resetData = false } = {}) {
  try {
    if (enabled) {
      localStorage.setItem(PREVIEW_KEY, '1');
      if (resetData) return resetPreviewSandboxDb();
    } else {
      localStorage.removeItem(PREVIEW_KEY);
      clearPreviewSandboxDb();
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setStoredToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function apiFetch(url, options = {}) {
  if (forceStatic || isPreviewMode()) {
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

export function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Delay revoke so Android Chrome, iOS Safari & standalone PWAs finish reading the blob
  setTimeout(() => URL.revokeObjectURL(url), 15_000);
}

export async function downloadExportFile(format, filename, { year = null } = {}) {
  let blob;
  if (forceStatic || isPreviewMode()) {
    blob = getStaticExportBlob(format, { year });
  } else {
    const qs = year ? `?year=${encodeURIComponent(year)}` : '';
    const res = await fetch(`${API_BASE}/api/transactions/export/${format}${qs}`, {
      headers: { Authorization: `Bearer ${getStoredToken()}` },
    });
    if (!res.ok) throw new Error('Export failed');
    blob = await res.blob();
  }
  triggerBlobDownload(blob, filename);
}
