import { BRAND_CONFIG } from '../data/products';

interface HeaderProps {
  cartCount: number;
  onLogoClick: () => void;
  onOpenShop: () => void;
  onOpenAbout: () => void;
  onOpenCart: () => void;
  hasSelection: boolean;
}

/**
 * Symmetrical gallery header mirroring the reference showroom:
 * Left: Shop & About · Center: CLOTHX wordmark · Right: Cart (0)
 */
export function Header({
  cartCount,
  onLogoClick,
  onOpenShop,
  onOpenAbout,
  onOpenCart,
  hasSelection,
}: HeaderProps) {
  return (
    <header
      className={`fixed top-0 left-0 right-0 z-30 grid grid-cols-3 items-center px-5 sm:px-8 lg:px-12 h-16 transition-colors duration-300 ${
        hasSelection ? 'bg-transparent' : 'bg-[#F6F5F1]/82'
      }`}
    >
      {/* Left: Navigation links */}
      <nav className="flex items-center gap-5 sm:gap-7 text-[12px] tracking-[0.08em] uppercase text-[#141413]/80">
        <button
          onClick={onOpenShop}
          className="relative py-1 whitespace-nowrap shrink-0 hover:text-[#141413] transition-colors after:content-[''] after:absolute after:bottom-0 after:left-0 after:w-0 after:h-px after:bg-[#141413] hover:after:w-full after:transition-all after:duration-200 focus-visible:outline-2 focus-visible:outline-[#1F4268]"
        >
          Shop
        </button>
        <button
          onClick={onOpenAbout}
          className="relative py-1 whitespace-nowrap shrink-0 hover:text-[#141413] transition-colors after:content-[''] after:absolute after:bottom-0 after:left-0 after:w-0 after:h-px after:bg-[#141413] hover:after:w-full after:transition-all after:duration-200 focus-visible:outline-2 focus-visible:outline-[#1F4268]"
        >
          About
        </button>
      </nav>

      {/* Center: Brand wordmark */}
      <div className="flex justify-center">
        <button
          onClick={onLogoClick}
          className="font-display text-2xl sm:text-[28px] font-medium tracking-[0.18em] text-[#141413] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#1F4268] focus-visible:outline-offset-4"
          aria-label={`${BRAND_CONFIG.name} home`}
        >
          {BRAND_CONFIG.name}
        </button>
      </div>

      {/* Right: Cart counter */}
      <div className="flex items-center justify-end shrink-0">
        <button
          onClick={onOpenCart}
          className="text-[12px] font-medium tracking-[0.08em] uppercase text-[#141413] hover:text-[#1F4268] transition-colors whitespace-nowrap shrink-0 tabular-nums py-1.5 px-1 focus-visible:outline-2 focus-visible:outline-[#1F4268]"
          aria-label={`Open cart, ${cartCount} items`}
        >
          Cart ({cartCount})
        </button>
      </div>
    </header>
  );
}
