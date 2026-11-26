/**
 * Store floor layout dimensions for Stock Map (rows × cols).
 * Persisted in localStorage — same pattern as mastersStore locations.
 */

const LAYOUT_KEY = 'inventory_store_layout';

export type StoreLayout = {
  rows: number;
  cols: number;
};

const DEFAULT_LAYOUT: StoreLayout = { rows: 4, cols: 4 };

function load(): StoreLayout {
  try {
    const raw = localStorage.getItem(LAYOUT_KEY);
    if (!raw) return { ...DEFAULT_LAYOUT };
    const parsed = JSON.parse(raw) as Partial<StoreLayout>;
    const rows = Number(parsed.rows);
    const cols = Number(parsed.cols);
    return {
      rows: Number.isFinite(rows) && rows >= 1 ? Math.min(20, Math.floor(rows)) : DEFAULT_LAYOUT.rows,
      cols: Number.isFinite(cols) && cols >= 1 ? Math.min(20, Math.floor(cols)) : DEFAULT_LAYOUT.cols,
    };
  } catch {
    return { ...DEFAULT_LAYOUT };
  }
}

export function getStoreLayout(): StoreLayout {
  return load();
}

export function saveStoreLayout(next: Partial<StoreLayout>): StoreLayout {
  const current = load();
  const rows =
    next.rows != null && Number.isFinite(Number(next.rows))
      ? Math.min(20, Math.max(1, Math.floor(Number(next.rows))))
      : current.rows;
  const cols =
    next.cols != null && Number.isFinite(Number(next.cols))
      ? Math.min(20, Math.max(1, Math.floor(Number(next.cols))))
      : current.cols;
  const layout: StoreLayout = { rows, cols };
  localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout));
  return layout;
}
