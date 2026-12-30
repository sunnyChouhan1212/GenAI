import { useState, useEffect, useMemo } from 'react';
import { ShoppingBag, Menu, X } from 'lucide-react';
import { CATALOG, SAMPLE_BRIEFS } from './data/catalog';
import type {
  CartEntry,
  CatalogItem,
  Category,
  ChecklistTask,
  PartyBrief,
  PartyPlan,
  SavedOrder,
} from './types';
import {
  addCustomItemToPlan,
  addItemToPlan,
  alignPlanToBudget,
  buildPartyPlan,
  generateChecklistFromPlan,
  parsePartyPrompt,
  refinePlanWithCommand,
  removeItemFromPlan,
  setQuantityInPlan,
  swapItemInPlan,
  updatePlanBudget,
  updatePlanGuests,
  updateQuantityInPlan,
} from './utils/plannerAgent';
import { PlannerView, type PlannerStep } from './components/PlannerView';
import { CatalogView } from './components/CatalogView';
import { ChecklistView } from './components/ChecklistView';
import { SavedView } from './components/SavedView';
import { CartDrawer } from './components/CartDrawer';
import { ProductModal } from './components/ProductModal';
import { AssistantDrawer } from './components/AssistantDrawer';
import {
  createWelcomeMessage,
  respondAsAssistant,
  type AssistantAction,
  type AssistantMessage,
} from './utils/assistantBot';

type Tab = 'planner' | 'catalog' | 'checklist' | 'saved';

const STORAGE_KEYS = {
  plan: 'cymbalmart_active_plan_v1',
  cart: 'cymbalmart_cart_v1',
  savedPlans: 'cymbalmart_saved_plans_v1',
  checklist: 'cymbalmart_checklist_v1',
  orders: 'cymbalmart_orders_v1',
  chat: 'cymbalmart_assistant_history_v1',
};

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function createInitialPlan(): PartyPlan {
  const defaultBrief = parsePartyPrompt(SAMPLE_BRIEFS[0].prompt, {
    specialRequests: SAMPLE_BRIEFS[0].specialRequests || '',
  });
  return buildPartyPlan(defaultBrief);
}

function hydratePlan(raw: PartyPlan | null): PartyPlan {
  if (!raw) return createInitialPlan();
  return {
    ...raw,
    brief: {
      ...raw.brief,
      specialRequests: raw.brief.specialRequests ?? '',
    },
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('planner');
  const [plannerStep, setPlannerStep] = useState<PlannerStep>('define');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [activePlan, setActivePlan] = useState<PartyPlan>(() =>
    hydratePlan(safeRead<PartyPlan | null>(STORAGE_KEYS.plan, null))
  );

  const [cart, setCart] = useState<CartEntry[]>(() =>
    safeRead<CartEntry[]>(STORAGE_KEYS.cart, [])
  );

  const [savedPlans, setSavedPlans] = useState<PartyPlan[]>(() =>
    safeRead<PartyPlan[]>(STORAGE_KEYS.savedPlans, [])
  );

  const [checklist, setChecklist] = useState<ChecklistTask[]>(() => {
    const stored = safeRead<ChecklistTask[] | null>(STORAGE_KEYS.checklist, null);
    if (stored && stored.length > 0) return stored;
    return generateChecklistFromPlan(
      hydratePlan(safeRead<PartyPlan | null>(STORAGE_KEYS.plan, null))
    );
  });

  const [orders, setOrders] = useState<SavedOrder[]>(() =>
    safeRead<SavedOrder[]>(STORAGE_KEYS.orders, [])
  );

  const [assistantMessages, setAssistantMessages] = useState<AssistantMessage[]>(() => {
    const stored = safeRead<AssistantMessage[] | null>(STORAGE_KEYS.chat, null);
    if (stored && stored.length > 0) return stored;
    const seedPlan = hydratePlan(safeRead<PartyPlan | null>(STORAGE_KEYS.plan, null));
    return [createWelcomeMessage(seedPlan)];
  });

  const [cartOpen, setCartOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<CatalogItem | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.plan, JSON.stringify(activePlan));
    } catch {
      // ignore storage quota errors
    }
  }, [activePlan]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.cart, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.savedPlans, JSON.stringify(savedPlans));
    } catch {
      // ignore
    }
  }, [savedPlans]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.checklist, JSON.stringify(checklist));
    } catch {
      // ignore
    }
  }, [checklist]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.orders, JSON.stringify(orders));
    } catch {
      // ignore
    }
  }, [orders]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.chat,
        JSON.stringify(assistantMessages.slice(-40))
      );
    } catch {
      // ignore
    }
  }, [assistantMessages]);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((current) => (current === message ? null : current));
    }, 2600);
  };

  const totalBagItems = useMemo(
    () => cart.reduce((sum, entry) => sum + entry.quantity, 0),
    [cart]
  );

  const planProductIds = useMemo(
    () => new Set(activePlan.items.map((line) => line.product.id)),
    [activePlan]
  );

  // Planner handlers
  const handleGenerateFromPrompt = (prompt: string, overrides?: Partial<PartyBrief>) => {
    const brief = parsePartyPrompt(prompt, overrides);
    const nextPlan = buildPartyPlan(brief);
    setActivePlan(nextPlan);
    setChecklist(generateChecklistFromPlan(nextPlan));
    showToast(`Generated ${nextPlan.items.length}-item list for ${nextPlan.brief.guests} guests`);
  };

  const handleGenerateFromBrief = (brief: PartyBrief) => {
    const nextPlan = buildPartyPlan(brief);
    setActivePlan(nextPlan);
    setChecklist(generateChecklistFromPlan(nextPlan));
    showToast(`Built plan for ${nextPlan.brief.guests} guests under $${nextPlan.brief.budget}`);
  };

  const handleRefine = (command: string) => {
    const updated = refinePlanWithCommand(activePlan, command);
    setActivePlan(updated);
    showToast('Updated your party plan');
  };

  const handleAlignToBudget = () => {
    const aligned = alignPlanToBudget(activePlan);
    setActivePlan(aligned);
    showToast(
      aligned.remainingBudget >= 0
        ? `Aligned within $${aligned.brief.budget} budget`
        : 'Trimmed to lowest core picks'
    );
  };

  const handleSwapItem = (oldProductId: string, newProduct: CatalogItem) => {
    const updated = swapItemInPlan(activePlan, oldProductId, newProduct);
    setActivePlan(updated);
    showToast(`Swapped in ${newProduct.name}`);
  };

  const handleUpdatePlanQty = (productId: string, delta: number) => {
    setActivePlan((prev) => updateQuantityInPlan(prev, productId, delta));
  };

  const handleSetPlanQty = (productId: string, qty: number) => {
    setActivePlan((prev) => setQuantityInPlan(prev, productId, qty));
  };

  const handleUpdateBudget = (nextBudget: number) => {
    setActivePlan((prev) => updatePlanBudget(prev, nextBudget));
  };

  const handleUpdateGuests = (nextGuests: number) => {
    setActivePlan((prev) => updatePlanGuests(prev, nextGuests));
  };

  const handleAddCustomItem = (input: {
    name: string;
    category: Category;
    price: number;
    quantity: number;
    unitLabel?: string;
  }) => {
    setActivePlan((prev) => addCustomItemToPlan(prev, input));
    showToast(`Added "${input.name.trim()}" to shopping list`);
  };

  const handleRemovePlanItem = (productId: string) => {
    setActivePlan((prev) => removeItemFromPlan(prev, productId));
    showToast('Item removed · totals recalculated');
  };

  const handleAddToPlan = (product: CatalogItem) => {
    setActivePlan((prev) => addItemToPlan(prev, product));
    showToast(`Added ${product.name} to active plan`);
  };

  const handleSavePlan = () => {
    setSavedPlans((prev) => {
      const snapshot: PartyPlan = {
        ...activePlan,
        id: `saved-${Date.now()}`,
        createdAt: new Date().toISOString(),
      };
      return [snapshot, ...prev.slice(0, 19)];
    });
    setJustSaved(true);
    showToast('Saved snapshot to Saved Plans');
    window.setTimeout(() => setJustSaved(false), 2000);
  };

  const handleLoadSavedPlan = (plan: PartyPlan) => {
    const hydrated = hydratePlan(plan);
    setActivePlan(hydrated);
    setChecklist(generateChecklistFromPlan(hydrated));
    setActiveTab('planner');
    setPlannerStep('review');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast(`Loaded "${hydrated.title}"`);
  };

  const handleDeleteSavedPlan = (planId: string) => {
    setSavedPlans((prev) => prev.filter((p) => p.id !== planId));
  };

  // Cart handlers
  const handleAddToCart = (product: CatalogItem, quantity: number) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.productId === product.id);
      if (existing) {
        return prev.map((c) =>
          c.productId === product.id ? { ...c, quantity: c.quantity + quantity } : c
        );
      }
      return [...prev, { productId: product.id, quantity }];
    });
    showToast(`Added ${quantity} × ${product.name} to bag`);
  };

  const handleAddAllPlanToCart = () => {
    setCart((prev) => {
      const map = new Map<string, number>(prev.map((c) => [c.productId, c.quantity]));
      for (const line of activePlan.items) {
        map.set(line.product.id, (map.get(line.product.id) ?? 0) + line.quantity);
      }
      return Array.from(map.entries()).map(([productId, quantity]) => ({ productId, quantity }));
    });
    setCartOpen(true);
  };

  const handleUpdateCartQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) =>
          c.productId === productId ? { ...c, quantity: c.quantity + delta } : c
        )
        .filter((c) => c.quantity > 0)
    );
  };

  const handleRemoveCartItem = (productId: string) => {
    setCart((prev) => prev.filter((c) => c.productId !== productId));
  };

  const handlePlaceOrder = (order: SavedOrder) => {
    setOrders((prev) => [order, ...prev]);
    showToast(`CymbalMart order ${order.id} saved`);
  };

  // Checklist handlers
  const handleToggleTask = (taskId: string) => {
    setChecklist((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, completed: !t.completed } : t))
    );
  };

  const handleAddTask = (label: string, stage: ChecklistTask['stage']) => {
    setChecklist((prev) => [
      ...prev,
      {
        id: `chk-${Date.now()}`,
        stage,
        label,
        category: 'Custom',
        completed: false,
      },
    ]);
  };

  const handleDeleteTask = (taskId: string) => {
    setChecklist((prev) => prev.filter((t) => t.id !== taskId));
  };

  const handleRegenerateChecklist = () => {
    setChecklist(generateChecklistFromPlan(activePlan));
    showToast('Checklist synced with active plan');
  };

  // Assistant handlers
  const handleAssistantSend = (text: string) => {
    const userMsg: AssistantMessage = {
      id: `msg-${Date.now()}-u`,
      role: 'user',
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const result = respondAsAssistant(text, {
      plan: activePlan,
      cart,
      checklist,
      savedPlansCount: savedPlans.length,
    });

    if (result.updatedPlan) {
      setActivePlan(result.updatedPlan);
      setChecklist(generateChecklistFromPlan(result.updatedPlan));
    }

    setAssistantMessages((prev) => [...prev, userMsg, result.message]);
  };

  const handleAssistantReset = () => {
    setAssistantMessages([createWelcomeMessage(activePlan)]);
    showToast('Conversation reset');
  };

  const handleAssistantAction = (action: AssistantAction) => {
    if (action.kind === 'navigate') {
      switchTab(action.tab);
      if (action.plannerStep) setPlannerStep(action.plannerStep);
    } else if (action.kind === 'open-bag') {
      setCartOpen(true);
    } else if (action.kind === 'align-budget') {
      handleAlignToBudget();
    } else if (action.kind === 'swap-item') {
      const replacement = CATALOG.find((p) => p.id === action.newProductId);
      if (replacement) handleSwapItem(action.oldProductId, replacement);
    } else if (action.kind === 'add-to-cart') {
      const item = CATALOG.find((p) => p.id === action.productId);
      if (item) handleAddToCart(item, 1);
    } else if (action.kind === 'add-to-plan') {
      const item = CATALOG.find((p) => p.id === action.productId);
      if (item) handleAddToPlan(item);
    }
  };

  const navItems: Array<{ id: Tab; label: string }> = [
    { id: 'planner', label: 'Planner' },
    { id: 'catalog', label: 'Catalog' },
    { id: 'checklist', label: 'Checklist' },
    { id: 'saved', label: 'Saved' },
  ];

  const switchTab = (tab: Tab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F9F9F8] text-[#141619]">
      {/* Strictly 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-[#E3E4E1] bg-[#F9F9F8]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-8 px-6">
          {/* Zone 1: Single-element Brand wordmark */}
          <button
            onClick={() => {
              switchTab('planner');
              setPlannerStep('define');
            }}
            className="font-display text-2xl font-medium tracking-tight text-[#141619] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#1B4332]"
          >
            CymbalMart
          </button>

          {/* Zone 2: 4 single-line text nav links */}
          <nav className="hidden items-center gap-8 md:flex" aria-label="Primary navigation">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => switchTab(item.id)}
                  className={`relative py-1 text-sm transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#1B4332] ${
                    active
                      ? 'font-medium text-[#141619] underline decoration-[#1B4332] decoration-2 underline-offset-8'
                      : 'text-[#565B63] hover:text-[#141619]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => setCartOpen(true)}
              className="inline-flex h-9 items-center gap-2 bg-[#1B4332] px-4 text-xs font-medium text-white transition-colors hover:bg-[#143225] whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span className="tabular-nums">Bag ({totalBagItems})</span>
            </button>

            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="flex h-9 w-9 items-center justify-center border border-[#E3E4E1] bg-white text-[#141619] md:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile navigation drawer */}
        {mobileMenuOpen && (
          <nav
            className="flex flex-col border-t border-[#E3E4E1] bg-white px-6 py-3 md:hidden"
            aria-label="Mobile navigation"
          >
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => switchTab(item.id)}
                className={`py-2.5 text-left text-sm ${
                  activeTab === item.id ? 'font-semibold text-[#1B4332]' : 'text-[#565B63]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {activeTab === 'planner' && (
          <PlannerView
            plan={activePlan}
            step={plannerStep}
            onStepChange={setPlannerStep}
            onGenerateFromPrompt={handleGenerateFromPrompt}
            onGenerateFromBrief={handleGenerateFromBrief}
            onRefine={handleRefine}
            onAlignToBudget={handleAlignToBudget}
            onSwapItem={handleSwapItem}
            onUpdatePlanQty={handleUpdatePlanQty}
            onSetPlanQty={handleSetPlanQty}
            onUpdateBudget={handleUpdateBudget}
            onUpdateGuests={handleUpdateGuests}
            onAddProductToPlan={handleAddToPlan}
            onAddCustomItem={handleAddCustomItem}
            onRemovePlanItem={handleRemovePlanItem}
            onAddAllToCart={handleAddAllPlanToCart}
            onAddSingleToCart={handleAddToCart}
            onSavePlan={handleSavePlan}
            onPlacePlanOrder={handlePlaceOrder}
            onOpenChecklist={() => switchTab('checklist')}
            onOpenSaved={() => switchTab('saved')}
            onSelectProduct={setSelectedProduct}
            justSaved={justSaved}
          />
        )}

        {activeTab === 'catalog' && (
          <CatalogView
            planProductIds={planProductIds}
            onAddToCart={handleAddToCart}
            onAddToPlan={handleAddToPlan}
            onSelectProduct={setSelectedProduct}
          />
        )}

        {activeTab === 'checklist' && (
          <ChecklistView
            plan={activePlan}
            tasks={checklist}
            onToggleTask={handleToggleTask}
            onAddTask={handleAddTask}
            onDeleteTask={handleDeleteTask}
            onRegenerate={handleRegenerateChecklist}
          />
        )}

        {activeTab === 'saved' && (
          <SavedView
            savedPlans={savedPlans}
            orders={orders}
            onLoadPlan={handleLoadSavedPlan}
            onDeletePlan={handleDeleteSavedPlan}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-[#E3E4E1] bg-white">
        <div className="mx-auto flex max-w-[1200px] flex-col items-start justify-between gap-4 px-6 py-8 text-xs text-[#565B63] sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <span className="font-display text-base font-medium text-[#141619]">CymbalMart</span>
            <span aria-hidden="true">·</span>
            <span>Party planning & sample entertaining catalog</span>
          </div>
          <div className="flex items-center gap-6">
            <button onClick={() => switchTab('planner')} className="hover:text-[#141619]">
              Planner
            </button>
            <button onClick={() => switchTab('catalog')} className="hover:text-[#141619]">
              Catalog
            </button>
            <button onClick={() => switchTab('checklist')} className="hover:text-[#141619]">
              Checklist
            </button>
            <button onClick={() => switchTab('saved')} className="hover:text-[#141619]">
              Saved
            </button>
          </div>
        </div>
      </footer>

      {/* Shopping Bag Drawer */}
      <CartDrawer
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        customProducts={activePlan.items
          .map((l) => l.product)
          .filter((p) => p.id.startsWith('custom-'))}
        activeBudget={activePlan.brief.budget}
        activePlanTitle={activePlan.title}
        onUpdateQty={handleUpdateCartQty}
        onRemove={handleRemoveCartItem}
        onClearCart={() => setCart([])}
        onPlaceOrder={handlePlaceOrder}
      />

      {/* Product Detail Modal */}
      <ProductModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={handleAddToCart}
        onAddToPlan={handleAddToPlan}
        isInPlan={selectedProduct ? planProductIds.has(selectedProduct.id) : false}
      />

      {/* Rule-based CymbalMart Assistant */}
      <AssistantDrawer
        messages={assistantMessages}
        onSendMessage={handleAssistantSend}
        onResetChat={handleAssistantReset}
        onAction={handleAssistantAction}
        onAddProductToCart={(product) => handleAddToCart(product, 1)}
        onAddProductToPlan={handleAddToPlan}
      />

      {/* Subtle Transient Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 bg-[#141619] px-5 py-2.5 text-xs font-medium text-white shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
