"use client";

/**
 * OverviewTabContent — extracted from dashboard-page.tsx (P2-1, iter 72).
 * iter 152 (command-center redesign, stage 2): recomposed as a trading
 * command center. The page now answers "What should I do right now?"
 * top-to-bottom instead of stacking five equal-weight widgets:
 *
 *   1. OpportunityHero (iter 152) — the single best current action
 *      (top flip or hottest farming mechanic) + a 4-KPI strip.
 *   2. ContentPulseWidget (F4, iter 76) — "Что фармить сегодня" two-column
 *      card (rising vs falling mechanics). NOW in a side-by-side grid with
 *      the phase context so the first screen holds the decision info.
 *   3. PhaseHintsWidget (F6, iter 78) + LevelingUniquesWidget (P3, iter 100)
 *      — phase-aware advisory context (right column of the grid).
 *   4. MarketOverview — top movers + summary tiles + volume trend.
 *   5. ComparativeChart — relative-performance chart against a
 *      reference currency.
 *
 * All state lives in the parent (Dashboard) — this component is a pure
 * presentational wrapper. Every panel is wrapped in its own ErrorBoundary
 * so a failure in one doesn't blank out the others (unchanged convention).
 *
 * Pattern: same props-passing convention as ExchangeTabContent (iter 71)
 * and CurrenciesTabContent / UniquesTabContent (iter 72).
 */

import { MarketOverview } from "@/components/dashboard/market-overview";
import { ComparativeChart } from "@/components/dashboard/comparative-chart";
import { ContentPulseWidget } from "@/components/dashboard/content-pulse-widget";
import { PhaseHintsWidget } from "@/components/dashboard/phase-hints-widget";
import { LevelingUniquesWidget } from "@/components/dashboard/leveling-uniques-widget";
import { OpportunityHero } from "@/components/dashboard/opportunity-hero";
import { ErrorBoundary } from "@/components/dashboard/error-boundary";

import type { PoeItem } from "@/lib/types";
import type { TranslationKeys } from "@/lib/i18n/locales/en";

export interface OverviewTabContentProps {
  // Context
  realm: string;
  league: string;
  referenceCurrency: string;
  allItems: PoeItem[];
  backendOnline: boolean;

  // i18n
  t: (key: TranslationKeys, params?: Record<string, string | number>) => string;

  // Item click handler (drilled into MarketOverview)
  onItemClick: (item: PoeItem) => void;
}

export function OverviewTabContent(props: OverviewTabContentProps) {
  const {
    realm,
    league,
    referenceCurrency,
    allItems,
    backendOnline,
    t,
    onItemClick,
  } = props;

  return (
    <div className="space-y-6">
      {/* iter 152 (command-center stage 2) — hero opportunity panel.
          Answers "What should I do right now?" first: best flip or hottest
          farming mechanic + KPI strip (active signals / 24h volume /
          rising / falling categories). */}
      <ErrorBoundary fallbackTitle={t("fallbackMarketOverview")}>
        <OpportunityHero backendOnline={backendOnline} league={league} />
      </ErrorBoundary>

      {/* Decision grid: farming signals (left, 3/5) + phase context (right,
          2/5). On < lg screens the columns stack: signals first, then the
          advisory context. */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 lg:items-start">
        <div className="lg:col-span-3 space-y-6 min-w-0">
          {/* F4 (iter 76) — "Что фармить сегодня" widget. */}
          <ErrorBoundary fallbackTitle={t("fallbackContentPulse")}>
            <ContentPulseWidget backendOnline={backendOnline} />
          </ErrorBoundary>
        </div>

        <div className="lg:col-span-2 space-y-6 min-w-0">
          {/* F6 (iter 78) — Phase-aware hints banner. The hint table is
              hardcoded and does NOT depend on the DataSnapshot — it only
              uses the PhaseDetector (which is always available). */}
          <ErrorBoundary fallbackTitle={t("fallbackPhaseHints")}>
            <PhaseHintsWidget backendOnline={backendOnline} />
          </ErrorBoundary>

          {/* P3 (iter 100) — Leveling Uniques Lifecycle widget. Only
              depends on PhaseDetector — immune to KI-11 (upstream API
              404 errors). */}
          <ErrorBoundary fallbackTitle={t("fallbackLevelingUniques")}>
            <LevelingUniquesWidget backendOnline={backendOnline} />
          </ErrorBoundary>
        </div>
      </div>

      {/* Market dynamics — movers, KPI tiles, volume trend, heatmap. */}
      <ErrorBoundary fallbackTitle={t("fallbackMarketOverview")}>
        <MarketOverview
          realm={realm}
          league={league}
          onItemClick={onItemClick}
          backendOnline={backendOnline}
        />
      </ErrorBoundary>
      {/* Market Heatmap removed (iter 34) — consolidated into MarketOverview internally */}

      {/* P3-3: Comparative Analytics — integrated into Overview tab */}
      <ErrorBoundary fallbackTitle={t("fallbackComparativeAnalytics")}>
        <ComparativeChart
          realm={realm}
          league={league}
          referenceCurrency={referenceCurrency}
          allItems={allItems}
        />
      </ErrorBoundary>
    </div>
  );
}
