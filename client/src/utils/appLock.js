const PIN_PREFIX = 'hp_app_pin_v1_';
const UNLOCK_PREFIX = 'hp_pin_unlocked_';

function fallbackDigest(input) {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `f_${(hash >>> 0).toString(16)}`;
}

async function hashPin(pin, userId = 'default') {
  const payload = `hp-pin:${userId}:${String(pin || '')}`;
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    try {
      const data = new TextEncoder().encode(payload);
      const buf = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      return fallbackDigest(payload);
    }
  }
  return fallbackDigest(payload);
}

export function hasAppPin(userId) {
  if (!userId || typeof localStorage === 'undefined') return false;
  return Boolean(localStorage.getItem(`${PIN_PREFIX}${userId}`));
}

export function isAppSessionUnlocked(userId) {
  if (!userId || typeof sessionStorage === 'undefined') return false;
  return sessionStorage.getItem(`${UNLOCK_PREFIX}${userId}`) === '1';
}

export function unlockAppSession(userId) {
  try {
    if (userId) sessionStorage.setItem(`${UNLOCK_PREFIX}${userId}`, '1');
  } catch {}
}

export function lockAppSession(userId) {
  try {
    if (userId) sessionStorage.removeItem(`${UNLOCK_PREFIX}${userId}`);
  } catch {}
}

export async function setAppPin(userId, pin) {
  if (!userId || !/^\d{4}$/.test(String(pin || ''))) {
    throw new Error('PIN must be exactly 4 digits.');
  }
  const digest = await hashPin(pin, userId);
  localStorage.setItem(`${PIN_PREFIX}${userId}`, digest);
  unlockAppSession(userId);
}

export function removeAppPin(userId) {
  try {
    if (userId) {
      localStorage.removeItem(`${PIN_PREFIX}${userId}`);
      sessionStorage.removeItem(`${UNLOCK_PREFIX}${userId}`);
    }
  } catch {}
}

export async function verifyAppPin(userId, pin) {
  if (!userId || !/^\d{4}$/.test(String(pin || ''))) return false;
  const saved = localStorage.getItem(`${PIN_PREFIX}${userId}`);
  if (!saved) return true;
  const digest = await hashPin(pin, userId);
  return saved === digest;
}
