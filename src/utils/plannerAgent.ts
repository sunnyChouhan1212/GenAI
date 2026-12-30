import { CATALOG } from '../data/catalog';
import type {
  AgentNote,
  CatalogItem,
  Category,
  ChecklistTask,
  ConstraintCheck,
  DietaryTag,
  Occasion,
  PartyBrief,
  PartyPlan,
  PartyStyle,
  PlanLineItem,
  PriceTier,
} from '../types';

const TIER_RANK: Record<PriceTier, number> = {
  Essential: 1,
  Balanced: 2,
  Elevated: 3,
};

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function nowTime(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  }).format(value);
}

/**
 * Lightweight natural-language parser that converts a user prompt
 * into structured party parameters entirely client-side.
 */
export function parsePartyPrompt(
  rawPrompt: string,
  fallback?: Partial<PartyBrief>
): PartyBrief {
  const text = rawPrompt.toLowerCase();

  // Guest count extraction
  let guests = fallback?.guests ?? 14;
  const guestMatch =
    text.match(/(\d{1,3})\s*(?:guests?|people|persons?|friends?|kids?|adults?|attendees?|pax)/i) ||
    text.match(/for\s+(\d{1,3})\b/i);
  if (guestMatch) {
    const parsed = parseInt(guestMatch[1], 10);
    if (parsed >= 2 && parsed <= 150) guests = parsed;
  }

  // Budget extraction
  let budget = fallback?.budget ?? 320;
  const budgetMatch =
    text.match(/\$\s*(\d{2,5})/i) ||
    text.match(/(?:under|budget|max|around|below|limit)\s*(?:of\s*)?\$?\s*(\d{2,5})/i) ||
    text.match(/(\d{2,5})\s*(?:dollars?|usd|bucks)/i);
  if (budgetMatch) {
    const parsed = parseInt(budgetMatch[1], 10);
    if (parsed >= 40 && parsed <= 10000) budget = parsed;
  }

  // Occasion detection
  let occasion: Occasion = fallback?.occasion ?? 'Birthday';
  if (/\bbrunch|morning|mimosa|breakfast|tea party\b/.test(text)) {
    occasion = 'Garden Brunch';
  } else if (/\bkids?|child|children|toddler|7th|8th|9th|10th|school\b/.test(text)) {
    occasion = 'Kids Party';
  } else if (/\bcocktail|rooftop|bar|mixology|drinks night|happy hour|soiree|soirée\b/.test(text)) {
    occasion = 'Cocktail Night';
  } else if (/\bgame|trivia|board game|movie night|cards\b/.test(text)) {
    occasion = 'Game Night';
  } else if (/\bdinner|supper|feast|sit-down|sit down|autumn|thanksgiving\b/.test(text)) {
    occasion = 'Dinner Party';
  } else if (/\bholiday|christmas|new year|winter|festive|ny[e]\b/.test(text)) {
    occasion = 'Holiday';
  } else if (/\bbirthday|bday|30th|40th|50th|21st\b/.test(text)) {
    occasion = 'Birthday';
  } else if (/\bshower|graduation|engagement|anniversary|celebration|housewarming\b/.test(text)) {
    occasion = 'Celebration';
  }

  // Style detection
  let style: PartyStyle = fallback?.style ?? 'Botanical';
  if (/\bplayful|color|colorful|rainbow|bright|fun|kids\b/.test(text)) {
    style = 'Playful Color';
  } else if (/\bminimal|modern|sleek|monochrome|clean|rooftop\b/.test(text)) {
    style = 'Modern Minimal';
  } else if (/\bfestive|warm|gold|sparkl|holiday|evening|string lights\b/.test(text)) {
    style = 'Warm Festive';
  } else if (/\bbrunch|garden|airy|floral|pastel|daytime\b/.test(text)) {
    style = 'Garden Brunch';
  } else if (/\bcozy|rustic|autumn|candle|intimate|dinner\b/.test(text)) {
    style = 'Cozy Dinner';
  } else if (/\bbotanical|olive|eucalyptus|green|natural|linen|herb\b/.test(text)) {
    style = 'Botanical';
  }

  // Dietary tags
  const dietarySet = new Set<DietaryTag>(fallback?.dietary ?? []);
  if (/\bvegetarian|veggie|meatless\b/.test(text)) dietarySet.add('vegetarian');
  if (/\bvegan|plant[- ]based|dairy[- ]free\b/.test(text)) {
    dietarySet.add('vegan');
    dietarySet.add('vegetarian');
  }
  if (/\bgluten[- ]free|gf|celiac\b/.test(text)) dietarySet.add('gluten-free');
  if (/\balcohol[- ]free|non[- ]alcoholic|mocktail|zero[- ]proof|sober|no alcohol|kids\b/.test(text)) {
    dietarySet.add('alcohol-free');
  }
  if (/\beco|sustainable|compostable|plastic[- ]free|biodegradable\b/.test(text)) {
    dietarySet.add('eco');
  }
  if (/\bnut[- ]free|no nuts|peanut[- ]free|tree nut|allergy\b/.test(text)) {
    dietarySet.add('nut-free');
  }
  if (/\bkid[- ]friendly|kids?|children|family[- ]friendly\b/.test(text)) {
    dietarySet.add('kid-friendly');
  }

  // Setting
  const setting: 'Indoor' | 'Outdoor' =
    /\boutdoor|garden|backyard|patio|rooftop|park|deck|terrace\b/.test(text)
      ? 'Outdoor'
      : /\bindoor|living room|apartment|dining room|kitchen|home\b/.test(text)
      ? 'Indoor'
      : fallback?.setting ?? (occasion === 'Garden Brunch' ? 'Outdoor' : 'Indoor');

  // Tier preference
  let tierPreference: 'Auto' | PriceTier = fallback?.tierPreference ?? 'Auto';
  if (/\bbudget|cheap|affordable|save|essential|low[- ]cost\b/.test(text)) {
    tierPreference = 'Essential';
  } else if (/\bluxury|elevated|upscale|fancy|premium|splurge\b/.test(text)) {
    tierPreference = 'Elevated';
  }

  return {
    prompt: rawPrompt.trim(),
    occasion,
    guests,
    budget,
    style,
    tierPreference,
    dietary: Array.from(dietarySet),
    setting,
    specialRequests: fallback?.specialRequests ?? '',
  };
}

function quantityForItem(item: CatalogItem, guests: number): number {
  if (item.category === 'Decor & Lighting') {
    if (item.id === 'dec-string-lights') return guests > 22 ? 2 : 1;
    if (item.id === 'dec-gauze-runner') return guests > 14 ? 2 : 1;
    if (item.id === 'dec-eucalyptus-garland') return guests > 12 ? 2 : 1;
    if (item.id === 'dec-brass-tapers') return guests > 10 ? 2 : 1;
    if (item.id === 'dec-bud-vases') return guests > 12 ? 2 : 1;
    if (item.id === 'dec-tea-lights') return guests > 18 ? 2 : 1;
    if (item.id === 'dec-paper-lanterns') return guests > 16 ? 2 : 1;
    return Math.max(1, Math.ceil(guests / item.serves));
  }
  if (item.id === 'food-cake-stand' || item.id === 'drk-bar-tool-set' || item.id === 'fav-conversation-cards' || item.id === 'fav-trivia-game') {
    return 1;
  }
  if (item.id === 'drk-glass-dispenser') {
    return guests > 24 ? 2 : 1;
  }
  return Math.max(1, Math.ceil(guests / item.serves));
}

function buildCoverageNote(item: CatalogItem, qty: number, guests: number): string {
  if (item.id === 'food-cake-stand') return '1 centerpiece stand for desserts';
  if (item.id === 'drk-bar-tool-set') return '1 shared bar station set';
  if (item.id === 'fav-conversation-cards' || item.id === 'fav-trivia-game') {
    return `1 deck covers up to ${item.serves} players`;
  }
  const covered = qty * item.serves;
  const extra = covered - guests;
  if (extra > 0) {
    return `${qty} × (${item.unitLabel}) · covers ${covered} (+${extra} spare)`;
  }
  return `${qty} × (${item.unitLabel}) · covers ${covered} guests`;
}

function buildRationale(item: CatalogItem, brief: PartyBrief): string {
  const parts: string[] = [];
  if (item.styles.includes(brief.style)) {
    parts.push(`Matches ${brief.style.toLowerCase()} styling`);
  } else if (item.occasions.includes(brief.occasion)) {
    parts.push(`Tailored for ${brief.occasion.toLowerCase()} hosting`);
  }
  if (brief.dietary.length > 0) {
    const matched = brief.dietary.filter((d) => item.dietary.includes(d));
    if (matched.length > 0) {
      parts.push(matched.join(' & '));
    }
  }
  if (item.tier === 'Essential') {
    parts.push('value pick');
  } else if (item.tier === 'Elevated') {
    parts.push('signature upgrade');
  }
  return parts.length > 0 ? parts.join(' · ') : `Reliable ${item.category.toLowerCase()} staple`;
}

function hasNuts(item: CatalogItem): boolean {
  return /\b(?:nut|nuts|almond|almonds|cashew|cashews|pistachio|pistachios|walnut|walnuts|peanut)\b/i.test(
    `${item.name} ${item.description} ${item.tags.join(' ')}`
  );
}

function scoreProduct(item: CatalogItem, brief: PartyBrief, targetTier: PriceTier): number {
  let score = 0;
  if (item.occasions.includes(brief.occasion)) score += 30;
  if (item.styles.includes(brief.style)) score += 26;
  if (item.tier === targetTier) score += 20;
  else if (Math.abs(TIER_RANK[item.tier] - TIER_RANK[targetTier]) === 1) score += 8;

  const requestText = `${brief.prompt} ${brief.specialRequests || ''}`.toLowerCase();
  const wantsNutFree = brief.dietary.includes('nut-free') || /\bnut[- ]free|no nuts|peanut[- ]free\b/.test(requestText);
  const wantsKidFriendly = brief.dietary.includes('kid-friendly') || brief.occasion === 'Kids Party';

  // Dietary alignment
  for (const tag of brief.dietary) {
    if (tag === 'nut-free') continue;
    if (tag === 'kid-friendly') continue;
    if (item.dietary.includes(tag)) score += 22;
    else if (item.category === 'Food & Bites' && (tag === 'vegan' || tag === 'vegetarian' || tag === 'gluten-free')) {
      score -= 18;
    } else if (item.category === 'Drinks & Bar' && tag === 'alcohol-free') {
      score -= 10;
    }
  }

  if (wantsNutFree && item.category === 'Food & Bites') {
    score += hasNuts(item) ? -65 : 22;
  }

  if (wantsKidFriendly) {
    if (item.occasions.includes('Kids Party') || item.tags.includes('kids')) score += 24;
    if (item.id === 'drk-coupe-glasses' || item.id === 'dec-brass-tapers') score -= 18;
  }

  // Outdoor lighting bonus
  if (brief.setting === 'Outdoor' && item.id === 'dec-string-lights') score += 28;
  if (brief.setting === 'Indoor' && item.id === 'dec-brass-tapers') score += 12;

  // Unscented candle preference
  if (/unscented/.test(requestText) && item.description.toLowerCase().includes('unscented')) {
    score += 18;
  }

  // Keyword matching from prompt + special requests
  for (const tag of item.tags) {
    if (requestText.includes(tag)) {
      score += 18;
    }
  }

  if (item.isCore) score += 6;
  return score;
}

function decideTargetTier(brief: PartyBrief): PriceTier {
  if (brief.tierPreference !== 'Auto') return brief.tierPreference;
  const perGuest = brief.budget / Math.max(1, brief.guests);
  if (perGuest < 16) return 'Essential';
  if (perGuest >= 28) return 'Elevated';
  return 'Balanced';
}

function makePlanTitle(brief: PartyBrief): string {
  return `${brief.style} ${brief.occasion} for ${brief.guests}`;
}

export function recalcPlan(
  base: Omit<PartyPlan, 'items' | 'totalCost' | 'perGuestCost' | 'remainingBudget'>,
  items: PlanLineItem[]
): PartyPlan {
  const totalCost = items.reduce((sum, line) => sum + line.lineTotal, 0);
  const perGuestCost = Number((totalCost / Math.max(1, base.brief.guests)).toFixed(2));
  const remainingBudget = Number((base.brief.budget - totalCost).toFixed(2));
  return {
    ...base,
    items,
    totalCost,
    perGuestCost,
    remainingBudget,
  };
}

export function buildPartyPlan(brief: PartyBrief, existingNotes?: AgentNote[]): PartyPlan {
  const targetTier = decideTargetTier(brief);

  // Define smart category slots so the plan feels genuinely curated & complete
  const slotDefs: Array<{
    slot: string;
    category: Category;
    filter?: (item: CatalogItem) => boolean;
    optional?: boolean;
  }> = [
    {
      slot: 'plates',
      category: 'Tableware',
      filter: (i) => i.tags.includes('plate'),
    },
    {
      slot: 'napkins',
      category: 'Tableware',
      filter: (i) => i.tags.includes('napkin'),
    },
    {
      slot: 'utensils',
      category: 'Tableware',
      filter: (i) => i.tags.includes('cutlery') || i.tags.includes('cups'),
    },
    {
      slot: 'lighting',
      category: 'Decor & Lighting',
      filter: (i) =>
        i.tags.includes('candle') || i.tags.includes('lighting') || i.tags.includes('lantern'),
    },
    {
      slot: 'centerpiece',
      category: 'Decor & Lighting',
      filter: (i) =>
        i.tags.includes('vase') ||
        i.tags.includes('runner') ||
        i.tags.includes('eucalyptus') ||
        i.tags.includes('cards'),
    },
    {
      slot: 'food-main',
      category: 'Food & Bites',
      filter: (i) => !i.tags.includes('stand') && !i.tags.includes('dessert'),
    },
    {
      slot: 'food-extra',
      category: 'Food & Bites',
      filter: (i) => i.id !== 'food-grazing-box',
      optional: true,
    },
    {
      slot: 'drinks-main',
      category: 'Drinks & Bar',
      filter: (i) => i.tags.includes('drinks') || i.tags.includes('mocktail'),
    },
    {
      slot: 'drinks-serve',
      category: 'Drinks & Bar',
      filter: (i) =>
        i.tags.includes('glassware') || i.tags.includes('dispenser') || i.tags.includes('bar'),
      optional: true,
    },
    {
      slot: 'favors-or-game',
      category: 'Favors & Games',
    },
  ];

  const pickedIds = new Set<string>();
  const lines: PlanLineItem[] = [];

  for (const def of slotDefs) {
    const candidates = CATALOG.filter(
      (item) =>
        item.category === def.category &&
        !pickedIds.has(item.id) &&
        (def.filter ? def.filter(item) : true)
    ).sort((a, b) => scoreProduct(b, brief, targetTier) - scoreProduct(a, brief, targetTier));

    const chosen = candidates[0];
    if (!chosen) continue;

    // Skip optional second food/drink item if budget per guest is very tight
    if (def.optional && brief.budget / brief.guests < 15 && def.slot === 'drinks-serve') {
      continue;
    }

    pickedIds.add(chosen.id);
    const quantity = quantityForItem(chosen, brief.guests);
    lines.push({
      product: chosen,
      quantity,
      lineTotal: chosen.price * quantity,
      rationale: buildRationale(chosen, brief),
      coverageNote: buildCoverageNote(chosen, quantity, brief.guests),
    });
  }

  // Budget Optimization pass: if over budget, swap highest-price items to lower-tier equivalents
  let total = lines.reduce((sum, l) => sum + l.lineTotal, 0);
  let optimized = false;
  const swapNotes: string[] = [];

  if (total > brief.budget) {
    // First try replacing elevated items with cheaper options in the same category
    const indicesByCost = lines
      .map((l, idx) => ({ idx, lineTotal: l.lineTotal, tierRank: TIER_RANK[l.product.tier] }))
      .sort((a, b) => b.tierRank - a.tierRank || b.lineTotal - a.lineTotal);

    for (const candidateIdx of indicesByCost) {
      if (total <= brief.budget) break;
      const current = lines[candidateIdx.idx];
      const currentIds = new Set(lines.map((l) => l.product.id));

      const cheaper = CATALOG.filter(
        (item) =>
          item.category === current.product.category &&
          !currentIds.has(item.id)
      )
        .map((item) => {
          const qty = quantityForItem(item, brief.guests);
          return { item, qty, cost: item.price * qty };
        })
        .filter((c) => c.cost < current.lineTotal)
        .sort((a, b) => b.item.serves / b.cost - a.item.serves / a.cost || a.cost - b.cost);

      if (cheaper[0]) {
        const saved = current.lineTotal - cheaper[0].cost;
        lines[candidateIdx.idx] = {
          product: cheaper[0].item,
          quantity: cheaper[0].qty,
          lineTotal: cheaper[0].cost,
          rationale: `Swapped from ${current.product.name} to save ${formatCurrency(saved)}`,
          coverageNote: buildCoverageNote(cheaper[0].item, cheaper[0].qty, brief.guests),
        };
        total -= saved;
        optimized = true;
        swapNotes.push(`swapped ${current.product.name} for ${cheaper[0].item.name}`);
      }
    }

    // Second pass: if still over budget, trim optional extras (bar serveware, extra food, favors)
    const removableOrder = ['drk-coupe-glasses', 'drk-glass-dispenser', 'drk-bar-tool-set', 'food-cake-stand', 'dec-eucalyptus-garland', 'food-chocolate-bites'];
    for (const removeId of removableOrder) {
      if (total <= brief.budget) break;
      const idx = lines.findIndex((l) => l.product.id === removeId);
      if (idx !== -1 && lines.length > 5) {
        const [removed] = lines.splice(idx, 1);
        total -= removed.lineTotal;
        optimized = true;
        swapNotes.push(`removed optional ${removed.product.name}`);
      }
    }
  }

  const optimizationNote = optimized
    ? `Adjusted to fit ${formatCurrency(brief.budget)}: ${swapNotes.slice(0, 2).join(', ')}${swapNotes.length > 2 ? `, and ${swapNotes.length - 2} more` : ''}.`
    : undefined;

  const remaining = brief.budget - total;
  const agentSummary =
    remaining >= 0
      ? `Built a ${lines.length}-item ${brief.style.toLowerCase()} plan for ${brief.guests} guests totaling ${formatCurrency(total)} (${formatCurrency(remaining)} under budget).`
      : `Built a ${lines.length}-item starter plan totaling ${formatCurrency(total)} (${formatCurrency(Math.abs(remaining))} over target — try lowering guest count or removing an optional item).`;

  const initialNotes: AgentNote[] = existingNotes
    ? [...existingNotes]
    : [
        {
          id: makeId('note'),
          role: 'user',
          text: brief.prompt || `${brief.style} ${brief.occasion} for ${brief.guests} guests under ${formatCurrency(brief.budget)}`,
          timestamp: nowTime(),
        },
        {
          id: makeId('note'),
          role: 'agent',
          text: agentSummary + (optimizationNote ? ` ${optimizationNote}` : ''),
          summary: `${lines.length} curated items · ${formatCurrency(total / brief.guests)}/guest`,
          timestamp: nowTime(),
        },
      ];

  return recalcPlan(
    {
      id: makeId('plan'),
      title: makePlanTitle(brief),
      createdAt: new Date().toISOString(),
      brief,
      optimized,
      optimizationNote,
      notes: initialNotes,
    },
    lines
  );
}

export function getAlternativesForItem(currentItem: CatalogItem, plan: PartyPlan): CatalogItem[] {
  const usedIds = new Set(plan.items.map((l) => l.product.id));
  return CATALOG.filter(
    (item) => item.category === currentItem.category && !usedIds.has(item.id)
  ).sort((a, b) => scoreProduct(b, plan.brief, decideTargetTier(plan.brief)) - scoreProduct(a, plan.brief, decideTargetTier(plan.brief)));
}

export function swapItemInPlan(plan: PartyPlan, oldProductId: string, newProduct: CatalogItem): PartyPlan {
  const items = plan.items.map((line) => {
    if (line.product.id !== oldProductId) return line;
    const quantity = quantityForItem(newProduct, plan.brief.guests);
    return {
      product: newProduct,
      quantity,
      lineTotal: newProduct.price * quantity,
      rationale: `Swapped manually for ${buildRationale(newProduct, plan.brief).toLowerCase()}`,
      coverageNote: buildCoverageNote(newProduct, quantity, plan.brief.guests),
    };
  });

  return recalcPlan(
    {
      ...plan,
      notes: [
        ...plan.notes,
        {
          id: makeId('note'),
          role: 'agent',
          text: `Swapped in ${newProduct.name} (${formatCurrency(newProduct.price)} per unit). Plan updated.`,
          timestamp: nowTime(),
        },
      ],
    },
    items
  );
}

export function updateQuantityInPlan(plan: PartyPlan, productId: string, delta: number): PartyPlan {
  const items = plan.items
    .map((line) => {
      if (line.product.id !== productId) return line;
      const nextQty = line.quantity + delta;
      if (nextQty <= 0) return null;
      return {
        ...line,
        quantity: nextQty,
        lineTotal: line.product.price * nextQty,
        coverageNote: buildCoverageNote(line.product, nextQty, plan.brief.guests),
      };
    })
    .filter(Boolean) as PlanLineItem[];

  return recalcPlan(plan, items);
}

export function setQuantityInPlan(plan: PartyPlan, productId: string, nextQty: number): PartyPlan {
  const safeQty = Math.max(0, Math.min(999, Math.round(nextQty)));
  const items = plan.items
    .map((line) => {
      if (line.product.id !== productId) return line;
      if (safeQty === 0) return null;
      return {
        ...line,
        quantity: safeQty,
        lineTotal: Number((line.product.price * safeQty).toFixed(2)),
        coverageNote: buildCoverageNote(line.product, safeQty, plan.brief.guests),
      };
    })
    .filter(Boolean) as PlanLineItem[];

  return recalcPlan(plan, items);
}

export function updatePlanBudget(plan: PartyPlan, nextBudget: number): PartyPlan {
  const safeBudget = Math.max(10, Math.min(50000, Math.round(nextBudget)));
  return recalcPlan(
    {
      ...plan,
      brief: { ...plan.brief, budget: safeBudget },
    },
    plan.items
  );
}

export function updatePlanGuests(plan: PartyPlan, nextGuests: number): PartyPlan {
  const safeGuests = Math.max(2, Math.min(200, Math.round(nextGuests)));
  const nextBrief: PartyBrief = { ...plan.brief, guests: safeGuests };
  const items = plan.items.map((line) => ({
    ...line,
    coverageNote: line.product.id.startsWith('custom-')
      ? `${line.quantity} × (${line.product.unitLabel})`
      : buildCoverageNote(line.product, line.quantity, safeGuests),
  }));
  return recalcPlan(
    {
      ...plan,
      title: makePlanTitle(nextBrief),
      brief: nextBrief,
    },
    items
  );
}

export function addCustomItemToPlan(
  plan: PartyPlan,
  input: {
    name: string;
    category: Category;
    price: number;
    quantity: number;
    unitLabel?: string;
  }
): PartyPlan {
  const cleanName = input.name.trim();
  const safePrice = Math.max(0, Number(input.price.toFixed(2)));
  const safeQty = Math.max(1, Math.min(999, Math.round(input.quantity)));
  const unitLabel = input.unitLabel?.trim() || 'Custom item';
  const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const customProduct: CatalogItem = {
    id,
    sku: 'CUSTOM',
    name: cleanName,
    brand: 'Custom Entry',
    category: input.category,
    price: safePrice,
    unitLabel,
    serves: plan.brief.guests,
    tier: 'Balanced',
    styles: [plan.brief.style],
    occasions: [plan.brief.occasion],
    dietary: [],
    description: `Custom item added to "${plan.title}".`,
    inStock: true,
    leadTime: 'Manual item',
    swatchHex: '#CBD4D1',
    prepTiming: 'Morning Of',
    prepInstruction: `Prepare or pick up ${cleanName}.`,
    tags: [cleanName.toLowerCase(), 'custom'],
  };

  const newLine: PlanLineItem = {
    product: customProduct,
    quantity: safeQty,
    lineTotal: Number((safePrice * safeQty).toFixed(2)),
    rationale: 'Added custom item',
    coverageNote: `${safeQty} × (${unitLabel})`,
  };

  return recalcPlan(
    {
      ...plan,
      notes: [
        ...plan.notes,
        {
          id: makeId('note'),
          role: 'agent',
          text: `Added custom item: ${safeQty} × ${cleanName} (${formatCurrency(newLine.lineTotal)}). Budget totals recalculated.`,
          timestamp: nowTime(),
        },
      ],
    },
    [...plan.items, newLine]
  );
}

export function removeItemFromPlan(plan: PartyPlan, productId: string): PartyPlan {
  const removed = plan.items.find((i) => i.product.id === productId);
  const items = plan.items.filter((i) => i.product.id !== productId);
  const notes = removed
    ? [
        ...plan.notes,
        {
          id: makeId('note'),
          role: 'agent' as const,
          text: `Removed ${removed.product.name} and freed up ${formatCurrency(removed.lineTotal)} in your budget.`,
          timestamp: nowTime(),
        },
      ]
    : plan.notes;

  return recalcPlan({ ...plan, notes }, items);
}

export function addItemToPlan(plan: PartyPlan, product: CatalogItem): PartyPlan {
  const existing = plan.items.find((l) => l.product.id === product.id);
  if (existing) {
    return updateQuantityInPlan(plan, product.id, 1);
  }
  const quantity = quantityForItem(product, plan.brief.guests);
  const newLine: PlanLineItem = {
    product,
    quantity,
    lineTotal: product.price * quantity,
    rationale: `Added manually · ${buildRationale(product, plan.brief)}`,
    coverageNote: buildCoverageNote(product, quantity, plan.brief.guests),
  };
  return recalcPlan(
    {
      ...plan,
      notes: [
        ...plan.notes,
        {
          id: makeId('note'),
          role: 'agent',
          text: `Added ${quantity} × ${product.name} (${formatCurrency(newLine.lineTotal)}) to your plan.`,
          timestamp: nowTime(),
        },
      ],
    },
    [...plan.items, newLine]
  );
}

/**
 * Interprets natural follow-up refinement commands inside the shopping agent.
 */
export function refinePlanWithCommand(plan: PartyPlan, command: string): PartyPlan {
  const text = command.toLowerCase().trim();
  if (!text) return plan;

  const userNote: AgentNote = {
    id: makeId('note'),
    role: 'user',
    text: command,
    timestamp: nowTime(),
  };

  // Cut budget by amount
  const cutMatch = text.match(/(?:cut|reduce|save|drop|trim|lower)\s*(?:cost|budget|total)?\s*(?:by)?\s*\$?\s*(\d{2,4})/i);
  if (cutMatch) {
    const cutAmt = parseInt(cutMatch[1], 10);
    const targetBudget = Math.max(60, Math.round(plan.totalCost - cutAmt));
    const nextBrief: PartyBrief = {
      ...plan.brief,
      budget: targetBudget,
      tierPreference: 'Essential',
    };
    const rebuilt = buildPartyPlan(nextBrief, [
      ...plan.notes,
      userNote,
      {
        id: makeId('note'),
        role: 'agent',
        text: `Retargeted your budget to ${formatCurrency(targetBudget)} (saving toward ${formatCurrency(cutAmt)}) and switched to value-tier alternatives.`,
        timestamp: nowTime(),
      },
    ]);
    return rebuilt;
  }

  // Change guest count
  const guestMatch = text.match(/(\d{1,3})\s*(?:guests?|people|persons?|friends?|kids?)/i) ||
    text.match(/(?:make it|change to|scale to|update to)\s+(\d{1,3})\b/i);
  if (guestMatch) {
    const nextGuests = Math.max(2, Math.min(150, parseInt(guestMatch[1], 10)));
    const nextBrief: PartyBrief = { ...plan.brief, guests: nextGuests };
    const nextItems = plan.items.map((line) => {
      const qty = quantityForItem(line.product, nextGuests);
      return {
        ...line,
        quantity: qty,
        lineTotal: line.product.price * qty,
        coverageNote: buildCoverageNote(line.product, qty, nextGuests),
      };
    });
    const newTotal = nextItems.reduce((s, l) => s + l.lineTotal, 0);
    return recalcPlan(
      {
        ...plan,
        title: makePlanTitle(nextBrief),
        brief: nextBrief,
        notes: [
          ...plan.notes,
          userNote,
          {
            id: makeId('note'),
            role: 'agent',
            text: `Rescaled every item for ${nextGuests} guests. New total is ${formatCurrency(newTotal)} (${formatCurrency(newTotal / nextGuests)} per guest).`,
            timestamp: nowTime(),
          },
        ],
      },
      nextItems
    );
  }

  // Remove specific item by keyword
  if (/\b(?:remove|drop|skip|without|no)\b/.test(text)) {
    const matchedLine = plan.items.find(
      (l) =>
        text.includes(l.product.name.toLowerCase()) ||
        l.product.tags.some((t) => text.includes(t))
    );
    if (matchedLine) {
      const filtered = plan.items.filter((i) => i.product.id !== matchedLine.product.id);
      return recalcPlan(
        {
          ...plan,
          notes: [
            ...plan.notes,
            userNote,
            {
              id: makeId('note'),
              role: 'agent',
              text: `Removed ${matchedLine.product.name} (-${formatCurrency(matchedLine.lineTotal)}). Your updated plan stays cohesive.`,
              timestamp: nowTime(),
            },
          ],
        },
        filtered
      );
    }
  }

  // Swap/add specific item by keyword
  if (/\b(?:add|include|swap|use|switch|upgrade)\b/.test(text)) {
    const usedIds = new Set(plan.items.map((l) => l.product.id));
    const foundProduct = CATALOG.find(
      (item) =>
        !usedIds.has(item.id) &&
        (text.includes(item.name.toLowerCase()) || item.tags.some((t) => text.includes(t)))
    );

    if (foundProduct) {
      const isSwap = /\b(?:swap|switch|replace)\b/.test(text);
      if (isSwap) {
        const sameCat = plan.items.find((l) => l.product.category === foundProduct.category);
        if (sameCat) {
          const updated = swapItemInPlan({ ...plan, notes: [...plan.notes, userNote] }, sameCat.product.id, foundProduct);
          return updated;
        }
      }
      const added = addItemToPlan({ ...plan, notes: [...plan.notes, userNote] }, foundProduct);
      return added;
    }
  }

  // Tier shifts
  if (/\b(?:upgrade|elevated|fancy|nicer|luxury)\b/.test(text)) {
    const nextBrief: PartyBrief = { ...plan.brief, tierPreference: 'Elevated' };
    return buildPartyPlan(nextBrief, [
      ...plan.notes,
      userNote,
      {
        id: makeId('note'),
        role: 'agent',
        text: `Rebuilt your plan using elevated stoneware, linen, and curated hosting pieces.`,
        timestamp: nowTime(),
      },
    ]);
  }

  if (/\b(?:cheaper|budget|save|essential|lower cost)\b/.test(text)) {
    const nextBrief: PartyBrief = { ...plan.brief, tierPreference: 'Essential' };
    return buildPartyPlan(nextBrief, [
      ...plan.notes,
      userNote,
      {
        id: makeId('note'),
        role: 'agent',
        text: `Switched to essential-tier picks to maximize guest coverage per dollar.`,
        timestamp: nowTime(),
      },
    ]);
  }

  // Default: re-parse full brief with updated constraints
  const reparsed = parsePartyPrompt(command, plan.brief);
  return buildPartyPlan(reparsed, [
    ...plan.notes,
    userNote,
    {
      id: makeId('note'),
      role: 'agent',
      text: `Updated your brief (${reparsed.style} ${reparsed.occasion}, ${reparsed.guests} guests, ${formatCurrency(reparsed.budget)} budget) and regenerated matching items.`,
      timestamp: nowTime(),
    },
  ]);
}

export function generateChecklistFromPlan(plan: PartyPlan): ChecklistTask[] {
  const tasks: ChecklistTask[] = [
    {
      id: makeId('chk'),
      stage: '1 Week Before',
      label: `Confirm headcount (${plan.brief.guests} guests) and any dietary allergies`,
      category: 'Planning',
      completed: false,
    },
    {
      id: makeId('chk'),
      stage: '1 Week Before',
      label: `Place order for ${plan.items.length} curated supplies and check delivery window`,
      category: 'Orders',
      completed: false,
    },
  ];

  for (const line of plan.items) {
    tasks.push({
      id: makeId('chk'),
      stage: line.product.prepTiming,
      label: line.product.prepInstruction,
      category: line.product.category,
      completed: false,
      sourceProductId: line.product.id,
    });
  }

  tasks.push({
    id: makeId('chk'),
    stage: '1 Hour Before',
    label: 'Queue background playlist, clear entryway coat space, and do a quick lighting check',
    category: 'Atmosphere',
    completed: false,
  });

  const stageOrder: Record<ChecklistTask['stage'], number> = {
    '1 Week Before': 0,
    '2 Days Before': 1,
    'Morning Of': 2,
    '1 Hour Before': 3,
  };

  return tasks.sort((a, b) => stageOrder[a.stage] - stageOrder[b.stage]);
}

/**
 * Actively swaps higher-tier items to value equivalents or trims optional extras
 * so an existing plan aligns with the user's target budget.
 */
export function alignPlanToBudget(plan: PartyPlan): PartyPlan {
  let total = plan.totalCost;
  if (total <= plan.brief.budget) {
    return {
      ...plan,
      notes: [
        ...plan.notes,
        {
          id: makeId('note'),
          role: 'agent',
          text: `Your list (${formatCurrency(total)}) already fits inside your ${formatCurrency(plan.brief.budget)} budget with ${formatCurrency(plan.brief.budget - total)} to spare.`,
          timestamp: nowTime(),
        },
      ],
    };
  }

  const lines = [...plan.items];
  const swapLog: string[] = [];

  const indicesByTier = lines
    .map((l, idx) => ({ idx, lineTotal: l.lineTotal, tierRank: TIER_RANK[l.product.tier] }))
    .sort((a, b) => b.tierRank - a.tierRank || b.lineTotal - a.lineTotal);

  for (const entry of indicesByTier) {
    if (total <= plan.brief.budget) break;
    const current = lines[entry.idx];
    const usedIds = new Set(lines.map((l) => l.product.id));
    const candidates = CATALOG.filter(
      (item) => item.category === current.product.category && !usedIds.has(item.id)
    )
      .filter((item) => {
        if (plan.brief.dietary.includes('nut-free') && item.category === 'Food & Bites' && hasNuts(item)) {
          return false;
        }
        return true;
      })
      .map((item) => {
        const qty = quantityForItem(item, plan.brief.guests);
        return { item, qty, cost: item.price * qty };
      })
      .filter((c) => c.cost < current.lineTotal)
      .sort((a, b) => a.cost - b.cost);

    if (candidates[0]) {
      const saved = current.lineTotal - candidates[0].cost;
      lines[entry.idx] = {
        product: candidates[0].item,
        quantity: candidates[0].qty,
        lineTotal: candidates[0].cost,
        rationale: `Aligned to budget · saved ${formatCurrency(saved)}`,
        coverageNote: buildCoverageNote(candidates[0].item, candidates[0].qty, plan.brief.guests),
      };
      total -= saved;
      swapLog.push(`swapped ${current.product.name} → ${candidates[0].item.name} (-${formatCurrency(saved)})`);
    }
  }

  // Trim lowest-priority optional extras if still over budget
  const optionalIds = ['drk-coupe-glasses', 'drk-glass-dispenser', 'drk-bar-tool-set', 'food-cake-stand', 'dec-eucalyptus-garland', 'food-chocolate-bites', 'fav-stone-coasters'];
  for (const id of optionalIds) {
    if (total <= plan.brief.budget || lines.length <= 5) break;
    const idx = lines.findIndex((l) => l.product.id === id);
    if (idx !== -1) {
      const [removed] = lines.splice(idx, 1);
      total -= removed.lineTotal;
      swapLog.push(`removed optional ${removed.product.name} (-${formatCurrency(removed.lineTotal)})`);
    }
  }

  const summaryText =
    swapLog.length > 0
      ? `Aligned plan to ${formatCurrency(total)} (target ${formatCurrency(plan.brief.budget)}): ${swapLog.slice(0, 3).join('; ')}.`
      : `Could not trim further without removing core items for ${plan.brief.guests} guests.`;

  return recalcPlan(
    {
      ...plan,
      optimized: true,
      optimizationNote: summaryText,
      notes: [
        ...plan.notes,
        {
          id: makeId('note'),
          role: 'agent',
          text: summaryText,
          timestamp: nowTime(),
        },
      ],
    },
    lines
  );
}

/**
 * Audits the active plan against budget, headcount coverage, dietary tags,
 * and special requests so hosts can fix conflicts before checkout.
 */
export function auditPlanConstraints(plan: PartyPlan): ConstraintCheck[] {
  const checks: ConstraintCheck[] = [];
  const requestText = `${plan.brief.prompt} ${plan.brief.specialRequests || ''}`.toLowerCase();

  // 1. Budget ceiling check
  const diff = plan.brief.budget - plan.totalCost;
  checks.push({
    id: 'budget',
    label: 'Budget alignment',
    status: diff >= 0 ? 'pass' : 'attention',
    detail:
      diff >= 0
        ? `${formatCurrency(plan.totalCost)} fits inside ${formatCurrency(plan.brief.budget)} (${formatCurrency(diff)} buffer).`
        : `${formatCurrency(Math.abs(diff))} over your ${formatCurrency(plan.brief.budget)} target — click Align to Budget to swap down.`,
  });

  // 2. Guest count coverage check
  const underCovered = plan.items.find(
    (l) =>
      l.product.category === 'Tableware' &&
      l.product.serves * l.quantity < plan.brief.guests
  );
  checks.push({
    id: 'coverage',
    label: `Guest coverage (${plan.brief.guests} guests)`,
    status: underCovered ? 'attention' : 'pass',
    detail: underCovered
      ? `${underCovered.product.name} covers ${underCovered.product.serves * underCovered.quantity} — add another pack.`
      : 'All tableware packs cover your full headcount.',
    conflictProductId: underCovered?.product.id,
  });

  // 3. Dietary & allergy checks
  const foodItems = plan.items.filter((l) => l.product.category === 'Food & Bites' && l.product.id !== 'food-cake-stand');
  const drinkItems = plan.items.filter((l) => l.product.category === 'Drinks & Bar' && l.product.tags.some((t) => ['drinks', 'mocktail', 'lemonade'].includes(t)));

  const wantsNutFree = plan.brief.dietary.includes('nut-free') || /\bnut[- ]free|no nuts|peanut[- ]free\b/.test(requestText);
  if (wantsNutFree) {
    const nutConflict = foodItems.find((l) => hasNuts(l.product));
    const nutFreeAlt = CATALOG.find(
      (p) =>
        p.category === 'Food & Bites' &&
        p.id !== 'food-cake-stand' &&
        !hasNuts(p) &&
        !plan.items.some((l) => l.product.id === p.id)
    );
    checks.push({
      id: 'nut-free',
      label: 'Nut-free request',
      status: nutConflict ? 'attention' : 'pass',
      detail: nutConflict
        ? `${nutConflict.product.name} includes nuts in its description.`
        : `All ${foodItems.length} food item(s) avoid listed nut ingredients.`,
      conflictProductId: nutConflict?.product.id,
      suggestedSwapId: nutFreeAlt?.id,
    });
  }

  for (const tag of ['vegan', 'vegetarian', 'gluten-free'] as const) {
    if (!plan.brief.dietary.includes(tag)) continue;
    const conflict = foodItems.find((l) => !l.product.dietary.includes(tag));
    const alt = CATALOG.find(
      (p) =>
        p.category === 'Food & Bites' &&
        p.dietary.includes(tag) &&
        p.id !== 'food-cake-stand' &&
        !plan.items.some((l) => l.product.id === p.id)
    );
    checks.push({
      id: tag,
      label: `${tag.charAt(0).toUpperCase() + tag.slice(1)} preference`,
      status: conflict ? 'attention' : 'pass',
      detail: conflict
        ? `${conflict.product.name} is not tagged ${tag}.`
        : `All ${foodItems.length} food item(s) match ${tag}.`,
      conflictProductId: conflict?.product.id,
      suggestedSwapId: alt?.id,
    });
  }

  if (plan.brief.dietary.includes('alcohol-free')) {
    const hasZeroProof = drinkItems.length > 0 && drinkItems.every((l) => l.product.dietary.includes('alcohol-free'));
    checks.push({
      id: 'alcohol-free',
      label: 'Alcohol-free drinks',
      status: hasZeroProof ? 'pass' : 'attention',
      detail: hasZeroProof
        ? `${drinkItems.length} zero-proof drink option(s) included.`
        : 'Add a zero-proof sparkling tonic or lemonade to cover non-drinkers.',
    });
  }

  if (plan.brief.dietary.includes('eco')) {
    const ecoCount = plan.items.filter((l) => l.product.dietary.includes('eco')).length;
    checks.push({
      id: 'eco',
      label: 'Eco-friendly hosting',
      status: ecoCount >= Math.max(1, Math.floor(plan.items.length * 0.5)) ? 'pass' : 'attention',
      detail: `${ecoCount} of ${plan.items.length} items are reusable, compostable, or FSC-certified.`,
    });
  }

  // 4. Custom special request acknowledgement
  if (plan.brief.specialRequests.trim()) {
    checks.push({
      id: 'special-note',
      label: 'Special request note',
      status: 'pass',
      detail: `Saved for checkout & packing: "${plan.brief.specialRequests.trim()}"`,
    });
  }

  return checks;
}

