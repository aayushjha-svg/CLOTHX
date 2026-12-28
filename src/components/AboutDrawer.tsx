import { X } from 'lucide-react';
import { BRAND_CONFIG } from '../data/products';

interface AboutDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function AboutDrawer({ open, onClose }: AboutDrawerProps) {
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
        aria-label={`About ${BRAND_CONFIG.name}`}
      >
        <div className="flex items-center justify-between px-6 sm:px-8 h-16 border-b border-[#141413]/10 shrink-0">
          <h2 className="font-display text-2xl font-medium text-[#141413]">About</h2>
          <button
            onClick={onClose}
            className="p-2 -mr-2 text-[#141413]/70 hover:text-[#141413] transition-colors"
            aria-label="Close about panel"
          >
            <X className="w-5 h-5" strokeWidth={1.5} />
          </button>
        </div>

        <div className="flex-1 drawer-scroll px-6 sm:px-8 py-8 flex flex-col gap-8">
          <div>
            <p className="text-xs tracking-[0.16em] uppercase text-[#62615B] mb-2">
              {BRAND_CONFIG.city}
            </p>
            <h3 className="font-display text-3xl sm:text-4xl font-normal leading-tight text-[#141413]">
              Quiet garments, built for movement and longevity.
            </h3>
          </div>

          <div className="flex flex-col gap-4 text-sm leading-relaxed text-[#62615B]">
            {BRAND_CONFIG.aboutParagraphs.map((para, i) => (
              <p key={i}>{para}</p>
            ))}
          </div>

          <dl className="border-t border-[#141413]/10 divide-y divide-[#141413]/10 text-sm">
            {BRAND_CONFIG.atelierDetails.map((item) => (
              <div key={item.label} className="flex items-baseline justify-between gap-4 py-3.5">
                <dt className="text-[#62615B]">{item.label}</dt>
                <dd className="text-[#141413] text-right">{item.value}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-auto pt-4 text-xs text-[#62615B]">
            Inquiries: <span className="text-[#141413]">{BRAND_CONFIG.email}</span>
          </div>
        </div>
      </aside>
    </div>
  );
}
