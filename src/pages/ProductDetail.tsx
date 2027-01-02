import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Edit2,
  Minus,
  Package,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import { useProduct, useProducts } from '../hooks/useProducts';
import { StatusBadge } from '../components/ui/StatusBadge';
import { QRPrintModal } from '../components/qr/QRPrintModal';
import { getMovements } from '../store/inventoryStore';
import {
  getAssignedLocationsForProduct,
  getFifoLocationsForProduct,
  receiveBatch,
  issueFromLocation,
} from '../store/stockBatchStore';
import { buildProductQRPayload, payloadToJson } from '../lib/qrPayload';
import type { StockMovement } from '../types/inventory';

export function ProductDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { product, loading } = useProduct(id);
  const { changeStock, remove } = useProducts();
  const [showAdjust, setShowAdjust] = useState(false);
  const [adjustQty, setAdjustQty] = useState(1);
  const [adjustReason, setAdjustReason] = useState('');
  const [adjustLocationId, setAdjustLocationId] = useState('');
  const [adjustError, setAdjustError] = useState<string | null>(null);
  const [showQR, setShowQR] = useState(false);
  const [movements, setMovements] = useState<StockMovement[]>([]);

  useEffect(() => {
    if (!id) return;
    getMovements(id).then(setMovements).catch(() => setMovements([]));
  }, [id, product?.quantity]);

  const assigned = useMemo(
    () => (product ? getAssignedLocationsForProduct(product.id) : []),
    [product]
  );
  const fifo = useMemo(
    () => (product ? getFifoLocationsForProduct(product.id) : []),
    [product]
  );

  if (loading) {
    return (
      <div className="p-6 text-sm" style={{ color: 'var(--st-muted)' }}>
        Loading…
      </div>
    );
  }
  if (!product) {
    return (
      <div className="p-6">
        <p className="text-sm" style={{ color: 'var(--st-muted)' }}>
          Product not found.
        </p>
        <Link to="/inventory" className="mt-2 inline-block text-sm font-semibold" style={{ color: 'var(--st-primary)' }}>
          Back to inventory
        </Link>
      </div>
    );
  }

  async function onAdjust(dir: 1 | -1) {
    setAdjustError(null);
    const qty = Math.max(1, Math.floor(adjustQty) || 1);
    const change = dir * qty;
    try {
      if (dir > 0) {
        if (!adjustLocationId) {
          setAdjustError('Pick an assigned location to receive into');
          return;
        }
        if (!assigned.some((l) => l.id === adjustLocationId)) {
          setAdjustError('Location is not assigned to this product in Masters');
          return;
        }
        receiveBatch({
          productId: product!.id,
          locationId: adjustLocationId,
          quantity: qty,
          unitCost: 0,
        });
      } else {
        if (adjustLocationId) {
          issueFromLocation(product!.id, adjustLocationId, qty);
        }
      }
      await changeStock(product!.id, change, adjustReason || (dir > 0 ? 'Receive' : 'Issue'));
      setShowAdjust(false);
      setAdjustQty(1);
      setAdjustReason('');
      setAdjustLocationId('');
    } catch (e) {
      setAdjustError(e instanceof Error ? e.message : String(e));
    }
  }

  async function onDelete() {
    if (!confirm(`Delete ${product!.name}?`)) return;
    await remove(product!.id);
    navigate('/inventory');
  }

  const inLocations = assigned;

  return (
    <div className="mx-auto max-w-lg px-4 pb-24 pt-4">
      <div className="mb-4 flex items-center gap-2">
        <Link
          to="/inventory"
          className="rounded-full p-2"
          style={{ background: 'var(--st-surface)' }}
        >
          <ArrowLeft className="h-5 w-5" style={{ color: 'var(--st-text)' }} />
        </Link>
        <h1 className="flex-1 text-lg font-bold" style={{ color: 'var(--st-text)' }}>
          {product.name}
        </h1>
        <button type="button" onClick={() => setShowQR(true)} className="rounded-full p-2" style={{ background: 'var(--st-surface)' }}>
          <Printer className="h-5 w-5" style={{ color: 'var(--st-text)' }} />
        </button>
        <Link to={`/inventory/${product.id}/edit`} className="rounded-full p-2" style={{ background: 'var(--st-surface)' }}>
          <Edit2 className="h-5 w-5" style={{ color: 'var(--st-text)' }} />
        </Link>
        <button type="button" onClick={onDelete} className="rounded-full p-2" style={{ background: 'var(--st-surface)' }}>
          <Trash2 className="h-5 w-5 text-rose-500" />
        </button>
      </div>

      <div className="mb-4 rounded-2xl p-4" style={{ background: 'var(--st-surface)' }}>
        <div className="flex items-start gap-3">
          <div className="rounded-xl p-3" style={{ background: 'var(--st-primary-soft)' }}>
            <Package className="h-6 w-6" style={{ color: 'var(--st-primary)' }} />
          </div>
          <div className="flex-1">
            <div className="text-2xl font-bold" style={{ color: 'var(--st-text)' }}>
              {product.quantity}
            </div>
            <div className="text-xs" style={{ color: 'var(--st-muted)' }}>
              on hand · SKU {product.sku || '—'}
            </div>
            <div className="mt-2">
              <StatusBadge quantity={product.quantity} reorderPoint={product.reorderPoint ?? 0} />
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowAdjust(true)}
          className="mt-4 w-full rounded-xl py-2.5 text-sm font-semibold text-white"
          style={{ background: 'var(--st-primary)' }}
        >
          Adjust stock
        </button>
      </div>

      {showAdjust && (
        <div className="mb-4 rounded-2xl border p-4" style={{ borderColor: 'var(--st-border)', background: 'var(--st-surface)' }}>
          <p className="mb-2 text-sm font-semibold" style={{ color: 'var(--st-text)' }}>Adjust</p>
          {inLocations.length === 0 ? (
            <p className="mb-2 text-xs text-amber-600">
              No locations assigned in Masters — receiving is blocked. Assign bins first.
            </p>
          ) : (
            <label className="mb-2 block text-xs" style={{ color: 'var(--st-muted)' }}>
              Location
              <select
                value={adjustLocationId}
                onChange={(e) => setAdjustLocationId(e.target.value)}
                className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                style={{ borderColor: 'var(--st-border)', background: 'var(--st-bg)', color: 'var(--st-text)' }}
              >
                <option value="">Select…</option>
                {inLocations.map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            </label>
          )}
          <label className="mb-2 block text-xs" style={{ color: 'var(--st-muted)' }}>
            Qty
            <input
              type="number"
              min={1}
              value={adjustQty}
              onChange={(e) => setAdjustQty(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
              style={{ borderColor: 'var(--st-border)', background: 'var(--st-bg)', color: 'var(--st-text)' }}
            />
          </label>
          <label className="mb-2 block text-xs" style={{ color: 'var(--st-muted)' }}>
            Reason
            <input
              value={adjustReason}
              onChange={(e) => setAdjustReason(e.target.value)}
              className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
              style={{ borderColor: 'var(--st-border)', background: 'var(--st-bg)', color: 'var(--st-text)' }}
            />
          </label>
          {adjustError && <p className="mb-2 text-xs text-rose-600">{adjustError}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => onAdjust(1)} className="flex-1 rounded-xl py-2 text-sm font-semibold text-white" style={{ background: 'var(--st-primary)' }}>
              <Plus className="mr-1 inline h-4 w-4" /> Receive
            </button>
            <button type="button" onClick={() => onAdjust(-1)} className="flex-1 rounded-xl py-2 text-sm font-semibold" style={{ background: 'var(--st-primary-soft)', color: 'var(--st-primary)' }}>
              <Minus className="mr-1 inline h-4 w-4" /> Issue
            </button>
            <button type="button" onClick={() => setShowAdjust(false)} className="rounded-xl px-3 text-sm" style={{ color: 'var(--st-muted)' }}>
              Cancel
            </button>
          </div>
          {fifo.length > 0 && (
            <p className="mt-2 text-[11px]" style={{ color: 'var(--st-muted)' }}>
              FIFO stock at: {fifo.map((f) => f.location.name).join(', ')}
            </p>
          )}
        </div>
      )}

      <h2 className="mb-2 text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--st-muted)' }}>
        Recent movements
      </h2>
      <ul className="space-y-2">
        {movements.slice(0, 20).map((m) => (
          <li key={m.id} className="rounded-xl px-3 py-2 text-sm" style={{ background: 'var(--st-surface)' }}>
            <span className={m.change >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
              {m.change >= 0 ? '+' : ''}{m.change}
            </span>
            <span className="ml-2" style={{ color: 'var(--st-muted)' }}>{m.reason || '—'}</span>
            <span className="float-right text-[11px]" style={{ color: 'var(--st-muted)' }}>
              {m.createdAt.slice(0, 16).replace('T', ' ')}
            </span>
          </li>
        ))}
        {movements.length === 0 && (
          <li className="text-sm" style={{ color: 'var(--st-muted)' }}>No movements yet</li>
        )}
      </ul>

      {showQR && (
        <QRPrintModal
          open={showQR}
          onClose={() => setShowQR(false)}
          payloadJson={payloadToJson(buildProductQRPayload(product))}
          title={product.name}
          kind="product"
        />
      )}
    </div>
  );
}
