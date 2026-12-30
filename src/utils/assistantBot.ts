import { CATALOG } from '../data/catalog';
import type { CartEntry, CatalogItem, ChecklistTask, PartyPlan } from '../types';
import {
  alignPlanToBudget,
  auditPlanConstraints,
  buildPartyPlan,
  formatCurrency,
  parsePartyPrompt,
  refinePlanWithCommand,
} from './plannerAgent';

export type AssistantAction =
  | { kind: 'navigate'; label: string; tab: 'planner' | 'catalog' | 'checklist' | 'saved'; plannerStep?: 'define' | 'review' | 'checkout' }
  | { kind: 'open-bag'; label: string }
  | { kind: 'align-budget'; label: string }
  | { kind: 'add-to-cart'; label: string; productId: string }
  | { kind: 'add-to-plan'; label: string; productId: string }
  | { kind: 'swap-item'; label: string; oldProductId: string; newProductId: string };

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  products?: CatalogItem[];
  bullets?: string[];
  actions?: AssistantAction[];
}

export interface AssistantContext {
  plan: PartyPlan;
  cart: CartEntry[];
  checklist: ChecklistTask[];
  savedPlansCount: number;
}

export interface AssistantResponse {
  message: AssistantMessage;
  updatedPlan?: PartyPlan;
}

export const ASSISTANT_QUICK_PROMPTS = [
  'Check my budget',
  'Audit special requests',
  'Find mocktails',
  'Promo & shipping',
  'Plan a kids party',
];

function makeId(): string {
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function nowTime(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function createWelcomeMessage(plan: PartyPlan): AssistantMessage {
  return {
    id: makeId(),
    role: 'assistant',
    text: `Hi! I'm the CymbalMart Assistant. I run completely locally with built-in rules to help you plan events, stay inside budget, find products, and review your list before checkout.`,
    bullets: [
      `Active plan: ${plan.title} (${formatCurrency(plan.totalCost)} of ${formatCurrency(plan.brief.budget)})`,
      'Ask things like "find gluten-free snacks", "check my budget", "cut cost by $40", or "promo code".',
    ],
    actions: [
      { kind: 'navigate', label: 'Define event', tab: 'planner', plannerStep: 'define' },
      { kind: 'navigate', label: 'Review list', tab: 'planner', plannerStep: 'review' },
    ],
    timestamp: nowTime(),
  };
}

function findMatchingProducts(query: string): CatalogItem[] {
  const text = query.toLowerCase();
  const maxPriceMatch = text.match(/under\s*\$?\s*(\d{1,4})/i);
  const maxPrice = maxPriceMatch ? parseInt(maxPriceMatch[1], 10) : null;

  const keywords: string[] = [];
  const tokenMap = [
    'plate', 'plates', 'napkin', 'napkins', 'cutlery', 'flatware', 'cup', 'cups', 'linen', 'bamboo',
    'candle', 'candles', 'taper', 'votive', 'vase', 'vases', 'runner', 'light', 'lights', 'lantern', 'eucalyptus', 'garland', 'card', 'cards',
    'grazing', 'cheese', 'mezze', 'hummus', 'cracker', 'crackers', 'olive', 'olives', 'pastry', 'pastries', 'brunch', 'snack', 'snacks', 'popcorn', 'pretzel', 'cake', 'chocolate', 'fruit', 'berries',
    'drink', 'drinks', 'mocktail', 'mocktails', 'tonic', 'sparkling', 'glass', 'glasses', 'coupe', 'aperitif', 'lemonade', 'dispenser', 'bar', 'ice',
    'favor', 'favors', 'box', 'boxes', 'coaster', 'coasters', 'match', 'matches', 'game', 'games', 'trivia', 'seed', 'seeds',
    'vegan', 'vegetarian', 'gluten-free', 'alcohol-free', 'zero-proof', 'eco', 'compostable', 'kids', 'outdoor', 'tableware', 'decor', 'lighting', 'food',
  ];

  for (const token of tokenMap) {
    if (text.includes(token)) keywords.push(token);
  }

  let results = CATALOG.filter((item) => {
    if (maxPrice !== null && item.price > maxPrice) return false;
    if (keywords.length === 0) return maxPrice !== null;

    const hay = `${item.name} ${item.brand} ${item.category} ${item.description} ${item.tags.join(' ')} ${item.dietary.join(' ')}`.toLowerCase();
    return keywords.some((kw) => {
      if (kw === 'zero-proof') return item.dietary.includes('alcohol-free');
      return hay.includes(kw);
    });
  });

  if (maxPrice !== null) {
    results = results.sort((a, b) => a.price - b.price);
  }

  return results.slice(0, 4);
}

/**
 * Deterministic rule-based assistant for CymbalMart.
 * Operates strictly on local state and built-in catalog data with no API keys.
 */
export function respondAsAssistant(
  rawInput: string,
  ctx: AssistantContext
): AssistantResponse {
  const input = rawInput.trim();
  const text = input.toLowerCase();
  const { plan, cart, checklist, savedPlansCount } = ctx;

  const base = (
    body: Omit<AssistantMessage, 'id' | 'role' | 'timestamp'>
  ): AssistantMessage => ({
    id: makeId(),
    role: 'assistant',
    timestamp: nowTime(),
    ...body,
  });

  // 1. Greetings
  if (/^(?:hi|hello|hey|good morning|good afternoon|good evening|yo|help)\b/.test(text) && text.length < 36) {
    return {
      message: base({
        text: `Hello! How can I help with your ${plan.brief.occasion.toLowerCase()} plan today?`,
        bullets: [
          'Build or update a plan: "Plan a dinner party for 10 under $250"',
          'Review budget: "Check my budget" or "Align to budget"',
          'Check requests: "Audit special requests" or "Is my list nut-free?"',
          'Search catalog: "Find mocktails" or "Items under $15"',
          'Store help: "Promo code", "Delivery & pickup", or "Bag status"',
        ],
        actions: [
          { kind: 'navigate', label: 'Go to Review List', tab: 'planner', plannerStep: 'review' },
          { kind: 'navigate', label: 'Browse Catalog', tab: 'catalog' },
        ],
      }),
    };
  }

  // 2. Promo codes / Shipping / Pickup / Checkout / Returns FAQ
  if (/\b(?:promo|coupon|discount|code|deal|sale|percent off)\b/.test(text)) {
    return {
      message: base({
        text: 'Use code CYMBAL10 (or HOST10) at checkout or inside the shopping bag drawer for 10% off your item subtotal.',
        bullets: [
          'Savings apply automatically to your estimated total before tax.',
          `On your current plan (${formatCurrency(plan.totalCost)}), 10% off saves ${formatCurrency(plan.totalCost * 0.1)}.`,
        ],
        actions: [
          { kind: 'navigate', label: 'Apply in Checkout', tab: 'planner', plannerStep: 'checkout' },
          { kind: 'open-bag', label: 'Open Bag' },
        ],
      }),
    };
  }

  if (/\b(?:ship|shipping|delivery|pickup|pick up|free delivery|how long|lead time)\b/.test(text)) {
    const remainingForFree = Math.max(0, 125 - plan.totalCost);
    return {
      message: base({
        text: 'CymbalMart offers two fulfillment choices during checkout:',
        bullets: [
          'Delivery: Free on orders of $125 or more ($12 flat fee under $125).',
          'Store Pickup: Always free with your selected target date.',
          remainingForFree === 0
            ? `Your active plan (${formatCurrency(plan.totalCost)}) qualifies for free delivery.`
            : `Add ${formatCurrency(remainingForFree)} more to unlock free delivery, or choose Store Pickup.`,
        ],
        actions: [
          { kind: 'navigate', label: 'Choose Fulfillment', tab: 'planner', plannerStep: 'checkout' },
        ],
      }),
    };
  }

  if (/\b(?:return|refund|cancel|policy|payment|charge|api key|offline|real money)\b/.test(text)) {
    return {
      message: base({
        text: 'This CymbalMart planner runs entirely locally using built-in sample data.',
        bullets: [
          'No API key, external requests, or real payment charges are used.',
          'Orders placed in Checkout or the Bag drawer are saved locally in your Saved tab as sample receipts.',
          'You can modify, reload, or delete any saved plan or receipt anytime.',
        ],
        actions: [{ kind: 'navigate', label: 'View Saved', tab: 'saved' }],
      }),
    };
  }

  // 3. Bag status
  if (/\b(?:bag|cart)\b/.test(text) && !/\b(?:add|put)\b/.test(text)) {
    const totalQty = cart.reduce((s, c) => s + c.quantity, 0);
    const bagTotal = cart.reduce((sum, entry) => {
      const p = CATALOG.find((c) => c.id === entry.productId);
      return sum + (p ? p.price * entry.quantity : 0);
    }, 0);
    return {
      message: base({
        text:
          totalQty === 0
            ? 'Your shopping bag is currently empty.'
            : `You have ${totalQty} unit(s) in your bag totaling ${formatCurrency(bagTotal)} before tax/discounts.`,
        bullets:
          totalQty === 0
            ? ['Send your active party plan straight to the bag from Step 2 (Review list), or add individual catalog picks below.']
            : [
                bagTotal <= plan.brief.budget
                  ? `${formatCurrency(plan.brief.budget - bagTotal)} under your ${formatCurrency(plan.brief.budget)} party budget.`
                  : `${formatCurrency(bagTotal - plan.brief.budget)} over your ${formatCurrency(plan.brief.budget)} party budget.`,
              ],
        actions: [
          { kind: 'open-bag', label: 'Open Bag' },
          { kind: 'navigate', label: 'Review List', tab: 'planner', plannerStep: 'review' },
        ],
      }),
    };
  }

  // 4. Checklist / Prep timeline
  if (/\b(?:checklist|prep|timeline|tasks?|todo|to-do|ready)\b/.test(text)) {
    const done = checklist.filter((t) => t.completed).length;
    const remaining = checklist.length - done;
    return {
      message: base({
        text: `Your host checklist has ${done} of ${checklist.length} tasks completed (${remaining} remaining).`,
        bullets: checklist
          .filter((t) => !t.completed)
          .slice(0, 3)
          .map((t) => `${t.stage}: ${t.label}`),
        actions: [{ kind: 'navigate', label: 'Open Checklist', tab: 'checklist' }],
      }),
    };
  }

  // 5. Saved plans / receipts
  if (/\b(?:saved|history|receipts?|previous plans?)\b/.test(text)) {
    return {
      message: base({
        text: `You currently have ${savedPlansCount} saved party plan(s) stored in your browser.`,
        actions: [{ kind: 'navigate', label: 'Open Saved Plans', tab: 'saved' }],
      }),
    };
  }

  // 6. Explicit plan alignment request
  if (/\b(?:align|optimize|fit budget|auto[- ]?balance|balance budget|bring under)\b/.test(text)) {
    const aligned = alignPlanToBudget(plan);
    const saved = plan.totalCost - aligned.totalCost;
    return {
      updatedPlan: aligned,
      message: base({
        text:
          saved > 0
            ? `Aligned your plan to ${formatCurrency(aligned.totalCost)} (saving ${formatCurrency(saved)}) against your ${formatCurrency(aligned.brief.budget)} target.`
            : aligned.remainingBudget >= 0
            ? `Your plan (${formatCurrency(aligned.totalCost)}) is already within your ${formatCurrency(aligned.brief.budget)} budget with ${formatCurrency(aligned.remainingBudget)} left.`
            : `Trimmed as far as possible (${formatCurrency(aligned.totalCost)}) while preserving core items for ${aligned.brief.guests} guests.`,
        actions: [
          { kind: 'navigate', label: 'Review Updated List', tab: 'planner', plannerStep: 'review' },
          { kind: 'navigate', label: 'Proceed to Checkout', tab: 'planner', plannerStep: 'checkout' },
        ],
      }),
    };
  }

  // 7. Budget check / breakdown
  if (/\b(?:budget|cost|spend|spending|total|how much|expensive|breakdown|per guest)\b/.test(text) && !/\b(?:cut|reduce|save|plan|make)\b/.test(text)) {
    const over = plan.remainingBudget < 0;
    const byCat = ['Tableware', 'Decor & Lighting', 'Food & Bites', 'Drinks & Bar', 'Favors & Games']
      .map((cat) => {
        const amt = plan.items
          .filter((i) => i.product.category === cat)
          .reduce((s, i) => s + i.lineTotal, 0);
        return amt > 0 ? `${cat}: ${formatCurrency(amt)}` : null;
      })
      .filter(Boolean) as string[];

    return {
      message: base({
        text: over
          ? `Your plan is ${formatCurrency(Math.abs(plan.remainingBudget))} over your ${formatCurrency(plan.brief.budget)} budget (${formatCurrency(plan.totalCost)} total, ${formatCurrency(plan.perGuestCost)}/guest).`
          : `You're on track! ${formatCurrency(plan.totalCost)} of ${formatCurrency(plan.brief.budget)} used (${formatCurrency(plan.remainingBudget)} remaining, ${formatCurrency(plan.perGuestCost)}/guest).`,
        bullets: byCat,
        actions: over
          ? [
              { kind: 'align-budget', label: 'Align to Budget' },
              { kind: 'navigate', label: 'Review List', tab: 'planner', plannerStep: 'review' },
            ]
          : [
              { kind: 'navigate', label: 'Review List', tab: 'planner', plannerStep: 'review' },
              { kind: 'navigate', label: 'Refine & Checkout', tab: 'planner', plannerStep: 'checkout' },
            ],
      }),
    };
  }

  // 8. Constraint / dietary / special request audit
  if (/\b(?:audit|check|dietary|allerg|nut[- ]free|vegan|vegetarian|gluten[- ]free|special request|conflict|verify)\b/.test(text) && !/\b(?:find|show|recommend|search|plan)\b/.test(text)) {
    const checks = auditPlanConstraints(plan);
    const attention = checks.filter((c) => c.status === 'attention');
    const actions: AssistantAction[] = [];

    for (const item of attention) {
      if (item.conflictProductId && item.suggestedSwapId) {
        const alt = CATALOG.find((p) => p.id === item.suggestedSwapId);
        if (alt) {
          actions.push({
            kind: 'swap-item',
            label: `Swap to ${alt.name}`,
            oldProductId: item.conflictProductId,
            newProductId: alt.id,
          });
        }
      }
      if (item.id === 'budget') {
        actions.push({ kind: 'align-budget', label: 'Align to Budget' });
      }
    }

    actions.push({
      kind: 'navigate',
      label: 'Open Refine & Checkout',
      tab: 'planner',
      plannerStep: 'checkout',
    });

    return {
      message: base({
        text:
          attention.length === 0
            ? `All ${checks.length} constraint check(s) passed for "${plan.title}".`
            : `Found ${attention.length} item(s) needing attention out of ${checks.length} checks:`,
        bullets: checks.map(
          (c) => `${c.status === 'pass' ? 'Pass' : 'Attention'} — ${c.label}: ${c.detail}`
        ),
        actions,
      }),
    };
  }

  // 9. Build a brand-new event plan
  if (/\b(?:plan a|plan an|create a|build a|start a|throw a|host a|new party|organize)\b/.test(text)) {
    const parsed = parsePartyPrompt(input);
    const newPlan = buildPartyPlan(parsed);
    return {
      updatedPlan: newPlan,
      message: base({
        text: `Built a new plan: "${newPlan.title}" with ${newPlan.items.length} curated items totaling ${formatCurrency(newPlan.totalCost)} (${formatCurrency(newPlan.perGuestCost)}/guest).`,
        bullets: [
          newPlan.remainingBudget >= 0
            ? `Fits inside your ${formatCurrency(newPlan.brief.budget)} budget with ${formatCurrency(newPlan.remainingBudget)} remaining.`
            : `${formatCurrency(Math.abs(newPlan.remainingBudget))} over ${formatCurrency(newPlan.brief.budget)} — try Align to Budget.`,
          ...(newPlan.optimizationNote ? [newPlan.optimizationNote] : []),
        ],
        actions: [
          { kind: 'navigate', label: 'Review New List', tab: 'planner', plannerStep: 'review' },
          ...(newPlan.remainingBudget < 0
            ? [{ kind: 'align-budget' as const, label: 'Align to Budget' }]
            : []),
        ],
      }),
    };
  }

  // 10. Direct modification to active plan
  if (/\b(?:cut|reduce|trim|lower|remove|drop|skip|make it|scale|swap|switch|upgrade|cheaper|add)\b/.test(text)) {
    const hasCatalogSearchOnly = /^add\b/.test(text) === false && /\b(?:find|show|recommend|search)\b/.test(text);
    if (!hasCatalogSearchOnly) {
      const updated = refinePlanWithCommand(plan, input);
      const lastAgentNote = [...updated.notes].reverse().find((n) => n.role === 'agent');
      return {
        updatedPlan: updated,
        message: base({
          text: lastAgentNote
            ? lastAgentNote.text
            : `Updated your plan (${updated.items.length} items, ${formatCurrency(updated.totalCost)} total).`,
          bullets: [
            `New total: ${formatCurrency(updated.totalCost)} (${formatCurrency(updated.perGuestCost)}/guest) vs ${formatCurrency(updated.brief.budget)} budget.`,
          ],
          actions: [
            { kind: 'navigate', label: 'View Updated List', tab: 'planner', plannerStep: 'review' },
          ],
        }),
      };
    }
  }

  // 11. Product search / recommendations
  const matchedProducts = findMatchingProducts(input);
  if (matchedProducts.length > 0) {
    return {
      message: base({
        text: `Here are ${matchedProducts.length} matching pick(s) from the built-in CymbalMart catalog:`,
        products: matchedProducts,
        actions: [{ kind: 'navigate', label: 'Browse Full Catalog', tab: 'catalog' }],
      }),
    };
  }

  // 12. Friendly rule-based fallback
  return {
    message: base({
      text: `I didn't recognize that specific request, since I use local rule-based matching without external AI. Here is what I can help with right away:`,
      bullets: [
        'Plan an event: "Plan a kids party for 14 under $210 nut-free"',
        'Budget check: "Check my budget" or "Cut cost by $40"',
        'Constraint audit: "Audit special requests"',
        'Catalog lookup: "Find mocktails", "Show candles", or "Items under $15"',
        'Store info: "Promo code" or "Delivery options"',
      ],
      actions: [
        { kind: 'navigate', label: 'Define Event', tab: 'planner', plannerStep: 'define' },
        { kind: 'navigate', label: 'Browse Catalog', tab: 'catalog' },
      ],
    }),
  };
}
