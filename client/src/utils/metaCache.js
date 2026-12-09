const PREFIX = 'hp_swr_v1_';
const memoryStore = new Map();
const lastPrefetchAt = new Map();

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

export function getCachedUrl(scope, url) {
  return getCachedData(scope, `url_${url}`);
}

export function setCachedUrl(scope, url, data) {
  setCachedData(scope, `url_${url}`, data);
}

export function clearScopedCache(scope) {
  const targetPrefix = `${PREFIX}${scope ? `${scope}_` : ''}`;
  for (const k of memoryStore.keys()) {
    if (!scope || k.startsWith(targetPrefix)) {
      memoryStore.delete(k);
    }
  }
  if (!scope) lastPrefetchAt.clear();
  else lastPrefetchAt.delete(scope);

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

export function prefetchWorkspace(scope, fetcher, { force = false } = {}) {
  if (!scope || typeof fetcher !== 'function') return;
  const nowTs = Date.now();
  const prevTs = lastPrefetchAt.get(scope) || 0;
  if (nowTs - prevTs < (force ? 2000 : 30_000)) return;
  lastPrefetchAt.set(scope, nowTs);

  const runWarmup = async () => {
    const now = new Date();
    const curMonth = now.getMonth() + 1;
    const curYear = now.getFullYear();

    const batch1 = [
      '/api/categories',
      '/api/payment-methods',
      '/api/accounts',
      `/api/budgets?month=${curMonth}&year=${curYear}`,
    ];
    const batch2 = [
      '/api/transactions?limit=120',
      '/api/recurring',
      '/api/subscriptions?kind=subscription',
      '/api/goals',
      `/api/analytics/stats?year=${curYear}&month=${curMonth}`,
      '/api/analytics/deep?period=this_month',
      `/api/analytics/reports?year=${curYear}`,
    ];

    const fetchAndCache = async (url) => {
      try {
        const res = await fetcher(url);
        if (res && res.data !== undefined) {
          setCachedUrl(scope, url, res.data);
          return { url, data: res.data };
        }
      } catch {
        // silent background warmup failure is safe to ignore
      }
      return null;
    };

    const r1 = await Promise.all(batch1.map(fetchAndCache));
    const cats = r1[0]?.data;
    const pms = r1[1]?.data;
    const accs = r1[2]?.data?.items;
    if (cats && pms) {
      setCachedData(scope, 'tx_meta', { categories: cats, paymentMethods: pms });
    }
    if (accs) {
      setCachedData(scope, 'tx_accounts', accs);
    }

    await Promise.all(batch2.map(fetchAndCache));
  };

  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
    window.requestIdleCallback(() => runWarmup(), { timeout: 1500 });
  } else {
    setTimeout(() => runWarmup(), 300);
  }
}
