const BROWSER_PREF_KEY = 'hp_browser_notifs';
const SOUND_PREF_KEY = 'hp_notif_sound';

let sharedAudioCtx = null;
let audioUnlockInstalled = false;

export function isBrowserNotificationSupported() {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getBrowserNotificationPermission() {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  return window.Notification.permission;
}

export function isBrowserNotifsEnabledLocally() {
  return localStorage.getItem(BROWSER_PREF_KEY) !== '0';
}

export function setBrowserNotifsEnabledLocally(val) {
  localStorage.setItem(BROWSER_PREF_KEY, val ? '1' : '0');
}

export function isSoundEnabledLocally() {
  return localStorage.getItem(SOUND_PREF_KEY) !== '0';
}

export function setSoundEnabledLocally(val) {
  localStorage.setItem(SOUND_PREF_KEY, val ? '1' : '0');
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('hp-sound-pref-changed', { detail: Boolean(val) }));
  }
}

export function unlockNotificationAudio() {
  if (typeof window === 'undefined') return null;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function installAudioUnlock() {
  if (typeof window === 'undefined' || audioUnlockInstalled) return;
  audioUnlockInstalled = true;
  const unlock = () => {
    const ctx = unlockNotificationAudio();
    if (ctx && ctx.state === 'running') {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('touchstart', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    }
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('touchstart', unlock, true);
  window.addEventListener('keydown', unlock, true);
}

export async function requestBrowserNotificationPermission() {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  try {
    const res = await window.Notification.requestPermission();
    if (res === 'granted') {
      setBrowserNotifsEnabledLocally(true);
    }
    return res;
  } catch {
    return getBrowserNotificationPermission();
  }
}

export function playNotificationChime({ force = false } = {}) {
  if (typeof window === 'undefined') return false;
  if (!force && !isSoundEnabledLocally()) return false;
  try {
    const ctx = unlockNotificationAudio();
    if (!ctx) return false;
    const playNotes = () => {
      const now = ctx.currentTime + 0.01;
      const playTone = (freq, startOffset, duration, peakGain) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + startOffset);
        gain.gain.setValueAtTime(0.0001, now + startOffset);
        gain.gain.linearRampToValueAtTime(peakGain, now + startOffset + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + duration + 0.02);
      };

      playTone(880, 0, 0.16, 0.22);
      playTone(1318.5, 0.09, 0.28, 0.2);
    };

    if (ctx.state === 'suspended') {
      ctx.resume().then(playNotes).catch(() => {});
    } else {
      playNotes();
    }
    return true;
  } catch {
    return false;
  }
}

export async function pushDeviceNotification({ title, body, url = '/', tag }) {
  if (!isBrowserNotificationSupported()) return { ok: false, reason: 'unsupported' };
  if (window.Notification.permission !== 'granted') {
    return { ok: false, reason: window.Notification.permission };
  }
  if (!isBrowserNotifsEnabledLocally()) return { ok: false, reason: 'muted' };

  const base = import.meta.env.BASE_URL || '/';
  const absUrl = (rel) => {
    try {
      return new URL(`${base}${rel}`, window.location.origin).href;
    } catch {
      return `${base}${rel}`;
    }
  };

  const options = {
    body,
    icon: absUrl('icons/icon-192.png'),
    badge: absUrl('icons/favicon-32.png'),
    tag: tag || `hp-${Date.now()}`,
    data: { url },
    renotify: Boolean(tag),
  };

  // Prefer ServiceWorker showNotification on mobile PWAs when controlling, with safe fallback to window.Notification
  if ('serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && reg.active && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return { ok: true, via: 'sw' };
      }
    } catch {
      // fall through cleanly to window.Notification
    }
  }

  try {
    const n = new window.Notification(title, options);
    n.onclick = () => {
      window.focus();
      if (url && url.startsWith('/')) {
        window.history.pushState({}, '', `${base.replace(/\/$/, '')}${url}`);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
      n.close();
    };
    return { ok: true, via: 'window' };
  } catch {
    return { ok: false, reason: 'error' };
  }
}

export function isWebPushSupported() {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function getUserTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
  } catch {
    return 'Asia/Kolkata';
  }
}

export async function subscribeToWebPush(apiFetch) {
  if (!isWebPushSupported()) return { ok: false, reason: 'unsupported' };
  if (window.Notification.permission !== 'granted') {
    const perm = await requestBrowserNotificationPermission();
    if (perm !== 'granted') return { ok: false, reason: perm };
  }
  try {
    const reg = await navigator.serviceWorker.ready;
    const keyRes = await apiFetch('/api/users/push/public-key');
    const publicKey = keyRes?.data?.publicKey;
    if (!publicKey) return { ok: false, reason: 'no-server-key' };

    let subscription = await reg.pushManager.getSubscription();
    if (!subscription) {
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }
    const saveRes = await apiFetch('/api/users/push/subscribe', {
      method: 'POST',
      body: {
        subscription: subscription.toJSON(),
        timezone: getUserTimezone(),
      },
    });
    setBrowserNotifsEnabledLocally(true);
    return { ok: true, subscribedCount: saveRes?.data?.subscribedCount || 1 };
  } catch (err) {
    return { ok: false, reason: err?.message || 'subscribe-error' };
  }
}

export async function unsubscribeFromWebPush(apiFetch) {
  if (!isWebPushSupported()) return { ok: true };
  try {
    const reg = await navigator.serviceWorker.ready;
    const subscription = await reg.pushManager.getSubscription();
    if (subscription) {
      const endpoint = subscription.endpoint;
      await subscription.unsubscribe().catch(() => {});
      await apiFetch('/api/users/push/subscribe', { method: 'DELETE', body: { endpoint } }).catch(() => {});
    }
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export async function syncExistingPushSubscription(apiFetch) {
  if (!isWebPushSupported()) return;
  if (window.Notification.permission !== 'granted' || !isBrowserNotifsEnabledLocally()) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const existing = await reg.pushManager.getSubscription();
    if (existing) {
      await apiFetch('/api/users/push/subscribe', {
        method: 'POST',
        body: { subscription: existing.toJSON(), timezone: getUserTimezone() },
      });
    } else {
      await subscribeToWebPush(apiFetch);
    }
  } catch {
    // non-blocking background sync
  }
}

export function formatTimeAgo(dateStr) {
  if (!dateStr) return '';
  const diffSec = Math.max(0, Math.round((Date.now() - new Date(dateStr).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}
