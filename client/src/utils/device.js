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
  const uaDataMobile = navigator.userAgentData?.mobile === true;
  const width = window.innerWidth || document.documentElement?.clientWidth || 1024;
  const maxTouch = navigator.maxTouchPoints || 0;
  const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const hasFinePointer = window.matchMedia?.('(any-pointer: fine)').matches ?? false;
  const isTouch = maxTouch > 0 || coarsePointer;
  const minScreen = Math.min(window.screen?.width || 9999, window.screen?.height || 9999);
  const isDesktopOs = /windows nt|cros/i.test(ua) || (/macintosh/i.test(ua) && maxTouch <= 1);

  // 1. Explicit mobile phone indicators (User-Agent or Client Hints)
  if (uaDataMobile) {
    return 'mobile';
  }
  if (/iphone|ipod|windows phone|iemobile|blackberry|opera mini/i.test(ua)) {
    return 'mobile';
  }
  if (/android/i.test(ua) && /mobile/i.test(ua)) {
    return 'mobile';
  }
  if (/\bmobile\b/i.test(ua) && !/ipad|tablet/i.test(ua)) {
    return 'mobile';
  }

  // 2. Hardware phone shield for Android Chrome "Desktop site" spoofing (reports Linux x86_64 & ~980px width,
  //    but stays touch-only with no fine pointer and physical screen short side <= 560px)
  if (!isDesktopOs && isTouch && !hasFinePointer && minScreen > 0 && minScreen <= 560) {
    return 'mobile';
  }

  // 3. Tablets (iPad, iPadOS masquerading as Mac without fine pointer, Android tablets)
  if (/ipad|tablet|playbook|silk/i.test(ua) || (/android/i.test(ua) && !/mobile/i.test(ua))) {
    return 'tablet';
  }
  if (/macintosh/i.test(ua) && maxTouch > 1 && !hasFinePointer) {
    return minScreen <= 560 ? 'mobile' : 'tablet';
  }
  if (!isDesktopOs && isTouch && !hasFinePointer && minScreen > 560 && minScreen <= 1024) {
    return 'tablet';
  }

  // 4. Desktop & Laptop hardware stays desktop regardless of Chrome zoom level or split-screen width
  if (isDesktopOs || hasFinePointer) {
    return 'desktop';
  }

  // 5. Fallback only for unrecognized devices without a fine pointer
  if (width < 768) {
    return 'mobile';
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
