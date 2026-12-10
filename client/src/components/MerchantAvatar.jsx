import React from 'react';
import DynamicIcon from './DynamicIcon';
import { matchMerchantBrand } from '../utils/merchantBrand';

export default function MerchantAvatar({ tx, sizeClass = 'w-10 h-10' }) {
  const brand = tx?.type !== 'transfer' ? matchMerchantBrand(tx) : null;

  if (brand) {
    return (
      <div
        className={`${sizeClass} rounded-full flex items-center justify-center shrink-0 font-display font-extrabold text-[11px] tracking-tight shadow-xs ring-1 ring-inset ring-black/10 dark:ring-white/15`}
        style={{ backgroundColor: brand.bg, color: brand.fg }}
        title={brand.name}
      >
        {brand.abbr}
      </div>
    );
  }

  const badgeColor =
    tx?.type === 'income'
      ? '#10b981'
      : tx?.type === 'transfer'
        ? '#4c6fff'
        : tx?.categoryId?.color || '#059669';

  return (
    <div
      className={`${sizeClass} rounded-full flex items-center justify-center text-white shrink-0 font-bold text-sm`}
      style={{ backgroundColor: badgeColor }}
    >
      <DynamicIcon name={tx?.categoryId?.icon || (tx?.type === 'transfer' ? 'repeat' : 'tag')} className="w-4 h-4" />
    </div>
  );
}
