import { formatMoney } from './format';

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function createGoalMilestoneBlob(goal, { userName = '', currency = 'INR', pct = 0 } = {}) {
  const width = 900;
  const height = 480;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const accent = goal.color || '#10b981';

  // Fintech dark gradient canvas
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#071324');
  bg.addColorStop(0.6, '#0c1c33');
  bg.addColorStop(1, '#082c26');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative glow circle
  const glow = ctx.createRadialGradient(width - 140, 110, 20, width - 140, 110, 260);
  glow.addColorStop(0, `${accent}44`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Header Badge
  ctx.fillStyle = '#34d399';
  ctx.font = '700 18px system-ui, -apple-system, sans-serif';
  ctx.fillText('HP PERSONAL EXPENSE TRACKER', 56, 72);

  // Status Pill
  const badgeText = pct >= 100 ? 'GOAL ACHIEVED!' : `${pct}% MILESTONE`;
  roundRectPath(ctx, width - 255, 44, 200, 40, 20);
  ctx.fillStyle = 'rgba(16, 185, 129, 0.18)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#6ee7b7';
  ctx.font = '800 15px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(badgeText, width - 155, 70);
  ctx.textAlign = 'left';

  // Goal Title
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 42px system-ui, -apple-system, sans-serif';
  const titleText = String(goal.name || 'Savings Goal').slice(0, 28);
  ctx.fillText(titleText, 56, 158);

  if (userName) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 19px system-ui, -apple-system, sans-serif';
    ctx.fillText(`Saved with consistency by ${userName}`, 56, 196);
  }

  // Amounts Row
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 18px system-ui, -apple-system, sans-serif';
  ctx.fillText('SAVED SO FAR', 56, 264);
  ctx.fillText('GOAL TARGET', 470, 264);

  ctx.fillStyle = '#34d399';
  ctx.font = '800 38px system-ui, -apple-system, sans-serif';
  ctx.fillText(formatMoney(goal.currentAmount, currency), 56, 312);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 34px system-ui, -apple-system, sans-serif';
  ctx.fillText(formatMoney(goal.targetAmount, currency), 470, 312);

  // Progress Track
  const barX = 56;
  const barY = 352;
  const barW = width - 112;
  const barH = 26;
  roundRectPath(ctx, barX, barY, barW, barH, 13);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fill();

  const fillW = Math.max(barH, Math.round((Math.min(100, Math.max(0, pct)) / 100) * barW));
  roundRectPath(ctx, barX, barY, fillW, barH, 13);
  ctx.fillStyle = accent;
  ctx.fill();

  // Footer
  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 17px system-ui, -apple-system, sans-serif';
  ctx.fillText('Understand your money in seconds  •  hp-expense-tracker.onrender.com', 56, 434);

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

export async function shareGoalMilestone(goal, { userName = '', currency = 'INR', pct = 0 } = {}) {
  const savedStr = formatMoney(goal.currentAmount, currency);
  const targetStr = formatMoney(goal.targetAmount, currency);
  const caption = `Hit ${pct}% on my "${goal.name}" goal (${savedStr} / ${targetStr}) on HP Personal Expense Tracker!`;

  try {
    await navigator.clipboard?.writeText(caption);
  } catch {
    // ignore clipboard restrictions
  }

  const blob = await createGoalMilestoneBlob(goal, { userName, currency, pct });
  const slug = String(goal.name || 'goal').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24) || 'goal';
  const fileName = `hp-goal-${slug}.png`;

  if (blob && typeof navigator !== 'undefined' && navigator.share && typeof File !== 'undefined') {
    const file = new File([blob], fileName, { type: 'image/png' });
    if (!navigator.canShare || navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ title: `${goal.name} Milestone`, text: caption, files: [file] });
        return { method: 'share' };
      } catch (err) {
        if (err?.name === 'AbortError') return { method: 'cancelled' };
      }
    }
  }

  if (blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
    return { method: 'download' };
  }

  return { method: 'copy' };
}
