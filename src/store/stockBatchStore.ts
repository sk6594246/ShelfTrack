import { v4 as uuidv4 } from 'uuid';
import type { StockBatch, Location, Product } from '../types/inventory';
import { getLocationById, getLocationsForProduct } from './mastersStore';
import {
  isD1Enabled,
  d1SaveStockBatch,
  d1SetStockBatches,
} from '../lib/d1Api';

/** Match batch.productId against normalized product id / sku / sourceId */
export function productIdAliases(
  product: Pick<Product, 'id' | 'sku' | 'sourceId'>
): string[] {
  const ids = [product.id];
  if (product.sourceId) ids.push(product.sourceId);
  if (product.sku?.trim()) ids.push(product.sku.trim());
  return [...new Set(ids.filter(Boolean))];
}

export function batchBelongsToProduct(
  batchProductId: string,
  product: Pick<Product, 'id' | 'sku' | 'sourceId'>
): boolean {
  return productIdAliases(product).includes(batchProductId);
}

const BATCHES_KEY = 'inventory_stock_batches';

function loadLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveLocal<T>(key: string, value: T) {
  localStorage.setItem(key, JSON.stringify(value));
}

export function getBatches(): StockBatch[] {
  return loadLocal<StockBatch[]>(BATCHES_KEY, []);
}

export function getBatchesForProduct(productId: string): StockBatch[] {
  return getBatches()
    .filter((b) => b.productId === productId && b.remaining > 0)
    .sort((a, b) => a.receivedAt.localeCompare(b.receivedAt));
}

export function getAvailableQtyAtLocation(
  productId: string,
  locationId: string
): number {
  return getBatches()
    .filter(
      (b) =>
        b.productId === productId &&
        b.locationId === locationId &&
        b.remaining > 0
    )
    .reduce((sum, b) => sum + b.remaining, 0);
}

export function getAvailableQtyForProductAtLocation(
  product: Pick<Product, 'id' | 'sku' | 'sourceId'>,
  locationId: string
): number {
  return getBatches()
    .filter(
      (b) =>
        batchBelongsToProduct(b.productId, product) &&
        b.locationId === locationId &&
        b.remaining > 0
    )
    .reduce((sum, b) => sum + b.remaining, 0);
}

export function getLocatedQtyForProductEntity(
  product: Pick<Product, 'id' | 'sku' | 'sourceId' | 'quantity'>
): number {
  return getBatches()
    .filter((b) => batchBelongsToProduct(b.productId, product) && b.remaining > 0)
    .reduce((sum, b) => sum + b.remaining, 0);
}

/** Σ remaining × unitCost across all batches (true inventory value) */
export function getInventoryValue(): number {
  return getBatches()
    .filter((b) => b.remaining > 0)
    .reduce((sum, b) => sum + b.remaining * (b.unitCost ?? 0), 0);
}

export function getFifoLocationsForProduct(
  productId: string
): { location: Location; available: number; oldestAt: string }[] {
  const batches = getBatchesForProduct(productId);
  const byLoc = new Map<string, { available: number; oldestAt: string }>();

  for (const b of batches) {
    const cur = byLoc.get(b.locationId);
    if (!cur) {
      byLoc.set(b.locationId, {
        available: b.remaining,
        oldestAt: b.receivedAt,
      });
    } else {
      cur.available += b.remaining;
      if (b.receivedAt < cur.oldestAt) cur.oldestAt = b.receivedAt;
    }
  }

  const rows: { location: Location; available: number; oldestAt: string }[] =
    [];
  for (const [locationId, data] of byLoc) {
    const loc = getLocationById(locationId);
    if (!loc) continue;
    rows.push({ location: loc, available: data.available, oldestAt: data.oldestAt });
  }

  rows.sort((a, b) => a.oldestAt.localeCompare(b.oldestAt));
  return rows;
}

export function getAssignedLocationsForProduct(productId: string): Location[] {
  const ids = getLocationsForProduct(productId);
  return ids
    .map((id) => getLocationById(id))
    .filter((l): l is Location => !!l)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function getLocatedQtyForProduct(productId: string): number {
  return getBatches()
    .filter((b) => b.productId === productId && b.remaining > 0)
    .reduce((sum, b) => sum + b.remaining, 0);
}

export function getUnlocatedQty(productId: string, productQuantity: number): number {
  return Math.max(0, productQuantity - getLocatedQtyForProduct(productId));
}

export function receiveBatch(input: {
  productId: string;
  locationId: string;
  quantity: number;
  unitCost?: number;
  documentId?: string;
  documentLineId?: string;
  receivedAt?: string;
  purchaseDate?: string;
  mfgDate?: string;
  expiryDate?: string;
}): StockBatch {
  if (input.quantity <= 0) throw new Error('Batch quantity must be positive');
  const batch: StockBatch = {
    id: uuidv4(),
    productId: input.productId,
    locationId: input.locationId,
    quantity: input.quantity,
    remaining: input.quantity,
    unitCost:
      input.unitCost != null && Number.isFinite(input.unitCost)
        ? Math.max(0, input.unitCost)
        : 0,
    receivedAt: input.receivedAt || new Date().toISOString(),
    documentId: input.documentId,
    documentLineId: input.documentLineId,
    purchaseDate: input.purchaseDate || undefined,
    mfgDate: input.mfgDate || undefined,
    expiryDate: input.expiryDate || undefined,
  };
  const list = getBatches();
  list.push(batch);
  saveLocal(BATCHES_KEY, list);
  if (isD1Enabled()) {
    void d1SaveStockBatch({ ...batch }).catch((e) =>
      console.warn('d1SaveStockBatch failed', e)
    );
  }
  return batch;
}

/** FIFO issue; returns total COGS (qty × batch.unitCost) for units taken */
export function issueFromLocation(
  productId: string,
  locationId: string,
  quantity: number
): { cogs: number } {
  if (quantity <= 0) throw new Error('Issue quantity must be positive');
  const available = getAvailableQtyAtLocation(productId, locationId);
  if (available < quantity) {
    throw new Error(
      `Insufficient location stock: have ${available}, need ${quantity}`
    );
  }

  let left = quantity;
  let cogs = 0;
  const list = getBatches();
  const ordered = list
    .map((b, idx) => ({ b, idx }))
    .filter(
      ({ b }) =>
        b.productId === productId &&
        b.locationId === locationId &&
        b.remaining > 0
    )
    .sort((a, c) => a.b.receivedAt.localeCompare(c.b.receivedAt));

  for (const { b, idx } of ordered) {
    if (left <= 0) break;
    const take = Math.min(b.remaining, left);
    cogs += take * (b.unitCost ?? 0);
    list[idx] = { ...b, remaining: b.remaining - take };
    left -= take;
  }

  saveLocal(BATCHES_KEY, list);
  if (isD1Enabled()) {
    void d1SetStockBatches(list.map((b) => ({ ...b }))).catch((e) =>
      console.warn('d1SetStockBatches failed', e)
    );
  }
  return { cogs };
}

export type ExpiringBatchRow = {
  batchId: string;
  productId: string;
  locationId: string;
  remaining: number;
  expiryDate: string;
  daysLeft: number;
};

export function getExpiringBatches(withinDays = 30): ExpiringBatchRow[] {
  const now = new Date();
  now.setHours(0, 0, 0, 0);

  const rows: ExpiringBatchRow[] = [];
  for (const b of getBatches()) {
    if (b.remaining <= 0 || !b.expiryDate) continue;
    const exp = new Date(
      b.expiryDate + (b.expiryDate.length === 10 ? 'T00:00:00' : '')
    );
    if (Number.isNaN(exp.getTime())) continue;
    const daysLeft = Math.ceil((exp.getTime() - now.getTime()) / 86400000);
    if (daysLeft > withinDays) continue;
    rows.push({
      batchId: b.id,
      productId: b.productId,
      locationId: b.locationId,
      remaining: b.remaining,
      expiryDate: b.expiryDate,
      daysLeft,
    });
  }
  rows.sort(
    (a, b) => a.daysLeft - b.daysLeft || a.expiryDate.localeCompare(b.expiryDate)
  );
  return rows;
}

export function getFefoLocationsForProduct(
  productId: string
): {
  location: Location;
  available: number;
  earliestExpiry: string | null;
  oldestAt: string;
}[] {
  const batches = getBatchesForProduct(productId);
  const byLoc = new Map<
    string,
    { available: number; earliestExpiry: string | null; oldestAt: string }
  >();

  for (const b of batches) {
    const cur = byLoc.get(b.locationId);
    if (!cur) {
      byLoc.set(b.locationId, {
        available: b.remaining,
        oldestAt: b.receivedAt,
        earliestExpiry: b.expiryDate || null,
      });
    } else {
      cur.available += b.remaining;
      if (b.receivedAt < cur.oldestAt) cur.oldestAt = b.receivedAt;
      if (
        b.expiryDate &&
        (!cur.earliestExpiry || b.expiryDate < cur.earliestExpiry)
      ) {
        cur.earliestExpiry = b.expiryDate;
      }
    }
  }

  const rows: {
    location: Location;
    available: number;
    earliestExpiry: string | null;
    oldestAt: string;
  }[] = [];
  for (const [locationId, data] of byLoc) {
    const loc = getLocationById(locationId);
    if (!loc) continue;
    rows.push({ location: loc, ...data });
  }

  rows.sort((a, b) => {
    if (a.earliestExpiry && b.earliestExpiry) {
      const c = a.earliestExpiry.localeCompare(b.earliestExpiry);
      if (c !== 0) return c;
    } else if (a.earliestExpiry) return -1;
    else if (b.earliestExpiry) return 1;
    return a.oldestAt.localeCompare(b.oldestAt);
  });
  return rows;
}
