# PoE2 Market Dashboard — Architecture

> **Version:** 1.3 | **Date:** 2026-12-07 (iter 152 — command-center shell: 15-tab horizontal strip → persistent grouped sidebar rail (`dashboard-sidebar.tsx`, desktop lg+) + mobile Sheet nav; same Radix `Tabs` semantics (role="tab", TAB_MAP shortcuts, uiState.activeTab). Overview recomposed: NEW `opportunity-hero.tsx` («Что выгоднее делать сейчас?» + KPI strip) above a two-column decision grid. Tab set unchanged (15). See STATUS.md + worklog iter-152.)

---

## 1. Layer Diagram

```
+------------------------------------------------------------------+
|                      Browser (Client)                             |
|  React 19, Next.js 16, TypeScript, Tailwind CSS 4                |
|  Tabs (15): Overview | Currencies | Uniques | Exchange | Flips   |
|        Optimizer | Analyst | Storage Value | Speculation           |
|        Circuit | Intraday | Weekly | Mirror/Divine                |
|        Liquid Chain | Watchlist                              |
+------------------------------------------------------------------+
|                     Next.js Proxy Layer                           |
|  /api/poe2/*     → POE2Scout API (server-side fetch + cache)    |
|  /api/flipper/*  → FastAPI Backend (proxy, no business logic)   |
+------------------------------------------------------------------+
|                  Backend Bridge (instrumentation.ts)              |
|  flipper-backend-bridge.ts: manages Python process lifecycle     |
|  Auto-start → Health monitor → Auto-restart → Graceful shutdown |
+------------------------------------------------------------------+
|                     State & Data Layer                            |
|  Zustand store, TanStack React Query 5, poe2api.ts,             |
|  flipper-proxy.ts, cache-prepopulator.ts                         |
+------------------------------------------------------------------+
|                     FastAPI Backend (port 8000)                   |
|  Providers → SnapshotManager → Analytics Pipeline → Stores       |
|  Scorer, Triangular, Portfolio, Anomaly, Forecast, Events        |
+------------------------------------------------------------------+
|                     Data Sources                                  |
|  POE2Scout API (poe2scout.com) + SQLite (historical.db)     |
|  Cloudflare Worker (CORS proxy fallback)                         |
+------------------------------------------------------------------+
```

## 2. Data Flow

### 2.1 Market Data Path (no backend needed)

```
Browser
  → fetchApi("/api/poe2/realms")
  → Next.js route handler (src/app/api/poe2/realms/route.ts)
  → poe2api.ts: fetchFromPoe2Scout("/Realms")
      → Direct API call → poe2scout.com/api/Realms
      ↓ on ECONNRESET/ETIMEDOUT
      → CORS proxy → poe2scout-proxy.workers.dev/api/Realms
      ↓ on failure
      → Stale-while-revalidate cache (in-memory, 30 min TTL)
      ↓ on empty cache
      → Pre-populated snapshot → cache-snapshot.json
  → PascalCase→camelCase transform (except /Realms: snake_case)
  → JSON response to browser
```

### 2.2 Flipper Analytics Path (requires backend)

```
Browser
  → fetchApi("/api/flipper/flips")
  → Next.js proxy route (src/app/api/flipper/flips/route.ts)
  → flipper-proxy.ts: proxyWithFallback("/api/v1/arbitrage/flips")
      → Circuit breaker check (5 failures → open for 15s, exponential to 5min)
      → fetch("http://localhost:8000/api/v1/arbitrage/flips")
      ↓ on 503/502/422
      → Error type classification (backend_offline, insufficient_data, etc.)
      → Graceful UI fallback message
  → FastAPI backend:
      SnapshotManager.get_snapshot()
        → Poe2ScoutProvider.get_exchange_rates()
        → DataSnapshot (TTL-cached, 5 min prices)
      Scorer.score_all(snapshot)
        → FlipOpportunity[] with quantized analysis
      → JSON response (snake_case fields)
  → Next.js proxy: snake_case→camelCase transform
  → JSON response to browser
```

### 2.3 Backend Internal Data Flow

```
Poe2ScoutProvider (httpx AsyncClient)
  → fetch_exchange_rates(league)
  → DataSnapshot (TTL-cached by SnapshotManager) — 9 fields:
      ├── exchange_rates: dict[str, ExchangeRate]   (bid/ask/mid_price)
      ├── currencies: dict[str, dict]               (api_id → raw ByCategory dict)
      ├── currency_metadata: list[CurrencyInfo]
      ├── price_histories: dict[str, list[PricePoint]]
      ├── current_prices: dict[str, float]
      ├── prices_in_base: dict[str, float]           (BFS transitive mid_price)
      ├── tiers: dict[str, CurrencyTier]
      ├── fetched_at: datetime
      └── valid: bool
  (NOTE: `league` lives on SnapshotManager._config, NOT on the dataclass.
   `snapshot_age_seconds` is computed by SnapshotManager from `fetched_at`.)
  → Scorer → FlipOpportunity[] (raw_spread × fill_prob × penalties × phase)
  → Triangular → TriangularCycle[] (Bellman-Ford negative cycles)
  → Portfolio → allocation + correlation matrix (Ledoit-Wolf shrinkage)
  → Anomaly → anomaly indicators (Z-score, MACD, RSI, STL, momentum)
  → PhaseDetector → EARLY/MID/LATE (based on league_start_date)
  → EventManager → active events + scoring penalties

HistoricalStore (SQLite: historical.db) — 5 tables:
  ├── price_snapshots       — periodic snapshot archive (scheduler job 1)
  ├── events                — persisted event flags (dual-write with EventManager)
  ├── market_spreads        — TD-4 (iter 128) per-pair spread persistence
  ├── triangular_cycles    — TD-3 (iter 129) triangular arb cycle persistence
  └── daily_stats           — TD-5 (iter 131) OHLCV daily statistics

PipelineCache (TTL in-memory) — caches expensive analytics computations
DailyStatsCache (LRU + TTL)   — OHLCV daily statistics
↑ Both are now facades over UnifiedCache (unified_cache.py)
ModelStore (disk)              — LightGBM model persistence
```

## 3. Invariants (NEVER VIOLATE)

```
I1.  Frontend NEVER calls FastAPI directly — always through /api/flipper/* proxy
I2.  Backend NEVER calls Next.js — one-directional: backend → POE2Scout
I3.  cache-snapshot.json is READ-ONLY artifact (generated by script)
I4.  All TypeScript types defined in src/lib/types.ts — no duplicates
I5.  config.yaml is the single source of truth for backend parameters
I6.  League names use ShortName format ("runes" not "Runes of Aldur")
I7.  IsCurrent now works for poe2 realm — prefer it when true, else fallback to default_league_value
I8.  PriceLogs are REVERSE chronological — always sort before charting
I9.  Gold fees permanently excluded — do NOT add fee calculations (gold code removed in v1.17+)
I10. npm is the package manager (not pnpm/yarn)
I11. /api/flipper/* routes are pure proxies — no business logic in Next.js handlers
I12. Backend schemas use PascalCase aliases (Python snake_case → serialized PascalCase)
I13. poe2api.ts transforms PascalCase→camelCase (except /Realms: snake_case)
I14. Defensive nullability: backend may omit numeric fields — UI must use ?? 0 / ?.
```

> **NOTE:** Several invariants are currently violated — see [`STATUS.md`](../STATUS.md) for the full list of known issues and refactoring priorities.

## 4. Principles

```
P1.  Config-driven          — no hardcoded values that belong in config.yaml
P2.  Graceful degradation   — every feature works without backend; flipper tabs show offline
P3.  Proxy pattern          — frontend proxies all external API calls (never direct from browser)
P4.  Defensive nullability  — backend may omit fields; UI must handle undefined gracefully
P5.  PascalCase→camelCase   — poe2api.ts transforms POE2Scout responses (except /Realms)
P6.  Dual-write events      — EventManager writes to both in-memory + SQLite
P7.  TTL caching everywhere — SnapshotManager (5 min), PipelineCache, DailyStatsCache
P8.  Circuit breaker        — flipper-proxy.ts: 5 failures → open for 15s (grows exponentially to max 5min)
P9.  Single source of truth — types in types.ts, formulas in Canonical_Formulas.md, config in config.yaml
P10. Read-only artifacts    — cache-snapshot.json is generated, never hand-edited
```

## 5. Key Components

### 5.1 Frontend Key Modules

| Module | Location | Role |
|--------|----------|------|
| `poe2api.ts` | `src/lib/` | Server-side POE2Scout fetcher (cache, retry, proxy fallback, case transform) |
| `flipper-proxy.ts` | `src/lib/` | Proxy helper for /api/flipper/* (circuit breaker, dedup, error types) |
| `types.ts` | `src/lib/` | All shared TypeScript types + fetchApi + formatters + export utils |
| `store.ts` | `src/lib/` | Zustand store (favorites, comparison, alerts, UI state, deferred hydration) |
| `i18n/` | `src/lib/` | 4-locale i18n (en, ru, zh, ko) with pluralization |
| `case-transform.ts` | `src/lib/` | snake_case → camelCase key transformer |
| `cache-prepopulator.ts` | `src/lib/` | Seeds in-memory cache from cache-snapshot.json |
| `technical-indicators.ts` | `src/lib/` | Frontend-side technical indicator calculations |
| `use-prefetch.ts` | `src/hooks/` | Prefetches 4 core queries on league/realm change (exchangePairs, referenceCurrencies, allItems, itemCategories) |

### 5.2 Backend Key Modules

| Module | Location | Role |
|--------|----------|------|
| `Poe2ScoutProvider` | `backend/data/providers/poe2scout.py` | Primary data provider (httpx AsyncClient, semaphore=5, rate_limit_lock, 2 retries on 429) |
| `OfficialTradeProvider` | `backend/data/providers/official.py` | OAuth2 fallback provider (rarely used) |
| `SnapshotManager` | `backend/api/data_snapshot.py` | TTL-cached DataSnapshot with periodic refresh |
| `HistoricalStore` | `backend/data/historical.py` | SQLite store (5 tables: price_snapshots, events, market_spreads, triangular_cycles, daily_stats) |
| `PipelineCache` | `backend/data/pipeline_cache.py` → `unified_cache.py` | TTL-based analytics result cache (facade over UnifiedCache) |
| `DailyStatsCache` | `backend/data/daily_stats_cache.py` → `unified_cache.py` | LRU + TTL OHLCV statistics cache (facade over UnifiedCache) |
| `UnifiedCache` | `backend/data/unified_cache.py` | Shared LRU + stale store, namespace-scoped TTL (Phase 1.2) |
| `ModelStore` | `backend/predictors/model_store.py` | LightGBM model persistence to disk |
| `DataScheduler` | `backend/scheduler.py` | APScheduler: 4 jobs — price_snapshot (30min), event_pruning (15min), model_persistence (30min), daily_stats_refresh (1h, TD-5 iter 131) |
| `Scorer` | `backend/arbitrage/scorer.py` | Opportunity scoring + quantized analysis |
| `TriangularArb` | `backend/arbitrage/triangular.py` | Bellman-Ford negative cycle detection |
| `PortfolioOptimizer` | `backend/arbitrage/portfolio.py` | Risk parity, min-variance, efficient frontier |
| `EventManager` | `backend/economy/events.py` | In-memory + SQLite dual-write event management |
| `PhaseDetector` | `backend/economy/lifecycle.py` | EARLY/MID/LATE league phase detection |
| `TierClassifier` | `backend/economy/tiers.py` | Currency tier classification (configurable boundaries) |
| `BenchmarkEngine` | `backend/economy/benchmarks.py` | Historical benchmark calculations |
| `PriceMomentumTracker` | `backend/economy/momentum.py` | Momentum/volatility/acceleration computation |
| `AnomalyDetector` | `backend/predictors/anomaly.py` | 5-indicator ensemble anomaly detection |
| `TimeSeriesForecaster` | `backend/predictors/time_series.py` | SARIMA + LightGBM forecasting |
| `OptimizerRouter` | `backend/api/routes_optimizer.py` | Bellman-Ford optimal currency conversion path (handles negative weights, see STATUS.md P1-8) |
| `AnalystRouter` | `backend/api/routes_analyst.py` | League analyst summary endpoint |

## 6. Scheduler Jobs

> **Full details:** [`BACKEND_GUIDE.md`](./BACKEND_GUIDE.md) §4 — intervals, configuration, startup resilience.

| Job | Interval | Function |
|-----|----------|----------|
| price_snapshot | 30 min | Fetch current prices + persist to SQLite (`price_snapshots` table) |
| event_pruning | 15 min | Prune expired events from memory + SQLite |
| model_persistence | 30 min | Save LightGBM models to disk |
| daily_stats_refresh | 1 hour | TD-5 (iter 131) — fetch daily OHLCV for top-N items, persist to `daily_stats` table |

## 7. Cache Architecture

> **Full details:** [`BACKEND_GUIDE.md`](./BACKEND_GUIDE.md) §5 — PipelineCache, DailyStatsCache, ModelStore internals.

| Cache | Location | TTL | Key | Storage |
|-------|----------|-----|-----|---------|
| SnapshotManager | `data_snapshot.py` | 5 min (prices) | league name | In-memory DataSnapshot |
| UnifiedCache | `unified_cache.py` | Namespace-scoped | namespace:key | In-memory OrderedDict + LRUDict stale store |
| ├ PipelineCache | `pipeline_cache.py` (facade) | Configurable | endpoint+params | Delegates to UnifiedCache ns="pipeline" |
| └ DailyStatsCache | `daily_stats_cache.py` (facade) | 1 hour | currency+league | Delegates to UnifiedCache ns="daily_stats" |
| poe2api.ts cache | `src/lib/poe2api.ts` | 60s fresh / 30min stale | URL path | In-memory Map (stale-while-revalidate) |
| Circuit breaker (poe2api.ts) | `src/lib/poe2api.ts` | 60s open | — | 3 consecutive failures → open |
| Circuit breaker (flipper-proxy.ts) | `src/lib/flipper-proxy.ts` | 15s initial (grows to 5min) | Backend URL | 5 consecutive failures → open |
| cache-snapshot.json | `src/data/` | Regenerated | — | JSON file (pre-populated) |

## 8. Error Handling & Resilience

### Frontend (poe2api.ts)
- **Circuit breaker:** 3 consecutive failures → open for 60s (`CIRCUIT_BREAKER_THRESHOLD=3`, `CIRCUIT_BREAKER_COOLDOWN=60_000`)
- **Stale-while-revalidate:** fresh TTL = 60s (`CACHE_TTL`); stale data served up to 30 min old (`CACHE_STALE_TTL`) while revalidating
- **CORS proxy fallback:** automatic retry through Cloudflare Worker on ECONNRESET/ETIMEDOUT
- **Pre-populated cache:** `cache-snapshot.json` seeds in-memory cache on startup
- **Dynamic fallback:** last successful API response cached and served when unreachable

### Frontend (flipper-proxy.ts)
- **Circuit breaker:** 5 failures → open for 15s (`FLIPPER_CB_THRESHOLD=5`, `FLIPPER_CB_INITIAL_COOLDOWN=15_000`, exponential backoff to `FLIPPER_CB_MAX_COOLDOWN=300_000`, half-open health probe)
- **Request deduplication:** concurrent identical requests share one in-flight fetch
- **Error type classification:** `backend_offline`, `insufficient_data`, `upstream_error`, etc.
- **Graceful UI:** FlipperBackendStatusCard shows consistent offline/insufficient-data messages

### Backend
- **Startup resilience:** If HistoricalStore/scheduler init fails, app still starts (degraded mode)
- **Non-blocking health check:** `check_provider_health()` runs as background task on startup (asyncio.create_task), does not block the lifespan. 5s timeout per check.
- **Periodic health checks:** Provider reachability cached for 60s
- **Degraded status:** Health endpoint returns `"degraded"` when snapshot exists but provider unreachable
- **CORS proxy fallback:** Backend can also use CORS proxy for POE2Scout API calls

## 9. Frontend Tab Architecture

> **iter 152 navigation note:** the 15 tabs now render in a persistent grouped
> sidebar rail (`src/components/dashboard/dashboard-sidebar.tsx`, desktop lg+,
> groups: Desk / Market / Opportunities / Analytics) instead of a horizontal
> `TabsList` strip; below lg they live in a mobile `Sheet`. Same Radix
> `Tabs` primitives + parent scope — `role="tab"` semantics, TAB_MAP keyboard
> shortcuts (1–0) and `uiState.activeTab` persistence are all unchanged.
> `dashboard-toolbar.tsx` now renders only the action row + category chips.

| Tab | Backend Required | Key Components | Data Source |
|-----|-----------------|----------------|------------|
| Overview | No | opportunity-hero (iter 152), content-pulse-widget, phase-hints-widget, leveling-uniques-widget, market-overview, comparative-chart | /api/poe2/overview, /api/flipper/flips, /api/flipper/content-pulse, /api/flipper/phase-hints, /api/flipper/leveling-uniques |
| Currencies | No | virtual-currency-grid | /api/poe2/currencies |
| Uniques | No | unique-table, candlestick-chart | /api/poe2/uniques |
| Exchange | No | exchange-table, exchange-pair-card | /api/poe2/exchange |
| Flips | Yes | flips-tab, flips-table, flips-detail-dialog | /api/flipper/flips, /api/flipper/triangular |
| Optimizer | Yes | optimizer-tab | /api/flipper/optimizer/path, /api/flipper/optimizer/matrix |
| Analyst | Yes | analyst-tab | /api/flipper/analyst/summary, /api/poe2/analyst-fallback (no backend) |
| Storage Value | Yes | storage-value-tab, storage-value-history-chart | /api/flipper/storage-value/{currency}/history |
| Speculation | Yes | speculation-tab | /api/flipper/speculation, /api/flipper/speculation/backtest |
| Circuit Patterns | Yes | circuit-patterns-tab | /api/flipper/circuit-patterns |
| Intraday Patterns | Yes | intraday-patterns-tab | /api/flipper/intraday-patterns |
| Weekly Patterns | Yes | weekly-patterns-tab | /api/flipper/weekly-patterns |
| Mirror/Divine Arb | Yes | mirror-divine-arb-tab | /api/flipper/mirror-divine-arb |
| Liquid Chain | Yes | liquid-chain-tab | /api/flipper/liquid-chain/{analysis,opportunities} |
| Watchlist | No | watchlist-tab | Local Zustand store |

> **Removed tabs:** `Arbitrage` (removed iter 92, KI-7), `Graph` (removed iter 87), and `Gold Map ROI` (removed iter 149, KI-35) are NO LONGER in `TAB_MAP`. iter 149 verified `src/components/dashboard/dashboard-page.tsx` has 15 entries — see `docs/DATA_FLOW.md` §9 for the canonical Data → Component mapping.

**Detailed data→component mapping:** See [`DATA_FLOW.md`](./DATA_FLOW.md) §9

## 10. Backend Bridge (v1.25)

The Flipper backend is managed by Next.js via the `instrumentation.ts` hook and `src/lib/flipper-backend-bridge.ts` (moved from `scripts/` in iter 105 — see STATUS.md KI-16).

### How It Works

```
Next.js server starts
  → instrumentation.ts: register() called
  → imports flipper-backend-bridge.ts
  → bridge detects platform (Windows vs Unix)
  → bridge detects project root (process.cwd())
  → bridge detects Python (PYTHON_CMD env → .venv → system)
  → bridge execs: <python> -m uvicorn backend.main:app --port 8000
  → bridge monitors /api/v1/health/ping every 45s (ultra-lightweight plain-text "ok" — avoids GIL contention false-positives)
  → if process exits: auto-restart (up to 5 times in 60s)
  → if health check fails 5 consecutive times: kill + auto-restart
  → on Next.js shutdown:
      Windows: taskkill /PID <pid> /T /F
      Unix:    SIGTERM → SIGKILL (5s grace period)
  → all bridge events logged to console (Next.js server log)
```

### Configuration

| Env Var | Default | Description |
|---------|---------|-------------|
| `FLIPPER_BRIDGE_DISABLED` | `false` | Set to `true` to disable bridge |
| `FLIPPER_API_URL` | `http://localhost:8000` | Backend URL for health checks |
| `PYTHON_CMD` | (auto-detect) | Python command — set by start.bat/start.sh to venv path. Bridge checks this before scanning .venv or falling back to system `python` |

### Platform-Specific Behavior

| Platform | Process Kill Method | Notes |
|----------|-------------------|-------|
| Windows | `taskkill /PID <pid> /T /F` via `execSync()` | SIGTERM doesn't work for Python child processes on Windows |
| Unix/macOS | `SIGTERM` → `SIGKILL` (5s grace) | Standard POSIX signal handling |

### Launcher Modes (start.bat / start.sh)

| Flag | Behavior |
|------|----------|
| (default) | Bridge mode — Next.js manages Python process |
| `--no-bridge` | Legacy mode — launcher starts Python separately |
| `--dev` | Dev mode — bridge disabled, uvicorn --reload handles restarts |

### Key Benefits

- **Auto-restart**: If the backend crashes (OOM, unhandled exception), the bridge restarts it
- **No orphaned processes**: When Next.js exits, the Python process is properly terminated (including entire process tree on Windows)
- **Single command**: `start.bat` / `start.sh` handles everything — no separate terminal windows
- **Health monitoring**: Bridge checks `/api/v1/health/ping` every 45 seconds
- **Stuck process detection**: If health check fails 5 consecutive times, bridge kills the process and triggers auto-restart
- **Console logging**: All bridge events written to console (Next.js captures in server log). To persist to a file, redirect output: `npm run start > flipper-bridge.log 2>&1`
- **WebSocket reconnect**: Frontend health polling detects backend restart and reconnects WebSocket automatically

> **Historical note:** `instrumentation.ts:7` comment still mentions `/api/health` (legacy reference). The actual health endpoint used by the bridge is `/api/v1/health/ping` (see `src/lib/flipper-backend-bridge.ts:52`). Doc-only drift in a code comment — not fixed in iter 142 (no source-code changes beyond the KI-31 `.env.example` fix).
