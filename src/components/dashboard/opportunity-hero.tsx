"use client";

/**
 * OpportunityHero — iter 152 (command-center redesign, stage 2).
 *
 * The top panel of the redesigned Overview tab. Answers the trader's first
 * question — "What should I do right now?" — before any generic market
 * statistics:
 *
 *   ┌───────────────────────────────────────────────────────────────────┐
 *   │  ГЛАВНАЯ ВОЗМОЖНОСТЬ                                     · league │
 *   │  Что выгоднее делать сейчас?                                       │
 *   │  ▸ Hero action: the single best-scored flip OR the hottest rising  │
 *   │    league mechanic (whichever signal is stronger).                 │
 *   │  + side KPI strip: активные сигналы / объём 24ч / растущие категории│
 *   └───────────────────────────────────────────────────────────────────┘
 *
 * Data sources (ALL existing endpoints — no backend changes, P2 principle):
 *   - GET /api/flipper/flips        → best flip opportunity (score-sorted)
 *   - GET /api/flipper/content-pulse→ hottest rising mechanic (delta 7d)
 *   - GET /api/poe2/overview        → totalVolume / trackedItems KPIs
 *
 * Graceful degradation (P2 — every feature works without backend):
 *   - backend offline           → "waiting for data" hero with offline note
 *   - data_available=false      → "collecting data" hero
 *   - no flips / no pulse       → the available signal renders; if neither
 *                                 is available the hero shows a neutral
 *                                 "watch the market" state
 */

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Flame,
  TrendingUp,
  TrendingDown,
  Zap,
  BarChart3,
  Hourglass,
  Crosshair,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/lib/i18n";
import { getCategoryDisplayName } from "@/lib/currency-names";
import {
  fetchApi,
  type FlipsResponse,
  type ContentPulseResponse,
} from "@/lib/types";
import type { TranslationKeys } from "@/lib/i18n/locales/en";

// ---------------------------------------------------------------------------
// Minimal response shape for the KPI strip (subset of the full
// /api/poe2/overview response that MarketOverview consumes).
// ---------------------------------------------------------------------------
interface OverviewStatsResponse {
  stats: {
    totalVolume: number;
    trackedItems: number;
    exchangePairs: number;
  };
}

export interface OpportunityHeroProps {
  /** Whether the FastAPI analytics backend is reachable. */
  backendOnline: boolean;
  /** Effective league (display + query scoping). */
  league: string;
}

/** Signed percentage formatting shared with content-pulse-widget. */
function fmtSignedPct(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return `${n > 0 ? "+" : ""}${n.toFixed(1)}%`;
}

export function OpportunityHero({ backendOnline, league }: OpportunityHeroProps) {
  const { t, locale } = useI18n();

  // ---- Queries (all existing, no contract changes) ----
  const { data: flips } = useQuery<FlipsResponse>({
    queryKey: ["heroFlips", league],
    queryFn: () => fetchApi<FlipsResponse>("/api/flipper/flips"),
    enabled: backendOnline && !!league,
    staleTime: 60_000,
    retry: 1,
  });

  const { data: pulse } = useQuery<ContentPulseResponse>({
    queryKey: ["contentPulse", league],
    queryFn: () => fetchApi<ContentPulseResponse>("/api/flipper/content-pulse"),
    enabled: backendOnline && !!league,
    staleTime: 60_000,
    retry: 1,
  });

  const { data: overviewStats } = useQuery<OverviewStatsResponse>({
    queryKey: ["overviewStats", league],
    queryFn: () => fetchApi<OverviewStatsResponse>("/api/poe2/overview", { league }),
    enabled: !!league,
    staleTime: 60_000,
    retry: 1,
  });

  // ---- Hero signal derivation ----
  // Priority: a scored flip with a quantized analysis beats a farming
  // signal, because it is a concrete trade; farming advice is the fallback
  // hero. Both require real data (P4 defensive nullability).
  const hero = useMemo(() => {
    const flipsAvailable =
      flips?.dataAvailable !== false &&
      Array.isArray(flips?.opportunities) &&
      flips.opportunities.length > 0;

    if (flipsAvailable && flips) {
      // Backend sorts by score desc already; take the top as-is (defensive
      // re-sort in case the contract drifts).
      const best = [...flips.opportunities].sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0];
      const spreadPct =
        best.spread != null ? best.spread * 100 : null;
      return {
        kind: "flip" as const,
        title: `${best.currencyFromEn ?? best.currency ?? "—"} → ${best.currencyToEn ?? "—"}`,
        detail:
          spreadPct != null
            ? t("heroFlipDetail", { "0": spreadPct.toFixed(1) })
            : t("heroFlipNoSpread"),
        metric: best.score != null ? best.score.toFixed(0) : "—",
        metricLabel: t("heroScore"),
        badge: t("heroBadgeFlip"),
      };
    }

    const pulseAvailable =
      pulse?.dataAvailable !== false &&
      Array.isArray(pulse?.categories) &&
      pulse.categories.length > 0;

    if (pulseAvailable && pulse) {
      const rising = pulse.categories
        .filter((c) => c.signal === "rising" && c.delta7dPct != null)
        .sort((a, b) => (b.delta7dPct ?? 0) - (a.delta7dPct ?? 0));
      if (rising.length > 0) {
        const top = rising[0];
        return {
          kind: "farm" as const,
          title: getCategoryDisplayName(top.category, locale) || top.category,
          detail: t("heroFarmDetail", { "0": fmtSignedPct(top.delta7dPct) }),
          metric: fmtSignedPct(top.delta7dPct),
          metricLabel: t("heroDelta7d"),
          badge: t("heroBadgeFarm"),
        };
      }
      // Categories exist but all stable → neutral watch state.
      return {
        kind: "watch" as const,
        title: t("heroWatchTitle"),
        detail: t("heroWatchDetail"),
        metric: "—",
        metricLabel: t("heroDelta7d"),
        badge: t("heroBadgeWatch"),
      };
    }

    return null;
  }, [flips, pulse, t, locale]);

  // ---- KPI strip derivation ----
  const kpis = useMemo(() => {
    const totalVolume = overviewStats?.stats?.totalVolume ?? 0;
    const activeSignals =
      flips?.dataAvailable !== false
        ? (flips?.opportunities?.length ?? 0)
        : 0;
    const risingCategories =
      pulse?.dataAvailable !== false
        ? (pulse?.categories?.filter((c) => c.signal === "rising").length ?? 0)
        : 0;
    const fallingCategories =
      pulse?.dataAvailable !== false
        ? (pulse?.categories?.filter((c) => c.signal === "falling").length ?? 0)
        : 0;
    return { totalVolume, activeSignals, risingCategories, fallingCategories };
  }, [overviewStats, flips, pulse]);

  const heroIcon =
    hero?.kind === "flip" ? (
      <Zap className="h-5 w-5 text-primary" aria-hidden="true" />
    ) : hero?.kind === "farm" ? (
      <Flame className="h-5 w-5 text-primary" aria-hidden="true" />
    ) : (
      <Hourglass className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
    );

  return (
    <Card
      className="relative overflow-hidden border-primary/25"
      role="region"
      aria-label={t("heroRegion")}
    >
      {/* Torch-glow backdrop (decorative, matches iter-151 ambient styling) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_120%_at_15%_0%,rgba(217,178,95,0.10),transparent_70%)]"
      />
      <CardContent className="relative py-5 px-5">
        {/* Caption row */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-primary/80">
            {t("heroCaption")}
          </p>
          {league && (
            <span className="text-[10px] text-muted-foreground truncate max-w-[45%]">
              {league}
            </span>
          )}
        </div>

        {/* Hero action */}
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-foreground mb-1">
              {t("heroQuestion")}
            </h2>
            {hero ? (
              <>
                <div className="flex items-center gap-2 flex-wrap">
                  {heroIcon}
                  <span className="text-xl font-bold font-mono truncate">
                    {hero.title}
                  </span>
                  <Badge variant="outline" className="border-primary/40 text-primary shrink-0">
                    {hero.badge}
                  </Badge>
                </div>
                <p className="text-sm text-muted-foreground mt-1.5">
                  {hero.detail}
                </p>
              </>
            ) : (
              <div className="flex items-center gap-2 mt-1.5">
                <Hourglass className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <span className="text-sm text-muted-foreground">
                  {backendOnline ? t("heroWaitingData") : t("heroBackendOffline")}
                </span>
              </div>
            )}
          </div>

          {/* Hero metric */}
          <div className="shrink-0 md:text-right md:border-l md:border-border md:pl-5">
            <p className="text-2xl font-bold font-mono">
              {hero ? hero.metric : "—"}
            </p>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider">
              {hero ? hero.metricLabel : t("heroScore")}
            </p>
          </div>
        </div>

        {/* KPI strip */}
        <div className="mt-4 pt-4 border-t border-border/70 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <div className="rounded-md bg-primary/10 p-1.5 shrink-0">
              <Crosshair className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] text-muted-foreground truncate">{t("heroActiveSignals")}</p>
              <p className="text-sm font-bold font-mono">{kpis.activeSignals}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <div className="rounded-md bg-sky-400/10 p-1.5 shrink-0">
              <BarChart3 className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] text-muted-foreground truncate">{t("heroVolume24h")}</p>
              <p className="text-sm font-bold font-mono">
                {kpis.totalVolume >= 1_000_000
                  ? `${(kpis.totalVolume / 1_000_000).toFixed(1)}M`
                  : kpis.totalVolume >= 1_000
                    ? `${(kpis.totalVolume / 1_000).toFixed(1)}K`
                    : kpis.totalVolume.toLocaleString()}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <div className="rounded-md bg-emerald-400/10 p-1.5 shrink-0">
              <TrendingUp className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] text-muted-foreground truncate">{t("heroRisingCategories")}</p>
              <p className="text-sm font-bold font-mono">{kpis.risingCategories}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <div className="rounded-md bg-red-400/10 p-1.5 shrink-0">
              <TrendingDown className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] text-muted-foreground truncate">{t("heroFallingCategories")}</p>
              <p className="text-sm font-bold font-mono">{kpis.fallingCategories}</p>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// Re-exported so the overview test file can import without touching lib/types.
export type { TranslationKeys as HeroTranslationKeys };
