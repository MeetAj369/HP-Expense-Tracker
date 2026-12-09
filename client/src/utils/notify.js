const BROWSER_PREF_KEY = 'hp_browser_notifs';
const SOUND_PREF_KEY = 'hp_notif_sound';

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

export function playNotificationChime() {
  if (typeof window === 'undefined' || !isSoundEnabledLocally()) return;
  try {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(660, now);
    osc1.frequency.exponentialRampToValueAtTime(880, now + 0.11);
    gain1.gain.setValueAtTime(0.06, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.23);

    setTimeout(() => ctx.close().catch(() => {}), 350);
  } catch {
    // ignore audio autoplay restrictions
  }
}

export async function pushDeviceNotification({ title, body, url = '/', tag }) {
  if (!isBrowserNotificationSupported()) return false;
  if (window.Notification.permission !== 'granted') return false;
  if (!isBrowserNotifsEnabledLocally()) return false;

  const base = import.meta.env.BASE_URL || '/';
  const options = {
    body,
    icon: `${base}icons/icon-192.png`,
    badge: `${base}icons/favicon-32.png`,
    tag: tag || `hp-${Date.now()}`,
    data: { url },
    renotify: Boolean(tag),
  };

  try {
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return true;
      }
    }
    const n = new window.Notification(title, options);
    n.onclick = () => {
      window.focus();
      if (url && url.startsWith('/')) {
        window.history.pushState({}, '', `${base.replace(/\/$/, '')}${url}`);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
      n.close();
    };
    return true;
  } catch {
    return false;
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
