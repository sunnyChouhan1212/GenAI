export type Category =
  | 'Tableware'
  | 'Decor & Lighting'
  | 'Food & Bites'
  | 'Drinks & Bar'
  | 'Favors & Games';

export type PriceTier = 'Essential' | 'Balanced' | 'Elevated';

export type PartyStyle =
  | 'Botanical'
  | 'Modern Minimal'
  | 'Warm Festive'
  | 'Garden Brunch'
  | 'Cozy Dinner'
  | 'Playful Color';

export type Occasion =
  | 'Birthday'
  | 'Dinner Party'
  | 'Cocktail Night'
  | 'Garden Brunch'
  | 'Kids Party'
  | 'Game Night'
  | 'Holiday'
  | 'Celebration';

export type DietaryTag =
  | 'vegetarian'
  | 'vegan'
  | 'gluten-free'
  | 'alcohol-free'
  | 'eco'
  | 'nut-free'
  | 'kid-friendly';

export interface CatalogItem {
  id: string;
  sku: string;
  name: string;
  brand: string;
  category: Category;
  price: number;
  unitLabel: string;
  serves: number;
  tier: PriceTier;
  styles: PartyStyle[];
  occasions: Occasion[];
  dietary: DietaryTag[];
  description: string;
  inStock: boolean;
  leadTime: string;
  image?: string;
  swatchHex: string;
  prepTiming: '1 Week Before' | '2 Days Before' | 'Morning Of' | '1 Hour Before';
  prepInstruction: string;
  isCore?: boolean;
  tags: string[];
}

export interface PartyBrief {
  prompt: string;
  occasion: Occasion;
  guests: number;
  budget: number;
  style: PartyStyle;
  tierPreference: 'Auto' | PriceTier;
  dietary: DietaryTag[];
  setting: 'Indoor' | 'Outdoor';
  specialRequests: string;
}

export interface PlanLineItem {
  product: CatalogItem;
  quantity: number;
  lineTotal: number;
  rationale: string;
  coverageNote: string;
  locked?: boolean;
}

export interface AgentNote {
  id: string;
  role: 'user' | 'agent';
  text: string;
  summary?: string;
  timestamp: string;
}

export interface PartyPlan {
  id: string;
  title: string;
  createdAt: string;
  brief: PartyBrief;
  items: PlanLineItem[];
  totalCost: number;
  perGuestCost: number;
  remainingBudget: number;
  optimized: boolean;
  optimizationNote?: string;
  notes: AgentNote[];
}

export interface CartEntry {
  productId: string;
  quantity: number;
}

export interface ChecklistTask {
  id: string;
  stage: '1 Week Before' | '2 Days Before' | 'Morning Of' | '1 Hour Before';
  label: string;
  category: string;
  completed: boolean;
  sourceProductId?: string;
}

export interface SavedOrder {
  id: string;
  date: string;
  items: Array<{
    productId: string;
    name: string;
    unitLabel: string;
    price: number;
    quantity: number;
  }>;
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
  promoCode?: string;
  fulfillment?: 'Delivery' | 'Pickup';
  deliveryName: string;
  deliveryDate: string;
  planTitle?: string;
}

export interface ConstraintCheck {
  id: string;
  label: string;
  status: 'pass' | 'attention';
  detail: string;
  conflictProductId?: string;
  suggestedSwapId?: string;
}
