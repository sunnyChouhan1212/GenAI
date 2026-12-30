import { useState } from 'react';
import {
  UtensilsCrossed,
  Lamp,
  Croissant,
  Wine,
  Gift,
} from 'lucide-react';
import type { CatalogItem } from '../types';

interface ProductVisualProps {
  product: CatalogItem;
  className?: string;
  compact?: boolean;
}

const CATEGORY_ICONS = {
  Tableware: UtensilsCrossed,
  'Decor & Lighting': Lamp,
  'Food & Bites': Croissant,
  'Drinks & Bar': Wine,
  'Favors & Games': Gift,
} as const;

export function ProductVisual({ product, className = '', compact = false }: ProductVisualProps) {
  const [imgError, setImgError] = useState(false);
  const Icon = CATEGORY_ICONS[product.category];

  if (product.image && !imgError) {
    return (
      <div className={`relative overflow-hidden bg-[#EFEFED] ${className}`}>
        <img
          src={product.image}
          alt={product.name}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  // Minimalist editorial studio swatch card for secondary catalog items
  return (
    <div
      className={`relative flex flex-col justify-between overflow-hidden bg-[#F1F1EE] ${
        compact ? 'p-2' : 'p-5'
      } ${className}`}
    >
      {/* Subtle tonal architectural backdrop */}
      <div
        className="pointer-events-none absolute -right-6 -bottom-6 h-32 w-32 rounded-full opacity-35"
        style={{ backgroundColor: product.swatchHex }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 opacity-10"
        style={{ backgroundColor: product.swatchHex }}
        aria-hidden="true"
      />

      {!compact && (
        <div className="relative flex items-center justify-between text-[11px] font-medium tracking-wider text-[#565B63] uppercase">
          <span>{product.sku}</span>
          <span>{product.tier}</span>
        </div>
      )}

      <div className="relative flex flex-1 items-center justify-center">
        <div
          className={`flex items-center justify-center rounded-full border border-black/10 shadow-xs ${
            compact ? 'h-9 w-9' : 'h-16 w-16'
          }`}
          style={{ backgroundColor: product.swatchHex }}
        >
          <Icon
            className={`${compact ? 'h-4 w-4' : 'h-6 w-6'} text-[#141619]/75`}
            strokeWidth={1.5}
          />
        </div>
      </div>

      {!compact && (
        <div className="relative flex items-end justify-between gap-2 text-[11px] text-[#565B63]">
          <span className="truncate">{product.brand}</span>
          <span className="shrink-0 tabular-nums">Serves {product.serves}</span>
        </div>
      )}
    </div>
  );
}
