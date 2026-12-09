const PREFIX = 'hp_swr_v1_';
const memoryStore = new Map();

function storageKey(scope, key) {
  return `${PREFIX}${scope || 'anon'}_${key}`;
}

export function getCachedData(scope, key) {
  const fullKey = storageKey(scope, key);
  if (memoryStore.has(fullKey)) {
    return memoryStore.get(fullKey);
  }
  try {
    const raw = localStorage.getItem(fullKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    memoryStore.set(fullKey, parsed);
    return parsed;
  } catch {
    return null;
  }
}

export function setCachedData(scope, key, data) {
  const fullKey = storageKey(scope, key);
  memoryStore.set(fullKey, data);
  try {
    localStorage.setItem(fullKey, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

export function clearScopedCache(scope) {
  const targetPrefix = `${PREFIX}${scope ? `${scope}_` : ''}`;
  for (const k of memoryStore.keys()) {
    if (!scope || k.startsWith(targetPrefix)) {
      memoryStore.delete(k);
    }
  }
  try {
    const toDelete = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && (!scope ? k.startsWith(PREFIX) : k.startsWith(targetPrefix))) {
        toDelete.push(k);
      }
    }
    toDelete.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore storage errors
  }
}
