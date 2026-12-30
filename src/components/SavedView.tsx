import { Trash2, ArrowUpRight, ReceiptText } from 'lucide-react';
import type { PartyPlan, SavedOrder } from '../types';
import { formatCurrency } from '../utils/plannerAgent';

interface SavedViewProps {
  savedPlans: PartyPlan[];
  orders: SavedOrder[];
  onLoadPlan: (plan: PartyPlan) => void;
  onDeletePlan: (planId: string) => void;
}

export function SavedView({
  savedPlans,
  orders,
  onLoadPlan,
  onDeletePlan,
}: SavedViewProps) {
  return (
    <div className="mx-auto max-w-[1100px] px-6 py-10 pb-20 space-y-14">
      {/* Saved Plans */}
      <section>
        <div className="border-b border-[#E3E4E1] pb-5">
          <p className="text-xs tracking-wider text-[#565B63] uppercase">
            Stored Locally in Your Browser
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-medium tracking-tight text-[#141619] md:text-4xl">
            Saved Party Plans
          </h1>
        </div>

        {savedPlans.length === 0 ? (
          <div className="mt-8 border border-[#E3E4E1] bg-white p-12 text-center">
            <p className="font-display text-xl text-[#141619]">No saved plans yet</p>
            <p className="mt-2 text-sm text-[#565B63]">
              Click “Save Plan” inside the Planner to snapshot your favorite event setups here.
            </p>
          </div>
        ) : (
          <div className="mt-6 divide-y divide-[#E3E4E1] border-b border-[#E3E4E1]">
            {savedPlans.map((plan) => (
              <article
                key={plan.id}
                className="flex flex-col justify-between gap-4 py-6 md:flex-row md:items-center"
              >
                <div className="min-w-0">
                  <p className="text-xs text-[#565B63]">
                    {plan.brief.occasion} · {plan.brief.style} · {plan.brief.guests} guests ·{' '}
                    {new Date(plan.createdAt).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </p>
                  <h2 className="mt-1 font-display text-xl font-medium text-[#141619]">
                    {plan.title}
                  </h2>
                  <p className="mt-1 text-xs text-[#565B63] tabular-nums">
                    {plan.items.length} items · {formatCurrency(plan.totalCost)} total (
                    {formatCurrency(plan.perGuestCost)} / guest) against{' '}
                    {formatCurrency(plan.brief.budget)} budget
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <button
                    onClick={() => onLoadPlan(plan)}
                    className="inline-flex h-9 items-center gap-1.5 bg-[#1B4332] px-4 text-xs font-medium text-white transition-colors hover:bg-[#143225] whitespace-nowrap"
                  >
                    <span>Load into Planner</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => onDeletePlan(plan.id)}
                    aria-label={`Delete saved plan ${plan.title}`}
                    className="inline-flex h-9 w-9 items-center justify-center border border-[#E3E4E1] text-[#8B9098] hover:border-[#9B2C2C] hover:text-[#9B2C2C] transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Sample Order Receipts */}
      <section>
        <div className="border-b border-[#E3E4E1] pb-5">
          <p className="text-xs tracking-wider text-[#565B63] uppercase">
            Sample Checkout History
          </p>
          <h2 className="mt-1 font-display text-2xl font-medium text-[#141619]">
            Order Receipts
          </h2>
        </div>

        {orders.length === 0 ? (
          <div className="mt-6 flex items-center gap-3 border border-[#E3E4E1] bg-white p-6 text-sm text-[#565B63]">
            <ReceiptText className="h-5 w-5 shrink-0 text-[#8B9098]" strokeWidth={1.5} />
            <span>Completed sample checkouts from your shopping bag will appear here.</span>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
            {orders.map((order) => (
              <article key={order.id} className="border border-[#E3E4E1] bg-white p-6">
                <div className="flex items-start justify-between gap-2 border-b border-[#E3E4E1] pb-3">
                  <div>
                    <p className="text-xs font-medium text-[#1B4332]">{order.id} · Confirmed</p>
                    <p className="mt-0.5 text-sm font-semibold text-[#141619]">
                      {order.planTitle || 'Custom Supply Order'}
                    </p>
                    <p className="text-xs text-[#565B63]">
                      {order.deliveryName} · {order.fulfillment || 'Delivery'} target {order.deliveryDate}
                    </p>
                  </div>
                  <span className="text-base font-semibold text-[#141619] tabular-nums">
                    {formatCurrency(order.total)}
                  </span>
                </div>

                <ul className="mt-3 space-y-1.5 text-xs text-[#565B63]">
                  {order.items.slice(0, 4).map((item) => (
                    <li key={item.productId} className="flex justify-between gap-2">
                      <span className="truncate">
                        {item.quantity} × {item.name}
                      </span>
                      <span className="shrink-0 tabular-nums text-[#141619]">
                        {formatCurrency(item.price * item.quantity)}
                      </span>
                    </li>
                  ))}
                  {order.items.length > 4 && (
                    <li className="text-[11px] text-[#8B9098]">
                      + {order.items.length - 4} more item(s)
                    </li>
                  )}
                </ul>

                <p className="mt-4 border-t border-[#ECECE9] pt-2.5 text-[11px] text-[#8B9098]">
                  Placed {order.date}
                  {order.promoCode ? ` · Promo ${order.promoCode} applied` : ''}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
