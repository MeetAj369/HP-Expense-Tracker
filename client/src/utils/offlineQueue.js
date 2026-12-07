const OFFLINE_QUEUE_KEY = 'hp_offline_tx_queue_v1';

export function getOfflineQueue() {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineTransaction(payload) {
  const queue = getOfflineQueue();
  const item = {
    ...payload,
    clientOfflineId: payload.clientOfflineId || `offline_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    queuedAt: new Date().toISOString(),
  };
  queue.push(item);
  localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
  window.dispatchEvent(new Event('hp-offline-queue-change'));
  return item;
}

export function clearOfflineQueue() {
  localStorage.removeItem(OFFLINE_QUEUE_KEY);
  window.dispatchEvent(new Event('hp-offline-queue-change'));
}
