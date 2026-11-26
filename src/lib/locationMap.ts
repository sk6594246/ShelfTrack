/**
 * Helpers to place products on the floor grid from masters Locations
 * and free-text product.location strings.
 */
import type { Location, Product } from '../types/inventory';
import { getProductsForLocation } from '../store/mastersStore';
import {
  getAvailableQtyForProductAtLocation,
} from '../store/stockBatchStore';

export function normalizeLocKey(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ');
}

/** Match free-text product.location to a masters Location by name or code */
export function productMatchesLocationText(
  product: Pick<Product, 'location'>,
  loc: Pick<Location, 'name' | 'code'>
): boolean {
  const raw = normalizeLocKey(product.location || '');
  if (!raw) return false;
  const name = normalizeLocKey(loc.name || '');
  const code = normalizeLocKey(loc.code || '');
  return (!!name && raw === name) || (!!code && raw === code);
}

export function isProductAtLocation(
  product: Product,
  loc: Location
): boolean {
  if (getProductsForLocation(loc.id).includes(product.id)) return true;
  return productMatchesLocationText(product, loc);
}

export type MappedBin = {
  location: Location;
  /** Products present at this bin (linked, text-match, or batch qty) */
  productQtys: { product: Product; qty: number }[];
  totalQty: number;
};

/**
 * Map every location that has gridRow + gridCol onto bins,
 * attaching stock for the given product list (or all products if empty filter means "structure only").
 */
export function mapLocationsToGrid(
  locations: Location[],
  products: Product[],
  options?: {
    /** Only these product ids (if empty, structure-only qty=0) */
    selectedProductIds?: string[];
    layoutRows?: number;
    layoutCols?: number;
  }
): MappedBin[] {
  const selected = options?.selectedProductIds;
  const rows = options?.layoutRows ?? 99;
  const cols = options?.layoutCols ?? 99;
  const productPool =
    selected && selected.length > 0
      ? products.filter((p) => selected.includes(p.id))
      : products;

  const bins: MappedBin[] = [];

  for (const loc of locations) {
    if (loc.gridRow == null || loc.gridCol == null) continue;
    if (loc.gridRow < 1 || loc.gridCol < 1) continue;
    if (loc.gridRow > rows || loc.gridCol > cols) continue;

    const productQtys: { product: Product; qty: number }[] = [];
    let totalQty = 0;

    for (const product of productPool) {
      const assigned = isProductAtLocation(product, loc);
      const qty = getAvailableQtyForProductAtLocation(product, loc.id);
      if (qty > 0 || assigned) {
        productQtys.push({ product, qty });
        totalQty += qty;
      }
    }

    bins.push({ location: loc, productQtys, totalQty });
  }

  return bins;
}

/** Resolve free-text "Rack A1" to a masters location if one exists */
export function findLocationByProductText(
  locations: Location[],
  product: Pick<Product, 'location'>
): Location | undefined {
  return locations.find((loc) => productMatchesLocationText(product, loc));
}
