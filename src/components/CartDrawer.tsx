import { useState, useEffect } from 'react';
import { X, Minus, Plus, Trash2, CheckCircle2, ArrowRight } from 'lucide-react';
import { CATALOG } from '../data/catalog';
import type { CartEntry, CatalogItem, SavedOrder } from '../types';
import { formatCurrency } from '../utils/plannerAgent';
import { ProductVisual } from './ProductVisual';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cart: CartEntry[];
  customProducts?: CatalogItem[];
  activeBudget: number;
  activePlanTitle?: string;
  onUpdateQty: (productId: string, delta: number) => void;
  onRemove: (productId: string) => void;
  onClearCart: () => void;
  onPlaceOrder: (order: SavedOrder) => void;
}

const FREE_SHIPPING_THRESHOLD = 125;

export function CartDrawer({
  isOpen,
  onClose,
  cart,
  customProducts = [],
  activeBudget,
  activePlanTitle,
  onUpdateQty,
  onRemove,
  onClearCart,
  onPlaceOrder,
}: CartDrawerProps) {
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<string | null>(null);
  const [promoError, setPromoError] = useState('');
  const [step, setStep] = useState<'bag' | 'checkout' | 'confirmed'>('bag');
  const [deliveryName, setDeliveryName] = useState('');
  const [deliveryDate, setDeliveryDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 5);
    return d.toISOString().split('T')[0];
  });
  const [confirmedOrder, setConfirmedOrder] = useState<SavedOrder | null>(null);

  useEffect(() => {
    if (!isOpen) {
      const t = setTimeout(() => {
        if (step === 'confirmed') setStep('bag');
      }, 250);
      return () => clearTimeout(t);
    }
  }, [isOpen, step]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const enrichedItems = cart
    .map((entry) => {
      const product =
        CATALOG.find((p) => p.id === entry.productId) ||
        customProducts.find((p) => p.id === entry.productId);
      if (!product) return null;
      return { product, quantity: entry.quantity, lineTotal: Number((product.price * entry.quantity).toFixed(2)) };
    })
    .filter(Boolean) as Array<{
    product: CatalogItem;
    quantity: number;
    lineTotal: number;
  }>;

  const subtotal = enrichedItems.reduce((sum, item) => sum + item.lineTotal, 0);
  const discount =
    appliedPromo === 'CYMBAL10' || appliedPromo === 'HOST10'
      ? Number((subtotal * 0.1).toFixed(2))
      : 0;
  const shipping = subtotal === 0 || subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : 12;
  const tax = Number(((subtotal - discount) * 0.08).toFixed(2));
  const total = Number((subtotal - discount + shipping + tax).toFixed(2));
  const budgetPct = activeBudget > 0 ? Math.min(100, Math.round((subtotal / activeBudget) * 100)) : 0;
  const overBudget = subtotal > activeBudget;

  const handleApplyPromo = () => {
    const clean = promoInput.trim().toUpperCase();
    if (clean === 'CYMBAL10' || clean === 'HOST10') {
      setAppliedPromo(clean);
      setPromoError('');
    } else if (!clean) {
      setPromoError('Enter a code such as CYMBAL10.');
    } else {
      setPromoError('Code not recognized. Try CYMBAL10 for 10% off.');
    }
  };

  const handleSubmitOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const order: SavedOrder = {
      id: `CM-${Math.floor(1000 + Math.random() * 9000)}`,
      date: new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      items: enrichedItems.map((i) => ({
        productId: i.product.id,
        name: i.product.name,
        unitLabel: i.product.unitLabel,
        price: i.product.price,
        quantity: i.quantity,
      })),
      subtotal,
      discount,
      shipping,
      tax,
      total,
      promoCode: appliedPromo ?? undefined,
      fulfillment: 'Delivery',
      deliveryName: deliveryName.trim() || 'CymbalMart Host',
      deliveryDate,
      planTitle: activePlanTitle,
    };
    setConfirmedOrder(order);
    onPlaceOrder(order);
    onClearCart();
    setAppliedPromo(null);
    setPromoInput('');
    setStep('confirmed');
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#141619]/40 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Shopping bag"
    >
      <aside
        className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E3E4E1] px-6 py-4">
          <div>
            <h2 className="font-display text-xl font-medium text-[#141619]">
              {step === 'bag'
                ? 'Shopping Bag'
                : step === 'checkout'
                ? 'Sample Checkout'
                : 'Order Confirmed'}
            </h2>
            {step === 'bag' && (
              <p className="text-xs text-[#565B63] tabular-nums">
                {enrichedItems.reduce((s, i) => s + i.quantity, 0)} items · Free delivery over{' '}
                {formatCurrency(FREE_SHIPPING_THRESHOLD)}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            aria-label="Close bag"
            className="flex h-9 w-9 items-center justify-center text-[#565B63] hover:bg-[#F1F2F0] hover:text-[#141619]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        {step === 'confirmed' && confirmedOrder ? (
          <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
            <CheckCircle2 className="h-11 w-11 text-[#1B4332]" strokeWidth={1.5} />
            <h3 className="mt-4 font-display text-2xl font-medium text-[#141619]">
              Order {confirmedOrder.id} saved
            </h3>
            <p className="mt-2 text-sm text-[#565B63]">
              Simulated local order receipt recorded for {confirmedOrder.deliveryName}. Target
              arrival: {confirmedOrder.deliveryDate}. No external charge was made.
            </p>
            <div className="mt-6 w-full space-y-2 border-y border-[#E3E4E1] py-4 text-left text-sm">
              <div className="flex justify-between text-[#565B63]">
                <span>Items</span>
                <span className="tabular-nums text-[#141619]">
                  {confirmedOrder.items.reduce((s, i) => s + i.quantity, 0)}
                </span>
              </div>
              <div className="flex justify-between font-semibold text-[#141619]">
                <span>Total</span>
                <span className="tabular-nums">{formatCurrency(confirmedOrder.total)}</span>
              </div>
            </div>
            <button
              onClick={onClose}
              className="mt-6 h-10 w-full bg-[#1B4332] text-sm font-medium text-white transition-colors hover:bg-[#143225]"
            >
              Return to CymbalMart
            </button>
          </div>
        ) : step === 'checkout' ? (
          <form onSubmit={handleSubmitOrder} className="flex flex-1 flex-col justify-between overflow-y-auto p-6">
            <div className="space-y-5">
              <p className="text-xs text-[#565B63]">
                This demo runs entirely in your browser with sample catalog data. Confirming stores
                a receipt inside your Saved tab.
              </p>

              <div>
                <label className="block text-xs font-medium text-[#141619]">Host Name</label>
                <input
                  type="text"
                  required
                  value={deliveryName}
                  onChange={(e) => setDeliveryName(e.target.value)}
                  placeholder="e.g. Jordan Ellis"
                  className="mt-1.5 h-10 w-full border border-[#E3E4E1] px-3 text-sm text-[#141619] focus:border-[#1B4332] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#141619]">
                  Preferred Delivery Date
                </label>
                <input
                  type="date"
                  required
                  value={deliveryDate}
                  onChange={(e) => setDeliveryDate(e.target.value)}
                  className="mt-1.5 h-10 w-full border border-[#E3E4E1] px-3 text-sm text-[#141619] focus:border-[#1B4332] focus:outline-none"
                />
              </div>

              <div className="border-t border-[#E3E4E1] pt-4 text-sm space-y-2">
                <div className="flex justify-between text-[#565B63]">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{formatCurrency(subtotal)}</span>
                </div>
                {discount > 0 && (
                  <div className="flex justify-between text-[#1B4332]">
                    <span>Promo ({appliedPromo})</span>
                    <span className="tabular-nums">-{formatCurrency(discount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-[#565B63]">
                  <span>Shipping</span>
                  <span className="tabular-nums">
                    {shipping === 0 ? 'Free' : formatCurrency(shipping)}
                  </span>
                </div>
                <div className="flex justify-between text-[#565B63]">
                  <span>Estimated tax (8%)</span>
                  <span className="tabular-nums">{formatCurrency(tax)}</span>
                </div>
                <div className="flex justify-between border-t border-[#E3E4E1] pt-2 text-base font-semibold text-[#141619]">
                  <span>Total</span>
                  <span className="tabular-nums">{formatCurrency(total)}</span>
                </div>
              </div>
            </div>

            <div className="mt-6 space-y-2">
              <button
                type="submit"
                className="h-11 w-full bg-[#1B4332] text-sm font-medium text-white transition-colors hover:bg-[#143225]"
              >
                Place Sample Order ({formatCurrency(total)})
              </button>
              <button
                type="button"
                onClick={() => setStep('bag')}
                className="h-10 w-full border border-[#E3E4E1] text-sm font-medium text-[#141619] hover:bg-[#F1F2F0]"
              >
                Back to bag
              </button>
            </div>
          </form>
        ) : (
          <>
            {/* Budget comparison & items */}
            <div className="flex-1 overflow-y-auto px-6 py-4">
              {enrichedItems.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                  <p className="font-display text-lg text-[#141619]">Your bag is empty</p>
                  <p className="mt-2 max-w-xs text-sm text-[#565B63]">
                    Generate a party plan in the planner or add individual pieces from the sample
                    catalog.
                  </p>
                  <button
                    onClick={onClose}
                    className="mt-5 border border-[#141619] px-5 py-2 text-xs font-medium text-[#141619] hover:bg-[#141619] hover:text-white transition-colors"
                  >
                    Continue planning
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Budget bar */}
                  <div className="border-b border-[#E3E4E1] pb-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#565B63]">Against party budget</span>
                      <span
                        className={`font-medium tabular-nums ${
                          overBudget ? 'text-[#9B2C2C]' : 'text-[#1B4332]'
                        }`}
                      >
                        {formatCurrency(subtotal)} of {formatCurrency(activeBudget)}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden bg-[#EFEFED]">
                      <div
                        className={`h-full transition-all duration-300 ${
                          overBudget ? 'bg-[#9B2C2C]' : 'bg-[#1B4332]'
                        }`}
                        style={{ width: `${budgetPct}%` }}
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] text-[#565B63]">
                      {subtotal >= FREE_SHIPPING_THRESHOLD
                        ? 'Unlocked complimentary delivery.'
                        : `Add ${formatCurrency(FREE_SHIPPING_THRESHOLD - subtotal)} more for complimentary delivery.`}
                    </p>
                  </div>

                  {/* Line items */}
                  <ul className="divide-y divide-[#E3E4E1]">
                    {enrichedItems.map(({ product, quantity, lineTotal }) => (
                      <li key={product.id} className="flex gap-3.5 py-3.5">
                        <ProductVisual
                          product={product}
                          compact
                          className="h-16 w-16 shrink-0"
                        />
                        <div className="flex flex-1 flex-col justify-between min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-[#141619]">
                                {product.name}
                              </p>
                              <p className="text-xs text-[#565B63]">
                                {product.unitLabel} · {formatCurrency(product.price)}
                              </p>
                            </div>
                            <button
                              onClick={() => onRemove(product.id)}
                              aria-label={`Remove ${product.name}`}
                              className="p-1 text-[#8B9098] hover:text-[#9B2C2C]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <div className="mt-2 flex items-center justify-between">
                            <div className="flex items-center border border-[#E3E4E1]">
                              <button
                                onClick={() => onUpdateQty(product.id, -1)}
                                aria-label="Decrease quantity"
                                className="flex h-7 w-7 items-center justify-center text-[#141619] hover:bg-[#F1F2F0]"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="w-7 text-center text-xs font-medium tabular-nums">
                                {quantity}
                              </span>
                              <button
                                onClick={() => onUpdateQty(product.id, 1)}
                                aria-label="Increase quantity"
                                className="flex h-7 w-7 items-center justify-center text-[#141619] hover:bg-[#F1F2F0]"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                            <span className="text-sm font-semibold text-[#141619] tabular-nums">
                              {formatCurrency(lineTotal)}
                            </span>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Footer totals */}
            {enrichedItems.length > 0 && (
              <div className="border-t border-[#E3E4E1] bg-[#F9F9F8] p-6">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value)}
                    placeholder="Promo code (try CYMBAL10)"
                    className="h-9 flex-1 border border-[#E3E4E1] bg-white px-3 text-xs focus:border-[#1B4332] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleApplyPromo}
                    className="h-9 border border-[#141619] px-3.5 text-xs font-medium text-[#141619] hover:bg-[#141619] hover:text-white transition-colors whitespace-nowrap"
                  >
                    Apply
                  </button>
                </div>
                {promoError && <p className="mt-1 text-[11px] text-[#9B2C2C]">{promoError}</p>}
                {appliedPromo && (
                  <p className="mt-1 text-[11px] text-[#1B4332]">
                    {appliedPromo} applied — saving {formatCurrency(discount)}.
                  </p>
                )}

                <div className="mt-4 space-y-1.5 text-sm">
                  <div className="flex justify-between text-[#565B63]">
                    <span>Subtotal</span>
                    <span className="tabular-nums">{formatCurrency(subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-[#565B63]">
                    <span>Delivery</span>
                    <span className="tabular-nums">
                      {shipping === 0 ? 'Free' : formatCurrency(shipping)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 text-base font-semibold text-[#141619]">
                    <span>Estimated total</span>
                    <span className="tabular-nums">{formatCurrency(total)}</span>
                  </div>
                </div>

                <button
                  onClick={() => setStep('checkout')}
                  className="mt-4 flex h-11 w-full items-center justify-center gap-2 bg-[#1B4332] text-sm font-medium text-white transition-colors hover:bg-[#143225]"
                >
                  <span>Proceed to Checkout</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </>
        )}
      </aside>
    </div>
  );
}
