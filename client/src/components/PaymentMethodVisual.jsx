import React, { useId } from 'react';

export function getPaymentMethodMeta(methodOrName, iconFallback = '') {
  const rawName = (typeof methodOrName === 'string' ? methodOrName : methodOrName?.name || '').toLowerCase();
  const icon = (typeof methodOrName === 'object' ? methodOrName?.icon || iconFallback : iconFallback).toLowerCase();

  // Check explicit name keywords first (order matters: compound 'credit card upi' BEFORE 'upi' or 'credit'; 'auto debit' before 'debit')
  if (
    (rawName.includes('credit') && rawName.includes('upi')) ||
    rawName.includes('rupay upi') ||
    rawName.includes('cc upi') ||
    rawName.includes('rupay credit')
  ) {
    return { kind: 'creditupi', tagline: 'RuPay CC on UPI', barColor: 'from-indigo-600 via-orange-500 to-emerald-500' };
  }
  if (rawName.includes('auto') || rawName.includes('mandate') || rawName.includes('ecs') || rawName.includes('recurring')) {
    return { kind: 'autodebit', tagline: 'e-Mandate / ECS', barColor: 'from-purple-500 to-indigo-600' };
  }
  if (rawName.includes('upi') || rawName.includes('gpay') || rawName.includes('phonepe') || rawName.includes('paytm') || rawName.includes('bhim')) {
    return { kind: 'upi', tagline: 'Instant QR / VPA', barColor: 'from-orange-500 to-emerald-500' };
  }
  if (rawName.includes('cash')) {
    return { kind: 'cash', tagline: 'Physical Notes', barColor: 'from-emerald-500 to-green-600' };
  }
  if (rawName.includes('debit') || rawName.includes('atm')) {
    return { kind: 'debit', tagline: 'Bank Tap / PIN', barColor: 'from-sky-500 to-indigo-600' };
  }
  if (rawName.includes('credit') || rawName.includes('visa') || rawName.includes('mastercard') || rawName.includes('amex')) {
    return { kind: 'credit', tagline: 'Revolving Credit', barColor: 'from-violet-600 to-amber-500' };
  }
  if (rawName.includes('bank transfer') || rawName.includes('neft') || rawName.includes('imps') || rawName.includes('rtgs')) {
    return { kind: 'bank', tagline: 'NEFT / IMPS Rail', barColor: 'from-indigo-500 to-blue-600' };
  }
  if (rawName.includes('net banking') || rawName.includes('netbanking')) {
    return { kind: 'netbank', tagline: 'Web Banking', barColor: 'from-cyan-500 to-sky-600' };
  }
  if (rawName.includes('wallet')) {
    return { kind: 'wallet', tagline: 'Digital Balance', barColor: 'from-teal-500 to-emerald-600' };
  }
  if (rawName.includes('cheque') || rawName.includes('check')) {
    return { kind: 'cheque', tagline: 'Bank Leaf / Draft', barColor: 'from-amber-500 to-yellow-600' };
  }

  // Fallback by icon when custom name doesn't match keyword above
  if (icon === 'smartphone') return { kind: 'upi', tagline: 'Instant QR / VPA', barColor: 'from-orange-500 to-emerald-500' };
  if (icon === 'banknote') return { kind: 'cash', tagline: 'Physical Notes', barColor: 'from-emerald-500 to-green-600' };
  if (icon === 'credit-card') return { kind: 'debit', tagline: 'Card Payment', barColor: 'from-sky-500 to-indigo-600' };
  if (icon === 'landmark') return { kind: 'bank', tagline: 'NEFT / IMPS Rail', barColor: 'from-indigo-500 to-blue-600' };
  if (icon === 'globe') return { kind: 'netbank', tagline: 'Web Banking', barColor: 'from-cyan-500 to-sky-600' };
  if (icon === 'wallet') return { kind: 'wallet', tagline: 'Digital Balance', barColor: 'from-teal-500 to-emerald-600' };
  if (icon === 'repeat') return { kind: 'autodebit', tagline: 'e-Mandate / ECS', barColor: 'from-purple-500 to-indigo-600' };
  if (icon === 'file-text') return { kind: 'cheque', tagline: 'Bank Leaf / Draft', barColor: 'from-amber-500 to-yellow-600' };

  return {
    kind: 'other',
    tagline: 'Custom Channel',
    barColor: 'from-zinc-500 to-slate-600',
  };
}

function CreditCardUpiArtwork({ className }) {
  const gradId = useId();
  return (
    <svg viewBox="0 0 44 30" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="44" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0f172a" />
          <stop offset="55%" stopColor="#1e3a8a" />
          <stop offset="100%" stopColor="#065f46" />
        </linearGradient>
      </defs>
      <rect x="2" y="3" width="40" height="24" rx="4.5" fill={`url(#${gradId})`} />
      {/* Gold EMV Chip */}
      <rect x="6" y="8" width="8" height="6" rx="1.2" fill="#fbbf24" />
      <path d="M8.8 8V14M11.2 8V14M6 11H14" stroke="#b45309" strokeWidth="0.65" />
      {/* UPI Twin Chevrons */}
      <path d="M22.5 8.5L26.5 12.5L22.5 16.5" stroke="#fb923c" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M26.5 8.5L30.5 12.5L26.5 16.5" stroke="#34d399" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      {/* Text Label */}
      <text x="6.5" y="22.8" fill="#e2e8f0" fontSize="5" fontWeight="800" fontFamily="system-ui, sans-serif">
        RuPay
      </text>
      <text x="38" y="22.8" textAnchor="end" fill="#6ee7b7" fontSize="5.4" fontWeight="800" fontFamily="system-ui, sans-serif">
        UPI
      </text>
    </svg>
  );
}

function UpiArtwork({ className }) {
  return (
    <svg viewBox="0 0 44 30" className={className} fill="none" aria-hidden="true">
      <rect width="44" height="30" rx="6" className="fill-white dark:fill-zinc-900 stroke-zinc-200 dark:stroke-zinc-700" strokeWidth="1" />
      <path d="M12 7L20 15L12 23" stroke="#f97316" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M19 7L27 15L19 23" stroke="#10b981" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <text x="29" y="18.5" className="fill-zinc-800 dark:fill-zinc-100" fontSize="6.5" fontWeight="800" fontFamily="system-ui, sans-serif">
        UPI
      </text>
    </svg>
  );
}

function CashArtwork({ className }) {
  return (
    <svg viewBox="0 0 44 30" className={className} fill="none" aria-hidden="true">
      <rect x="2" y="4" width="40" height="22" rx="4" fill="#16a34a" />
      <rect x="4.5" y="6.5" width="35" height="17" rx="2.5" stroke="#bbf7d0" strokeWidth="1" strokeOpacity="0.65" />
      <circle cx="22" cy="15" r="5.5" fill="#15803d" stroke="#dcfce7" strokeWidth="1" strokeOpacity="0.8" />
      <text x="22" y="18" textAnchor="middle" fill="#ecfdf5" fontSize="8.5" fontWeight="800" fontFamily="system-ui, sans-serif">
        ₹
      </text>
      <circle cx="9.5" cy="10.5" r="1.4" fill="#bbf7d0" fillOpacity="0.7" />
      <circle cx="34.5" cy="19.5" r="1.4" fill="#bbf7d0" fillOpacity="0.7" />
    </svg>
  );
}

function CreditCardArtwork({ className }) {
  const gradId = useId();
  return (
    <svg viewBox="0 0 44 30" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="44" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1e1b4b" />
          <stop offset="60%" stopColor="#312e81" />
          <stop offset="100%" stopColor="#581c87" />
        </linearGradient>
      </defs>
      <rect x="2" y="3" width="40" height="24" rx="4.5" fill={`url(#${gradId})`} />
      {/* Gold EMV Chip */}
      <rect x="6.5" y="9.5" width="8.5" height="6.5" rx="1.4" fill="#fbbf24" />
      <path d="M9.5 9.5V16M12 9.5V16M6.5 12.8H15" stroke="#b45309" strokeWidth="0.7" />
      {/* Contactless Waves */}
      <path d="M18.5 11.2C19.6 12.2 19.6 13.8 18.5 14.8" stroke="#e0e7ff" strokeWidth="1.1" strokeLinecap="round" strokeOpacity="0.75" />
      <path d="M20.5 9.8C22.2 11.5 22.2 14.5 20.5 16.2" stroke="#e0e7ff" strokeWidth="1.1" strokeLinecap="round" strokeOpacity="0.5" />
      {/* Network Circles */}
      <circle cx="31.5" cy="21" r="3.4" fill="#ef4444" fillOpacity="0.9" />
      <circle cx="35.3" cy="21" r="3.4" fill="#f59e0b" fillOpacity="0.85" />
      <rect x="6.5" y="20" width="14" height="2" rx="1" fill="#c7d2fe" fillOpacity="0.45" />
    </svg>
  );
}

function DebitCardArtwork({ className }) {
  const gradId = useId();
  return (
    <svg viewBox="0 0 44 30" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="44" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0284c7" />
          <stop offset="100%" stopColor="#0f766e" />
        </linearGradient>
      </defs>
      <rect x="2" y="3" width="40" height="24" rx="4.5" fill={`url(#${gradId})`} />
      <rect x="6.5" y="9.5" width="8.5" height="6.5" rx="1.4" fill="#e2e8f0" />
      <path d="M9.5 9.5V16M12 9.5V16M6.5 12.8H15" stroke="#64748b" strokeWidth="0.7" />
      <path d="M18.5 11.2C19.6 12.2 19.6 13.8 18.5 14.8" stroke="#ffffff" strokeWidth="1.1" strokeLinecap="round" strokeOpacity="0.8" />
      <rect x="6.5" y="20" width="16" height="2" rx="1" fill="#ffffff" fillOpacity="0.5" />
      <text x="37.5" y="23" textAnchor="end" fill="#ffffff" fontSize="5.2" fontWeight="800" fontFamily="system-ui, sans-serif">
        DEBIT
      </text>
    </svg>
  );
}

function BankArtwork({ className }) {
  return (
    <svg viewBox="0 0 44 30" className={className} fill="none" aria-hidden="true">
      <rect x="2" y="3" width="40" height="24" rx="5" fill="#4f46e5" fillOpacity="0.12" stroke="#6366f1" strokeOpacity="0.35" />
      <path d="M22 7L33 12H11L22 7Z" fill="#4f46e5" />
      <rect x="13" y="13.5" width="2.5" height="7.5" rx="0.6" fill="#6366f1" />
      <rect x="20.75" y="13.5" width="2.5" height="7.5" rx="0.6" fill="#6366f1" />
      <rect x="28.5" y="13.5" width="2.5" height="7.5" rx="0.6" fill="#6366f1" />
      <rect x="10.5" y="22" width="23" height="2" rx="1" fill="#4338ca" />
    </svg>
  );
}

function NetBankArtwork({ className }) {
  return (
    <svg viewBox="0 0 44 30" className={className} fill="none" aria-hidden="true">
      <rect x="2" y="3" width="40" height="24" rx="5" fill="#0ea5e9" fillOpacity="0.12" stroke="#0284c7" strokeOpacity="0.35" />
      <circle cx="22" cy="15" r="7.5" stroke="#0284c7" strokeWidth="1.6" />
      <ellipse cx="22" cy="15" rx="3.4" ry="7.5" stroke="#0ea5e9" strokeWidth="1.2" />
      <path d="M14.8 15H29.2" stroke="#0284c7" strokeWidth="1.2" />
      <circle cx="31.5" cy="9.5" r="3" fill="#10b981" />
      <path d="M30.2 9.5L31.1 10.4L32.8 8.6" stroke="#ffffff" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function WalletArtwork({ className }) {
  return (
    <svg viewBox="0 0 44 30" className={className} fill="none" aria-hidden="true">
      <rect x="6" y="4.5" width="26" height="10" rx="2.5" fill="#10b981" />
      <rect x="4" y="8" width="34" height="17.5" rx="4" fill="#0f766e" />
      <rect x="27" y="13.5" width="12.5" height="6.5" rx="2.2" fill="#14b8a6" stroke="#ccfbf1" strokeWidth="0.9" />
      <circle cx="31.5" cy="16.75" r="1.3" fill="#ffffff" />
    </svg>
  );
}

function AutoDebitArtwork({ className }) {
  return (
    <svg viewBox="0 0 44 30" className={className} fill="none" aria-hidden="true">
      <rect x="2" y="3" width="40" height="24" rx="5" fill="#8b5cf6" fillOpacity="0.12" stroke="#7c3aed" strokeOpacity="0.35" />
      <path d="M15.5 14A6.5 6.5 0 0 1 26.8 10.3L28 9" stroke="#7c3aed" strokeWidth="2" strokeLinecap="round" />
      <path d="M28.5 16A6.5 6.5 0 0 1 17.2 19.7L16 21" stroke="#a855f7" strokeWidth="2" strokeLinecap="round" />
      <path d="M23 11.5L20 15.5H23L21 19L24.5 14.5H21.5L23 11.5Z" fill="#7c3aed" />
    </svg>
  );
}

function ChequeArtwork({ className }) {
  return (
    <svg viewBox="0 0 44 30" className={className} fill="none" aria-hidden="true">
      <rect x="3" y="5" width="38" height="20" rx="3" fill="#fef3c7" stroke="#d97706" strokeWidth="1" />
      <path d="M6.5 10L11 5.5M9.5 10L14 5.5" stroke="#b45309" strokeWidth="1" />
      <line x1="8" y1="14.5" x2="34" y2="14.5" stroke="#92400e" strokeWidth="1" strokeOpacity="0.45" />
      <line x1="8" y1="19" x2="22" y2="19" stroke="#92400e" strokeWidth="1" strokeOpacity="0.45" />
      <rect x="27" y="17.5" width="10" height="4" rx="1" fill="#fde68a" stroke="#b45309" strokeWidth="0.7" />
    </svg>
  );
}

function OtherArtwork({ className }) {
  return (
    <svg viewBox="0 0 44 30" className={className} fill="none" aria-hidden="true">
      <rect x="2" y="3" width="40" height="24" rx="5" className="fill-zinc-100 dark:fill-zinc-800 stroke-zinc-300 dark:stroke-zinc-700" strokeWidth="1" />
      <circle cx="15" cy="15" r="2.2" className="fill-zinc-500" />
      <circle cx="22" cy="15" r="2.2" className="fill-zinc-500" />
      <circle cx="29" cy="15" r="2.2" className="fill-zinc-500" />
    </svg>
  );
}

const ARTWORK_MAP = {
  creditupi: CreditCardUpiArtwork,
  upi: UpiArtwork,
  cash: CashArtwork,
  credit: CreditCardArtwork,
  debit: DebitCardArtwork,
  bank: BankArtwork,
  netbank: NetBankArtwork,
  wallet: WalletArtwork,
  autodebit: AutoDebitArtwork,
  cheque: ChequeArtwork,
  other: OtherArtwork,
};

export default function PaymentMethodVisual({ method, name = '', icon = '', size = 'md', className = '' }) {
  const { kind } = getPaymentMethodMeta(method || name, icon);
  const Art = ARTWORK_MAP[kind] || OtherArtwork;
  const sizeClass =
    size === 'xs'
      ? 'w-5 h-3.5'
      : size === 'sm'
        ? 'w-6 h-4'
        : size === 'lg'
          ? 'w-12 h-8'
          : 'w-9 h-6';

  return <Art className={`shrink-0 inline-block ${sizeClass} ${className}`} />;
}
