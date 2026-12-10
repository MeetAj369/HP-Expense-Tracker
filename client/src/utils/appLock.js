import { isIosDevice } from './device';

const PIN_PREFIX = 'hp_app_pin_v1_';
const BIO_PREFIX = 'hp_app_bio_v1_';
const UNLOCK_PREFIX = 'hp_pin_unlocked_';

function fallbackDigest(input) {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `f_${(hash >>> 0).toString(16)}`;
}

function getRpId() {
  if (typeof window === 'undefined') return 'localhost';
  return window.location.hostname || 'localhost';
}

function getBioStorageKey(userId) {
  return `${BIO_PREFIX}${userId}_${getRpId()}`;
}

export function toBase64Url(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function fromBase64Url(str) {
  const normalized = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  const binary = atob(normalized + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function randomBytes(length = 32) {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytes;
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

export function getBiometricLabel() {
  if (typeof navigator === 'undefined') return 'Device Biometrics';
  if (isIosDevice()) return 'Face ID / Touch ID';
  const ua = navigator.userAgent || '';
  if (/android/i.test(ua)) return 'Fingerprint / Face Unlock';
  if (/windows nt/i.test(ua)) return 'Windows Hello';
  if (/macintosh/i.test(ua)) return 'Touch ID';
  return 'Device Biometrics';
}

export async function isBiometricSupported() {
  if (typeof window === 'undefined' || !window.isSecureContext) return false;
  if (!window.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable) return false;
  try {
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export function hasAppPin(userId) {
  if (!userId || typeof localStorage === 'undefined') return false;
  return Boolean(localStorage.getItem(`${PIN_PREFIX}${userId}`));
}

export function hasBiometricLock(userId) {
  if (!userId || typeof localStorage === 'undefined') return false;
  try {
    const raw = localStorage.getItem(getBioStorageKey(userId));
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return Boolean(parsed?.credId);
  } catch {
    return false;
  }
}

export function isAppLockConfigured(userId) {
  return hasAppPin(userId) || hasBiometricLock(userId);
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
      if (!hasBiometricLock(userId)) {
        sessionStorage.removeItem(`${UNLOCK_PREFIX}${userId}`);
      }
    }
  } catch {}
}

export function removeBiometricLock(userId) {
  try {
    if (userId) {
      localStorage.removeItem(getBioStorageKey(userId));
      if (!hasAppPin(userId)) {
        sessionStorage.removeItem(`${UNLOCK_PREFIX}${userId}`);
      }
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

export async function enrollBiometricLock(user) {
  if (!user?.id) throw new Error('Sign in required before enabling biometrics.');
  const supported = await isBiometricSupported();
  if (!supported || !navigator.credentials?.create) {
    throw new Error('Platform biometrics are not available on this device/browser.');
  }

  const rpId = getRpId();
  const challenge = randomBytes(32);
  const userHandle = randomBytes(32);

  try {
    const credential = await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: {
          id: rpId,
          name: 'HP Personal Expense Tracker',
        },
        user: {
          id: userHandle,
          name: user.email || String(user.id),
          displayName: user.name || 'HP Tracker User',
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60000,
        attestation: 'none',
      },
    });

    if (!credential?.rawId) {
      throw new Error('Could not register device biometrics.');
    }

    localStorage.setItem(
      getBioStorageKey(user.id),
      JSON.stringify({
        credId: toBase64Url(credential.rawId),
        rpId,
        label: getBiometricLabel(),
        enrolledAt: Date.now(),
      })
    );
    unlockAppSession(user.id);
    return getBiometricLabel();
  } catch (err) {
    if (err?.name === 'NotAllowedError') {
      throw new Error('Biometric setup was cancelled or timed out.');
    }
    throw new Error(err?.message || 'Unable to set up biometrics on this device.');
  }
}

export function validateWebAuthnAssertion({ assertion, expectedChallengeB64, expectedOrigin, expectedCredId }) {
  if (!assertion?.response?.clientDataJSON || !assertion?.response?.authenticatorData) {
    return false;
  }
  if (expectedCredId && assertion.rawId && toBase64Url(assertion.rawId) !== expectedCredId) {
    return false;
  }
  try {
    const clientJsonStr = new TextDecoder().decode(new Uint8Array(assertion.response.clientDataJSON));
    const clientData = JSON.parse(clientJsonStr);
    if (clientData.type !== 'webauthn.get') return false;
    if (clientData.challenge !== expectedChallengeB64) return false;
    if (expectedOrigin && clientData.origin !== expectedOrigin) return false;

    const authBytes = new Uint8Array(assertion.response.authenticatorData);
    if (authBytes.length < 33) return false;
    const flags = authBytes[32];
    const userPresent = Boolean(flags & 0x01);
    const userVerified = Boolean(flags & 0x04);
    return userPresent && userVerified;
  } catch {
    return false;
  }
}

export async function verifyBiometricLock(userId) {
  if (!userId || !navigator.credentials?.get) {
    throw new Error('Biometrics not available on this browser.');
  }
  let stored = null;
  try {
    stored = JSON.parse(localStorage.getItem(getBioStorageKey(userId)) || 'null');
  } catch {}
  if (!stored?.credId) {
    throw new Error('No biometric key enrolled on this device.');
  }

  const challenge = randomBytes(32);
  const expectedChallengeB64 = toBase64Url(challenge);

  try {
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        rpId: stored.rpId || getRpId(),
        allowCredentials: [
          {
            type: 'public-key',
            id: fromBase64Url(stored.credId),
            transports: ['internal'],
          },
        ],
        userVerification: 'required',
        timeout: 60000,
      },
    });

    const valid = validateWebAuthnAssertion({
      assertion,
      expectedChallengeB64,
      expectedOrigin: typeof window !== 'undefined' ? window.location.origin : '',
      expectedCredId: stored.credId,
    });

    if (valid) {
      unlockAppSession(userId);
      return true;
    }
    return false;
  } catch (err) {
    if (err?.name === 'NotAllowedError') {
      throw new Error('Biometric verification cancelled. Use PIN or try again.');
    }
    throw new Error(err?.message || 'Biometric unlock failed.');
  }
}
