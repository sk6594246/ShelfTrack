/**
 * Procedural 3D floor map — racks from Location.gridRow / gridCol / shelf.
 * Lazy-friendly: parent should dynamic-import this route chunk.
 */
import { useMemo, useState, Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Html, Text } from '@react-three/drei';
import type { Location, Product } from '../../types/inventory';
import { mapLocationsToGrid, type MappedBin } from '../../lib/locationMap';
import { getStoreLayout } from '../../store/layoutStore';

const CELL = 1.4;
const RACK_W = 1.0;
const RACK_D = 0.9;
const LEVEL_H = 0.55;

function fillColor(totalQty: number, maxQty?: number): string {
  if (totalQty <= 0) return '#cbd5e1';
  if (maxQty != null && maxQty > 0) {
    const pct = totalQty / maxQty;
    if (pct >= 0.9) return '#e11d48';
    if (pct >= 0.7) return '#d97706';
    if (pct >= 0.3) return '#4f46e5';
    return '#059669';
  }
  if (totalQty > 0) return '#4f46e5';
  return '#94a3b8';
}

function RackMesh({
  bin,
  selected,
  onSelect,
}: {
  bin: MappedBin;
  selected: boolean;
  onSelect: (b: MappedBin) => void;
}) {
  const loc = bin.location;
  const row = loc.gridRow!;
  const col = loc.gridCol!;
  const shelf = Math.max(1, loc.shelf ?? 1);
  const x = (col - 1) * CELL;
  const z = (row - 1) * CELL;
  const levels = Math.max(1, shelf);
  const color = fillColor(bin.totalQty, loc.maxQty);
  const label = loc.code || loc.name;

  return (
    <group position={[x, 0, z]}>
      {[
        [-RACK_W / 2, -RACK_D / 2],
        [RACK_W / 2, -RACK_D / 2],
        [-RACK_W / 2, RACK_D / 2],
        [RACK_W / 2, RACK_D / 2],
      ].map(([px, pz], i) => (
        <mesh key={i} position={[px, (levels * LEVEL_H) / 2, pz]} castShadow>
          <boxGeometry args={[0.06, levels * LEVEL_H, 0.06]} />
          <meshStandardMaterial color="#64748b" />
        </mesh>
      ))}
      {Array.from({ length: levels }, (_, i) => {
        const y = (i + 0.5) * LEVEL_H;
        const isTop = i === levels - 1;
        return (
          <mesh
            key={i}
            position={[0, y, 0]}
            castShadow
            receiveShadow
            onClick={(e) => {
              e.stopPropagation();
              onSelect(bin);
            }}
          >
            <boxGeometry args={[RACK_W, 0.08, RACK_D]} />
            <meshStandardMaterial
              color={isTop ? color : '#e2e8f0'}
              emissive={selected ? '#4f46e5' : '#000000'}
              emissiveIntensity={selected ? 0.25 : 0}
            />
          </mesh>
        );
      })}
      {bin.totalQty > 0 && (
        <mesh position={[0, levels * LEVEL_H + 0.15, 0]}>
          <boxGeometry
            args={[
              Math.min(0.7, 0.3 + bin.totalQty * 0.02),
              0.25,
              Math.min(0.6, 0.25 + bin.totalQty * 0.015),
            ]}
          />
          <meshStandardMaterial color={color} />
        </mesh>
      )}
      <Html position={[0, levels * LEVEL_H + 0.55, 0]} center distanceFactor={8}>
        <div
          className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold shadow ${
            selected
              ? 'bg-indigo-600 text-white'
              : 'bg-white/90 text-slate-800 ring-1 ring-slate-200'
          }`}
          style={{ whiteSpace: 'nowrap', pointerEvents: 'none' }}
        >
          {label}
          {bin.totalQty > 0 ? ` · ${bin.totalQty}` : ''}
        </div>
      </Html>
    </group>
  );
}

function FloorGrid({ rows, cols }: { rows: number; cols: number }) {
  const w = cols * CELL;
  const d = rows * CELL;
  return (
    <group position={[((cols - 1) * CELL) / 2, 0, ((rows - 1) * CELL) / 2]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[w + 2, d + 2]} />
        <meshStandardMaterial color="#f1f5f9" />
      </mesh>
      {Array.from({ length: rows + 1 }, (_, r) => (
        <mesh
          key={`hr-${r}`}
          position={[0, 0.01, (r - rows / 2) * CELL + CELL / 2 - 0.5 * CELL]}
        >
          <boxGeometry args={[w, 0.01, 0.02]} />
          <meshStandardMaterial color="#e2e8f0" />
        </mesh>
      ))}
      <Text
        position={[0, 0.05, d / 2 + 0.8]}
        rotation={[-Math.PI / 2, 0, 0]}
        fontSize={0.35}
        color="#94a3b8"
        anchorX="center"
      >
        R1 → bottom · C1 → left
      </Text>
    </group>
  );
}

function Scene({
  bins,
  rows,
  cols,
  selectedId,
  onSelect,
}: {
  bins: MappedBin[];
  rows: number;
  cols: number;
  selectedId: string | null;
  onSelect: (b: MappedBin | null) => void;
}) {
  return (
    <>
      <ambientLight intensity={0.65} />
      <directionalLight
        position={[8, 14, 6]}
        intensity={1.1}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />
      <FloorGrid rows={rows} cols={cols} />
      {bins.map((bin) => (
        <RackMesh
          key={bin.location.id}
          bin={bin}
          selected={selectedId === bin.location.id}
          onSelect={onSelect}
        />
      ))}
      <OrbitControls
        makeDefault
        maxPolarAngle={Math.PI / 2.05}
        minDistance={3}
        maxDistance={40}
        target={[((cols - 1) * CELL) / 2, 0, ((rows - 1) * CELL) / 2]}
      />
    </>
  );
}

export type StockMap3DProps = {
  locations: Location[];
  products: Product[];
  selectedProductIds?: string[];
  className?: string;
};

export function StockMap3D({
  locations,
  products,
  selectedProductIds,
  className,
}: StockMap3DProps) {
  const layout = getStoreLayout();
  const bins = useMemo(
    () =>
      mapLocationsToGrid(locations, products, {
        selectedProductIds:
          selectedProductIds && selectedProductIds.length > 0
            ? selectedProductIds
            : undefined,
        layoutRows: layout.rows,
        layoutCols: layout.cols,
      }),
    [locations, products, selectedProductIds, layout.rows, layout.cols]
  );

  const [selected, setSelected] = useState<MappedBin | null>(null);
  const camX = ((layout.cols - 1) * CELL) / 2;
  const camZ = layout.rows * CELL + 4;

  return (
    <div className={className ?? 'relative h-[28rem] w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100'}>
      <Suspense
        fallback={
          <div className="flex h-full items-center justify-center text-sm text-slate-500">
            Loading 3D map…
          </div>
        }
      >
        <Canvas
          shadows
          camera={{ position: [camX + 6, 8, camZ], fov: 45, near: 0.1, far: 200 }}
          onPointerMissed={() => setSelected(null)}
        >
          <Scene
            bins={bins}
            rows={layout.rows}
            cols={layout.cols}
            selectedId={selected?.location.id ?? null}
            onSelect={setSelected}
          />
        </Canvas>
      </Suspense>

      <div className="pointer-events-none absolute left-3 top-3 rounded-xl bg-white/90 px-3 py-2 text-[11px] shadow ring-1 ring-slate-200">
        <p className="font-semibold text-slate-800">
          {bins.length} bin{bins.length !== 1 ? 's' : ''} on map · {layout.rows}×
          {layout.cols}
        </p>
        <p className="text-slate-500">Drag to orbit · scroll zoom · tap rack</p>
      </div>

      {selected && (
        <div className="absolute bottom-3 left-3 right-3 rounded-xl bg-white/95 p-3 shadow-lg ring-1 ring-slate-200 sm:left-auto sm:w-72">
          <p className="text-sm font-bold text-slate-900">
            {selected.location.code || selected.location.name}
            {selected.location.shelf ? ` · S${selected.location.shelf}` : ''}
          </p>
          <p className="text-[11px] text-slate-500">
            R{selected.location.gridRow} C{selected.location.gridCol}
            {selected.location.maxQty != null
              ? ` · cap ${selected.location.maxQty}`
              : ''}
          </p>
          <p className="mt-1 text-sm font-semibold text-indigo-700">
            Qty {selected.totalQty}
          </p>
          {selected.productQtys.length > 0 ? (
            <ul className="mt-2 max-h-24 space-y-1 overflow-y-auto text-[11px]">
              {selected.productQtys.map(({ product, qty }) => (
                <li key={product.id} className="flex justify-between gap-2">
                  <span className="truncate text-slate-700">{product.name}</span>
                  <span className="font-mono font-semibold text-slate-900">{qty}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-[11px] text-slate-400">No products mapped here</p>
          )}
        </div>
      )}

      {bins.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-100/80 p-4">
          <p className="max-w-xs text-center text-sm text-slate-600">
            No locations with row/col. Set grid position in Masters → Locations
            (e.g. Rack A1 → Row 1, Col 1).
          </p>
        </div>
      )}
    </div>
  );
}
