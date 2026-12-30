import { X, Plus, Minus, Check, ShoppingBag, ListPlus } from 'lucide-react';
import { useState, useEffect } from 'react';
import type { CatalogItem } from '../types';
import { formatCurrency } from '../utils/plannerAgent';
import { ProductVisual } from './ProductVisual';

interface ProductModalProps {
  product: CatalogItem | null;
  onClose: () => void;
  onAddToCart: (product: CatalogItem, quantity: number) => void;
  onAddToPlan: (product: CatalogItem) => void;
  isInPlan: boolean;
}

export function ProductModal({
  product,
  onClose,
  onAddToCart,
  onAddToPlan,
  isInPlan,
}: ProductModalProps) {
  const [qty, setQty] = useState(1);

  useEffect(() => {
    setQty(1);
  }, [product?.id]);

  useEffect(() => {
    if (!product) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [product, onClose]);

  if (!product) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141619]/45 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
    >
      <div
        className="relative grid w-full max-w-3xl grid-cols-1 overflow-hidden bg-white shadow-2xl md:grid-cols-2"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          aria-label="Close product details"
          className="absolute top-4 right-4 z-10 flex h-9 w-9 items-center justify-center bg-white/90 text-[#141619] transition-colors hover:bg-[#F1F2F0] focus-visible:outline-2 focus-visible:outline-[#1B4332]"
        >
          <X className="h-4 w-4" />
        </button>

        <ProductVisual product={product} className="aspect-[4/3] w-full md:aspect-auto md:h-full" />

        <div className="flex flex-col justify-between p-6 md:p-8">
          <div>
            <p className="text-xs tracking-wider text-[#565B63] uppercase">
              {product.category} · {product.brand}
            </p>
            <h2
              id="product-modal-title"
              className="mt-2 font-display text-2xl font-medium tracking-tight text-[#141619]"
            >
              {product.name}
            </h2>

            <div className="mt-3 flex items-baseline gap-3">
              <span className="text-xl font-semibold text-[#141619] tabular-nums">
                {formatCurrency(product.price)}
              </span>
              <span className="text-sm text-[#565B63]">{product.unitLabel}</span>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-[#3F444B]">{product.description}</p>

            <div className="mt-5 space-y-2 border-t border-[#E3E4E1] pt-4 text-xs text-[#565B63]">
              <div className="flex justify-between">
                <span>Recommended coverage</span>
                <span className="font-medium text-[#141619] tabular-nums">
                  Up to {product.serves} guests per unit
                </span>
              </div>
              <div className="flex justify-between">
                <span>Collection tier</span>
                <span className="font-medium text-[#141619]">{product.tier}</span>
              </div>
              <div className="flex justify-between">
                <span>Availability</span>
                <span className="font-medium text-[#1B4332]">In stock · {product.leadTime}</span>
              </div>
              <div className="flex justify-between">
                <span>Styles</span>
                <span className="font-medium text-[#141619] text-right">
                  {product.styles.slice(0, 3).join(', ')}
                </span>
              </div>
              {product.dietary.length > 0 && (
                <div className="flex justify-between">
                  <span>Attributes</span>
                  <span className="font-medium text-[#141619] capitalize">
                    {product.dietary.join(' · ')}
                  </span>
                </div>
              )}
            </div>

            <div className="mt-4 border-t border-[#E3E4E1] pt-3 text-xs text-[#565B63]">
              <span className="font-medium text-[#141619]">Hosting tip ({product.prepTiming}): </span>
              {product.prepInstruction}
            </div>
          </div>

          <div className="mt-6 space-y-2.5 pt-2">
            <div className="flex items-center gap-3">
              <div className="flex items-center border border-[#E3E4E1]">
                <button
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="flex h-10 w-10 items-center justify-center text-[#141619] hover:bg-[#F1F2F0]"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-9 text-center text-sm font-medium tabular-nums">{qty}</span>
                <button
                  onClick={() => setQty((q) => q + 1)}
                  aria-label="Increase quantity"
                  className="flex h-10 w-10 items-center justify-center text-[#141619] hover:bg-[#F1F2F0]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              <button
                onClick={() => {
                  onAddToCart(product, qty);
                  onClose();
                }}
                className="flex h-10 flex-1 items-center justify-center gap-2 bg-[#1B4332] px-4 text-sm font-medium text-white transition-colors hover:bg-[#143225] whitespace-nowrap"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>Add {formatCurrency(product.price * qty)}</span>
              </button>
            </div>

            <button
              onClick={() => onAddToPlan(product)}
              className="flex h-10 w-full items-center justify-center gap-2 border border-[#E3E4E1] text-sm font-medium text-[#141619] transition-colors hover:bg-[#F1F2F0] whitespace-nowrap"
            >
              {isInPlan ? (
                <>
                  <Check className="h-4 w-4 text-[#1B4332]" />
                  <span>Already in active plan (add another)</span>
                </>
              ) : (
                <>
                  <ListPlus className="h-4 w-4" />
                  <span>Add to active party plan</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
