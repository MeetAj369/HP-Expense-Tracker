const HAPTIC_PREF_KEY = 'hp_haptics_enabled';

export function isHapticsEnabled() {
  if (typeof localStorage === 'undefined') return true;
  return localStorage.getItem(HAPTIC_PREF_KEY) !== '0';
}

export function setHapticsEnabled(enabled) {
  try {
    localStorage.setItem(HAPTIC_PREF_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

export function triggerHaptic(pattern = 10) {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  if (!isHapticsEnabled()) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // ignore blocked vibration outside user gesture
  }
}

export const haptic = {
  light: () => triggerHaptic(8),
  tap: () => triggerHaptic(12),
  success: () => triggerHaptic([12, 24, 16]),
  error: () => triggerHaptic([20, 28, 20]),
};
