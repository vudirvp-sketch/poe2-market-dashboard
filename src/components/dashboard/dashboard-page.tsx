"use client";

import { useState, useMemo, useCallback, useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Tabs, TabsContent } from "@/components/ui/tabs";
// iter 152 (command-center redesign, stage 1): mobile nav Sheet — the sidebar
// rail is hidden below lg and reached through this Sheet instead.
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";

import { Header } from "@/components/dashboard/header";
// P2-1 (iter 71): ExchangeTabContent extracted from this file.
import { ExchangeTabContent } from "@/components/dashboard/exchange-tab-content";
// P2-1 (iter 72): CurrenciesTabContent / UniquesTabContent / OverviewTabContent extracted.
import { CurrenciesTabContent } from "@/components/dashboard/currencies-tab-content";
import { UniquesTabContent } from "@/components/dashboard/uniques-tab-content";
import { OverviewTabContent } from "@/components/dashboard/overview-tab-content";
// P2-1 (iter 73, step 4a): DashboardToolbar extracted (TabsList + action buttons + category chips).
// iter 152: the tab strip moved to DashboardSidebar; DashboardToolbar now renders
// the action-button row + category chips only.
import { DashboardToolbar } from "@/components/dashboard/dashboard-toolbar";
// iter 152 (command-center redesign, stage 1): vertical grouped navigation rail
// (desktop) + Sheet body (mobile). Same Radix Tabs primitives as the old strip.
import {
  DashboardSidebar,
  DashboardSidebarMobile,
} from "@/components/dashboard/dashboard-sidebar";
// P2-1 (iter 73, step 4b): DashboardDialogs extracted (8 dialog/sheet/banner wrappers).
import { DashboardDialogs } from "@/components/dashboard/dashboard-dialogs";
// WatchlistTab — lazy-loaded (Phase 4.1)
// ArbitrageTab, ArbitrageFlipperFlips, ArbitrageHelpers — deleted (iter 37)
// FlipsTab, OptimizerTab, AnalystTab — lazy-loaded (Phase 4.1)
// MarketHeatmap — deleted (iter 37)
import { TierDriftTracker } from "@/components/dashboard/tier-drift-tracker";
// LiquidChainTab — lazy-loaded (Phase 4.1)

// Phase 4.1: Lazy-loaded tab components via next/dynamic.
// Heavy tabs (Flips, Optimizer, Analyst, LiquidChain, Watchlist)
// are only loaded when the user actually navigates to them, reducing the
// initial JavaScript bundle size significantly.
//
// Lightweight tabs (Overview, Currencies, Uniques, Exchange) are still
// eagerly imported because they're the most commonly viewed tabs.
import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";

/** Generic tab skeleton loader — shown while lazy tab chunk loads */
const TabSkeleton = () => (
  <div className="space-y-4 p-4">
    <Skeleton className="h-8 w-48" />
    <Skeleton className="h-4 w-full max-w-md" />
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      <Skeleton className="h-24" />
      <Skeleton className="h-24" />
      <Skeleton className="h-24" />
      <Skeleton className="h-24" />
    </div>
    <Skeleton className="h-[400px] w-full" />
  </div>
);

const FlipsTab = dynamic(
  () => import("@/components/dashboard/flips-tab").then((m) => ({ default: m.FlipsTab })),
  { loading: TabSkeleton },
);

const OptimizerTab = dynamic(
  () => import("@/components/dashboard/optimizer-tab").then((m) => ({ default: m.OptimizerTab })),
  { loading: TabSkeleton },
);

const AnalystTab = dynamic(
  () => import("@/components/dashboard/analyst-tab").then((m) => ({ default: m.AnalystTab })),
  { loading: TabSkeleton },
);

const LiquidChainTab = dynamic(
  () => import("@/components/dashboard/liquid-chain-tab").then((m) => ({ default: m.LiquidChainTab })),
  { loading: TabSkeleton },
);

const WatchlistTab = dynamic(
  () => import("@/components/dashboard/watchlist-tab").then((m) => ({ default: m.WatchlistTab })),
  { loading: TabSkeleton },
);

// F2 (iter 74): Storage Value tab — lazy-loaded. Wraps the existing
// /api/v1/storage-value/{currency} endpoint with a Hold/Sell decision UI.
const StorageValueTab = dynamic(
  () => import("@/components/dashboard/storage-value-tab").then((m) => ({ default: m.StorageValueTab })),
  { loading: TabSkeleton },
);

// F5 (iter 77): Speculation tab — lazy-loaded. Wraps the new
// /api/v1/speculation endpoint with a BUY/SELL/HOLD list driven by z-score.
const SpeculationTab = dynamic(
  () => import("@/components/dashboard/speculation-tab").then((m) => ({ default: m.SpeculationTab })),
  { loading: TabSkeleton },
);

// F7 / P8 (iter 97): Circuit Patterns tab — lazy-loaded. Wraps the new
// /api/v1/circuit-patterns endpoint. Per-currency trajectory classification
// (EXPONENTIAL_GROWTH / PEAK_THEN_DECLINE / ...) with a recommended action
// (HOLD_FOR_GROWTH / SELL_NOW / AVOID / WATCH / NEUTRAL).
const CircuitPatternsTab = dynamic(
  () => import("@/components/dashboard/circuit-patterns-tab").then((m) => ({ default: m.CircuitPatternsTab })),
  { loading: TabSkeleton },
);

// P4 (iter 98): Intraday Patterns tab — lazy-loaded. Wraps the new
// /api/v1/intraday-patterns endpoint. Per-currency time-of-day (UTC hour)
// price pattern + buy/sell windows. Heatmap UI (час × валюта).
const IntradayPatternsTab = dynamic(
  () => import("@/components/dashboard/intraday-patterns-tab").then((m) => ({ default: m.IntradayPatternsTab })),
  { loading: TabSkeleton },
);

// P5 (iter 99): Weekly Patterns tab — lazy-loaded. Wraps the new
// /api/v1/weekly-patterns endpoint. Per-currency weekday (Mon-Sun) price
// pattern + buy/sell days + weekday_delta_pct. Heatmap UI (день × валюта).
const WeeklyPatternsTab = dynamic(
  () => import("@/components/dashboard/weekly-patterns-tab").then((m) => ({ default: m.WeeklyPatternsTab })),
  { loading: TabSkeleton },
);

// P7 (iter 109): Mirror/Divine Arbitrage tab — lazy-loaded. Wraps the new
// /api/v1/mirror-divine-arb endpoint. SINGLE-OBJECT response (Mirror:Divine
// is one market, not a per-currency list) — renders one big card with the
// current rate / z-score / signal / action / sparkline. Backend + proxy +
// TS types shipped in iter 108; UI wiring is iter 109.
const MirrorDivineArbTab = dynamic(
  () => import("@/components/dashboard/mirror-divine-arb-tab").then((m) => ({ default: m.MirrorDivineArbTab })),
  { loading: TabSkeleton },
);

import { FlipperStickyBar } from "@/components/dashboard/flipper-sticky-bar";
import { ErrorBoundary } from "@/components/dashboard/error-boundary";

import { exportToCsv, exportToJson } from "@/lib/types";
import { useExchangePairs, useReferenceCurrencies } from "@/hooks/use-exchange-pairs";
// iter 81 (useDashboardData Stage 1): flipper backend health/phase/events
// queries extracted into a dedicated hook to keep dashboard-page.tsx lean.
import { useFlipperBackend } from "@/hooks/use-flipper-backend";
// iter 82 (useDashboardData Stage 2): realm/league selection + realms/leagues
// queries extracted into a dedicated hook. The hook owns the realm+league
// state so the auto-select useEffect can fire when leagues arrive.
import { useRealmsAndLeagues } from "@/hooks/use-realms-and-leagues";
// iter 83 (useDashboardData Stage 3a): exchange-pairs filter pipeline +
// currency/unique category-chip list derivation extracted into two new
// hooks.
// iter 84 (useDashboardData Stage 3b): optimalPayment cluster (useQuery +
// clientOptimalResult memo + merge memo + byDisplayName memo) extracted into
// useOptimalPayment(). With Stage 3b shipped, the useDashboardData
// extraction is COMPLETE — dashboard-page.tsx is now legitimate parent
// wiring. Stage 3b was the highest interdependency risk in the entire
// extraction plan (merge memo consumes both the useQuery result AND the
// clientOptimalResult memo; byDisplayName memo consumes the merge memo's
// output). A single hook suffices because the pipeline is internally linear.
import { useFilteredExchangePairs } from "@/hooks/use-filtered-exchange-pairs";
import { useItemCategoryLists } from "@/hooks/use-item-category-lists";
import { useOptimalPayment } from "@/hooks/use-optimal-payment";
import { useCrossRates } from "@/hooks/use-cross-rates";
import { useCurrencyItems, useAllItems, useItemCategories } from "@/hooks/use-currency-items";
import { useUniqueItems } from "@/hooks/use-unique-items";
import { usePrefetch } from "@/hooks/use-prefetch";
import { useInitialBatch } from "@/hooks/use-batch-query";
import { usePriceStream } from "@/hooks/use-price-stream";
// iter 84: useQuery + QUERY_KEYS + fetchApi + OptimalPaymentResult +
// OptimalCurrencyResponse + CrossRateFlip + findOptimalPayment +
// isItemCategory imports removed — they are now consumed inside
// useOptimalPayment() (see src/hooks/use-optimal-payment.ts).
import type { PoeItem, ExchangePair } from "@/lib/types";
import { useDashboardStore } from "@/lib/store";
import { usePriceAlerts } from "@/hooks/use-price-alerts";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import type { KeyboardShortcutActions } from "@/hooks/use-keyboard-shortcuts";
import { useI18n } from "@/lib/i18n";

// Virtualization threshold: use virtual grid when more than this many currencies
const CURRENCY_VIRTUAL_THRESHOLD = 30;

// ============================================================================
// §3.2: Keyboard Shortcuts — Tab index mapping (module-level constant)
// ============================================================================
// Tab index mapping for shortcuts 1–9 (matching visible tab order).
// "forecast" and "portfolio" removed from TAB_MAP.
// "storage-value" added iter 74 (F2).
// "speculation" added iter 77 (F5) — placed after storage-value so the
// analytics-cluster (storage-value → speculation) sits together.
// "circuit-patterns" added iter 97 (F7 / P8) — placed after speculation
// to extend the analytics-cluster (storage-value → speculation → circuits).
// "intraday-patterns" added iter 98 (P4) — placed after circuit-patterns
// to extend the analytics-cluster further. Heatmap UI (час × валюта).
// "weekly-patterns" added iter 99 (P5) — placed after intraday-patterns
// to extend the analytics-cluster further. Heatmap UI (день × валюта).
// "mirror-divine-arb" added iter 109 (P7) — placed after weekly-patterns
// to extend the analytics-cluster further. Single-object card UI (Mirror:Divine
// is one market, not a per-currency list).
// iter 92 (KI-7): Removed dead "arbitrage" (was idx 4, shortcut 5 silently did nothing)
// and dead "graph" (was idx 11, removed in iter 87). Now shortcuts 1–0 all work.
// iter 149: Removed "gold-map-roi" (P10 tab — deleted as unused).
// NOTE: tab count is 15 — shortcuts 1–9 cover the first 9 tabs (overview
// through speculation), shortcut 0 covers circuit-patterns.
// intraday-patterns + weekly-patterns + mirror-divine-arb + liquid-chain
// + watchlist remain accessible via click only (only 10 shortcut slots).
//
// iter 124 (TD-10): Moved to module level so the array identity is stable
// across renders. This eliminates `TAB_MAP` from the `keyboardActions`
// useMemo deps (which previously triggered `react-hooks/exhaustive-deps`).
const TAB_MAP = [
  "overview",
  "currencies",
  "uniques",
  "exchange",
  "flips",
  "optimizer",
  "analyst",
  "storage-value",
  "speculation",
  "circuit-patterns",
  "intraday-patterns",
  "weekly-patterns",
  "mirror-divine-arb",
  "liquid-chain",
  "watchlist",
];

// iter 152: labels for TAB_MAP in the same order — used by the mobile nav
// trigger button ("you are here" indicator). Falls back to the raw tab value
// for keys the i18n bundle types as optional (tabOptimizer / tabAnalyst).
const TAB_LABEL_KEYS: Record<string, "tabOverview" | "tabCurrencies" | "tabUniques" | "tabExchange" | "tabFlips" | "tabOptimizer" | "tabAnalyst" | "tabStorageValue" | "tabSpeculation" | "tabCircuitPatterns" | "tabIntradayPatterns" | "tabWeeklyPatterns" | "tabMirrorDivineArb" | "tabLiquidChain" | "tabWatchlist"> = {
  overview: "tabOverview",
  currencies: "tabCurrencies",
  uniques: "tabUniques",
  exchange: "tabExchange",
  flips: "tabFlips",
  optimizer: "tabOptimizer",
  analyst: "tabAnalyst",
  "storage-value": "tabStorageValue",
  speculation: "tabSpeculation",
  "circuit-patterns": "tabCircuitPatterns",
  "intraday-patterns": "tabIntradayPatterns",
  "weekly-patterns": "tabWeeklyPatterns",
  "mirror-divine-arb": "tabMirrorDivineArb",
  "liquid-chain": "tabLiquidChain",
  watchlist: "tabWatchlist",
};

// ============================================================================
// Main Dashboard
// ============================================================================
export function Dashboard() {
  // --- Selection state ---
  // iter 82: realm + league state + realms/leagues queries + effectiveLeague
  // + auto-select useEffect extracted into useRealmsAndLeagues().
  const {
    realm,
    setRealm,
    league,
    setLeague,
    realms,
    realmsLoading,
    leagues,
    leaguesLoading,
    effectiveLeague,
  } = useRealmsAndLeagues();
  const [tab, setTabLocal] = useState("overview");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");

  // --- Pagination state ---
  const [uniquesPage, setUniquesPage] = useState(1);
  const [uniquesPerPage, setUniquesPerPage] = useState(50);
  const [currenciesPage, setCurrenciesPage] = useState(1);
  const [currenciesPerPage, setCurrenciesPerPage] = useState(50);

  // --- Detail dialog ---
  const [detailItem, setDetailItem] = useState<PoeItem | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  // --- Pair detail dialog ---
  const [detailPair, setDetailPair] = useState<ExchangePair | null>(null);
  const [pairDetailOpen, setPairDetailOpen] = useState(false);

  // --- Comparison dialog ---
  const [comparisonOpen, setComparisonOpen] = useState(false);

  // --- Pair comparison dialog ---
  const [pairComparisonOpen, setPairComparisonOpen] = useState(false);

  // --- Price alert dialog ---
  const [alertOpen, setAlertOpen] = useState(false);

  // --- Auto-refresh ---
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  // --- Base currency ---
  const [referenceCurrency, setReferenceCurrency] = useState("");

  // --- Events sidebar ---
  const [eventsSidebarOpen, setEventsSidebarOpen] = useState(false);

  // --- §2.3: Extended filters panel ---
  const [extendedFiltersOpen, setExtendedFiltersOpen] = useState(false);

  // --- iter 152: mobile navigation Sheet (sidebar rail is lg+ only) ---
  const [navOpen, setNavOpen] = useState(false);

  // --- §3.2: Keyboard shortcuts state ---
  const [highlightedRowIndex, setHighlightedRowIndex] = useState<number | null>(null);
  const [shortcutsHelpOpen, setShortcutsHelpOpen] = useState(false);

  // --- §3.5: Search result highlight (scroll + pulse) ---
  const [highlightedItemId, setHighlightedItemId] = useState<string | null>(null);

  // --- Comparison store ---
  const {
    comparisonIds,
    pairComparisonIds,
    alerts,
    uiState,
    setActiveTab,
    setExchangeViewMode,
    setExchangeFilter,
    setExchangeExtendedFilters,
    clearExchangeExtendedFilters,
    setDenseMode,
    setBaseCurrency,
    _hydrated: storeHydrated,
  } = useDashboardStore();
  // NOTE: `persistLeague` (formerly `setLeague: persistLeague`) is now consumed
  // inside useRealmsAndLeagues() — see src/hooks/use-realms-and-leagues.ts.

  // SSR/hydration safety: baseCurrencyApiId may differ between server and client.
  // With ssr: false this is already mitigated, but we add an explicit guard:
  // don't use baseCurrency values from the store until hydration completes.
  const safeBaseCurrencyApiId = storeHydrated ? uiState.baseCurrencyApiId : null;
  const safeBaseCurrencyText = storeHydrated ? uiState.baseCurrencyText : null;

  // §3.5: Toggle .dense-mode class on <html> when global dense mode changes
  useEffect(() => {
    if (uiState.denseMode) {
      document.documentElement.classList.add('dense-mode');
    } else {
      document.documentElement.classList.remove('dense-mode');
    }
  }, [uiState.denseMode]);

  // §2.3: Count of active extended filters
  const activeExtFilterCount = useMemo(() => {
    const f = uiState.exchange.extendedFilters;
    let count = 0;
    if (f.minVolume != null) count++;
    if (f.maxVolume != null) count++;
    if (f.minChange != null) count++;
    if (f.maxChange != null) count++;
    return count;
  }, [uiState.exchange.extendedFilters]);

  // --- i18n ---
  const { t, tp } = useI18n();

  // iter 152: display label of the active tab (mobile nav trigger).
  // The two optional i18n keys fall back to their English names.
  const activeTabLabel =
    TAB_LABEL_KEYS[tab] !== undefined
      ? t(TAB_LABEL_KEYS[tab]) ||
        (tab === "optimizer" ? "Optimizer" : tab === "analyst" ? "Analyst" : tab)
      : tab;

  // ============================================================================
  // Flipper backend health / phase / events (dashboard-level, shared)
  // ============================================================================
  // iter 81 (useDashboardData Stage 1): extracted into useFlipperBackend()
  // to keep dashboard-page.tsx focused on parent wiring. The hook returns
  // flipperBackendOnline, flipperUpstreamReachable, flipperPhaseData, and
  // activeEventsCount — exactly what this component consumes below.
  const {
    flipperBackendOnline,
    flipperUpstreamReachable,
    flipperPhaseData,
    activeEventsCount,
  } = useFlipperBackend();

  // Portfolio data query removed — the Portfolio tab used a mock correlation matrix.
  // FlipperStickyBar now defaults to correlationWarning=false.

  // ============================================================================
  // Phase 3.2: SSE price stream — real-time price change notifications
  // Connects to /api/flipper/prices/stream and invalidates React Query
  // caches when significant price changes are detected.
  // This is a complement to polling (not a replacement): SSE provides
  // push-based invalidation, reducing perceived latency for price updates.
  // ============================================================================
  // iter 124 (TD-10): `sseStatus` was destructured but never read. The hook
  // is called for its side effects (SSE subscription + React Query cache
  // invalidation), so the destructuring is unnecessary.
  usePriceStream({
    enabled: flipperBackendOnline,
    backendOnline: flipperBackendOnline,
    invalidationThresholdPct: 1.0, // Invalidate caches on ≥1% price changes
  });

  // --- Realms / leagues queries + effectiveLeague + auto-select useEffect
  // moved to useRealmsAndLeagues() in iter 82 (Stage 2 of useDashboardData
  // hook extraction). See src/hooks/use-realms-and-leagues.ts.

  // iter 123 (KI-24): Replaced the old `useEffect(() => setTabLocal(...))`
  // sync with the "adjust state during render" recipe (ref iter 118).
  // When `uiState.activeTab` transitions (e.g. after store hydration) AND
  // the local `tab` is still at the initial sentinel "overview", sync to
  // the store's persisted value. The `tab === "overview"` guard preserves
  // the user's manual tab switches — `setTab` (below) updates both local
  // and store together, so once the user clicks a tab, `tab` diverges from
  // "overview" and the sync becomes a no-op.
  //
  // Why not derive `tab` entirely from `uiState.activeTab`? SSR/hydration
  // safety: on the very first client render `storeHydrated` may still be
  // false, so `uiState.activeTab` could be empty. Keeping a local `tab`
  // state initialized to "overview" ensures the SSR HTML matches the first
  // client render (both show "overview"), and the prev-guard below syncs
  // to the persisted value only after the store actually transitions.
  // Ref: https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes
  const [prevStoreActiveTab, setPrevStoreActiveTab] = useState(uiState.activeTab);
  if (uiState.activeTab !== prevStoreActiveTab) {
    setPrevStoreActiveTab(uiState.activeTab);
    if (tab === "overview" && uiState.activeTab) {
      setTabLocal(uiState.activeTab);
    }
  }

  // Wrapper for tab changes that also persists.
  // iter 124 (TD-10): Wrapped in useCallback so the identity is stable —
  // required for the `keyboardActions` useMemo deps (a plain function would
  // change identity every render and trigger `react-hooks/exhaustive-deps`).
  const setTab = useCallback((newTab: string) => {
    setTabLocal(newTab);
    setActiveTab(newTab);
  }, [setActiveTab]);

  // Wrapper for league changes moved to useRealmsAndLeagues() in iter 82.
  // The hook also owns the auto-select useEffect that fires when `leagues`
  // first arrives (was inline in dashboard-page.tsx before iter 82).

  // Phase 1.3: Prefetch core queries on league/realm change — eliminates
  // the "flash of loading" when switching leagues because React Query
  // starts fetching the new data before the components re-render.
  usePrefetch({ realm, league: effectiveLeague });

  // Phase 3.1: Batch initial dashboard queries into a single HTTP request.
  // Pre-populates React Query cache for health, phase, events, optimalCurrency
  // so the individual useQuery hooks below find data already cached.
  useInitialBatch({ enabled: !!effectiveLeague });

  // Reference currencies — uses shared hook (Phase 2.1)
  const { data: referenceCurrencies } = useReferenceCurrencies({
    enabled: !!effectiveLeague,
    realm,
    league: effectiveLeague,
  });

  // Phase 0.2 + P0-2: Reset base currency (Zustand store) + reference currency
  // (local React state) when the user switches to a league where their current
  // selection is no longer valid.
  //
  // iter 123 (KI-24): Split the original `useEffect` into two halves:
  //   (a) The Zustand mutation (`setBaseCurrency`) STAYS in the effect — the
  //       `set-state-in-effect` rule does NOT fire on Zustand's `set` (it
  //       only fires on `useState`/`useReducer` dispatchers — see iter 122
  //       recipe insight, verified at dashboard-page.tsx:382).
  //   (b) The React `setState` (`setReferenceCurrency("")`) moves to the
  //       "adjust state during render" pattern below (ref iter 118), keyed
  //       on the `effectiveLeague` transition.
  //
  // This split is safe because `effectiveLeague` is the primary trigger for
  // the reset (the user switches league → the hook normalizes the persisted
  // value → `effectiveLeague` transitions → both halves fire). The other
  // deps (`leagues`, `referenceCurrencies`, `safeBaseCurrencyApiId`) only
  // matter for the Zustand half: they re-validate the user's selection as
  // the async data arrives, which may call `setBaseCurrency` again (idempotent
  // — same league default values). The local `referenceCurrency` is reset
  // once on the `effectiveLeague` transition and stays at "" until the user
  // picks a new currency from the dropdown.

  // Returns true if the user's currently-selected base currency is missing or
  // invalid in the new league — i.e. BOTH the Zustand store AND the local
  // referenceCurrency need to be reset to the league default.
  const shouldResetForNewLeague = useCallback((): boolean => {
    if (!leagues || !effectiveLeague) return false;
    const currentLeague = leagues.find((l) => l.name === effectiveLeague);
    if (!currentLeague?.baseCurrencyApiId && !currentLeague?.baseCurrencyText) {
      return false;
    }
    const userBaseApiId = safeBaseCurrencyApiId;
    if (userBaseApiId && referenceCurrencies) {
      // User has a selection AND reference list is loaded — keep iff valid.
      return !referenceCurrencies.some((c) => c.apiId === userBaseApiId);
    }
    // No user selection OR reference list not loaded yet → reset to default.
    return true;
  }, [leagues, effectiveLeague, safeBaseCurrencyApiId, referenceCurrencies]);

  // (b) React state reset — "adjust state during render" (iter 118 recipe).
  // Fires when `effectiveLeague` transitions. The prev-guard ensures the
  // first render does NOT trigger a reset (hydration safety).
  const [prevEffectiveLeague, setPrevEffectiveLeague] = useState(effectiveLeague);
  if (effectiveLeague !== prevEffectiveLeague) {
    setPrevEffectiveLeague(effectiveLeague);
    if (shouldResetForNewLeague()) {
      setReferenceCurrency("");
    }
  }

  // (a) Zustand store reset — kept in effect because `setBaseCurrency` is a
  // Zustand action (NOT React setState) and the rule doesn't fire on it.
  // Re-runs whenever the async inputs (`leagues`, `referenceCurrencies`,
  // `safeBaseCurrencyApiId`) arrive so the store is re-validated against
  // the latest data.
  useEffect(() => {
    if (shouldResetForNewLeague()) {
      const currentLeague = leagues?.find((l) => l.name === effectiveLeague);
      setBaseCurrency(
        currentLeague?.baseCurrencyApiId ?? null,
        currentLeague?.baseCurrencyText ?? null,
      );
    }
  }, [shouldResetForNewLeague, leagues, effectiveLeague, setBaseCurrency]);

  // All items (for comparison resolution + overview + alerts) — shared hook (Phase 2.2)
  const { data: allItems } = useAllItems({ realm, league: effectiveLeague });

  // --- Price alerts hook (auto-checks in background) ---
  usePriceAlerts({ realm, league: effectiveLeague });

  // Currencies — shared hook (Phase 2.2)
  const {
    data: currenciesData,
    isLoading: currenciesLoading,
    refetch: refetchCurrencies,
    error: currenciesError,
    dataUpdatedAt: currenciesFetchedAt,
  } = useCurrencyItems({
    enabled: tab === "currencies",
    category: categoryFilter,
    page: currenciesPage,
    perPage: currenciesPerPage,
    referenceCurrency: referenceCurrency || "",
    refetchInterval: autoRefresh ? 60_000 : false,
    realm,
    league: effectiveLeague,
  });

  // Item categories — shared hook (Phase 2.2)
  const { data: uniqueCategories } = useItemCategories({ realm, league: effectiveLeague });

  // Uniques — shared hook (Phase 2.2)
  const {
    data: uniquesData,
    isLoading: uniquesLoading,
    refetch: refetchUniques,
    error: uniquesError,
    dataUpdatedAt: uniquesFetchedAt,
  } = useUniqueItems({
    enabled: tab === "uniques",
    category: categoryFilter,
    page: uniquesPage,
    perPage: uniquesPerPage,
    search,
    referenceCurrency: referenceCurrency || "",
    refetchInterval: autoRefresh ? 60_000 : false,
    realm,
    league: effectiveLeague,
  });

  // Exchange — uses shared hook (Phase 2.1) with snapshot=true for fast initial load
  const {
    data: exchangeData,
    isLoading: exchangeLoading,
    refetch: refetchExchange,
    error: exchangeError,
    dataUpdatedAt: exchangeFetchedAt,
  } = useExchangePairs({
    enabled: tab === "exchange" && !!effectiveLeague,
    snapshot: true,
    refetchInterval: autoRefresh ? 60_000 : false,
    realm,
    league: effectiveLeague,
  });

  // --- Derived data ---
  // iter 83 (Stage 3a): filter pipeline (search → quick chip → extended
  // numeric filters) extracted into useFilteredExchangePairs. The hook is
  // pure — it receives exchangeData, search, and the exchangeUiState slice
  // as inputs and returns a derived array. Zero behavior change.
  const exchangePairs = useFilteredExchangePairs({
    exchangeData,
    search,
    exchangeUiState: uiState.exchange,
  });

  // ==========================================================================
  // Phase 2.3: Cross-rates hook — derives relativePriceMap, anchor, flips
  // ==========================================================================
  // Uses exchangePairsOverride since exchangeData is already loaded above.
  // This replaces the inline buildRelativePriceMap/selectAnchor/detectCrossRateFlips
  // calls that were previously duplicated in clientOptimalResult.
  const crossRates = useCrossRates({
    enabled: !!exchangeData && exchangeData.length > 0,
    exchangePairsOverride: exchangeData,
  });

  // ==========================================================================
  // §11: Cross-currency optimal payment — backend-first with client fallback
  // ==========================================================================
  // iter 84 (Stage 3b): the entire optimalPayment cluster — useQuery +
  // clientOptimalResult memo + backend/client merge memo + byDisplayName
  // memo — is now owned by useOptimalPayment(). The hook receives
  // exchangeData + crossRates + flipperBackendOnline as inputs (all already
  // in scope here) and returns the four values consumed downstream:
  //   - optimalPaymentByPair         → ExchangeTabContent prop
  //   - crossRateFlips                → ExchangeTabContent prop
  //   - selectedAnchorId              → ExchangeTabContent + FlipsTab prop
  //   - optimalPaymentByDisplayName   → FlipsTab prop
  // Same query key, same polling interval, same merge priority (backend
  // first → client fallback), same dependency arrays. Zero behavior change.
  // With Stage 3b shipped, the useDashboardData extraction is COMPLETE.
  const {
    optimalPaymentByPair,
    crossRateFlips,
    selectedAnchorId,
    optimalPaymentByDisplayName,
    bestPaymentTopList,
  } = useOptimalPayment({
    exchangeData,
    crossRates,
    flipperBackendOnline,
  });

  // iter 83 (Stage 3a): currencyCategories + uniqueCategoriesList derivation
  // extracted into useItemCategoryLists. The hook is pure — receives
  // uniqueCategories and t as inputs, returns two derived arrays. Zero
  // behavior change (same filter rules, same empty-list "all" fallback).
  const { currencyCategories, uniqueCategoriesList } = useItemCategoryLists({
    uniqueCategories,
    t,
  });

  const currentCategories =
    tab === "currencies" ? currencyCategories : uniqueCategoriesList;

  // Should we virtualize currencies?
  const useVirtualCurrencies = (currenciesData?.items?.length ?? 0) > CURRENCY_VIRTUAL_THRESHOLD;

  // --- Handlers ---
  const openDetail = useCallback((item: PoeItem) => {
    setDetailItem(item);
    setDetailOpen(true);
  }, []);

  const openPairDetail = useCallback((pair: ExchangePair) => {
    setDetailPair(pair);
    setPairDetailOpen(true);
  }, []);

  const handleRefresh = useCallback(() => {
    setLastUpdated(new Date());
    if (tab === "currencies") refetchCurrencies();
    else if (tab === "uniques") refetchUniques();
    else if (tab === "exchange") refetchExchange();
  }, [tab, refetchCurrencies, refetchUniques, refetchExchange]);

  // iter 123 (KI-24): Replaced the old `useEffect(() => setLastUpdated(...))`
  // data-arrival sync with the "adjust state during render" recipe (ref iter 118).
  // When any of the three data references transitions (new data arrived from
  // React Query), update `lastUpdated` to "now". The prev-guard ensures we
  // fire only on actual reference transitions, not every render. The
  // `if (currenciesData || uniquesData || exchangeData)` guard preserves the
  // original semantics: don't update `lastUpdated` when going from data →
  // undefined (e.g. league switch clears the cache).
  //
  // Manual refresh (`handleRefresh` below) still calls `setLastUpdated(new Date())`
  // directly for immediate UI feedback — that path is unchanged.
  const [prevCurrenciesData, setPrevCurrenciesData] = useState(currenciesData);
  const [prevUniquesData, setPrevUniquesData] = useState(uniquesData);
  const [prevExchangeData, setPrevExchangeData] = useState(exchangeData);
  if (
    currenciesData !== prevCurrenciesData ||
    uniquesData !== prevUniquesData ||
    exchangeData !== prevExchangeData
  ) {
    setPrevCurrenciesData(currenciesData);
    setPrevUniquesData(uniquesData);
    setPrevExchangeData(exchangeData);
    if (currenciesData || uniquesData || exchangeData) {
      setLastUpdated(new Date());
    }
  }

  // Keyboard navigation for pages
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (tab === "uniques" && uniquesData) {
        if (e.key === "ArrowLeft" && e.altKey) {
          setUniquesPage((p) => Math.max(1, p - 1));
        } else if (e.key === "ArrowRight" && e.altKey) {
          setUniquesPage((p) => Math.min(uniquesData.totalPages, p + 1));
        }
      }
      if (tab === "currencies" && currenciesData) {
        if (e.key === "ArrowLeft" && e.altKey) {
          setCurrenciesPage((p) => Math.max(1, p - 1));
        } else if (e.key === "ArrowRight" && e.altKey) {
          setCurrenciesPage((p) => Math.min(currenciesData.totalPages, p + 1));
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [tab, uniquesData, currenciesData]);

  // (TAB_MAP moved to module level in iter 124 — see top of file.)

  // Get the current list for row navigation (depends on active tab)
  // §3.5: Extended to uniques and currencies tabs
  const navigableList = useMemo(() => {
    if (tab === "exchange") return exchangePairs;
    if (tab === "uniques" && uniquesData?.items) return uniquesData.items;
    if (tab === "currencies" && currenciesData?.items) return currenciesData.items;
    return [];
  }, [tab, exchangePairs, uniquesData, currenciesData]);

  const keyboardActions: KeyboardShortcutActions = useMemo(
    () => ({
      onToggleView: () => {
        if (tab === "exchange" || tab === "uniques") {
          setExchangeViewMode(uiState.exchange.viewMode === "table" ? "cards" : "table");
        }
      },
      onFocusSearch: () => {
        const searchInput = document.querySelector(
          'input[role="combobox"]'
        ) as HTMLInputElement | null;
        searchInput?.focus();
      },
      onNavigateUp: () => {
        setHighlightedRowIndex((prev) => {
          if (navigableList.length === 0) return null;
          if (prev === null) return navigableList.length - 1;
          return prev > 0 ? prev - 1 : navigableList.length - 1;
        });
      },
      onNavigateDown: () => {
        setHighlightedRowIndex((prev) => {
          if (navigableList.length === 0) return null;
          if (prev === null) return 0;
          return prev < navigableList.length - 1 ? prev + 1 : 0;
        });
      },
      onEnter: () => {
        if (highlightedRowIndex != null && navigableList[highlightedRowIndex]) {
          const item = navigableList[highlightedRowIndex];
          // §3.5: Handle different tab types
          if (tab === "exchange") {
            openPairDetail(item as ExchangePair);
          } else {
            // Uniques or Currencies — open item detail
            openDetail(item as PoeItem);
          }
        }
      },
      onEscape: () => {
        // Close any open dialogs, deselect row, unfocus
        setHighlightedRowIndex(null);
        setDetailOpen(false);
        setPairDetailOpen(false);
        setComparisonOpen(false);
        setPairComparisonOpen(false);
        setAlertOpen(false);
        setShortcutsHelpOpen(false);
        setEventsSidebarOpen(false);
        setExtendedFiltersOpen(false);
        // Unfocus search
        (document.activeElement as HTMLElement)?.blur?.();
      },
      onSwitchTab: (tabIndex: number) => {
        if (tabIndex >= 0 && tabIndex < TAB_MAP.length) {
          setTab(TAB_MAP[tabIndex]);
          setCategoryFilter("all");
          setUniquesPage(1);
          setCurrenciesPage(1);
          setHighlightedRowIndex(null);
        }
      },
      onShowHelp: () => {
        setShortcutsHelpOpen(true);
      },
    }),
    // iter 124 (TD-10): Added `openDetail` (used in `onEnter`). `TAB_MAP` is
    // now a module-level constant, so it no longer needs to be in deps.
    [tab, uiState.exchange.viewMode, setExchangeViewMode, navigableList, highlightedRowIndex, openPairDetail, openDetail, setTab]
  );

  useKeyboardShortcuts(keyboardActions);

  // --- Export handler ---
  const handleExport = useCallback(
    (format: "csv" | "json") => {
      const timestamp = new Date().toISOString().slice(0, 10);
      if (tab === "currencies" && currenciesData) {
        const data = currenciesData.items.map((i) => ({
          name: i.name,
          type: i.type,
          price: i.relativePrice ?? i.chaosEquivalentRate,
          changePercent: i.changePercent,
          volume: i.volume,
        }));
        const fname = `currencies-${effectiveLeague}-${timestamp}`;
        if (format === "csv") exportToCsv(data, fname);
        else exportToJson(data, fname);
      } else if (tab === "uniques" && uniquesData) {
        const data = uniquesData.items.map((i) => ({
          name: i.name,
          type: i.type,
          price: i.relativePrice ?? i.chaosEquivalentRate,
          changePercent: i.changePercent,
          sevenDayChange: i.sevenDayPriceChangePercent,
          volume: i.volume,
        }));
        const fname = `uniques-${effectiveLeague}-${timestamp}`;
        if (format === "csv") exportToCsv(data, fname);
        else exportToJson(data, fname);
      } else if (tab === "exchange" && exchangeData) {
        const data = exchangePairs.map((p) => ({
          from: p.currency1Name,
          to: p.currency2Name,
          price: p.relativePrice,
          volume: p.volume,
          changePercent: p.changePercent,
          sevenDayChangePercent: p.sevenDayChangePercent,
        }));
        const fname = `exchange-${effectiveLeague}-${timestamp}`;
        if (format === "csv") exportToCsv(data, fname);
        else exportToJson(data, fname);
      }
    },
    [tab, currenciesData, uniquesData, exchangeData, exchangePairs, effectiveLeague]
  );

  // --- Loading state ---
  const isLoading =
    (tab === "currencies" && currenciesLoading) ||
    (tab === "uniques" && uniquesLoading) ||
    (tab === "exchange" && exchangeLoading);

  // --- Error state ---
  const activeError =
    tab === "currencies"
      ? currenciesError
      : tab === "uniques"
      ? uniquesError
      : tab === "exchange"
      ? exchangeError
      : null;

  const showExport = tab === "currencies" || tab === "uniques" || tab === "exchange";

  return (
    <div className="min-h-screen bg-background">
      {/* §3.1: Skip-to-content link for keyboard/screen reader users */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:bg-primary focus:text-primary-foreground focus:rounded-md focus:text-sm focus:font-medium"
      >
        {t("skipToContent")}
      </a>

      {/* Header — now with flipper backend status, phase badge, events button */}
      <Header
        realms={realms}
        leagues={leagues}
        realmsLoading={realmsLoading}
        leaguesLoading={leaguesLoading}
        realm={realm}
        league={league}
        effectiveLeague={effectiveLeague}
        search={search}
        // iter 82: setRealm already clears the league inside the hook.
        onRealmChange={setRealm}
        onLeagueChange={setLeague}
        onSearchChange={setSearch}
        onRefresh={handleRefresh}
        autoRefresh={autoRefresh}
        onAutoRefreshToggle={() => setAutoRefresh(!autoRefresh)}
        lastUpdated={lastUpdated}
        referenceCurrencies={referenceCurrencies}
        referenceCurrency={referenceCurrency}
        onReferenceCurrencyChange={(apiId) => {
          setReferenceCurrency(apiId);
          // P0-2: Sync base currency in store with the selected reference currency
          // so that formatPrice() shows the correct suffix (e.g. "Div" instead of "Exa")
          // P0: "_adaptive" mode — store the special value; useDisplayPrice handles per-row logic
          if (apiId === "_adaptive") {
            setBaseCurrency("_adaptive", "Adaptive");
          } else if (apiId && referenceCurrencies) {
            const selected = referenceCurrencies.find((c) => c.apiId === apiId);
            if (selected) {
              setBaseCurrency(selected.apiId, selected.text);
            }
          } else if (!apiId) {
            // Reset to league default when user selects "_default"
            const currentLeague = leagues?.find((l) => l.name === effectiveLeague);
            if (currentLeague?.baseCurrencyApiId || currentLeague?.baseCurrencyText) {
              setBaseCurrency(
                currentLeague.baseCurrencyApiId ?? null,
                currentLeague.baseCurrencyText ?? null,
              );
            }
          }
        }}
        onExport={showExport ? handleExport : undefined}
        flipperBackendOnline={flipperBackendOnline}
        phaseInfo={flipperPhaseData ?? null}
        activeEventsCount={activeEventsCount}
        onEventsClick={() => setEventsSidebarOpen(true)}
        exchangePairs={exchangeData ?? []}
        allItems={allItems ?? []}
        activeTab={tab}
        onSearchResultSelect={(result) => {
          // Navigate to the relevant tab
          setTab(result.tab);
          // §3.5: Set the highlighted item ID so the component scrolls to it + pulses
          setHighlightedItemId(result.id);
          // Clear the highlight after 3 seconds
          setTimeout(() => setHighlightedItemId(null), 3000);
          setSearch(""); // Clear search after navigation
        }}
        denseMode={uiState.denseMode}
        onDenseModeToggle={() => setDenseMode(!uiState.denseMode)}
        baseCurrencyApiId={safeBaseCurrencyApiId}
        baseCurrencyText={safeBaseCurrencyText}
      />

      <FlipperStickyBar backendOnline={flipperBackendOnline} correlationWarning={false} />

      {/* Mobile navigation trigger (below lg the sidebar rail is hidden) */}
      <div className="lg:hidden max-w-[1600px] mx-auto px-4 pt-3">
        <Button
          variant="outline"
          size="sm"
          className="h-9 gap-2 w-full justify-start"
          onClick={() => setNavOpen(true)}
          aria-label={t("openNavigation")}
          aria-expanded={navOpen}
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
          {/* Show the active section name so the button doubles as a
              "you are here" indicator on mobile. */}
          <span className="truncate text-muted-foreground">{activeTabLabel}</span>
        </Button>
      </div>

      {/* Main content — id for skip-to-content a11y link.
          iter 152: command-center layout — persistent sidebar rail (lg+)
          + content column. The <Tabs> scope must wrap BOTH the sidebar
          TabsList and the TabsContent panels (Radix requires the list
          inside the same Root), so the grid lives inside <Tabs>. */}
      <main id="main-content" className="max-w-[1600px] mx-auto px-4 py-4" role="main">
        {!effectiveLeague ? (
          <div className="flex flex-col items-center justify-center py-32 text-muted-foreground" role="status">
            <AlertTriangle className="h-12 w-12 mb-4" aria-hidden="true" />
            <p className="text-lg">{t("selectRealmLeague")}</p>
          </div>
        ) : (
          <Tabs
            value={tab}
            onValueChange={(v) => {
              setTab(v);
              setCategoryFilter("all");
              setUniquesPage(1);
              setCurrenciesPage(1);
            }}
          >
            {/* iter 152: sidebar rail (lg+) — grouped vertical navigation */}
            <div className="lg:grid lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-6 lg:items-start">
              <DashboardSidebar t={t} />

              <div className="min-w-0">
            {/* P2-1 (iter 73, step 4a): toolbar JSX extracted to <DashboardToolbar /> */}
            <DashboardToolbar
              categoryFilter={categoryFilter}
              currentCategories={currentCategories}
              showCategoryFilter={tab === "currencies" || tab === "uniques"}
              alertsCount={alerts.length}
              comparisonCount={comparisonIds.length}
              pairComparisonCount={pairComparisonIds.length}
              onCategoryChange={setCategoryFilter}
              onShortcutsClick={() => setShortcutsHelpOpen(true)}
              onAlertsClick={() => setAlertOpen(true)}
              onComparisonClick={() => setComparisonOpen(true)}
              onPairComparisonClick={() => setPairComparisonOpen(true)}
              t={t}
              tp={tp}
            />

            {/* ============ OVERVIEW TAB ============ */}
            {/* P2-1 (iter 72): inlined JSX extracted to <OverviewTabContent /> */}
            <TabsContent value="overview">
              <OverviewTabContent
                realm={realm}
                league={effectiveLeague}
                referenceCurrency={referenceCurrency}
                allItems={allItems ?? []}
                backendOnline={flipperBackendOnline}
                t={t}
                onItemClick={openDetail}
              />
            </TabsContent>

            {/* ============ CURRENCIES TAB ============ */}
            {/* P2-1 (iter 72): inlined JSX extracted to <CurrenciesTabContent /> */}
            <TabsContent value="currencies">
              <CurrenciesTabContent
                currenciesFetchedAt={currenciesFetchedAt}
                currenciesData={currenciesData}
                refetchCurrencies={refetchCurrencies}
                currenciesPage={currenciesPage}
                currenciesPerPage={currenciesPerPage}
                setCurrenciesPage={setCurrenciesPage}
                setCurrenciesPerPage={setCurrenciesPerPage}
                isLoading={isLoading}
                activeError={activeError}
                search={search}
                useVirtualCurrencies={useVirtualCurrencies}
                denseMode={uiState.denseMode}
                highlightedItemId={highlightedItemId}
                realm={realm}
                league={effectiveLeague}
                referenceCurrency={referenceCurrency}
                exchangeData={exchangeData}
                t={t}
                onItemClick={openDetail}
              />
            </TabsContent>

            {/* ============ UNIQUES TAB ============ */}
            {/* P2-1 (iter 72): inlined JSX extracted to <UniquesTabContent /> */}
            <TabsContent value="uniques">
              <UniquesTabContent
                uniquesFetchedAt={uniquesFetchedAt}
                uniquesData={uniquesData}
                refetchUniques={refetchUniques}
                uniquesPage={uniquesPage}
                uniquesPerPage={uniquesPerPage}
                setUniquesPage={setUniquesPage}
                setUniquesPerPage={setUniquesPerPage}
                isLoading={isLoading}
                activeError={activeError}
                search={search}
                denseMode={uiState.denseMode}
                highlightedItemId={highlightedItemId}
                realm={realm}
                league={effectiveLeague}
                referenceCurrency={referenceCurrency}
                t={t}
                onItemClick={openDetail}
              />
            </TabsContent>

            {/* ============ EXCHANGE TAB ============ */}
            {/* P2-1 (iter 71): inlined JSX extracted to <ExchangeTabContent /> */}
            <TabsContent value="exchange">
              <ExchangeTabContent
                exchangeFetchedAt={exchangeFetchedAt}
                exchangeData={exchangeData}
                exchangePairs={exchangePairs}
                exchangeLoading={exchangeLoading}
                exchangeError={exchangeError}
                refetchExchange={refetchExchange}
                isLoading={isLoading}
                activeError={activeError}
                viewMode={uiState.exchange.viewMode}
                activeFilter={uiState.exchange.activeFilter}
                favorites={uiState.exchange.favorites}
                extendedFilters={uiState.exchange.extendedFilters}
                extendedFiltersOpen={extendedFiltersOpen}
                activeExtFilterCount={activeExtFilterCount}
                denseMode={uiState.denseMode}
                optimalPaymentByPair={optimalPaymentByPair}
                crossRateFlips={crossRateFlips}
                anchorId={selectedAnchorId}
                bestPaymentTopList={bestPaymentTopList}
                highlightedRowIndex={highlightedRowIndex}
                highlightedItemId={highlightedItemId}
                realm={realm}
                league={effectiveLeague}
                backendOnline={flipperBackendOnline}
                isExchangeTab={tab === "exchange"}
                setExchangeViewMode={setExchangeViewMode}
                setExchangeFilter={setExchangeFilter}
                setExchangeExtendedFilters={setExchangeExtendedFilters}
                clearExchangeExtendedFilters={clearExchangeExtendedFilters}
                setExtendedFiltersOpen={setExtendedFiltersOpen}
                t={t}
                onPairClick={openPairDetail}
              />
            </TabsContent>

            {/* ============ FLIPS TAB (unified with old Arbitrage) ============ */}
            <TabsContent value="flips">
              <ErrorBoundary fallbackTitle={t("fallbackFlips")}>
                <FlipsTab backendOnline={flipperBackendOnline} upstreamDegraded={flipperBackendOnline && !flipperUpstreamReachable} optimalPaymentByDisplayName={optimalPaymentByDisplayName} anchorId={selectedAnchorId} league={effectiveLeague} crossRates={crossRates} />
              </ErrorBoundary>
              {/* P3-7: Tier Drift Tracker */}
              <ErrorBoundary fallbackTitle={t("fallbackTierDrift")}>
                <TierDriftTracker backendOnline={flipperBackendOnline} />
              </ErrorBoundary>
            </TabsContent>

            {/* ============ OPTIMIZER TAB ============ */}
            <TabsContent value="optimizer">
              <ErrorBoundary fallbackTitle={t("fallbackOptimizer")}>
                <OptimizerTab backendOnline={flipperBackendOnline} />
              </ErrorBoundary>
            </TabsContent>

            {/* ============ ANALYST TAB ============ */}
            <TabsContent value="analyst">
              <ErrorBoundary fallbackTitle={t("fallbackAnalyst")}>
                <AnalystTab backendOnline={flipperBackendOnline} realm={realm} league={effectiveLeague} />
              </ErrorBoundary>
            </TabsContent>

            {/* ============ STORAGE VALUE TAB (F2, iter 74) ============ */}
            <TabsContent value="storage-value">
              <ErrorBoundary fallbackTitle={t("fallbackStorageValue")}>
                <StorageValueTab backendOnline={flipperBackendOnline} />
              </ErrorBoundary>
            </TabsContent>

            {/* ============ SPECULATION TAB (F5, iter 77) ============ */}
            <TabsContent value="speculation">
              <ErrorBoundary fallbackTitle={t("fallbackSpeculation")}>
                <SpeculationTab backendOnline={flipperBackendOnline} />
              </ErrorBoundary>
            </TabsContent>

            {/* ============ CIRCUIT PATTERNS TAB (F7 / P8, iter 97) ============ */}
            <TabsContent value="circuit-patterns">
              <ErrorBoundary fallbackTitle={t("fallbackCircuitPatterns")}>
                <CircuitPatternsTab backendOnline={flipperBackendOnline} />
              </ErrorBoundary>
            </TabsContent>

            {/* ============ INTRADAY PATTERNS TAB (P4, iter 98) ============ */}
            <TabsContent value="intraday-patterns">
              <ErrorBoundary fallbackTitle={t("fallbackIntradayPatterns")}>
                <IntradayPatternsTab backendOnline={flipperBackendOnline} />
              </ErrorBoundary>
            </TabsContent>

            {/* ============ WEEKLY PATTERNS TAB (P5, iter 99) ============ */}
            <TabsContent value="weekly-patterns">
              <ErrorBoundary fallbackTitle={t("fallbackWeeklyPatterns")}>
                <WeeklyPatternsTab backendOnline={flipperBackendOnline} />
              </ErrorBoundary>
            </TabsContent>

            {/* ============ MIRROR/DIVINE ARBITRAGE TAB (P7, iter 109) ============ */}
            <TabsContent value="mirror-divine-arb">
              <ErrorBoundary fallbackTitle={t("fallbackMirrorDivineArb")}>
                <MirrorDivineArbTab backendOnline={flipperBackendOnline} />
              </ErrorBoundary>
            </TabsContent>

            {/* ============ LIQUID CHAIN TAB ============ */}
            <TabsContent value="liquid-chain">
              <ErrorBoundary fallbackTitle={t("fallbackLiquidChain")}>
                <LiquidChainTab backendOnline={flipperBackendOnline} upstreamDegraded={flipperBackendOnline && !flipperUpstreamReachable} />
              </ErrorBoundary>
            </TabsContent>

            {/* ============ FORECAST TAB (removed) ============ */}

            {/* ============ WATCHLIST TAB ============ */}
            <TabsContent value="watchlist">
              <ErrorBoundary fallbackTitle={t("fallbackWatchlist")}>
                <WatchlistTab
                  realm={realm}
                  league={effectiveLeague}
                  onPairClick={openPairDetail}
                />
              </ErrorBoundary>
            </TabsContent>
              </div>{/* end content column (iter 152 grid) */}
            </div>{/* end lg grid (sidebar + content) */}

            {/* iter 152: mobile navigation Sheet — same grouped nav as the
                desktop rail, wrapped in the Tabs scope so Radix marks the
                active entry. Closing happens through onNavigate. */}
            <Sheet open={navOpen} onOpenChange={setNavOpen}>
              <SheetContent side="left" className="w-[280px] p-0 overflow-y-auto">
                <SheetHeader className="px-4 pt-4 pb-2">
                  <SheetTitle className="text-sm">{t("openNavigation")}</SheetTitle>
                </SheetHeader>
                <div className="px-2 pb-6">
                  <DashboardSidebarMobile t={t} onNavigate={() => setNavOpen(false)} />
                </div>
              </SheetContent>
            </Sheet>
          </Tabs>
        )}
      </main>

      {/* P2-1 (iter 73, step 4b): 8 dialog/sheet/banner wrappers extracted to <DashboardDialogs /> */}
      <DashboardDialogs
        detailItem={detailItem}
        detailOpen={detailOpen}
        setDetailOpen={setDetailOpen}
        detailPair={detailPair}
        pairDetailOpen={pairDetailOpen}
        setPairDetailOpen={setPairDetailOpen}
        comparisonOpen={comparisonOpen}
        setComparisonOpen={setComparisonOpen}
        pairComparisonOpen={pairComparisonOpen}
        setPairComparisonOpen={setPairComparisonOpen}
        alertOpen={alertOpen}
        setAlertOpen={setAlertOpen}
        eventsSidebarOpen={eventsSidebarOpen}
        setEventsSidebarOpen={setEventsSidebarOpen}
        shortcutsHelpOpen={shortcutsHelpOpen}
        setShortcutsHelpOpen={setShortcutsHelpOpen}
        realm={realm}
        league={effectiveLeague}
        referenceCurrency={referenceCurrency}
        allItems={allItems}
        backendOnline={flipperBackendOnline}
        t={t}
      />
    </div>
  );
}
