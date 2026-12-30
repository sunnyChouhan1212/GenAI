import { useState, useEffect, useMemo } from 'react';
import {
  ArrowRight,
  ArrowLeft,
  ArrowLeftRight,
  Minus,
  Plus,
  Trash2,
  Bookmark,
  ShoppingBag,
  ListChecks,
  Check,
  AlertCircle,
  CheckCircle2,
  Scale,
  Mic,
  MicOff,
} from 'lucide-react';
import { useVoiceControl } from '../hooks/useVoiceControl';
import {
  CATALOG,
  CATEGORIES,
  DIETARY_OPTIONS,
  HERO_IMAGE,
  OCCASIONS,
  SAMPLE_BRIEFS,
  STYLES,
} from '../data/catalog';
import type {
  CatalogItem,
  Category,
  DietaryTag,
  Occasion,
  PartyBrief,
  PartyPlan,
  PartyStyle,
  PriceTier,
  SavedOrder,
} from '../types';
import {
  auditPlanConstraints,
  formatCurrency,
  getAlternativesForItem,
} from '../utils/plannerAgent';
import { ProductVisual } from './ProductVisual';

export type PlannerStep = 'define' | 'review' | 'checkout';

interface PlannerViewProps {
  plan: PartyPlan;
  step: PlannerStep;
  onStepChange: (step: PlannerStep) => void;
  onGenerateFromPrompt: (prompt: string, overrides?: Partial<PartyBrief>) => void;
  onGenerateFromBrief: (brief: PartyBrief) => void;
  onRefine: (command: string) => void;
  onAlignToBudget: () => void;
  onSwapItem: (oldProductId: string, newProduct: CatalogItem) => void;
  onUpdatePlanQty: (productId: string, delta: number) => void;
  onSetPlanQty: (productId: string, qty: number) => void;
  onUpdateBudget: (budget: number) => void;
  onUpdateGuests: (guests: number) => void;
  onAddProductToPlan: (product: CatalogItem) => void;
  onAddCustomItem: (input: {
    name: string;
    category: Category;
    price: number;
    quantity: number;
    unitLabel?: string;
  }) => void;
  onRemovePlanItem: (productId: string) => void;
  onAddAllToCart: () => void;
  onAddSingleToCart: (product: CatalogItem, quantity: number) => void;
  onSavePlan: () => void;
  onPlacePlanOrder: (order: SavedOrder) => void;
  onOpenChecklist: () => void;
  onOpenSaved: () => void;
  onSelectProduct: (product: CatalogItem) => void;
  justSaved: boolean;
}

const CATEGORY_COLORS: Record<string, string> = {
  Tableware: '#1B4332',
  'Decor & Lighting': '#4E6E5D',
  'Food & Bites': '#8C7A6B',
  'Drinks & Bar': '#5E7C83',
  'Favors & Games': '#B5A898',
};

const QUICK_REFINEMENTS = [
  'Cut cost by $40',
  'Add mocktails',
  'Make it 24 guests',
  'Swap candles for string lights',
  'Upgrade to elevated tier',
];

const FREE_SHIPPING_THRESHOLD = 125;

export function PlannerView({
  plan,
  step,
  onStepChange,
  onGenerateFromPrompt,
  onGenerateFromBrief,
  onRefine,
  onAlignToBudget,
  onSwapItem,
  onUpdatePlanQty,
  onSetPlanQty,
  onUpdateBudget,
  onUpdateGuests,
  onAddProductToPlan,
  onAddCustomItem,
  onRemovePlanItem,
  onAddAllToCart,
  onAddSingleToCart,
  onSavePlan,
  onPlacePlanOrder,
  onOpenChecklist,
  onOpenSaved,
  onSelectProduct,
  justSaved,
}: PlannerViewProps) {
  const [promptInput, setPromptInput] = useState(plan.brief.prompt);
  const [occasion, setOccasion] = useState<Occasion>(plan.brief.occasion);
  const [guests, setGuests] = useState<number>(plan.brief.guests);
  const [budget, setBudget] = useState<number>(plan.brief.budget);
  const [style, setStyle] = useState<PartyStyle>(plan.brief.style);
  const [setting, setSetting] = useState<'Indoor' | 'Outdoor'>(plan.brief.setting);
  const [tierPreference, setTierPreference] = useState<'Auto' | PriceTier>(
    plan.brief.tierPreference
  );
  const [dietary, setDietary] = useState<DietaryTag[]>(plan.brief.dietary);
  const [specialRequests, setSpecialRequests] = useState<string>(
    plan.brief.specialRequests || ''
  );

  const [refineInput, setRefineInput] = useState('');
  const [swapOpenFor, setSwapOpenFor] = useState<string | null>(null);
  const [heroImgError, setHeroImgError] = useState(false);

  // Inline Add Item drawer inside Step 2 (Review list)
  const [showAddPanel, setShowAddPanel] = useState(false);
  const [addMode, setAddMode] = useState<'catalog' | 'custom'>('catalog');
  const [catalogQuery, setCatalogQuery] = useState('');
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState<Category>('Food & Bites');
  const [customPrice, setCustomPrice] = useState('24');
  const [customQty, setCustomQty] = useState('1');
  const [customUnit, setCustomUnit] = useState('');

  // Voice dictation for Step 1 brief intent & Step 3 refinements
  const [voiceTarget, setVoiceTarget] = useState<'intent' | 'refine' | null>(null);
  const {
    recognitionSupported,
    isListening,
    interimTranscript,
    voiceError,
    clearVoiceError,
    startListening,
    stopListening,
  } = useVoiceControl();

  const toggleDictation = (target: 'intent' | 'refine') => {
    if (isListening) {
      stopListening();
      setVoiceTarget(null);
      return;
    }
    setVoiceTarget(target);
    startListening((spoken) => {
      if (target === 'intent') {
        setPromptInput(spoken);
      } else {
        setRefineInput('');
        onRefine(spoken);
      }
      setVoiceTarget(null);
    });
  };

  // Step 3 Checkout state
  const [fulfillment, setFulfillment] = useState<'Delivery' | 'Pickup'>('Delivery');
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<string | null>(null);
  const [promoError, setPromoError] = useState('');
  const [deliveryName, setDeliveryName] = useState('');
  const [deliveryDate, setDeliveryDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 5);
    return d.toISOString().split('T')[0];
  });
  const [confirmedOrder, setConfirmedOrder] = useState<SavedOrder | null>(null);

  useEffect(() => {
    setPromptInput(plan.brief.prompt);
    setOccasion(plan.brief.occasion);
    setGuests(plan.brief.guests);
    setBudget(plan.brief.budget);
    setStyle(plan.brief.style);
    setSetting(plan.brief.setting);
    setTierPreference(plan.brief.tierPreference);
    setDietary(plan.brief.dietary);
    setSpecialRequests(plan.brief.specialRequests || '');
  }, [
    plan.id,
    plan.brief.prompt,
    plan.brief.occasion,
    plan.brief.guests,
    plan.brief.budget,
    plan.brief.style,
    plan.brief.setting,
    plan.brief.tierPreference,
    plan.brief.dietary,
    plan.brief.specialRequests,
  ]);

  const constraintChecks = useMemo(() => auditPlanConstraints(plan), [plan]);
  const attentionCount = constraintChecks.filter((c) => c.status === 'attention').length;

  const toggleDietary = (tag: DietaryTag) => {
    setDietary((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleDefineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setConfirmedOrder(null);
    onGenerateFromBrief({
      prompt:
        promptInput.trim() ||
        `${setting} ${style} ${occasion} for ${guests} guests under $${budget}`,
      occasion,
      guests,
      budget,
      style,
      setting,
      tierPreference,
      dietary,
      specialRequests: specialRequests.trim(),
    });
    onStepChange('review');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSampleClick = (sample: (typeof SAMPLE_BRIEFS)[number]) => {
    setConfirmedOrder(null);
    setPromptInput(sample.prompt);
    setSpecialRequests(sample.specialRequests || '');
    onGenerateFromPrompt(sample.prompt, { specialRequests: sample.specialRequests || '' });
    onStepChange('review');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRefineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!refineInput.trim()) return;
    onRefine(refineInput.trim());
    setRefineInput('');
  };

  const categoryTotals = CATEGORIES.map((cat) => {
    const amount = plan.items
      .filter((i) => i.product.category === cat)
      .reduce((s, i) => s + i.lineTotal, 0);
    const pct = plan.totalCost > 0 ? Math.round((amount / plan.totalCost) * 100) : 0;
    return { category: cat, amount, pct };
  }).filter((c) => c.amount > 0);

  const isOverBudget = plan.remainingBudget < 0;
  const budgetRatio =
    plan.brief.budget > 0
      ? Math.min(100, Math.round((plan.totalCost / plan.brief.budget) * 100))
      : 0;

  // Step 3 totals
  const discount =
    appliedPromo === 'CYMBAL10' || appliedPromo === 'HOST10'
      ? Number((plan.totalCost * 0.1).toFixed(2))
      : 0;
  const shipping =
    fulfillment === 'Pickup' || plan.totalCost === 0 || plan.totalCost >= FREE_SHIPPING_THRESHOLD
      ? 0
      : 12;
  const tax = Number(((plan.totalCost - discount) * 0.08).toFixed(2));
  const finalTotal = Number((plan.totalCost - discount + shipping + tax).toFixed(2));

  const handleApplyPromo = () => {
    const clean = promoInput.trim().toUpperCase();
    if (clean === 'CYMBAL10' || clean === 'HOST10') {
      setAppliedPromo(clean);
      setPromoError('');
    } else if (!clean) {
      setPromoError('Try CYMBAL10 for 10% off.');
    } else {
      setPromoError('Code not recognized. Try CYMBAL10.');
    }
  };

  const handleFinalizeOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const order: SavedOrder = {
      id: `CM-${Math.floor(1000 + Math.random() * 9000)}`,
      date: new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      items: plan.items.map((line) => ({
        productId: line.product.id,
        name: line.product.name,
        unitLabel: line.product.unitLabel,
        price: line.product.price,
        quantity: line.quantity,
      })),
      subtotal: plan.totalCost,
      discount,
      shipping,
      tax,
      total: finalTotal,
      promoCode: appliedPromo ?? undefined,
      fulfillment,
      deliveryName: deliveryName.trim() || 'CymbalMart Host',
      deliveryDate,
      planTitle: plan.title,
    };
    setConfirmedOrder(order);
    onPlacePlanOrder(order);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cujSteps: Array<{ id: PlannerStep; num: string; label: string; hint: string }> = [
    { id: 'define', num: '01', label: 'Define event', hint: 'Type, theme, budget & guests' },
    {
      id: 'review',
      num: '02',
      label: 'Review list',
      hint: `${plan.items.length} items · ${formatCurrency(plan.totalCost)}`,
    },
    {
      id: 'checkout',
      num: '03',
      label: 'Refine & Checkout',
      hint: attentionCount > 0 ? `${attentionCount} check(s) to review` : 'Ready to finalize',
    },
  ];

  return (
    <div className="pb-20">
      {/* Compact 3-Step CUJ Progress Bar */}
      <div className="border-b border-[#E3E4E1] bg-white">
        <div className="mx-auto grid max-w-[1200px] grid-cols-1 divide-y divide-[#E3E4E1] px-6 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {cujSteps.map((s) => {
            const active = step === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setConfirmedOrder(null);
                  onStepChange(s.id);
                }}
                className={`flex items-center justify-between gap-3 py-3.5 text-left transition-colors sm:px-5 sm:first:pl-0 sm:last:pr-0 ${
                  active ? 'text-[#141619]' : 'text-[#565B63] hover:text-[#141619]'
                }`}
              >
                <div className="flex items-baseline gap-2.5 min-w-0">
                  <span
                    className={`text-xs font-medium tabular-nums ${
                      active ? 'text-[#1B4332]' : 'text-[#8B9098]'
                    }`}
                  >
                    {s.num}.
                  </span>
                  <div className="min-w-0">
                    <p className={`text-sm truncate ${active ? 'font-semibold' : 'font-medium'}`}>
                      {s.label}
                    </p>
                    <p className="text-[11px] text-[#8B9098] truncate tabular-nums">{s.hint}</p>
                  </div>
                </div>
                {active && (
                  <span className="text-[11px] font-medium text-[#1B4332] shrink-0">Active</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* STEP 1: DEFINE EVENT */}
      {step === 'define' && (
        <section className="mx-auto max-w-[1200px] px-6 pt-8 md:pt-12">
          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
            <div className="flex flex-col justify-between lg:col-span-7">
              <div>
                <p className="text-xs font-medium tracking-wider text-[#565B63] uppercase">
                  01. Define Your Event · CymbalMart Shopping Agent
                </p>
                <h1 className="headline-balance mt-3 font-display text-[clamp(2rem,3.6vw,3.1rem)] font-medium leading-[1.08] tracking-[-0.02em] text-[#141619]">
                  Tell us the occasion. We build the budget-ready list.
                </h1>
                <p className="mt-3 max-w-[58ch] text-[15px] leading-relaxed text-[#565B63]">
                  Enter your party type, theme, budget, guest count, and any special requests. Our
                  built-in CymbalMart planner scales quantities and checks preferences locally with
                  no external API calls.
                </p>
              </div>

              <form
                onSubmit={handleDefineSubmit}
                className="mt-7 space-y-5 border border-[#E3E4E1] bg-white p-6"
              >
                {/* Free-text intent with optional voice dictation */}
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="party-intent-input"
                      className="block text-xs font-medium text-[#141619]"
                    >
                      Describe your event intent (optional shortcut)
                    </label>
                    <button
                      type="button"
                      onClick={() => toggleDictation('intent')}
                      aria-label={
                        isListening && voiceTarget === 'intent'
                          ? 'Stop dictating event intent'
                          : 'Dictate event intent'
                      }
                      className={`inline-flex items-center gap-1 border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        isListening && voiceTarget === 'intent'
                          ? 'border-[#1B4332] bg-[#1B4332] text-white'
                          : recognitionSupported
                          ? 'border-[#D5D7D3] bg-[#F9F9F8] text-[#141619] hover:border-[#1B4332] hover:text-[#1B4332]'
                          : 'border-[#E3E4E1] bg-[#F9F9F8] text-[#8B9098]'
                      }`}
                    >
                      {isListening && voiceTarget === 'intent' ? (
                        <>
                          <MicOff className="h-3 w-3" />
                          <span>Stop</span>
                        </>
                      ) : (
                        <>
                          <Mic className="h-3 w-3" />
                          <span>{recognitionSupported ? 'Dictate' : 'Type below'}</span>
                        </>
                      )}
                    </button>
                  </div>
                  <textarea
                    id="party-intent-input"
                    rows={2}
                    value={promptInput}
                    onChange={(e) => setPromptInput(e.target.value)}
                    placeholder="e.g. Outdoor garden birthday brunch for 18 guests under $340, botanical theme, vegetarian and alcohol-free..."
                    className="mt-1.5 w-full resize-none border border-[#D5D7D3] bg-[#F9F9F8] p-3 text-sm leading-relaxed text-[#141619] placeholder:text-[#8B9098] focus:border-[#1B4332] focus:bg-white focus:outline-none"
                  />
                  {isListening && voiceTarget === 'intent' && (
                    <p className="mt-1 text-[11px] text-[#1B4332]" role="status" aria-live="polite">
                      Listening… {interimTranscript || 'Describe your event aloud.'}
                    </p>
                  )}
                  {!isListening && voiceTarget === 'intent' && voiceError && (
                    <p className="mt-1 flex items-center justify-between gap-2 text-[11px] text-[#9B2C2C]">
                      <span>{voiceError}</span>
                      <button type="button" onClick={clearVoiceError} className="underline">
                        Dismiss
                      </button>
                    </p>
                  )}
                </div>

                {/* Structured fields */}
                <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="party-type-select"
                      className="block text-xs font-medium text-[#141619]"
                    >
                      Party type
                    </label>
                    <select
                      id="party-type-select"
                      value={occasion}
                      onChange={(e) => setOccasion(e.target.value as Occasion)}
                      className="mt-1 h-10 w-full border border-[#D5D7D3] bg-white px-2.5 text-sm text-[#141619] focus:border-[#1B4332] focus:outline-none"
                    >
                      {OCCASIONS.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="party-theme-select"
                      className="block text-xs font-medium text-[#141619]"
                    >
                      Theme / style
                    </label>
                    <select
                      id="party-theme-select"
                      value={style}
                      onChange={(e) => setStyle(e.target.value as PartyStyle)}
                      className="mt-1 h-10 w-full border border-[#D5D7D3] bg-white px-2.5 text-sm text-[#141619] focus:border-[#1B4332] focus:outline-none"
                    >
                      {STYLES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="party-budget-input"
                      className="block text-xs font-medium text-[#141619]"
                    >
                      Total budget ($)
                    </label>
                    <input
                      id="party-budget-input"
                      type="number"
                      min={50}
                      max={10000}
                      step={10}
                      value={budget}
                      onChange={(e) => setBudget(Math.max(50, Number(e.target.value) || 50))}
                      className="mt-1 h-10 w-full border border-[#D5D7D3] bg-white px-3 text-sm tabular-nums focus:border-[#1B4332] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="party-guests-input"
                      className="block text-xs font-medium text-[#141619]"
                    >
                      Guest count
                    </label>
                    <input
                      id="party-guests-input"
                      type="number"
                      min={2}
                      max={150}
                      value={guests}
                      onChange={(e) => setGuests(Math.max(2, Number(e.target.value) || 2))}
                      className="mt-1 h-10 w-full border border-[#D5D7D3] bg-white px-3 text-sm tabular-nums focus:border-[#1B4332] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="party-setting-select"
                      className="block text-xs font-medium text-[#141619]"
                    >
                      Setting
                    </label>
                    <select
                      id="party-setting-select"
                      value={setting}
                      onChange={(e) => setSetting(e.target.value as 'Indoor' | 'Outdoor')}
                      className="mt-1 h-10 w-full border border-[#D5D7D3] bg-white px-2.5 text-sm text-[#141619] focus:border-[#1B4332] focus:outline-none"
                    >
                      <option value="Indoor">Indoor</option>
                      <option value="Outdoor">Outdoor</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="party-tier-select"
                      className="block text-xs font-medium text-[#141619]"
                    >
                      Price preference
                    </label>
                    <select
                      id="party-tier-select"
                      value={tierPreference}
                      onChange={(e) => setTierPreference(e.target.value as 'Auto' | PriceTier)}
                      className="mt-1 h-10 w-full border border-[#D5D7D3] bg-white px-2.5 text-sm text-[#141619] focus:border-[#1B4332] focus:outline-none"
                    >
                      <option value="Auto">Auto-balance</option>
                      <option value="Essential">Value (Essential)</option>
                      <option value="Balanced">Balanced</option>
                      <option value="Elevated">Elevated</option>
                    </select>
                  </div>
                </div>

                {/* Dietary & special tags */}
                <div>
                  <span className="block text-xs font-medium text-[#141619] mb-2">
                    Dietary & hosting constraints
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {DIETARY_OPTIONS.map((opt) => {
                      const active = dietary.includes(opt.value);
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => toggleDietary(opt.value)}
                          className={`px-3 py-1.5 text-xs border transition-colors whitespace-nowrap ${
                            active
                              ? 'border-[#1B4332] bg-[#1B4332] text-white'
                              : 'border-[#E3E4E1] bg-[#F9F9F8] text-[#3F444B] hover:border-[#141619]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Special requests */}
                <div>
                  <label
                    htmlFor="party-special-requests"
                    className="block text-xs font-medium text-[#141619]"
                  >
                    Special requests
                  </label>
                  <input
                    id="party-special-requests"
                    type="text"
                    value={specialRequests}
                    onChange={(e) => setSpecialRequests(e.target.value)}
                    placeholder="e.g. Strictly nut-free snacks, unscented candles, compostable plates, easy cleanup..."
                    className="mt-1 h-10 w-full border border-[#D5D7D3] bg-white px-3 text-sm text-[#141619] placeholder:text-[#8B9098] focus:border-[#1B4332] focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E3E4E1] pt-4">
                  <p className="text-xs text-[#565B63] tabular-nums">
                    Target per guest:{' '}
                    <strong className="font-semibold text-[#141619]">
                      {formatCurrency(budget / Math.max(1, guests))}
                    </strong>
                  </p>
                  <button
                    type="submit"
                    className="inline-flex h-11 items-center gap-2 bg-[#1B4332] px-6 text-sm font-medium text-white transition-colors hover:bg-[#143225] whitespace-nowrap"
                  >
                    <span>Generate & Review List</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </form>

              {/* Quick starter briefs */}
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                <span className="text-[#565B63]">Quick templates:</span>
                {SAMPLE_BRIEFS.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => handleSampleClick(sample)}
                    className="text-[#141619] underline decoration-[#C5C7C2] underline-offset-4 transition-colors hover:text-[#1B4332] hover:decoration-[#1B4332] whitespace-nowrap"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative min-h-[280px] overflow-hidden bg-[#ECECE9] lg:col-span-5 lg:min-h-0">
              {!heroImgError ? (
                <img
                  src={HERO_IMAGE}
                  alt="Sunlit botanical celebration table styled with stoneware plates, linen, and candles"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full items-center justify-center bg-[#E9F0EC] p-10 text-center">
                  <p className="font-display text-2xl text-[#1B4332]">CymbalMart Entertaining</p>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent p-6 text-white">
                <p className="text-xs tracking-wider uppercase text-white/80">
                  CymbalMart Sample Catalog
                </p>
                <p className="mt-1 font-display text-xl font-medium">
                  36 curated items scaled automatically to your guest list and budget.
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* STEP 2: REVIEW LIST */}
      {step === 'review' && (
        <div className="space-y-10">
          {/* 4-column budget alignment summary strip with live editable budget & guests */}
          <section className="border-b border-[#E3E4E1] bg-white">
            <div className="mx-auto grid max-w-[1200px] grid-cols-2 divide-y divide-[#E3E4E1] px-6 md:grid-cols-4 md:divide-x md:divide-y-0">
              <div className="py-5 pr-6">
                <p className="text-xs text-[#565B63]">Current list total</p>
                <p className="mt-1 font-display text-2xl font-medium text-[#141619] tabular-nums">
                  {formatCurrency(plan.totalCost)}
                </p>
              </div>
              <div className="py-5 pl-6 md:px-6">
                <label
                  htmlFor="inline-budget-input"
                  className="block text-xs text-[#565B63]"
                >
                  Target budget ($)
                </label>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="font-display text-xl text-[#8B9098]">$</span>
                  <input
                    id="inline-budget-input"
                    type="number"
                    min={10}
                    max={50000}
                    step={10}
                    value={plan.brief.budget}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      if (!Number.isNaN(val) && val >= 10) onUpdateBudget(val);
                    }}
                    className="w-28 border-b border-[#D5D7D3] bg-transparent font-display text-2xl font-medium text-[#141619] tabular-nums focus:border-[#1B4332] focus:outline-none"
                  />
                </div>
              </div>
              <div className="py-5 pr-6 md:px-6">
                <p className="text-xs text-[#565B63]">
                  {isOverBudget ? 'Over budget by' : 'Remaining buffer'}
                </p>
                <p
                  className={`mt-1 font-display text-2xl font-medium tabular-nums ${
                    isOverBudget ? 'text-[#9B2C2C]' : 'text-[#1B4332]'
                  }`}
                >
                  {formatCurrency(Math.abs(plan.remainingBudget))}
                </p>
              </div>
              <div className="py-5 pl-6 md:pl-6">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="inline-guests-input"
                    className="text-xs text-[#565B63]"
                  >
                    Per guest ({plan.brief.guests} total)
                  </label>
                  <input
                    id="inline-guests-input"
                    type="number"
                    min={2}
                    max={200}
                    value={plan.brief.guests}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      if (!Number.isNaN(val) && val >= 2) onUpdateGuests(val);
                    }}
                    aria-label="Adjust guest count"
                    className="w-14 border-b border-[#D5D7D3] bg-transparent text-right text-xs font-medium text-[#141619] tabular-nums focus:border-[#1B4332] focus:outline-none"
                  />
                </div>
                <p className="mt-1 font-display text-2xl font-medium text-[#141619] tabular-nums">
                  {formatCurrency(plan.perGuestCost)}
                </p>
              </div>
            </div>
          </section>

          <section className="mx-auto max-w-[1200px] px-6">
            {/* Heading + CTA row */}
            <div className="flex flex-col justify-between gap-4 border-b border-[#E3E4E1] pb-6 lg:flex-row lg:items-end">
              <div>
                <p className="text-xs tracking-wider text-[#565B63] uppercase">
                  02. Review List · {plan.brief.setting} · {plan.brief.style} · {plan.brief.guests}{' '}
                  Guests
                </p>
                <h1 className="mt-1.5 font-display text-3xl font-medium tracking-tight text-[#141619]">
                  {plan.title}
                </h1>
                {plan.brief.specialRequests && (
                  <p className="mt-1.5 text-xs text-[#565B63]">
                    Special request: <span className="text-[#141619]">{plan.brief.specialRequests}</span>
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  onClick={() => onStepChange('define')}
                  className="inline-flex h-10 items-center gap-1.5 border border-[#E3E4E1] bg-white px-4 text-xs font-medium text-[#141619] hover:border-[#141619] whitespace-nowrap"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Edit Event</span>
                </button>
                {isOverBudget && (
                  <button
                    onClick={onAlignToBudget}
                    className="inline-flex h-10 items-center gap-1.5 border border-[#9B2C2C] bg-white px-4 text-xs font-medium text-[#9B2C2C] hover:bg-[#FDF2F2] whitespace-nowrap"
                  >
                    <Scale className="h-3.5 w-3.5" />
                    <span>Align to Budget</span>
                  </button>
                )}
                <button
                  onClick={onSavePlan}
                  className="inline-flex h-10 items-center gap-1.5 border border-[#E3E4E1] bg-white px-4 text-xs font-medium text-[#141619] hover:border-[#141619] whitespace-nowrap"
                >
                  {justSaved ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#1B4332]" />
                      <span>Saved</span>
                    </>
                  ) : (
                    <>
                      <Bookmark className="h-3.5 w-3.5" />
                      <span>Save Plan</span>
                    </>
                  )}
                </button>
                <button
                  onClick={() => {
                    setConfirmedOrder(null);
                    onStepChange('checkout');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="inline-flex h-10 items-center gap-2 bg-[#1B4332] px-5 text-xs font-medium text-white transition-colors hover:bg-[#143225] whitespace-nowrap"
                >
                  <span>Refine & Checkout</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Budget Fit Progress Bar */}
            <div className="mt-6 border-b border-[#E3E4E1] pb-6">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[#141619]">
                  {isOverBudget
                    ? `Over budget by ${formatCurrency(Math.abs(plan.remainingBudget))}`
                    : `Aligned within budget — ${formatCurrency(plan.remainingBudget)} left`}
                </span>
                <span className="text-[#565B63] tabular-nums">
                  {budgetRatio}% of {formatCurrency(plan.brief.budget)} used
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden bg-[#EFEFED]">
                <div
                  className={`h-full transition-all duration-300 ${
                    isOverBudget ? 'bg-[#9B2C2C]' : 'bg-[#1B4332]'
                  }`}
                  style={{ width: `${budgetRatio}%` }}
                />
              </div>
              {plan.optimizationNote && (
                <p className="mt-2 text-xs text-[#1B4332]">{plan.optimizationNote}</p>
              )}
            </div>

            {/* List + Breakdown */}
            <div className="mt-8 grid grid-cols-1 gap-12 lg:grid-cols-12">
              <div className="lg:col-span-8">
                {/* Inline Add Item Toolbar */}
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#E3E4E1] pb-3">
                  <span className="text-xs font-medium text-[#565B63] tabular-nums">
                    {plan.items.length} line item(s) · edits recalculate totals live
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAddPanel((v) => !v)}
                    className="inline-flex h-8 items-center gap-1.5 border border-[#1B4332] bg-white px-3 text-xs font-medium text-[#1B4332] transition-colors hover:bg-[#1B4332] hover:text-white whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{showAddPanel ? 'Close Add Item' : 'Add Item to List'}</span>
                  </button>
                </div>

                {showAddPanel && (
                  <div className="mb-6 border border-[#D5D7D3] bg-white p-5">
                    <div className="flex items-center justify-between gap-3 border-b border-[#E3E4E1] pb-3">
                      <div className="flex items-center gap-1 bg-[#EFEFED] p-1">
                        <button
                          type="button"
                          onClick={() => setAddMode('catalog')}
                          className={`px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                            addMode === 'catalog'
                              ? 'bg-white text-[#141619] shadow-xs'
                              : 'text-[#565B63] hover:text-[#141619]'
                          }`}
                        >
                          From Catalog
                        </button>
                        <button
                          type="button"
                          onClick={() => setAddMode('custom')}
                          className={`px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                            addMode === 'custom'
                              ? 'bg-white text-[#141619] shadow-xs'
                              : 'text-[#565B63] hover:text-[#141619]'
                          }`}
                        >
                          Custom Item
                        </button>
                      </div>
                      <span className="text-[11px] text-[#565B63]">
                        Updates total & budget immediately
                      </span>
                    </div>

                    {addMode === 'catalog' ? (
                      <div className="mt-3 space-y-3">
                        <input
                          type="text"
                          value={catalogQuery}
                          onChange={(e) => setCatalogQuery(e.target.value)}
                          placeholder="Search catalog items (e.g. lemonade, candles, olives)..."
                          className="h-9 w-full border border-[#D5D7D3] bg-[#F9F9F8] px-3 text-xs focus:border-[#1B4332] focus:bg-white focus:outline-none"
                        />
                        <ul className="grid max-h-56 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
                          {CATALOG.filter((item) => {
                            const q = catalogQuery.trim().toLowerCase();
                            if (!q) return !plan.items.some((l) => l.product.id === item.id);
                            return `${item.name} ${item.category} ${item.tags.join(' ')}`
                              .toLowerCase()
                              .includes(q);
                          })
                            .slice(0, 8)
                            .map((item) => (
                              <li
                                key={item.id}
                                className="flex items-center justify-between gap-2 border border-[#E3E4E1] bg-[#F9F9F8] p-2.5"
                              >
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-medium text-[#141619]">
                                    {item.name}
                                  </p>
                                  <p className="text-[11px] text-[#565B63] tabular-nums">
                                    {formatCurrency(item.price)} · {item.unitLabel}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => onAddProductToPlan(item)}
                                  className="h-7 shrink-0 bg-[#1B4332] px-2.5 text-[11px] font-medium text-white hover:bg-[#143225]"
                                >
                                  Add
                                </button>
                              </li>
                            ))}
                        </ul>
                      </div>
                    ) : (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!customName.trim()) return;
                          onAddCustomItem({
                            name: customName,
                            category: customCategory,
                            price: parseFloat(customPrice) || 0,
                            quantity: parseInt(customQty, 10) || 1,
                            unitLabel: customUnit.trim() || 'Custom item',
                          });
                          setCustomName('');
                          setCustomPrice('24');
                          setCustomQty('1');
                          setCustomUnit('');
                          setShowAddPanel(false);
                        }}
                        className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-6"
                      >
                        <div className="col-span-2 sm:col-span-3">
                          <label className="block text-[11px] font-medium text-[#565B63]">
                            Item name
                          </label>
                          <input
                            type="text"
                            required
                            value={customName}
                            onChange={(e) => setCustomName(e.target.value)}
                            placeholder="e.g. Bakery Birthday Cake"
                            className="mt-1 h-9 w-full border border-[#D5D7D3] px-2.5 text-xs focus:border-[#1B4332] focus:outline-none"
                          />
                        </div>
                        <div className="col-span-2 sm:col-span-3">
                          <label className="block text-[11px] font-medium text-[#565B63]">
                            Category
                          </label>
                          <select
                            value={customCategory}
                            onChange={(e) => setCustomCategory(e.target.value as Category)}
                            className="mt-1 h-9 w-full border border-[#D5D7D3] bg-white px-2 text-xs focus:border-[#1B4332] focus:outline-none"
                          >
                            {CATEGORIES.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-medium text-[#565B63]">
                            Unit price ($)
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            required
                            value={customPrice}
                            onChange={(e) => setCustomPrice(e.target.value)}
                            className="mt-1 h-9 w-full border border-[#D5D7D3] px-2.5 text-xs tabular-nums focus:border-[#1B4332] focus:outline-none"
                          />
                        </div>
                        <div className="sm:col-span-1">
                          <label className="block text-[11px] font-medium text-[#565B63]">
                            Qty
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={999}
                            required
                            value={customQty}
                            onChange={(e) => setCustomQty(e.target.value)}
                            className="mt-1 h-9 w-full border border-[#D5D7D3] px-2 text-xs tabular-nums focus:border-[#1B4332] focus:outline-none"
                          />
                        </div>
                        <div className="col-span-2 sm:col-span-3">
                          <label className="block text-[11px] font-medium text-[#565B63]">
                            Note / pack size (optional)
                          </label>
                          <input
                            type="text"
                            value={customUnit}
                            onChange={(e) => setCustomUnit(e.target.value)}
                            placeholder="e.g. 9-inch cake"
                            className="mt-1 h-9 w-full border border-[#D5D7D3] px-2.5 text-xs focus:border-[#1B4332] focus:outline-none"
                          />
                        </div>
                        <div className="col-span-2 sm:col-span-6 flex justify-end pt-1">
                          <button
                            type="submit"
                            className="h-9 bg-[#1B4332] px-4 text-xs font-medium text-white hover:bg-[#143225]"
                          >
                            Add to Shopping List (
                            {formatCurrency(
                              (parseFloat(customPrice) || 0) * (parseInt(customQty, 10) || 1)
                            )}
                            )
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}

                {plan.items.length === 0 ? (
                  <div className="border border-[#E3E4E1] bg-white p-12 text-center">
                    <p className="font-display text-xl text-[#141619]">No items in this list</p>
                    <button
                      onClick={() => onStepChange('define')}
                      className="mt-4 bg-[#1B4332] px-5 py-2 text-xs font-medium text-white"
                    >
                      Define event to generate list
                    </button>
                  </div>
                ) : (
                  <ul className="divide-y divide-[#E3E4E1] border-b border-[#E3E4E1]">
                    {plan.items.map((line) => {
                      const alternatives = getAlternativesForItem(line.product, plan);
                      const isSwapping = swapOpenFor === line.product.id;

                      return (
                        <li key={line.product.id} className="py-5">
                          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                            <button
                              onClick={() => onSelectProduct(line.product)}
                              className="group shrink-0 text-left focus-visible:outline-2 focus-visible:outline-[#1B4332]"
                            >
                              <ProductVisual
                                product={line.product}
                                compact
                                className="h-20 w-20 sm:h-24 sm:w-24"
                              />
                            </button>

                            <div className="flex flex-1 flex-col justify-between min-w-0">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-[11px] tracking-wider text-[#565B63] uppercase">
                                    {line.product.category} · {line.product.tier}
                                  </p>
                                  <button
                                    onClick={() => onSelectProduct(line.product)}
                                    className="mt-0.5 text-left text-[15px] font-semibold text-[#141619] hover:text-[#1B4332] transition-colors"
                                  >
                                    {line.product.name}
                                  </button>
                                  <p className="mt-1 text-xs text-[#565B63]">
                                    {line.coverageNote}
                                  </p>
                                  <p className="mt-0.5 text-xs text-[#1B4332]">{line.rationale}</p>
                                </div>

                                <div className="text-right shrink-0">
                                  <p className="text-[15px] font-semibold text-[#141619] tabular-nums">
                                    {formatCurrency(line.lineTotal)}
                                  </p>
                                  <p className="text-xs text-[#565B63] tabular-nums">
                                    {formatCurrency(line.product.price)} / unit
                                  </p>
                                </div>
                              </div>

                              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                                <div className="flex items-center gap-3">
                                  <div className="flex items-center border border-[#E3E4E1] bg-white">
                                    <button
                                      onClick={() => onUpdatePlanQty(line.product.id, -1)}
                                      aria-label={`Decrease ${line.product.name}`}
                                      className="flex h-8 w-8 items-center justify-center text-[#141619] hover:bg-[#F1F2F0]"
                                    >
                                      <Minus className="h-3 w-3" />
                                    </button>
                                    <input
                                      type="number"
                                      min={0}
                                      max={999}
                                      value={line.quantity}
                                      onChange={(e) => {
                                        const val = parseInt(e.target.value, 10);
                                        if (!Number.isNaN(val)) onSetPlanQty(line.product.id, val);
                                      }}
                                      aria-label={`Quantity for ${line.product.name}`}
                                      className="h-8 w-11 border-x border-[#ECECE9] bg-transparent text-center text-xs font-medium tabular-nums focus:outline-none focus:bg-[#F9F9F8]"
                                    />
                                    <button
                                      onClick={() => onUpdatePlanQty(line.product.id, 1)}
                                      aria-label={`Increase ${line.product.name}`}
                                      className="flex h-8 w-8 items-center justify-center text-[#141619] hover:bg-[#F1F2F0]"
                                    >
                                      <Plus className="h-3 w-3" />
                                    </button>
                                  </div>

                                  {alternatives.length > 0 && (
                                    <button
                                      onClick={() =>
                                        setSwapOpenFor(isSwapping ? null : line.product.id)
                                      }
                                      className="inline-flex h-8 items-center gap-1.5 text-xs font-medium text-[#565B63] hover:text-[#141619] whitespace-nowrap"
                                    >
                                      <ArrowLeftRight className="h-3.5 w-3.5" />
                                      <span>{isSwapping ? 'Cancel swap' : 'Swap'}</span>
                                    </button>
                                  )}

                                  <button
                                    onClick={() => onRemovePlanItem(line.product.id)}
                                    className="inline-flex h-8 items-center gap-1 text-xs text-[#8B9098] hover:text-[#9B2C2C] whitespace-nowrap"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    <span className="sr-only sm:not-sr-only">Remove</span>
                                  </button>
                                </div>

                                <button
                                  onClick={() => onAddSingleToCart(line.product, line.quantity)}
                                  className="text-xs font-medium text-[#1B4332] underline decoration-[#1B4332]/30 underline-offset-4 hover:decoration-[#1B4332] whitespace-nowrap"
                                >
                                  Add to bag
                                </button>
                              </div>

                              {isSwapping && (
                                <div className="mt-4 border-t border-[#E3E4E1] pt-3">
                                  <p className="mb-2 text-xs font-medium text-[#565B63]">
                                    Swap with another {line.product.category.toLowerCase()} pick:
                                  </p>
                                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                    {alternatives.slice(0, 4).map((alt) => {
                                      const estQty = Math.max(
                                        1,
                                        Math.ceil(plan.brief.guests / alt.serves)
                                      );
                                      const diff = alt.price * estQty - line.lineTotal;
                                      return (
                                        <button
                                          key={alt.id}
                                          onClick={() => {
                                            onSwapItem(line.product.id, alt);
                                            setSwapOpenFor(null);
                                          }}
                                          className="flex items-center justify-between gap-2 border border-[#E3E4E1] bg-[#F9F9F8] p-2.5 text-left transition-colors hover:border-[#1B4332] hover:bg-white"
                                        >
                                          <div className="min-w-0">
                                            <p className="truncate text-xs font-medium text-[#141619]">
                                              {alt.name}
                                            </p>
                                            <p className="text-[11px] text-[#565B63]">
                                              {alt.tier} · {alt.unitLabel}
                                            </p>
                                          </div>
                                          <span
                                            className={`shrink-0 text-xs font-medium tabular-nums ${
                                              diff <= 0 ? 'text-[#1B4332]' : 'text-[#565B63]'
                                            }`}
                                          >
                                            {diff === 0
                                              ? 'Same'
                                              : diff < 0
                                              ? `-${formatCurrency(Math.abs(diff))}`
                                              : `+${formatCurrency(diff)}`}
                                          </span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <aside className="space-y-8 lg:col-span-4">
                {/* Category Allocation */}
                <div>
                  <h2 className="font-display text-lg font-medium text-[#141619]">
                    Spend by Category
                  </h2>
                  <div className="mt-3 flex h-2.5 w-full overflow-hidden bg-[#EFEFED]">
                    {categoryTotals.map((cat) => (
                      <div
                        key={cat.category}
                        style={{
                          width: `${cat.pct}%`,
                          backgroundColor: CATEGORY_COLORS[cat.category] ?? '#1B4332',
                        }}
                        title={`${cat.category}: ${formatCurrency(cat.amount)}`}
                      />
                    ))}
                  </div>
                  <ul className="mt-4 space-y-2 text-xs">
                    {categoryTotals.map((cat) => (
                      <li key={cat.category} className="flex items-center justify-between">
                        <span className="flex items-center gap-2 text-[#3F444B]">
                          <span
                            className="inline-block h-2.5 w-2.5 shrink-0"
                            style={{ backgroundColor: CATEGORY_COLORS[cat.category] ?? '#1B4332' }}
                          />
                          <span>{cat.category}</span>
                        </span>
                        <span className="font-medium text-[#141619] tabular-nums">
                          {formatCurrency(cat.amount)}{' '}
                          <span className="font-normal text-[#565B63]">({cat.pct}%)</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Snapshot Audit Preview */}
                <div className="border-t border-[#E3E4E1] pt-6">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-lg font-medium text-[#141619]">
                      Constraint Checks
                    </h2>
                    <span className="text-xs text-[#565B63] tabular-nums">
                      {attentionCount === 0 ? 'All clear' : `${attentionCount} to review`}
                    </span>
                  </div>
                  <ul className="mt-3 space-y-2.5 text-xs">
                    {constraintChecks.slice(0, 4).map((check) => (
                      <li key={check.id} className="flex items-start gap-2">
                        {check.status === 'pass' ? (
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1B4332]" />
                        ) : (
                          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9B2C2C]" />
                        )}
                        <div>
                          <p className="font-medium text-[#141619]">{check.label}</p>
                          <p className="text-[#565B63]">{check.detail}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="border-t border-[#E3E4E1] pt-6 space-y-2.5">
                  <button
                    onClick={() => {
                      setConfirmedOrder(null);
                      onStepChange('checkout');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="flex h-11 w-full items-center justify-center gap-2 bg-[#1B4332] text-sm font-medium text-white transition-colors hover:bg-[#143225]"
                  >
                    <span>Continue to Refine & Checkout</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    onClick={onAddAllToCart}
                    className="flex h-10 w-full items-center justify-center gap-2 border border-[#E3E4E1] bg-white text-xs font-medium text-[#141619] hover:border-[#141619]"
                  >
                    <ShoppingBag className="h-3.5 w-3.5" />
                    <span>Send all to Bag drawer</span>
                  </button>
                </div>
              </aside>
            </div>
          </section>
        </div>
      )}

      {/* STEP 3: REFINE & CHECKOUT */}
      {step === 'checkout' && (
        <section className="mx-auto max-w-[1200px] px-6 pt-10">
          {confirmedOrder ? (
            <div className="mx-auto max-w-xl border border-[#E3E4E1] bg-white p-10 text-center">
              <CheckCircle2 className="mx-auto h-12 w-12 text-[#1B4332]" strokeWidth={1.5} />
              <p className="mt-4 text-xs tracking-wider text-[#1B4332] uppercase">
                Order {confirmedOrder.id} Confirmed
              </p>
              <h1 className="mt-2 font-display text-3xl font-medium text-[#141619]">
                Your CymbalMart party plan is finalized
              </h1>
              <p className="mt-3 text-sm text-[#565B63]">
                {confirmedOrder.fulfillment === 'Pickup'
                  ? `CymbalMart Express Pickup scheduled for ${confirmedOrder.deliveryDate}`
                  : `Same-day style delivery scheduled for ${confirmedOrder.deliveryDate}`}{' '}
                under {confirmedOrder.deliveryName}. Sample receipt saved locally—no real payment
                was processed.
              </p>

              <div className="mt-6 space-y-2 border-y border-[#E3E4E1] py-4 text-left text-sm">
                <div className="flex justify-between text-[#565B63]">
                  <span>Event</span>
                  <span className="font-medium text-[#141619]">{plan.title}</span>
                </div>
                <div className="flex justify-between text-[#565B63]">
                  <span>Items</span>
                  <span className="tabular-nums text-[#141619]">
                    {confirmedOrder.items.reduce((s, i) => s + i.quantity, 0)} units
                  </span>
                </div>
                {confirmedOrder.discount > 0 && (
                  <div className="flex justify-between text-[#1B4332]">
                    <span>Promo ({confirmedOrder.promoCode})</span>
                    <span className="tabular-nums">-{formatCurrency(confirmedOrder.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-1 text-base font-semibold text-[#141619]">
                  <span>Total</span>
                  <span className="tabular-nums">{formatCurrency(confirmedOrder.total)}</span>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  onClick={onOpenChecklist}
                  className="inline-flex h-10 items-center gap-2 bg-[#1B4332] px-5 text-xs font-medium text-white hover:bg-[#143225]"
                >
                  <ListChecks className="h-4 w-4" />
                  <span>Open Host Checklist</span>
                </button>
                <button
                  onClick={onOpenSaved}
                  className="inline-flex h-10 items-center gap-2 border border-[#E3E4E1] bg-white px-5 text-xs font-medium text-[#141619] hover:border-[#141619]"
                >
                  <span>View Saved Receipts</span>
                </button>
                <button
                  onClick={() => {
                    setConfirmedOrder(null);
                    onStepChange('define');
                  }}
                  className="inline-flex h-10 items-center px-3 text-xs font-medium text-[#565B63] hover:text-[#141619]"
                >
                  Start another event
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-col justify-between gap-4 border-b border-[#E3E4E1] pb-6 md:flex-row md:items-end">
                <div>
                  <p className="text-xs tracking-wider text-[#565B63] uppercase">
                    03. Refine & Checkout · Final Constraint Check
                  </p>
                  <h1 className="mt-1.5 font-display text-3xl font-medium tracking-tight text-[#141619]">
                    Adjust constraints and finalize your order
                  </h1>
                </div>
                <button
                  onClick={() => onStepChange('review')}
                  className="inline-flex h-9 items-center gap-1.5 text-xs font-medium text-[#565B63] hover:text-[#141619] whitespace-nowrap"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to Review List</span>
                </button>
              </div>

              <div className="mt-8 grid grid-cols-1 gap-12 lg:grid-cols-12">
                {/* Left Column: Audit + Refinement Agent + Item Recap */}
                <div className="space-y-10 lg:col-span-7">
                  {/* Constraint & Special Request Audit */}
                  <div>
                    <div className="flex items-center justify-between border-b border-[#E3E4E1] pb-3">
                      <h2 className="font-display text-xl font-medium text-[#141619]">
                        Constraint Audit
                      </h2>
                      {isOverBudget && (
                        <button
                          onClick={onAlignToBudget}
                          className="text-xs font-medium text-[#9B2C2C] underline underline-offset-4 hover:text-[#742A2A]"
                        >
                          Align to {formatCurrency(plan.brief.budget)}
                        </button>
                      )}
                    </div>

                    <ul className="divide-y divide-[#ECECE9]">
                      {constraintChecks.map((check) => {
                        const swapProduct = check.suggestedSwapId
                          ? CATALOG.find((c) => c.id === check.suggestedSwapId)
                          : undefined;
                        return (
                          <li
                            key={check.id}
                            className="flex flex-wrap items-start justify-between gap-3 py-3.5"
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              {check.status === 'pass' ? (
                                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1B4332]" />
                              ) : (
                                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#9B2C2C]" />
                              )}
                              <div>
                                <p className="text-sm font-medium text-[#141619]">{check.label}</p>
                                <p className="text-xs text-[#565B63]">{check.detail}</p>
                              </div>
                            </div>
                            {check.status === 'attention' &&
                              check.conflictProductId &&
                              swapProduct && (
                                <button
                                  onClick={() => onSwapItem(check.conflictProductId!, swapProduct)}
                                  className="h-8 shrink-0 border border-[#1B4332] px-3 text-xs font-medium text-[#1B4332] hover:bg-[#1B4332] hover:text-white transition-colors whitespace-nowrap"
                                >
                                  Swap to {swapProduct.name.split(' ')[0]}
                                </button>
                              )}
                            {check.status === 'attention' &&
                              check.id === 'coverage' &&
                              check.conflictProductId && (
                                <button
                                  onClick={() => onUpdatePlanQty(check.conflictProductId!, 1)}
                                  className="h-8 shrink-0 border border-[#1B4332] px-3 text-xs font-medium text-[#1B4332] hover:bg-[#1B4332] hover:text-white transition-colors whitespace-nowrap"
                                >
                                  +1 Pack
                                </button>
                              )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  {/* Refinement Agent */}
                  <div>
                    <h2 className="font-display text-xl font-medium text-[#141619]">
                      Last-Minute Adjustments
                    </h2>
                    <p className="mt-1 text-xs text-[#565B63]">
                      Use plain language to cut costs, scale guests, remove optional items, or swap
                      alternatives before finalizing.
                    </p>

                    <form onSubmit={handleRefineSubmit} className="mt-4 flex gap-2">
                      <button
                        type="button"
                        onClick={() => toggleDictation('refine')}
                        aria-label={
                          isListening && voiceTarget === 'refine'
                            ? 'Stop voice adjustment'
                            : 'Speak adjustment command'
                        }
                        title={
                          recognitionSupported
                            ? 'Speak an adjustment command'
                            : 'Voice unavailable — type manually'
                        }
                        className={`inline-flex h-10 w-10 shrink-0 items-center justify-center border transition-colors ${
                          isListening && voiceTarget === 'refine'
                            ? 'border-[#1B4332] bg-[#1B4332] text-white'
                            : recognitionSupported
                            ? 'border-[#D5D7D3] bg-white text-[#141619] hover:border-[#1B4332] hover:text-[#1B4332]'
                            : 'border-[#E3E4E1] bg-[#F9F9F8] text-[#8B9098]'
                        }`}
                      >
                        {isListening && voiceTarget === 'refine' ? (
                          <MicOff className="h-4 w-4" />
                        ) : (
                          <Mic className="h-4 w-4" />
                        )}
                      </button>
                      <input
                        type="text"
                        value={refineInput}
                        onChange={(e) => setRefineInput(e.target.value)}
                        placeholder='e.g. "cut cost by $40", "make it 20 guests", "remove cake stand"'
                        className="h-10 flex-1 border border-[#D5D7D3] bg-white px-3 text-sm text-[#141619] placeholder:text-[#8B9098] focus:border-[#1B4332] focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="h-10 bg-[#141619] px-5 text-xs font-medium text-white hover:bg-[#1B4332] transition-colors whitespace-nowrap"
                      >
                        Update Plan
                      </button>
                    </form>
                    {isListening && voiceTarget === 'refine' && (
                      <p className="mt-1.5 text-[11px] text-[#1B4332]" role="status" aria-live="polite">
                        Listening… {interimTranscript || 'Say a change such as "cut cost by $40".'}
                      </p>
                    )}
                    {!isListening && voiceTarget === 'refine' && voiceError && (
                      <p className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-[#9B2C2C]">
                        <span>{voiceError}</span>
                        <button type="button" onClick={clearVoiceError} className="underline">
                          Dismiss
                        </button>
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {QUICK_REFINEMENTS.map((cmd) => (
                        <button
                          key={cmd}
                          type="button"
                          onClick={() => onRefine(cmd)}
                          className="border border-[#E3E4E1] bg-white px-2.5 py-1 text-xs text-[#3F444B] hover:border-[#1B4332] hover:text-[#1B4332] whitespace-nowrap"
                        >
                          {cmd}
                        </button>
                      ))}
                    </div>

                    <div className="mt-5 max-h-48 space-y-2.5 overflow-y-auto border-t border-[#E3E4E1] pt-4 pr-1">
                      {plan.notes.slice(-5).map((note) => (
                        <div key={note.id} className="text-xs leading-relaxed">
                          <span className="font-medium text-[#141619]">
                            {note.role === 'user' ? 'You' : 'CymbalMart Planner'}:{' '}
                          </span>
                          <span className="text-[#565B63]">{note.text}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Condensed order line summary */}
                  <div className="border-t border-[#E3E4E1] pt-6">
                    <div className="flex items-baseline justify-between mb-3">
                      <h2 className="font-display text-lg font-medium text-[#141619]">
                        Items in Plan ({plan.items.length})
                      </h2>
                      <button
                        onClick={() => onStepChange('review')}
                        className="text-xs text-[#1B4332] underline underline-offset-4"
                      >
                        Edit items
                      </button>
                    </div>
                    <ul className="divide-y divide-[#ECECE9] text-xs">
                      {plan.items.map((line) => (
                        <li
                          key={line.product.id}
                          className="flex items-center justify-between gap-3 py-2.5"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-[#141619]">
                              {line.product.name}
                            </p>
                            <p className="text-[#565B63] tabular-nums">
                              {formatCurrency(line.product.price)} · {line.product.unitLabel}
                            </p>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <div className="flex items-center border border-[#E3E4E1] bg-white">
                              <button
                                type="button"
                                onClick={() => onUpdatePlanQty(line.product.id, -1)}
                                aria-label={`Decrease ${line.product.name}`}
                                className="flex h-7 w-7 items-center justify-center text-[#141619] hover:bg-[#F1F2F0]"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="w-7 text-center text-xs font-medium tabular-nums">
                                {line.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => onUpdatePlanQty(line.product.id, 1)}
                                aria-label={`Increase ${line.product.name}`}
                                className="flex h-7 w-7 items-center justify-center text-[#141619] hover:bg-[#F1F2F0]"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                            <span className="w-14 text-right font-medium text-[#141619] tabular-nums">
                              {formatCurrency(line.lineTotal)}
                            </span>
                            <button
                              type="button"
                              onClick={() => onRemovePlanItem(line.product.id)}
                              aria-label={`Remove ${line.product.name}`}
                              className="p-1 text-[#8B9098] hover:text-[#9B2C2C]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Right Column: Finalize Checkout Form */}
                <aside className="lg:col-span-5">
                  <form
                    onSubmit={handleFinalizeOrder}
                    className="sticky top-24 border border-[#E3E4E1] bg-white p-6 space-y-5"
                  >
                    <div>
                      <h2 className="font-display text-xl font-medium text-[#141619]">
                        Finalize Plan & Checkout
                      </h2>
                      <p className="mt-1 text-xs text-[#565B63]">
                        Simulated CymbalMart checkout stored locally in your Saved tab.
                      </p>
                    </div>

                    {/* Fulfillment segmented buttons */}
                    <div>
                      <span className="block text-xs font-medium text-[#141619] mb-1.5">
                        Fulfillment
                      </span>
                      <div className="grid grid-cols-2 gap-1 bg-[#EFEFED] p-1">
                        {(['Delivery', 'Pickup'] as const).map((option) => (
                          <button
                            key={option}
                            type="button"
                            onClick={() => setFulfillment(option)}
                            className={`py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                              fulfillment === option
                                ? 'bg-white text-[#141619] shadow-xs'
                                : 'text-[#565B63] hover:text-[#141619]'
                            }`}
                          >
                            {option === 'Delivery'
                              ? 'Delivery'
                              : 'Store Pickup (Free)'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="checkout-host-name"
                          className="block text-xs font-medium text-[#141619]"
                        >
                          Host name
                        </label>
                        <input
                          id="checkout-host-name"
                          type="text"
                          required
                          value={deliveryName}
                          onChange={(e) => setDeliveryName(e.target.value)}
                          placeholder="Jordan Ellis"
                          className="mt-1 h-10 w-full border border-[#D5D7D3] px-3 text-sm focus:border-[#1B4332] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="checkout-date"
                          className="block text-xs font-medium text-[#141619]"
                        >
                          Target date
                        </label>
                        <input
                          id="checkout-date"
                          type="date"
                          required
                          value={deliveryDate}
                          onChange={(e) => setDeliveryDate(e.target.value)}
                          className="mt-1 h-10 w-full border border-[#D5D7D3] px-3 text-sm focus:border-[#1B4332] focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Promo Code */}
                    <div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={promoInput}
                          onChange={(e) => setPromoInput(e.target.value)}
                          placeholder="Promo code (try CYMBAL10)"
                          className="h-9 flex-1 border border-[#D5D7D3] px-3 text-xs focus:border-[#1B4332] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleApplyPromo}
                          className="h-9 border border-[#141619] px-3.5 text-xs font-medium text-[#141619] hover:bg-[#141619] hover:text-white transition-colors whitespace-nowrap"
                        >
                          Apply
                        </button>
                      </div>
                      {promoError && (
                        <p className="mt-1 text-[11px] text-[#9B2C2C]">{promoError}</p>
                      )}
                      {appliedPromo && (
                        <p className="mt-1 text-[11px] text-[#1B4332]">
                          {appliedPromo} applied — saving {formatCurrency(discount)}.
                        </p>
                      )}
                    </div>

                    {/* Totals */}
                    <div className="space-y-2 border-t border-[#E3E4E1] pt-4 text-sm">
                      <div className="flex justify-between text-[#565B63]">
                        <span>Items subtotal</span>
                        <span className="tabular-nums">{formatCurrency(plan.totalCost)}</span>
                      </div>
                      {discount > 0 && (
                        <div className="flex justify-between text-[#1B4332]">
                          <span>Discount ({appliedPromo})</span>
                          <span className="tabular-nums">-{formatCurrency(discount)}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-[#565B63]">
                        <span>{fulfillment === 'Pickup' ? 'Store pickup' : 'Delivery'}</span>
                        <span className="tabular-nums">
                          {shipping === 0 ? 'Free' : formatCurrency(shipping)}
                        </span>
                      </div>
                      <div className="flex justify-between text-[#565B63]">
                        <span>Estimated tax (8%)</span>
                        <span className="tabular-nums">{formatCurrency(tax)}</span>
                      </div>
                      <div className="flex justify-between border-t border-[#E3E4E1] pt-3 text-base font-semibold text-[#141619]">
                        <span>Estimated total</span>
                        <span className="tabular-nums">{formatCurrency(finalTotal)}</span>
                      </div>
                      <p
                        className={`text-xs tabular-nums ${
                          finalTotal <= plan.brief.budget ? 'text-[#1B4332]' : 'text-[#9B2C2C]'
                        }`}
                      >
                        {finalTotal <= plan.brief.budget
                          ? `Within your ${formatCurrency(plan.brief.budget)} target budget.`
                          : `${formatCurrency(finalTotal - plan.brief.budget)} above your ${formatCurrency(plan.brief.budget)} target (try CYMBAL10 or Store Pickup).`}
                      </p>
                    </div>

                    <button
                      type="submit"
                      disabled={plan.items.length === 0}
                      className="h-11 w-full bg-[#1B4332] text-sm font-medium text-white transition-colors hover:bg-[#143225] disabled:opacity-50"
                    >
                      Finalize Plan & Place Order ({formatCurrency(finalTotal)})
                    </button>
                  </form>
                </aside>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
