import { useState } from 'react';
import { X, Minus, Plus, Check } from 'lucide-react';
import { BRAND_CONFIG, type ProductSize } from '../data/products';

export interface CartItem {
  key: string;
  productId: string;
  name: string;
  price: number;
  colorName: string;
  colorHex: string;
  size: ProductSize;
  quantity: number;
}

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  onClose: () => void;
  onUpdateQuantity: (key: string, delta: number) => void;
  onRemoveItem: (key: string) => void;
  onClearCart: () => void;
}

export function CartDrawer({
  open,
  items,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
}: CartDrawerProps) {
  const [confirmed, setConfirmed] = useState(false);

  if (!open) return null;

  const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);

  const handleCheckout = () => {
    setConfirmed(true);
    onClearCart();
  };

  const handleClose = () => {
    setConfirmed(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div
        className="absolute inset-0 bg-[#141413]/25 transition-opacity"
        onClick={handleClose}
        aria-hidden="true"
      />
      <aside
        className="relative z-10 w-full max-w-md h-full bg-[#F4F3EF] border-l border-[#141413]/12 flex flex-col"
        aria-label="Shopping cart"
      >
        <div className="flex items-center justify-between px-6 sm:px-8 h-16 border-b border-[#141413]/10 shrink-0">
          <h2 className="font-display text-2xl font-medium text-[#141413]">
            Cart ({items.reduce((acc, i) => acc + i.quantity, 0)})
          </h2>
          <button
            onClick={handleClose}
            className="p-2 -mr-2 text-[#141413]/70 hover:text-[#141413] transition-colors"
            aria-label="Close cart"
          >
            <X className="w-5 h-5" strokeWidth={1.5} />
          </button>
        </div>

        {confirmed ? (
          <div className="flex-1 flex flex-col items-center justify-center px-8 text-center gap-4">
            <div className="w-11 h-11 rounded-full bg-[#1F4268] text-white flex items-center justify-center">
              <Check className="w-5 h-5" strokeWidth={1.8} />
            </div>
            <h3 className="font-display text-3xl text-[#141413]">Order reserved</h3>
            <p className="text-sm text-[#62615B] max-w-xs leading-relaxed">
              Thank you for visiting {BRAND_CONFIG.name}. Your items have been reserved in this virtual showroom preview.
            </p>
            <button
              onClick={handleClose}
              className="mt-4 px-6 py-2.5 text-xs tracking-wide bg-[#141413] text-white hover:bg-[#1F4268] transition-colors"
            >
              Return to Showroom
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center px-8 text-center gap-3">
            <p className="font-display text-2xl text-[#141413]">Your cart is empty</p>
            <p className="text-sm text-[#62615B] max-w-xs">
              Click any garment on the rail to inspect it in 360°, pick a colorway, and choose your size.
            </p>
          </div>
        ) : (
          <>
            <div className="flex-1 drawer-scroll divide-y divide-[#141413]/10">
              {items.map((item) => (
                <div key={item.key} className="px-6 sm:px-8 py-5 flex gap-4">
                  <div
                    className="w-12 h-16 shrink-0 border border-[#141413]/12"
                    style={{ backgroundColor: item.colorHex }}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-display text-xl text-[#141413] truncate">{item.name}</h3>
                      <span className="text-sm font-medium tabular-nums text-[#141413]">
                        {BRAND_CONFIG.currencySymbol}
                        {item.price * item.quantity}
                      </span>
                    </div>
                    <p className="text-xs text-[#62615B] mt-0.5">
                      {item.colorName} · Size {item.size}
                    </p>
                    <div className="flex items-center justify-between mt-3">
                      <div className="inline-flex items-center border border-[#141413]/15">
                        <button
                          onClick={() => onUpdateQuantity(item.key, -1)}
                          className="w-7 h-7 flex items-center justify-center text-[#141413] hover:bg-[#141413]/6 transition-colors"
                          aria-label={`Decrease quantity of ${item.name}`}
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-7 text-center text-xs tabular-nums">{item.quantity}</span>
                        <button
                          onClick={() => onUpdateQuantity(item.key, 1)}
                          className="w-7 h-7 flex items-center justify-center text-[#141413] hover:bg-[#141413]/6 transition-colors"
                          aria-label={`Increase quantity of ${item.name}`}
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <button
                        onClick={() => onRemoveItem(item.key)}
                        className="text-xs text-[#62615B] hover:text-[#141413] underline underline-offset-4 transition-colors"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="px-6 sm:px-8 py-6 border-t border-[#141413]/12 bg-[#ECEAE3]/60 shrink-0">
              <div className="flex items-baseline justify-between mb-4">
                <span className="text-sm text-[#62615B]">Subtotal</span>
                <span className="text-lg font-medium tabular-nums text-[#141413]">
                  {BRAND_CONFIG.currencySymbol}
                  {subtotal}
                </span>
              </div>
              <button
                onClick={handleCheckout}
                className="w-full h-11 bg-[#1F4268] hover:bg-[#173352] text-white text-sm font-medium tracking-wide transition-colors"
              >
                Checkout
              </button>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
