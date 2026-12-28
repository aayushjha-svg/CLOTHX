import { useCallback, useEffect, useMemo, useState } from 'react';
import { BRAND_CONFIG, PRODUCTS, type Product, type ProductSize } from './data/products';
import { ShowroomCanvas } from './components/ShowroomCanvas';
import { Header } from './components/Header';
import { ProductPanel } from './components/ProductPanel';
import { ShopOverlay } from './components/ShopOverlay';
import { AboutDrawer } from './components/AboutDrawer';
import { CartDrawer, type CartItem } from './components/CartDrawer';
import { LoadingScreen } from './components/LoadingScreen';

const CART_STORAGE_KEY = 'verne_showroom_cart_v1';

function loadInitialCart(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [sceneReady, setSceneReady] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredProduct, setHoveredProduct] = useState<Product | null>(null);

  const [shopOpen, setShopOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);

  const [colorSelections, setColorSelections] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    for (const p of PRODUCTS) {
      initial[p.id] = p.defaultColorIndex;
    }
    return initial;
  });

  const [cart, setCart] = useState<CartItem[]>(loadInitialCart);

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  const selectedProduct = useMemo(
    () => PRODUCTS.find((p) => p.id === selectedId) ?? null,
    [selectedId]
  );

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const handleSceneReady = useCallback(() => {
    setSceneReady(true);
  }, []);

  const handleSelectColor = useCallback((productId: string, colorIndex: number) => {
    setColorSelections((prev) => ({ ...prev, [productId]: colorIndex }));
  }, []);

  const handleAddToCart = useCallback(
    (product: Product, colorIndex: number, size: ProductSize) => {
      const color = product.colors[colorIndex] ?? product.colors[0];
      const key = `${product.id}__${color.name}__${size}`;
      setCart((prev) => {
        const existing = prev.find((i) => i.key === key);
        if (existing) {
          return prev.map((i) => (i.key === key ? { ...i, quantity: i.quantity + 1 } : i));
        }
        return [
          ...prev,
          {
            key,
            productId: product.id,
            name: product.name,
            price: product.price,
            colorName: color.name,
            colorHex: color.hex,
            size,
            quantity: 1,
          },
        ];
      });
    },
    []
  );

  const handleUpdateQuantity = useCallback((key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => (item.key === key ? { ...item, quantity: item.quantity + delta } : item))
        .filter((item) => item.quantity > 0)
    );
  }, []);

  const handleRemoveItem = useCallback((key: string) => {
    setCart((prev) => prev.filter((item) => item.key !== key));
  }, []);

  const handleClearCart = useCallback(() => {
    setCart([]);
  }, []);

  const handleChooseFromShop = useCallback((id: string) => {
    setShopOpen(false);
    setSelectedId(id);
  }, []);

  const handleLogoClick = useCallback(() => {
    setShopOpen(false);
    setAboutOpen(false);
    setCartOpen(false);
    setSelectedId(null);
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#F4F3EF]">
      {/* Full-viewport softly lit 3D clothing showroom */}
      <main className="w-full h-full">
        <ShowroomCanvas
          products={PRODUCTS}
          selectedId={selectedId}
          colorSelections={colorSelections}
          onSelectProduct={(id) => setSelectedId(id)}
          onHoverProduct={setHoveredProduct}
          onSceneReady={handleSceneReady}
        />
      </main>

      {/* Minimalist Header */}
      <Header
        cartCount={cartCount}
        hasSelection={selectedId !== null}
        onLogoClick={handleLogoClick}
        onOpenShop={() => {
          setAboutOpen(false);
          setCartOpen(false);
          setShopOpen(true);
        }}
        onOpenAbout={() => {
          setShopOpen(false);
          setCartOpen(false);
          setAboutOpen(true);
        }}
        onOpenCart={() => {
          setShopOpen(false);
          setAboutOpen(false);
          setCartOpen(true);
        }}
      />

      {/* Hover name badge & rail guidance hint */}
      {!selectedId && sceneReady && (
        <div className="pointer-events-none fixed bottom-8 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 text-center px-4">
          {hoveredProduct ? (
            <div className="px-5 py-2 bg-[#F4F3EF]/92 border border-[#141413]/15 flex items-baseline gap-3">
              <span className="font-display text-xl text-[#141413] whitespace-nowrap">
                {hoveredProduct.name}
              </span>
              <span className="text-xs font-medium tabular-nums text-[#62615B]">
                {BRAND_CONFIG.currencySymbol}
                {hoveredProduct.price}
              </span>
            </div>
          ) : (
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#62615B] whitespace-nowrap">
              Drag to glide along rail · Click a garment to inspect
            </p>
          )}
        </div>
      )}

      {/* Selected garment details below the 3D piece */}
      <ProductPanel
        product={selectedProduct}
        colorIndex={
          selectedProduct
            ? colorSelections[selectedProduct.id] ?? selectedProduct.defaultColorIndex
            : 0
        }
        onSelectColor={handleSelectColor}
        onAddToCart={handleAddToCart}
        onClose={() => setSelectedId(null)}
      />

      {/* Drawers */}
      <ShopOverlay
        open={shopOpen}
        products={PRODUCTS}
        onClose={() => setShopOpen(false)}
        onChooseProduct={handleChooseFromShop}
      />
      <AboutDrawer open={aboutOpen} onClose={() => setAboutOpen(false)} />
      <CartDrawer
        open={cartOpen}
        items={cart}
        onClose={() => setCartOpen(false)}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveItem}
        onClearCart={handleClearCart}
      />

      <LoadingScreen ready={sceneReady} />
    </div>
  );
}
