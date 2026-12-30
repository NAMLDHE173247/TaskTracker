const CACHE_TTL_MS = 30_000;

interface CacheEntry {
  data: unknown;
  fetchedAt: number;
}

const bundleCache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<unknown>>();

function cacheKey(listId: string, includeArchived: boolean) {
  return `${listId}:${includeArchived ? "1" : "0"}`;
}

export function getCachedListBundle<T = unknown>(
  listId: string,
  includeArchived = false
): T | null {
  const key = cacheKey(listId, includeArchived);
  const entry = bundleCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.fetchedAt > CACHE_TTL_MS) {
    bundleCache.delete(key);
    return null;
  }
  return entry.data as T;
}

export function setCachedListBundle(
  listId: string,
  includeArchived: boolean,
  data: unknown
) {
  const now = Date.now();
  bundleCache.set(cacheKey(listId, includeArchived), { data, fetchedAt: now });
  // Prune expired entries opportunistically.
  for (const [k, v] of bundleCache) {
    if (now - v.fetchedAt > CACHE_TTL_MS) {
      bundleCache.delete(k);
    }
  }
}

export function invalidateListBundle(listId?: string) {
  if (!listId) {
    bundleCache.clear();
    return;
  }
  bundleCache.delete(cacheKey(listId, false));
  bundleCache.delete(cacheKey(listId, true));
}

export function prefetchListBundle(listId: string, includeArchived = false) {
  if (getCachedListBundle(listId, includeArchived)) return;
  const key = cacheKey(listId, includeArchived);
  if (inFlight.has(key)) return;

  const promise = fetch(
    `/api/lists/${listId}/bundle?includeArchived=${includeArchived}`
  )
    .then(async (res) => {
      if (!res.ok) return null;
      const data = await res.json();
      setCachedListBundle(listId, includeArchived, data);
      return data;
    })
    .catch(() => null)
    .finally(() => {
      inFlight.delete(key);
    });

  inFlight.set(key, promise);
}
