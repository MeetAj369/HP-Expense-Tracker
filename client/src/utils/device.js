import { useEffect, useState } from 'react';
import { Monitor, Smartphone, Tablet } from 'lucide-react';

/**
 * Detects whether the active session is running on Mobile, Tablet, or Desktop
 * using both User-Agent/touch hints and live viewport dimensions.
 */
export function detectDeviceType() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'desktop';
  }

  const ua = navigator.userAgent || '';
  const width = window.innerWidth || document.documentElement?.clientWidth || 1024;
  const maxTouch = navigator.maxTouchPoints || 0;
  const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const isTouch = maxTouch > 0 || coarsePointer;
  const minScreen = Math.min(window.screen?.width || 9999, window.screen?.height || 9999);

  // Hardware phone check FIRST so Android Chrome "Desktop site" UA spoofing (Linux x86_64) & wide viewports still resolve to mobile
  if (isTouch && minScreen > 0 && minScreen <= 560) {
    return 'mobile';
  }

  // Explicit mobile phone user-agents
  if (/iphone|ipod|windows phone|iemobile|blackberry|opera mini|mobile/i.test(ua) && !/ipad/i.test(ua)) {
    return 'mobile';
  }
  if (/android/i.test(ua) && /mobile/i.test(ua)) {
    return 'mobile';
  }

  // Tablets (iPad, iPadOS masquerading as Macintosh with touch, Android tablets)
  if (/ipad|tablet|playbook|silk/i.test(ua) || (/android/i.test(ua) && !/mobile/i.test(ua))) {
    return 'tablet';
  }
  if (/macintosh/i.test(ua) && maxTouch > 1) {
    return width < 768 ? 'mobile' : 'tablet';
  }
  if (isTouch && minScreen > 560 && minScreen <= 1024 && !/windows nt/i.test(ua)) {
    return 'tablet';
  }

  // Responsive viewport fallback (e.g. narrow screens or mobile DevTools testing)
  if (width < 768) {
    return 'mobile';
  }
  if (width < 1024 && maxTouch > 0) {
    return 'tablet';
  }

  return 'desktop';
}

export function getSystemIcon(deviceType) {
  if (deviceType === 'mobile') return Smartphone;
  if (deviceType === 'tablet') return Tablet;
  return Monitor;
}

export function useDeviceType() {
  const [deviceType, setDeviceType] = useState(detectDeviceType);

  useEffect(() => {
    const update = () => {
      const next = detectDeviceType();
      setDeviceType((prev) => (prev === next ? prev : next));
    };

    window.addEventListener('resize', update, { passive: true });
    window.addEventListener('orientationchange', update, { passive: true });
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  return deviceType;
}

export function isStandalonePwa() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.navigator?.standalone === true
  );
}

export function isIosDevice() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && (navigator.maxTouchPoints || 0) > 1);
}
