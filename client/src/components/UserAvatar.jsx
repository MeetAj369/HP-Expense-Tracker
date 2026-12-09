import React, { useEffect, useState } from 'react';

export const AVATAR_PRESETS = [
  { id: 'emerald', label: 'Emerald', gradient: 'from-emerald-500 to-teal-600' },
  { id: 'sky', label: 'Ocean', gradient: 'from-sky-500 to-blue-600' },
  { id: 'indigo', label: 'Indigo', gradient: 'from-indigo-500 to-violet-600' },
  { id: 'amber', label: 'Gold', gradient: 'from-amber-500 to-orange-600' },
  { id: 'rose', label: 'Rose', gradient: 'from-rose-500 to-pink-600' },
  { id: 'slate', label: 'Graphite', gradient: 'from-zinc-700 to-zinc-900' },
];

export default function UserAvatar({ user, src, size = 36, className = '' }) {
  const [imgFailed, setImgFailed] = useState(false);
  const photoUrl = src !== undefined ? src : user?.profilePhoto || '';
  const preset = AVATAR_PRESETS.find((p) => p.id === (user?.avatarPreset || 'emerald')) || AVATAR_PRESETS[0];

  useEffect(() => {
    setImgFailed(false);
  }, [photoUrl]);

  const initials = (user?.name || 'HP')
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() || 'HP';

  const sizeRem = `${(size / 16).toFixed(3)}rem`;
  const fontRem = `${(Math.max(11, Math.round(size * 0.36)) / 16).toFixed(3)}rem`;
  const pxStyle = { width: sizeRem, height: sizeRem, fontSize: fontRem };

  if (photoUrl && !imgFailed) {
    return (
      <img
        src={photoUrl}
        alt={user?.name || 'Profile'}
        onError={() => setImgFailed(true)}
        style={{ width: sizeRem, height: sizeRem }}
        className={`rounded-full object-cover shrink-0 ring-2 ring-white/80 dark:ring-zinc-800 bg-zinc-200 dark:bg-zinc-800 ${className}`}
      />
    );
  }

  return (
    <div
      style={pxStyle}
      className={`rounded-full bg-gradient-to-br ${preset.gradient} text-white font-bold flex items-center justify-center shrink-0 ring-2 ring-white/40 dark:ring-black/20 ${className}`}
    >
      {initials}
    </div>
  );
}
