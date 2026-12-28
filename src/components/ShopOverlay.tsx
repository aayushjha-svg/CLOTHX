import { X } from 'lucide-react';
import { BRAND_CONFIG, type Product } from '../data/products';

interface ShopOverlayProps {
  open: boolean;
  products: Product[];
  onClose: () => void;
  onChooseProduct: (id: string) => void;
}

export function ShopOverlay({
  open,
  products,
  onClose,
  onChooseProduct,
}: ShopOverlayProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex justify-start">
      <div
        className="absolute inset-0 bg-[#141413]/25 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className="relative z-10 w-full max-w-md h-full bg-[#F4F3EF] border-r border-[#141413]/12 flex flex-col"
        aria-label="Shop collection"
      >
        <div className="flex items-center justify-between px-6 sm:px-8 h-16 border-b border-[#141413]/10 shrink-0">
          <h2 className="font-display text-2xl font-medium text-[#141413]">Shop</h2>
          <button
            onClick={onClose}
            className="p-2 -mr-2 text-[#141413]/70 hover:text-[#141413] transition-colors"
            aria-label="Close shop panel"
          >
            <X className="w-5 h-5" strokeWidth={1.5} />
          </button>
        </div>

        <div className="flex-1 drawer-scroll divide-y divide-[#141413]/10">
          {products.map((p, idx) => (
            <button
              key={p.id}
              onClick={() => onChooseProduct(p.id)}
              className="w-full flex items-center justify-between gap-4 px-6 sm:px-8 py-5 text-left hover:bg-[#ECEAE3] transition-colors group"
            >
              <div className="flex items-center gap-4 min-w-0">
                <span
                  className="w-8 h-8 rounded-full border border-[#141413]/15 shrink-0"
                  style={{ backgroundColor: p.colors[p.defaultColorIndex]?.hex ?? '#F3F1EC' }}
                />
                <div className="min-w-0">
                  <span className="font-display text-xl text-[#141413] block truncate group-hover:text-[#1F4268] transition-colors">
                    {p.name}
                  </span>
                  <p className="text-xs text-[#62615B] mt-0.5 truncate">
                    {String(idx + 1).padStart(2, '0')} · {p.category} · {p.colors.length} colors
                  </p>
                </div>
              </div>
              <span className="text-sm font-medium tabular-nums text-[#141413] shrink-0">
                {BRAND_CONFIG.currencySymbol}
                {p.price}
              </span>
            </button>
          ))}
        </div>

        <div className="px-6 sm:px-8 py-4 border-t border-[#141413]/10 text-xs text-[#62615B] shrink-0">
          Select any garment to pull it off the rail for 360° inspection.
        </div>
      </aside>
    </div>
  );
}
