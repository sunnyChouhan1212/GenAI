import { useState, useMemo } from 'react';
import { Search, Plus, Check, ShoppingBag } from 'lucide-react';
import { CATALOG, CATEGORIES, DIETARY_OPTIONS, STYLES } from '../data/catalog';
import type { CatalogItem, Category, DietaryTag, PartyStyle, PriceTier } from '../types';
import { formatCurrency } from '../utils/plannerAgent';
import { ProductVisual } from './ProductVisual';

interface CatalogViewProps {
  planProductIds: Set<string>;
  onAddToCart: (product: CatalogItem, quantity: number) => void;
  onAddToPlan: (product: CatalogItem) => void;
  onSelectProduct: (product: CatalogItem) => void;
}

export function CatalogView({
  planProductIds,
  onAddToCart,
  onAddToPlan,
  onSelectProduct,
}: CatalogViewProps) {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'All' | Category>('All');
  const [selectedStyle, setSelectedStyle] = useState<'All' | PartyStyle>('All');
  const [selectedTier, setSelectedTier] = useState<'All' | PriceTier>('All');
  const [selectedDietary, setSelectedDietary] = useState<'All' | DietaryTag>('All');
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc'>('featured');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = CATALOG.filter((item) => {
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (selectedStyle !== 'All' && !item.styles.includes(selectedStyle)) return false;
      if (selectedTier !== 'All' && item.tier !== selectedTier) return false;
      if (selectedDietary !== 'All' && !item.dietary.includes(selectedDietary)) return false;
      if (q) {
        const hay = `${item.name} ${item.brand} ${item.category} ${item.description} ${item.tags.join(' ')}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });

    if (sortBy === 'price-asc') return [...list].sort((a, b) => a.price - b.price);
    if (sortBy === 'price-desc') return [...list].sort((a, b) => b.price - a.price);
    return [...list].sort((a, b) => (b.image ? 1 : 0) - (a.image ? 1 : 0));
  }, [query, selectedCategory, selectedStyle, selectedTier, selectedDietary, sortBy]);

  const resetFilters = () => {
    setQuery('');
    setSelectedCategory('All');
    setSelectedStyle('All');
    setSelectedTier('All');
    setSelectedDietary('All');
    setSortBy('featured');
  };

  return (
    <div className="mx-auto max-w-[1200px] px-6 py-10 pb-20">
      <div className="flex flex-col justify-between gap-4 border-b border-[#E3E4E1] pb-6 md:flex-row md:items-end">
        <div>
          <p className="text-xs tracking-wider text-[#565B63] uppercase">
            Built-In Sample Catalog · {CATALOG.length} Curated Items
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-medium tracking-tight text-[#141619] md:text-4xl">
            Entertaining Supply Library
          </h1>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8B9098]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search plates, candles, mocktails..."
            className="h-10 w-full border border-[#D5D7D3] bg-white pr-3 pl-9 text-sm text-[#141619] placeholder:text-[#8B9098] focus:border-[#1B4332] focus:outline-none"
          />
        </div>
      </div>

      {/* Category Filter Bar + Secondary Selects */}
      <div className="mt-6 flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-1 bg-[#EFEFED] p-1">
          {(['All', ...CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                selectedCategory === cat
                  ? 'bg-white text-[#141619] shadow-xs'
                  : 'text-[#565B63] hover:text-[#141619]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by style"
            value={selectedStyle}
            onChange={(e) => setSelectedStyle(e.target.value as 'All' | PartyStyle)}
            className="h-9 border border-[#E3E4E1] bg-white px-2.5 text-xs text-[#141619] focus:border-[#1B4332] focus:outline-none"
          >
            <option value="All">All styles</option>
            {STYLES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by tier"
            value={selectedTier}
            onChange={(e) => setSelectedTier(e.target.value as 'All' | PriceTier)}
            className="h-9 border border-[#E3E4E1] bg-white px-2.5 text-xs text-[#141619] focus:border-[#1B4332] focus:outline-none"
          >
            <option value="All">All tiers</option>
            <option value="Essential">Essential</option>
            <option value="Balanced">Balanced</option>
            <option value="Elevated">Elevated</option>
          </select>

          <select
            aria-label="Filter by dietary or eco preference"
            value={selectedDietary}
            onChange={(e) => setSelectedDietary(e.target.value as 'All' | DietaryTag)}
            className="h-9 border border-[#E3E4E1] bg-white px-2.5 text-xs text-[#141619] focus:border-[#1B4332] focus:outline-none"
          >
            <option value="All">All attributes</option>
            {DIETARY_OPTIONS.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort products"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'featured' | 'price-asc' | 'price-desc')}
            className="h-9 border border-[#E3E4E1] bg-white px-2.5 text-xs text-[#141619] focus:border-[#1B4332] focus:outline-none"
          >
            <option value="featured">Sort: Featured</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      {/* Results count */}
      <div className="mt-5 flex items-center justify-between text-xs text-[#565B63]">
        <span className="tabular-nums">Showing {filtered.length} of {CATALOG.length} items</span>
        {(query ||
          selectedCategory !== 'All' ||
          selectedStyle !== 'All' ||
          selectedTier !== 'All' ||
          selectedDietary !== 'All') && (
          <button
            onClick={resetFilters}
            className="text-[#1B4332] underline underline-offset-4 hover:text-[#143225]"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* 3-Column Uniform Product Grid */}
      {filtered.length === 0 ? (
        <div className="mt-10 border border-[#E3E4E1] bg-white p-14 text-center">
          <p className="font-display text-xl text-[#141619]">No matching items</p>
          <p className="mt-2 text-sm text-[#565B63]">
            Try broadening your search term or resetting the active filters.
          </p>
          <button
            onClick={resetFilters}
            className="mt-5 border border-[#141619] px-5 py-2 text-xs font-medium text-[#141619] hover:bg-[#141619] hover:text-white transition-colors"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => {
            const inPlan = planProductIds.has(item.id);
            return (
              <article
                key={item.id}
                className="group flex flex-col justify-between transition-transform duration-200 ease-out hover:-translate-y-0.5"
              >
                <div>
                  <button
                    onClick={() => onSelectProduct(item)}
                    className="block w-full overflow-hidden text-left focus-visible:outline-2 focus-visible:outline-[#1B4332]"
                  >
                    <ProductVisual product={item} className="aspect-[4/3] w-full" />
                  </button>

                  <div className="mt-3.5 flex items-baseline justify-between gap-2">
                    <p className="text-[11px] tracking-wider text-[#565B63] uppercase">
                      {item.category} · {item.brand}
                    </p>
                    <span className="text-[11px] text-[#565B63] tabular-nums">
                      {item.tier}
                    </span>
                  </div>

                  <button
                    onClick={() => onSelectProduct(item)}
                    className="mt-1 block text-left text-[15px] font-semibold text-[#141619] group-hover:text-[#1B4332] transition-colors"
                  >
                    {item.name}
                  </button>

                  <div className="mt-1 flex items-center justify-between text-xs text-[#565B63]">
                    <span>{item.unitLabel}</span>
                    <span className="text-[15px] font-semibold text-[#141619] tabular-nums">
                      {formatCurrency(item.price)}
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex items-center gap-2 border-t border-[#E3E4E1] pt-3">
                  <button
                    onClick={() => onAddToCart(item, 1)}
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 bg-[#1B4332] px-3 text-xs font-medium text-white transition-colors hover:bg-[#143225] whitespace-nowrap"
                  >
                    <ShoppingBag className="h-3.5 w-3.5" />
                    <span>Add to Bag</span>
                  </button>
                  <button
                    onClick={() => onAddToPlan(item)}
                    className="inline-flex h-9 items-center justify-center gap-1 border border-[#E3E4E1] bg-white px-3 text-xs font-medium text-[#141619] transition-colors hover:border-[#141619] whitespace-nowrap"
                    title={inPlan ? 'Add another to active plan' : 'Add to active party plan'}
                  >
                    {inPlan ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#1B4332]" />
                        <span>In Plan</span>
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" />
                        <span>Plan</span>
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
