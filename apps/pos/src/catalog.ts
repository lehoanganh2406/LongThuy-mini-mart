/** Danh mục offline: đọc từ IndexedDB ngay khi mở app, rồi làm mới từ server khi có mạng. */
import { get } from './api';
import { buildIndex, type CatalogIndex } from './barcode';
import { loadCatalogCache, saveCatalogCache } from './db';
import { createStore, syncStore, toast } from './store';
import type { CatalogResponse } from './types';

export const catalogStore = createStore<{ index: CatalogIndex; version: string | null }>({
  index: buildIndex([]),
  version: null,
});

function apply(items: CatalogResponse['items'], version: string, syncedAt: string) {
  catalogStore.set({ index: buildIndex(items), version });
  syncStore.set({ catalogSyncedAt: syncedAt, catalogCount: items.length });
}

export async function loadCatalogFromCache(storeId: string): Promise<boolean> {
  const cached = await loadCatalogCache(storeId);
  if (!cached) {
    catalogStore.set({ index: buildIndex([]), version: null });
    syncStore.set({ catalogSyncedAt: null, catalogCount: 0 });
    return false;
  }
  apply(cached.items, cached.version, cached.syncedAt);
  return true;
}

let refreshing: Promise<boolean> | null = null;

/** Tải lại danh mục. Lỗi mạng → giữ bản cache, trả false (không làm phiền thu ngân). */
export function refreshCatalog(storeId: string): Promise<boolean> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      const data = await get<CatalogResponse>(`/stores/${storeId}/pos/catalog`, 30000);
      const syncedAt = new Date().toISOString();
      await saveCatalogCache({ storeId, version: data.version, generatedAt: data.generatedAt, syncedAt, items: data.items });
      apply(data.items, data.version, syncedAt);
      return true;
    } catch {
      return false;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

/** Mở POS: dùng ngay bản cache (offline được), đồng thời tải bản mới nếu có mạng. */
export async function preloadCatalog(storeId: string) {
  const had = await loadCatalogFromCache(storeId);
  const ok = await refreshCatalog(storeId);
  if (!had && !ok) toast('Chưa có danh mục trên máy và không tải được — cần có mạng lần đầu.', 'error', 8000);
}
