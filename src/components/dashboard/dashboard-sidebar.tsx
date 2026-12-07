"use client";

/**
 * DashboardSidebar — iter 152 (command-center redesign, stage 1).
 *
 * Replaces the horizontal 15-tab strip in DashboardToolbar with a persistent
 * vertical navigation rail. Same Radix Tabs primitives (TabsList/TabsTrigger)
 * as before, so:
 *
 *   - `role="tab"` semantics are preserved (e2e/smoke.spec.ts waits on
 *     `[role="tab"]` — unchanged).
 *   - Keyboard shortcuts 1–0 (TAB_MAP in dashboard-page.tsx) still work —
 *     they drive the parent `<Tabs value=...>` scope, not the list geometry.
 *   - `uiState.activeTab` persistence is untouched.
 *
 * The 15 tabs are grouped by purpose (matching the iter-152 design brief):
 *
 *   РАБОЧИЙ СТОЛ   overview
 *   РЫНОК          currencies, uniques, exchange, watchlist
 *   ВОЗМОЖНОСТИ    flips, optimizer, liquid-chain
 *   АНАЛИТИКА      analyst, storage-value, speculation, circuit-patterns,
 *                  intraday-patterns, weekly-patterns, mirror-divine-arb
 *
 * Tab VALUES and their order inside TAB_MAP are NOT changed — only the
 * visual grouping (shortcut numbering 1–0 follows TAB_MAP, which stays in
 * its original order).
 *
 * The component owns NO state: `activeTab` arrives as a prop for the mobile
 * Sheet variant (the desktop rail is uncontrolled — Radix marks the trigger
 * whose value matches the parent `<Tabs value>` as active).
 *
 * Mobile (< lg): rendered inside a Sheet (hamburger in the Header). The same
 * <NavGroups> subtree is reused for both variants.
 */

import {
  BarChart3,
  Coins,
  Shield,
  ArrowLeftRight,
  Star,
  TrendingUp,
  Route,
  Droplets,
  LineChart,
  Gem,
  Sparkles,
  Activity,
  Clock,
  Calendar,
  ArrowUpDown,
} from "lucide-react";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";

import type { TranslationKeys } from "@/lib/i18n/locales/en";

/** One navigation entry — value MUST match a TabsContent value. */
interface NavEntry {
  value: string;
  icon: React.ComponentType<{ className?: string }>;
  labelKey: TranslationKeys;
  /** Fallback when the i18n key is optional (tabOptimizer etc. use `|| "..."`) */
  fallbackLabel?: string;
}

/** One titled group of entries. */
interface NavGroup {
  /** i18n key of the group caption (navGroupDesk / Market / ...) */
  labelKey: TranslationKeys;
  entries: NavEntry[];
}

// ---------------------------------------------------------------------------
// Navigation model — grouping only, NO tab additions/removals/reordering.
// Tab values mirror the TabsTrigger values that used to live in
// dashboard-toolbar.tsx (iter 151 state). Shortcut keys 1–0 are annotated
// for reference; they map through TAB_MAP order, which is unchanged.
// ---------------------------------------------------------------------------
const NAV_GROUPS: NavGroup[] = [
  {
    labelKey: "navGroupDesk",
    entries: [
      { value: "overview", icon: BarChart3, labelKey: "tabOverview" }, // 1
    ],
  },
  {
    labelKey: "navGroupMarket",
    entries: [
      { value: "currencies", icon: Coins, labelKey: "tabCurrencies" }, // 2
      { value: "uniques", icon: Shield, labelKey: "tabUniques" }, // 3
      { value: "exchange", icon: ArrowLeftRight, labelKey: "tabExchange" }, // 4
      { value: "watchlist", icon: Star, labelKey: "tabWatchlist" },
    ],
  },
  {
    labelKey: "navGroupOpportunities",
    entries: [
      { value: "flips", icon: TrendingUp, labelKey: "tabFlips" }, // 5
      { value: "optimizer", icon: Route, labelKey: "tabOptimizer", fallbackLabel: "Optimizer" }, // 6
      { value: "liquid-chain", icon: Droplets, labelKey: "tabLiquidChain" },
    ],
  },
  {
    labelKey: "navGroupAnalytics",
    entries: [
      { value: "analyst", icon: LineChart, labelKey: "tabAnalyst", fallbackLabel: "Analyst" }, // 7
      { value: "storage-value", icon: Gem, labelKey: "tabStorageValue" }, // 8
      { value: "speculation", icon: Sparkles, labelKey: "tabSpeculation" }, // 9
      { value: "circuit-patterns", icon: Activity, labelKey: "tabCircuitPatterns" }, // 0
      { value: "intraday-patterns", icon: Clock, labelKey: "tabIntradayPatterns" },
      { value: "weekly-patterns", icon: Calendar, labelKey: "tabWeeklyPatterns" },
      { value: "mirror-divine-arb", icon: ArrowUpDown, labelKey: "tabMirrorDivineArb" },
    ],
  },
];

export interface DashboardSidebarProps {
  /** i18n translate fn (same convention as DashboardToolbar) */
  t: (key: TranslationKeys, params?: Record<string, string | number>) => string;
  /** Called when a mobile Sheet nav entry is picked (desktop rail is uncontrolled) */
  onNavigate?: () => void;
}

/** The grouped nav subtree — shared by the desktop rail and the mobile Sheet. */
function NavGroups({ t, onNavigate }: DashboardSidebarProps) {
  return (
    <div className="flex flex-col gap-4">
      {NAV_GROUPS.map((group) => (
        <div key={group.labelKey} className="flex flex-col gap-0.5">
          <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/70">
            {t(group.labelKey)}
          </p>
          {group.entries.map((entry) => {
            const Icon = entry.icon;
            const label = t(entry.labelKey) || entry.fallbackLabel || entry.value;
            return (
              <TabsTrigger
                key={entry.value}
                value={entry.value}
                aria-label={label}
                onClick={onNavigate}
                className={
                  // Vertical rail item: full-width, left-aligned, gold left
                  // indicator on active. Overrides the horizontal pill styles
                  // from ui/tabs.tsx TabsTrigger.
                  "justify-start gap-2.5 h-9 w-full rounded-md px-3 py-1 text-[13px] font-medium " +
                  "text-muted-foreground data-[state=active]:text-foreground " +
                  "border-l-2 border-l-transparent data-[state=active]:border-l-primary " +
                  "data-[state=active]:bg-primary/10 data-[state=active]:shadow-none " +
                  "hover:text-foreground hover:bg-accent/60 transition-colors"
                }
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </TabsTrigger>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/**
 * Desktop navigation rail (lg+). Sticky, full height, uses the sidebar tokens
 * already defined in globals.css (--sidebar / --sidebar-border, iter 151).
 */
export function DashboardSidebar(props: DashboardSidebarProps) {
  return (
    <TabsList
      aria-label={props.t("ariaDashboardSections")}
      className={
        // Vertical rail: block layout, no pill background, own scrollbar.
        "hidden lg:flex flex-col justify-start items-stretch gap-0 h-[calc(100vh-6rem)] " +
        "sticky top-20 w-full max-w-full overflow-y-auto overflow-x-hidden " +
        "bg-transparent p-2 rounded-lg border border-sidebar-border"
      }
    >
      <NavGroups {...props} />
    </TabsList>
  );
}

/**
 * Mobile navigation body (< lg). Rendered inside the Sheet that the Header
 * hamburger opens. Uncontrolled list — the parent `<Tabs value>` still drives
 * which entry renders active.
 */
export function DashboardSidebarMobile(props: DashboardSidebarProps) {
  return (
    <TabsList
      aria-label={props.t("ariaDashboardSections")}
      className="flex flex-col justify-start items-stretch gap-0 w-full bg-transparent p-1 overflow-y-auto"
    >
      <NavGroups {...props} />
    </TabsList>
  );
}
