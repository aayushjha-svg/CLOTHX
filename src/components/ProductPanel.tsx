import { useEffect, useState } from 'react';
import { X, Check } from 'lucide-react';
import { BRAND_CONFIG, type Product, type ProductSize } from '../data/products';

interface ProductPanelProps {
  product: Product | null;
  colorIndex: number;
  onSelectColor: (productId: string, colorIndex: number) => void;
  onAddToCart: (product: Product, colorIndex: number, size: ProductSize) => void;
  onClose: () => void;
}

/**
 * Floating product details shown directly below the selected 3D garment:
 * - Round color swatches (5 colors) with smooth live fade
 * - Product name, price, short description, size buttons (S–XL), Add to Cart
 * - Close button (and Esc key) sends the garment back to its place on the rail
 */
export function ProductPanel({
  product,
  colorIndex,
  onSelectColor,
  onAddToCart,
  onClose,
}: ProductPanelProps) {
  const [selectedSize, setSelectedSize] = useState<ProductSize>('M');
  const [justAdded, setJustAdded] = useState(false);

  useEffect(() => {
    setSelectedSize('M');
    setJustAdded(false);
  }, [product?.id]);

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [product, onClose]);

  if (!product) return null;

  const activeColor = product.colors[colorIndex] ?? product.colors[0];

  const handleAdd = () => {
    onAddToCart(product, colorIndex, selectedSize);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1400);
  };

  return (
    <>
      {/* Close button top-right */}
      <button
        onClick={onClose}
        className="fixed top-20 right-6 sm:right-10 z-30 flex items-center gap-1.5 px-3.5 py-2 text-[11px] font-medium uppercase tracking-[0.14em] bg-[#F4F3EF]/92 border border-[#141413]/20 text-[#141413] hover:bg-[#141413] hover:text-white transition-colors"
        aria-label="Close and return garment to rail (Escape)"
      >
        <span>Close</span>
        <X className="w-3.5 h-3.5" strokeWidth={1.7} />
      </button>

      {/* Panel below selected 3D garment */}
      <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-24px)] max-w-[680px] bg-[#F4F3EF]/96 border border-[#141413]/14 shadow-[0_20px_50px_rgba(20,20,19,0.14)] px-5 py-4 sm:px-7 sm:py-5 flex flex-col items-center text-center gap-3.5">
        {/* Round color swatches */}
        <div className="flex flex-wrap items-center justify-center gap-3">
          <div className="flex items-center gap-2.5" role="radiogroup" aria-label="Color options">
            {product.colors.map((c, idx) => {
              const active = idx === colorIndex;
              return (
                <button
                  key={c.name}
                  role="radio"
                  aria-checked={active}
                  aria-label={c.name}
                  onClick={() => onSelectColor(product.id, idx)}
                  className={`w-6 h-6 rounded-full transition-transform duration-150 ${
                    active
                      ? 'scale-110 ring-1 ring-[#141413] ring-offset-2 ring-offset-[#F4F3EF]'
                      : 'hover:scale-105 ring-1 ring-[#141413]/20'
                  }`}
                  style={{ backgroundColor: c.hex }}
                  title={c.name}
                />
              );
            })}
          </div>
          <span className="text-xs text-[#62615B]">{activeColor.name}</span>
        </div>

        {/* Name, price & short description */}
        <div className="max-w-lg">
          <div className="flex items-baseline justify-center gap-3">
            <h2 className="font-display text-2xl sm:text-3xl font-medium text-[#141413] leading-tight">
              {product.name}
            </h2>
            <span className="text-base sm:text-lg font-medium tabular-nums text-[#141413]">
              {BRAND_CONFIG.currencySymbol}
              {product.price}
            </span>
          </div>
          <p className="text-xs sm:text-[13px] text-[#62615B] mt-1 leading-relaxed">
            {product.shortDescription}
          </p>
        </div>

        {/* Size selector + Add to Cart */}
        <div className="flex flex-wrap items-center justify-center gap-3">
          <div className="flex items-center border border-[#141413]/18" role="radiogroup" aria-label="Select size">
            {product.sizes.map((size) => {
              const active = size === selectedSize;
              return (
                <button
                  key={size}
                  role="radio"
                  aria-checked={active}
                  onClick={() => setSelectedSize(size)}
                  className={`w-9 h-9 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[#141413] text-[#F4F3EF]'
                      : 'text-[#141413] hover:bg-[#141413]/8'
                  }`}
                >
                  {size}
                </button>
              );
            })}
          </div>

          <button
            onClick={handleAdd}
            className={`h-9 px-7 text-xs font-medium uppercase tracking-[0.12em] transition-colors flex items-center gap-2 ${
              justAdded
                ? 'bg-[#2C4A3A] text-white'
                : 'bg-[#1F4268] hover:bg-[#173352] text-white'
            }`}
          >
            {justAdded ? (
              <>
                <Check className="w-3.5 h-3.5" strokeWidth={2} />
                Added
              </>
            ) : (
              'Add to Cart'
            )}
          </button>
        </div>

        <p className="text-[10.5px] tracking-[0.1em] uppercase text-[#62615B]/80">
          Drag to rotate 360° · Scroll or pinch to zoom · Esc to return
        </p>
      </div>
    </>
  );
}
