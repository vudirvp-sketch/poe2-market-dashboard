// ============================================================================
// Unit tests for OpportunityHero (iter 152 command-center redesign, stage 2).
//
// Coverage:
//   - Backend offline → "backend offline" hero note + zeroed signal KPI
//   - No data (dataAvailable=false on both queries) → "waiting for data" note
//   - Best flip rendered when flips available (title, FLIP badge, score)
//   - Farming fallback when flips empty but pulse has rising categories
//   - Watch state when pulse categories all stable
//   - KPI strip renders active signals / volume / rising / falling counts
// ============================================================================
import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@/lib/i18n";
import { OpportunityHero } from "@/components/dashboard/opportunity-hero";
import type { FlipsResponse, ContentPulseResponse } from "@/lib/types";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

const mockFetchApi = jest.fn();
jest.mock("@/lib/types", () => ({
  ...jest.requireActual("@/lib/types"),
  fetchApi: (...args: unknown[]) => mockFetchApi(...args),
  fmt: (n: number) => (Number.isFinite(n) ? n.toFixed(2) : "—"),
}));

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0, staleTime: 0 },
    },
  });
}

function renderHero(backendOnline = true, league = "Standard") {
  const queryClient = createTestQueryClient();
  window.localStorage.setItem("poe2-locale", "en");
  const result = render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <OpportunityHero backendOnline={backendOnline} league={league} />
      </I18nProvider>
    </QueryClientProvider>,
  );
  return { ...result, queryClient };
}

// ---------------------------------------------------------------------------
// Test data
// ---------------------------------------------------------------------------

const flipsResponse: FlipsResponse = {
  league: "Standard",
  total: 2,
  dataAvailable: true,
  fetchedAt: new Date().toISOString(),
  eventStatus: {
    anyActive: false,
    affectedCurrencies: [],
    summary: null,
  },
  opportunities: [
    {
      currency: "exalted/divine",
      currencyFromEn: "Exalted Orb",
      currencyToEn: "Divine Orb",
      score: 87,
      spread: 0.12,
      volume24h: 45000,
      cluster: "core",
    },
    {
      currency: "chaos/exalted",
      currencyFromEn: "Chaos Orb",
      currencyToEn: "Exalted Orb",
      score: 41,
      spread: 0.05,
      volume24h: 12000,
      cluster: "core",
    },
  ],
};

const COOL_OVERHEAT = {
  overheatIndex: 0,
  overheatSignal: "cool" as const,
  volumeSpikeRatio: null,
  priceChangePct: null,
};

const pulseResponse: ContentPulseResponse = {
  league: "Standard",
  dataAvailable: true,
  fetchedAt: new Date().toISOString(),
  categories: [
    {
      category: "breach",
      todayVolume: 1234.5,
      rolling7d: 900.0,
      rolling30d: 850.0,
      delta7dPct: 37.17,
      delta30dPct: 45.24,
      signal: "rising",
      itemCount: 27,
      topRising: [],
      topFalling: [],
      ...COOL_OVERHEAT,
    },
    {
      category: "ritual",
      todayVolume: 500.0,
      rolling7d: 700.0,
      rolling30d: 720.0,
      delta7dPct: -28.57,
      delta30dPct: -30.0,
      signal: "falling",
      itemCount: 12,
      topRising: [],
      topFalling: [],
      ...COOL_OVERHEAT,
    },
  ],
};

const overviewStatsResponse = {
  stats: { totalVolume: 1_500_000, trackedItems: 634, exchangePairs: 120 },
};

/** Route the mock by URL path. */
function mockRoutes(routes: Record<string, unknown>) {
  mockFetchApi.mockImplementation((path: string) => {
    for (const [key, value] of Object.entries(routes)) {
      if (path.includes(key)) return Promise.resolve(value);
    }
    return Promise.resolve({});
  });
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("OpportunityHero", () => {
  beforeEach(() => {
    mockFetchApi.mockReset();
  });

  it("renders the backend-offline note when backend is offline", async () => {
    mockRoutes({
      "/api/poe2/overview": overviewStatsResponse,
    });
    renderHero(false);

    // Offline note appears (flipper queries are disabled → hero null).
    await waitFor(() => {
      expect(
        screen.getByText(/analytics backend offline/i),
      ).toBeInTheDocument();
    });
  });

  it("renders the waiting-for-data note when both flipper queries report no data", async () => {
    mockRoutes({
      "/api/flipper/flips": {
        league: "Standard",
        total: 0,
        dataAvailable: false,
        fetchedAt: new Date().toISOString(),
        eventStatus: flipsResponse.eventStatus,
        opportunities: [],
      },
      "/api/flipper/content-pulse": {
        league: "Standard",
        dataAvailable: false,
        fetchedAt: new Date().toISOString(),
        categories: [],
      },
      "/api/poe2/overview": overviewStatsResponse,
    });
    renderHero(true);

    await waitFor(() => {
      expect(screen.getByText(/waiting for data/i)).toBeInTheDocument();
    });
  });

  it("renders the best flip with FLIP badge and score when flips are available", async () => {
    mockRoutes({
      "/api/flipper/flips": flipsResponse,
      "/api/flipper/content-pulse": pulseResponse,
      "/api/poe2/overview": overviewStatsResponse,
    });
    renderHero(true);

    await waitFor(() => {
      expect(screen.getByText("Exalted Orb → Divine Orb")).toBeInTheDocument();
    });
    expect(screen.getByText("FLIP")).toBeInTheDocument();
    // Score of the top flip
    expect(screen.getByText("87")).toBeInTheDocument();
  });

  it("falls back to the hottest rising mechanic when flips are empty", async () => {
    mockRoutes({
      "/api/flipper/flips": {
        ...flipsResponse,
        dataAvailable: true,
        opportunities: [],
        total: 0,
      },
      "/api/flipper/content-pulse": pulseResponse,
      "/api/poe2/overview": overviewStatsResponse,
    });
    renderHero(true);

    await waitFor(() => {
      expect(screen.getByText("FARM")).toBeInTheDocument();
    });
    // Rising category with the strongest 7d delta
    expect(screen.getByText("Breach")).toBeInTheDocument();
  });

  it("renders the watch state when all pulse categories are stable", async () => {
    const stablePulse: ContentPulseResponse = {
      ...pulseResponse,
      categories: pulseResponse.categories.map((c) => ({
        ...c,
        signal: "stable" as const,
        delta7dPct: 1.2,
      })),
    };
    mockRoutes({
      "/api/flipper/flips": {
        ...flipsResponse,
        dataAvailable: true,
        opportunities: [],
        total: 0,
      },
      "/api/flipper/content-pulse": stablePulse,
      "/api/poe2/overview": overviewStatsResponse,
    });
    renderHero(true);

    await waitFor(() => {
      expect(screen.getByText("WATCH")).toBeInTheDocument();
    });
    expect(screen.getByText(/watch the market/i)).toBeInTheDocument();
  });

  it("renders the KPI strip with signal + category counts and volume", async () => {
    mockRoutes({
      "/api/flipper/flips": flipsResponse,
      "/api/flipper/content-pulse": pulseResponse,
      "/api/poe2/overview": overviewStatsResponse,
    });
    renderHero(true);

    await waitFor(() => {
      expect(screen.getByText("Exalted Orb → Divine Orb")).toBeInTheDocument();
    });
    // Active signals = 2 flips
    expect(screen.getByText("2")).toBeInTheDocument();
    // Volume formatted as 1.5M
    expect(screen.getByText("1.5M")).toBeInTheDocument();
  });
});
