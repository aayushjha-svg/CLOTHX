import { useEffect, useState } from 'react';
import { BRAND_CONFIG } from '../data/products';

interface LoadingScreenProps {
  ready: boolean;
}

export function LoadingScreen({ ready }: LoadingScreenProps) {
  const [progress, setProgress] = useState(18);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (ready) {
      setProgress(100);
      const t = window.setTimeout(() => setHidden(true), 550);
      return () => window.clearTimeout(t);
    }
    const interval = window.setInterval(() => {
      setProgress((prev) => (prev < 88 ? prev + Math.random() * 14 : prev));
    }, 120);
    return () => window.clearInterval(interval);
  }, [ready]);

  if (hidden) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#F4F3EF] transition-opacity duration-500 ease-out ${
        ready ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      aria-live="polite"
      aria-label="Loading virtual showroom"
    >
      <div className="flex flex-col items-center gap-6 px-6 text-center">
        <h1 className="font-display text-5xl sm:text-6xl font-normal tracking-[0.2em] text-[#141413]">
          {BRAND_CONFIG.name}
        </h1>
        <p className="text-xs tracking-[0.18em] uppercase text-[#62615B]">
          {BRAND_CONFIG.collectionLabel}
        </p>
        <div className="w-48 h-px bg-[#141413]/15 overflow-hidden relative mt-2">
          <div
            className="h-full bg-[#1F4268] transition-all duration-300 ease-out"
            style={{ width: `${Math.min(100, progress)}%` }}
          />
        </div>
        <span className="text-[11px] tabular-nums text-[#62615B]">
          Preparing showroom · {Math.round(Math.min(100, progress))}%
        </span>
      </div>
    </div>
  );
}
