import React, { useEffect, useRef, useState } from 'react';
import { Camera, Upload, Trash2, RotateCw, ZoomIn, Check, X } from 'lucide-react';
import UserAvatar, { AVATAR_PRESETS } from './UserAvatar';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../utils/api';

function renderCroppedAvatar({ imgEl, zoom, offsetX, offsetY, rotationDeg }) {
  const SIZE = 256;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.clearRect(0, 0, SIZE, SIZE);
  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, SIZE, SIZE);

  const iw = imgEl.naturalWidth || imgEl.width;
  const ih = imgEl.naturalHeight || imgEl.height;
  const isRotated = Math.abs(rotationDeg) % 180 === 90;
  const effW = isRotated ? ih : iw;
  const effH = isRotated ? iw : ih;
  const baseScale = Math.max(SIZE / effW, SIZE / effH) * zoom;

  ctx.save();
  ctx.translate(SIZE / 2 + offsetX * (SIZE * 0.35), SIZE / 2 + offsetY * (SIZE * 0.35));
  ctx.rotate((rotationDeg * Math.PI) / 180);
  ctx.scale(baseScale, baseScale);
  ctx.drawImage(imgEl, -iw / 2, -ih / 2);
  ctx.restore();

  const webp = canvas.toDataURL('image/webp', 0.86);
  if (webp.startsWith('data:image/webp')) return webp;
  return canvas.toDataURL('image/jpeg', 0.85);
}

export default function ProfilePhotoEditor() {
  const { user, setUser } = useAuth();
  const toast = useToast();

  const [saving, setSaving] = useState(false);
  const [cropSrc, setCropSrc] = useState('');
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [rotation, setRotation] = useState(0);
  const [previewDataUrl, setPreviewDataUrl] = useState('');
  const imgRef = useRef(null);

  const handleFilePick = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file (PNG, JPG, WebP).');
      return;
    }
    if (file.size > 12_000_000) {
      toast.error('Please pick an image smaller than 12 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setCropSrc(String(reader.result || ''));
      setZoom(1);
      setOffsetX(0);
      setOffsetY(0);
      setRotation(0);
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    if (!cropSrc || !imgRef.current) return;
    const imgEl = imgRef.current;
    const update = () => {
      if (imgEl.complete && imgEl.naturalWidth > 0) {
        setPreviewDataUrl(
          renderCroppedAvatar({
            imgEl,
            zoom,
            offsetX,
            offsetY,
            rotationDeg: rotation,
          })
        );
      }
    };
    if (imgEl.complete) update();
    imgEl.onload = update;
  }, [cropSrc, zoom, offsetX, offsetY, rotation]);

  const handleSavePhoto = async () => {
    if (!previewDataUrl) return;
    setSaving(true);
    try {
      const res = await apiFetch('/api/users/profile', {
        method: 'PATCH',
        body: { profilePhoto: previewDataUrl },
      });
      setUser(res.data);
      setCropSrc('');
      setPreviewDataUrl('');
      toast.success('Profile photo updated');
    } catch (err) {
      toast.error(err.message || 'Could not save photo');
    } finally {
      setSaving(false);
    }
  };

  const handleRemovePhoto = async () => {
    setSaving(true);
    try {
      const res = await apiFetch('/api/users/profile', {
        method: 'PATCH',
        body: { profilePhoto: '' },
      });
      setUser(res.data);
      toast.success('Profile photo removed');
    } catch (err) {
      toast.error(err.message || 'Could not remove photo');
    } finally {
      setSaving(false);
    }
  };

  const handleSelectPreset = async (presetId) => {
    if (saving || user?.avatarPreset === presetId) return;
    setSaving(true);
    try {
      const res = await apiFetch('/api/users/profile', {
        method: 'PATCH',
        body: { avatarPreset: presetId },
      });
      setUser(res.data);
      toast.success('Avatar style updated');
    } catch (err) {
      toast.error(err.message || 'Could not update avatar style');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section id="profile-photo" className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="relative self-start">
          <UserAvatar user={user} size={80} className="shadow-md" />
          <label
            title="Upload profile photo"
            className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full hp-accent-btn flex items-center justify-center cursor-pointer ring-2 ring-white dark:ring-[#121217] shadow"
          >
            <Camera className="w-3.5 h-3.5" />
            <input type="file" accept="image/*" className="hidden" onChange={handleFilePick} />
          </label>
        </div>

        <div className="flex-1 min-w-0 space-y-2">
          <div>
            <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">Profile Photo &amp; Identity</h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Upload, crop &amp; rotate your profile picture, snap a camera photo, or pick a gradient badge.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl hp-accent-btn text-xs font-semibold cursor-pointer transition">
              <Upload className="w-3.5 h-3.5" />
              <span>{user?.profilePhoto ? 'Change Photo' : 'Upload Photo'}</span>
              <input type="file" accept="image/*" className="hidden" onChange={handleFilePick} />
            </label>

            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-900 cursor-pointer transition">
              <Camera className="w-3.5 h-3.5" />
              <span>Take Photo</span>
              <input type="file" accept="image/*" capture="user" className="hidden" onChange={handleFilePick} />
            </label>

            {user?.profilePhoto && (
              <button
                type="button"
                disabled={saving}
                onClick={handleRemovePhoto}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-semibold transition disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Avatar Fallback Badge Color Presets */}
      <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-2">
          Badge Theme (Initials Style)
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {AVATAR_PRESETS.map((p) => {
            const active = (user?.avatarPreset || 'emerald') === p.id;
            return (
              <button
                key={p.id}
                type="button"
                disabled={saving}
                onClick={() => handleSelectPreset(p.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition ${
                  active
                    ? 'hp-accent-border hp-accent-soft'
                    : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900'
                }`}
              >
                <span className={`w-3.5 h-3.5 rounded-full bg-gradient-to-br ${p.gradient} shrink-0`} />
                <span>{p.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Crop / Zoom / Rotate Bottom Sheet Modal */}
      {cropSrc && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/60 backdrop-blur-xs"
          onClick={() => setCropSrc('')}
        >
          <div
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5 pb-safe shadow-2xl space-y-4 hp-sheet-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">Adjust Profile Photo</h3>
              <button
                type="button"
                onClick={() => setCropSrc('')}
                className="p-1.5 rounded-xl text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <img ref={imgRef} src={cropSrc} alt="Source" className="hidden" />

            <div className="flex flex-col items-center gap-3 py-1">
              <div className="w-36 h-36 rounded-full overflow-hidden ring-4 ring-emerald-500/30 bg-zinc-900 shadow-lg">
                {previewDataUrl ? (
                  <img src={previewDataUrl} alt="Cropped avatar preview" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-zinc-400">Processing...</div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-900"
              >
                <RotateCw className="w-3.5 h-3.5" />
                Rotate 90&deg;
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between text-xs text-zinc-500 mb-1">
                  <span className="inline-flex items-center gap-1 font-medium">
                    <ZoomIn className="w-3.5 h-3.5" /> Zoom
                  </span>
                  <span className="tabular-nums font-semibold">{zoom.toFixed(1)}x</span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="2.6"
                  step="0.05"
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="w-full accent-emerald-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-[11px] text-zinc-500 mb-1">Horizontal Position</div>
                  <input
                    type="range"
                    min="-1"
                    max="1"
                    step="0.05"
                    value={offsetX}
                    onChange={(e) => setOffsetX(Number(e.target.value))}
                    className="w-full accent-emerald-600"
                  />
                </div>
                <div>
                  <div className="text-[11px] text-zinc-500 mb-1">Vertical Position</div>
                  <input
                    type="range"
                    min="-1"
                    max="1"
                    step="0.05"
                    value={offsetY}
                    onChange={(e) => setOffsetY(Number(e.target.value))}
                    className="w-full accent-emerald-600"
                  />
                </div>
              </div>
            </div>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setCropSrc('')}
                className="flex-1 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving || !previewDataUrl}
                onClick={handleSavePhoto}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl hp-accent-btn text-xs font-semibold disabled:opacity-60"
              >
                <Check className="w-4 h-4" />
                {saving ? 'Saving...' : 'Save Photo'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
