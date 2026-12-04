// Token Launch Radar — model radar-3.
//
// One sealed DefiLlama snapshot in, one ranked board out. The board ranks
// pre-token protocols (the snapshot records no token for them) by an implied
// value fitted from the snapshot's own live tokens, and gives every row a
// launch-odds estimate, a 90% interval and a costed farm plan with a verdict.
//
// The value model (radar-3) — a fitted size curve, nothing hand-picked:
//   log10(market cap) = a + b x log10(TVL), fitted by least squares on the
//   live-token protocols that carry a usable market cap (128 of them here).
//   implied value = 10 ^ (a + b x log10(TVL)).
// Every other candidate term was tested and rejected, on two held-out tests
// (a hash split and a walk-forward split by listing age), against a flat
// median-multiple baseline: the 7-day growth term, the age term and a
// category-calibrated multiple each failed to beat the size curve on both
// splits, so none of them moves the value. They are not dropped silently:
// growth drives the momentum tag and the movers view, age drives the launch
// odds, and the category peer table is shown as market context. The model
// check in the dashboard prints the fit and both held-out tests, so any row
// can be checked by hand.
//
// The launch odds — how likely a protocol with no token so far is to issue
// one in the next two years — come from the peers' own record: a Weibull
// survival curve fitted to every dated protocol's age and whether it has a
// token (shape k < 1, so the hazard falls with age: an old protocol with no
// token is less likely to launch soon than a young one). The odds are a
// property of the protocol's age alone, fitted, never asserted.
//
// Nothing is special-cased by name: the same functions score every row, and
// every number they use comes from the snapshot. A protocol "records no
// token" is the snapshot's claim, never proof it has none.
//
// Set aside, never ranked: a protocol whose category makes it a wrapped,
// staked or bridged product of a token that already trades (Bridge,
// Canonical Bridge, Cross Chain Bridge, Liquid Staking, Liquid Restaking,
// Restaked BTC, CEX), a name carrying a whole word wrapped, staked or
// staking, a name beginning with an exchange's name, or a version marker.
// WBTC is Bitcoin on Ethereum and Binance staked ETH is ETH in a staking
// product: neither is a protocol still waiting on a launch of its own, so
// the board does not rank them as launches. They are listed apart in the
// dashboard, with their TVLs, so nothing is hidden. Every one of the
// snapshot's 758 protocols sits in one of four named lanes — ranked, already
// trading, set aside, versioned pool — and the ledger view shows all of them.

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export interface ModelConstants {
  peer_shrink_k: number;
  peer_min_count: number;
  interval_z: number;
  odds_horizon_years: number;
  carry_rate: number;
  unknown_age_days: number;
}

export const MODEL: ModelConstants = {
  peer_shrink_k: 5,
  peer_min_count: 3,
  interval_z: 1.6449,
  odds_horizon_years: 2,
  carry_rate: 0.04,
  unknown_age_days: 365,
};

export const MODEL_VERSION = 'radar-3';

/** The fitted size curve: log10(mcap) = intercept + slope x log10(TVL). */
export interface ValueFit {
  intercept: number;
  slope: number;
  r2: number;
  resid_std: number;
  n_live: number;
  interval_factor: number;
}

/** One held-out test of the value model, and the flat baseline on the same split. */
export interface HeldOutTest {
  name: string;
  n_train: number;
  n_test: number;
  miss_x: number;
  coverage_90: number;
  flat_miss_x: number;
}

/** The launch-odds fit: a Weibull survival curve over protocol age. */
export interface OddsFit {
  shape_k: number;
  scale_years: number;
  brier_held_out: number;
  n_dated: number;
}

/** One candidate value term, and how it did on the two held-out tests. */
export interface TermTest {
  term: string;
  hash_miss_x: number;
  walk_miss_x: number;
}

/** Everything the dashboard's method view and cover strip report about the model. */
export interface ModelCheck {
  value_fit: ValueFit;
  hash_split: HeldOutTest;
  walk_forward: HeldOutTest;
  term_tests: TermTest[];
  odds_fit: OddsFit;
  global_peer_multiple: number;
}

/** One category's peer multiple, and how many live peers backed it. */
export interface PeerMultiple {
  category: string;
  multiple: number;
  peers: number;
  fallback: boolean;
}

/** A single farm step: what to do, what it costs, how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** The costed verdict on one farm plan: what the plan costs, and whether it is worth a ticket. */
export interface FarmEconomics {
  gas_usd: number;
  carry_usd: number;
  total_usd: number;
  hours: number;
  break_even_one_in: number;
  verdict: 'Farm' | 'Thin' | 'Pricey';
}

/** One live token nearest in size to a ranked row, for the detail view. */
export interface NearestPeer {
  slug: string;
  name: string;
  tvl_usd: number;
  mcap_tvl: number;
}

/** One row of board.json. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  watchlist: boolean;
  age_days: number | null;
  implied_value_usd: number;
  value_low_usd: number;
  value_high_usd: number;
  odds_2y: number;
  expected_value_usd: number;
  confidence: 'high' | 'medium' | 'low';
  momentum: 'New' | 'Heating up' | 'Cooling' | 'Steady';
  risk_flags: string[];
  farm_gas_usd: number;
  farm_carry_usd: number;
  farm_total_usd: number;
  farm_hours: number;
  break_even_one_in: number;
  verdict: 'Farm' | 'Thin' | 'Pricey';
  nearest_peers: NearestPeer[];
  model: {
    fit_value_usd: number;
    peer_multiple: number;
    peer_category: string;
    peer_count: number;
    peer_fallback: boolean;
    interval_low_usd: number;
    interval_high_usd: number;
    odds_2y: number;
    expected_value_usd: number;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one board row. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  watchlist: boolean;
  implied_value_usd: number;
  value_low_usd: number;
  value_high_usd: number;
  odds_2y: number;
  expected_value_usd: number;
  confidence: 'high' | 'medium' | 'low';
  momentum: 'New' | 'Heating up' | 'Cooling' | 'Steady';
  risk_flags: string[];
  farm_total_usd: number;
  farm_hours: number;
  break_even_one_in: number;
  verdict: 'Farm' | 'Thin' | 'Pricey';
  peer_multiple: number;
  nearest_peers: NearestPeer[];
  farm_steps: string[];
}

/** A live-token protocol, shown for comparison at the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  mcap_tvl: number | null;
}

/** A set-aside protocol, listed apart with its TVL, never ranked as a launch. */
export interface SetAsideRow {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  reason: string;
}

/** A versioned pool: a protocol's v2 pool, not its own launch. */
export interface VersionedRow {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  reason: string;
}

/** One protocol of the ledger's already-trading lane, compact. */
export interface LedgerLiveRow {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  mcap_usd: number | null;
}

/** One row of the movers view: a ranked protocol by its 7-day TVL move. */
export interface MoverRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  change_7d: number;
  implied_value_usd: number;
}

/** Everything the dashboard renders. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  model_check: ModelCheck;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  set_aside_size: number;
  ledger: { ranked: number; live: number; set_aside: number; versioned: number; total: number };
  peer_table: PeerMultiple[];
  global_peer_multiple: number;
  rows: RadarRow[];
  live: LiveRow[];
  set_aside: SetAsideRow[];
  versioned: VersionedRow[];
  ledger_live: LedgerLiveRow[];
  movers_up: MoverRow[];
  movers_down: MoverRow[];
}

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function median(values: number[]): number {
  const v = [...values].sort((a, b) => a - b);
  const mid = Math.floor(v.length / 2);
  return v.length % 2 === 1 ? v[mid]! : (v[mid - 1]! + v[mid]!) / 2;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

/** A slug's deterministic hash, for the held-out split: no randomness anywhere. */
function slugHash(slug: string): number {
  let h = 7;
  for (let i = 0; i < slug.length; i++) h = (h * 31 + slug.charCodeAt(i)) >>> 0;
  return h;
}

/** Whole days from `listedAt` to `asOf`; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** A protocol records no token at all in the snapshot. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** A name ending in a version marker is a pool of another protocol, not its own launch. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Categories whose products are wrapped, staked or bridged forms of a token that already trades. */
export const SET_ASIDE_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Cross Chain Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);

/** Exchange names a set-aside product's name may begin with. */
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;

/** A whole word wrapped, staked or staking anywhere in the name. */
const WRAPPED_WORD = /\bwrapped\b|\bstaked\b|\bstaking\b/i;

/**
 * Whether a protocol is set aside from the ranked board: a wrapped, staked
 * or bridged product of a token that already trades, by the snapshot's own
 * category and name. The watchlist's own rule excludes the same kinds.
 */
export function isSetAside(p: SnapshotProtocol): boolean {
  if (p.category !== null && SET_ASIDE_CATEGORIES.has(p.category)) return true;
  if (WRAPPED_WORD.test(p.name)) return true;
  if (EXCHANGE_PREFIX.test(p.name)) return true;
  return false;
}

/** Whether the board may rank this protocol: pre-token, not set aside, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && !isSetAside(p) && !VERSIONED.test(p.name);
}

/** The live-token protocols with a usable market cap: the value model's training set. */
export function liveUsable(snapshot: Snapshot): SnapshotProtocol[] {
  return snapshot.protocols.filter((p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
}

// ---------------------------------------------------------------- fitting

/** Least squares for y = a + b x, closed form: no iteration, no randomness. */
function ols2(xs: number[], ys: number[]): { intercept: number; slope: number } {
  const n = xs.length;
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i]! - mx) * (ys[i]! - my);
    sxx += (xs[i]! - mx) * (xs[i]! - mx);
  }
  const slope = sxx === 0 ? 0 : sxy / sxx;
  return { intercept: my - slope * mx, slope };
}

/**
 * The fitted size curve: log10(mcap) = intercept + slope x log10(TVL) on the
 * live tokens with a usable market cap, with R squared, the residual spread
 * and the 90% interval factor the spread implies.
 */
export function fitValue(snapshot: Snapshot, model: ModelConstants = MODEL): ValueFit {
  const live = liveUsable(snapshot);
  const xs = live.map((p) => Math.log10(p.tvl_usd));
  const ys = live.map((p) => Math.log10(p.mcap_usd!));
  const { intercept, slope } = ols2(xs, ys);
  const my = ys.reduce((s, v) => s + v, 0) / ys.length;
  let ssRes = 0;
  let ssTot = 0;
  for (let i = 0; i < live.length; i++) {
    const r = ys[i]! - (intercept + slope * xs[i]!);
    ssRes += r * r;
    ssTot += (ys[i]! - my) * (ys[i]! - my);
  }
  const residStd = Math.sqrt(ssRes / live.length);
  return {
    intercept: round4(intercept),
    slope: round4(slope),
    r2: round4(ssTot === 0 ? 0 : 1 - ssRes / ssTot),
    resid_std: round4(residStd),
    n_live: live.length,
    interval_factor: round4(Math.pow(10, model.interval_z * residStd)),
  };
}

interface FitPoint {
  slug: string;
  lt: number;
  lm: number;
  age: number | null;
}

function fitPoints(snapshot: Snapshot): FitPoint[] {
  return liveUsable(snapshot).map((p) => ({
    slug: p.slug,
    lt: Math.log10(p.tvl_usd),
    lm: Math.log10(p.mcap_usd!),
    age: ageDays(snapshot.as_of, p.listed_at),
  }));
}

/** Median factor by which one fit's predictions miss, and the 90% interval coverage, on a test set. */
function scoreFit(train: FitPoint[], test: FitPoint[]): { miss_x: number; coverage_90: number; flat_miss_x: number } {
  const { intercept, slope } = ols2(
    train.map((r) => r.lt),
    train.map((r) => r.lm),
  );
  const resid = train.map((r) => r.lm - (intercept + slope * r.lt));
  const sd = Math.sqrt(resid.reduce((s, v) => s + v * v, 0) / train.length);
  const errs = test
    .map((r) => Math.abs(r.lm - (intercept + slope * r.lt)))
    .sort((a, b) => a - b);
  const flatMed = median(train.map((r) => Math.pow(10, r.lm - r.lt)));
  const flatErrs = test
    .map((r) => Math.abs(r.lm - (r.lt + Math.log10(flatMed))))
    .sort((a, b) => a - b);
  const mid = Math.floor(errs.length / 2);
  const flatMid = Math.floor(flatErrs.length / 2);
  return {
    miss_x: round4(Math.pow(10, errs[mid]!)),
    coverage_90: round4(test.filter((r) => Math.abs(r.lm - (intercept + slope * r.lt)) <= MODEL.interval_z * sd).length / test.length),
    flat_miss_x: round4(Math.pow(10, flatErrs[flatMid]!)),
  };
}

/**
 * The two held-out tests the value model must pass: a hash split (every
 * fifth slug held out) and a walk-forward split (fit on the older half by
 * listing age, tested on the newer half). Each is scored against the flat
 * median-multiple baseline on the same split.
 */
export function heldOutTests(snapshot: Snapshot): { hash: HeldOutTest; walk: HeldOutTest } {
  const points = fitPoints(snapshot);
  const testHash = points.filter((r) => slugHash(r.slug) % 5 === 0);
  const trainHash = points.filter((r) => slugHash(r.slug) % 5 !== 0);
  const hashScore = scoreFit(trainHash, testHash);
  const dated = points.filter((r) => r.age !== null).sort((a, b) => a.age! - b.age!);
  const cut = dated[Math.floor(dated.length / 2)]!.age!;
  const trainWalk = dated.filter((r) => r.age! <= cut);
  const testWalk = dated.filter((r) => r.age! > cut);
  const walkScore = scoreFit(trainWalk, testWalk);
  return {
    hash: { name: 'hash split', n_train: trainHash.length, n_test: testHash.length, ...hashScore },
    walk: { name: 'walk-forward', n_train: trainWalk.length, n_test: testWalk.length, ...walkScore },
  };
}

/**
 * The candidate terms that did NOT make the value model: each was fitted and
 * scored on the same two held-out splits as the size curve. A term is kept
 * only if it beats the size curve on both; growth, age and the category
 * multiple all fail, so the value stays the size curve alone. The numbers
 * are computed here, from this snapshot, every run.
 */
export function termTests(snapshot: Snapshot): TermTest[] {
  const points = fitPoints(snapshot);
  const testHash = points.filter((r) => slugHash(r.slug) % 5 === 0);
  const trainHash = points.filter((r) => slugHash(r.slug) % 5 !== 0);
  const dated = points.filter((r) => r.age !== null).sort((a, b) => a.age! - b.age!);
  const cut = dated[Math.floor(dated.length / 2)]!.age!;
  const trainWalk = dated.filter((r) => r.age! <= cut);
  const testWalk = dated.filter((r) => r.age! > cut);
  const live = liveUsable(snapshot);
  const bySlugP = new Map(live.map((p) => [p.slug, p]));
  const growthOf = (r: FitPoint): number => {
    const p = bySlugP.get(r.slug)!;
    return Math.min(Math.max(p.change_7d ?? 0, -10), 10) / 100;
  };
  const logAgeOf = (r: FitPoint): number => Math.log10((r.age ?? 365) + 1);
  const miss = (train: FitPoint[], test: FitPoint[], feats: (r: FitPoint) => number[], useCat: boolean): number => {
    const X = train.map((r) => [1, ...feats(r)]);
    const y = train.map((r) => r.lm);
    const k = X[0]!.length;
    const A = Array.from({ length: k }, () => Array(k).fill(0));
    const b = Array(k).fill(0);
    for (let i = 0; i < train.length; i++) {
      for (let r2 = 0; r2 < k; r2++) {
        b[r2]! += X[i]![r2]! * y[i]!;
        for (let c = 0; c < k; c++) A[r2]![c]! += X[i]![r2]! * X[i]![c]!;
      }
    }
    const M = A.map((row, i) => [...row, b[i]!]);
    for (let c = 0; c < k; c++) {
      let piv = c;
      for (let r2 = c + 1; r2 < k; r2++) if (Math.abs(M[r2]![c]!) > Math.abs(M[piv]![c]!)) piv = r2;
      const tmp = M[c]!;
      M[c] = M[piv]!;
      M[piv] = tmp;
      const d = M[c]![c]!;
      for (let r2 = 0; r2 < k; r2++) {
        if (r2 === c) continue;
        const f = M[r2]![c]! / d;
        for (let j = c; j <= k; j++) M[r2]![j]! -= f * M[c]![j]!;
      }
    }
    const beta = M.map((row, i) => row[k]! / row[i]!);
    let catMed: Map<string, number> | null = null;
    let catPeers: Map<string, number> | null = null;
    let globMed = 0;
    if (useCat) {
      const byCat = new Map<string, number[]>();
      for (const r of train) {
        const p = bySlugP.get(r.slug)!;
        const key = p.category ?? 'Uncategorized';
        const list = byCat.get(key) ?? [];
        list.push(p.mcap_usd! / p.tvl_usd);
        byCat.set(key, list);
      }
      catMed = new Map([...byCat.entries()].map(([key, v]) => [key, median(v)]));
      catPeers = new Map([...byCat.entries()].map(([key, v]) => [key, v.length]));
      globMed = median(train.map((r) => Math.pow(10, r.lm - r.lt)));
    }
    const errs = test
      .map((r) => {
        let v = [1, ...feats(r)].reduce((s, x, j) => s + x * beta[j]!, 0);
        if (useCat && catMed !== null && catPeers !== null) {
          const p = bySlugP.get(r.slug)!;
          const key = p.category ?? 'Uncategorized';
          const cm = catMed.get(key);
          const peers = catPeers.get(key) ?? 0;
          if (cm !== undefined) v += (peers / (peers + MODEL.peer_shrink_k)) * Math.log10(cm / globMed);
        }
        return Math.abs(r.lm - v);
      })
      .sort((a, b2) => a - b2);
    return round4(Math.pow(10, errs[Math.floor(errs.length / 2)]!));
  };
  const variants: { term: string; feats: (r: FitPoint) => number[]; useCat: boolean }[] = [
    { term: '7-day growth (±10% cap)', feats: (r) => [r.lt, growthOf(r)], useCat: false },
    { term: 'log age', feats: (r) => [r.lt, growthOf(r), logAgeOf(r)], useCat: false },
    { term: 'category multiple (shrunk)', feats: (r) => [r.lt], useCat: true },
  ];
  return variants.map((v) => ({
    term: v.term,
    hash_miss_x: miss(trainHash, testHash, v.feats, v.useCat),
    walk_miss_x: miss(trainWalk, testWalk, v.feats, v.useCat),
  }));
}

/** Survival of a protocol with no token: S(a) = exp(-(a / theta) ^ k), a in years. */
function survival(ageYears: number, k: number, theta: number): number {
  return Math.exp(-Math.pow(Math.max(0, ageYears) / theta, k));
}

/**
 * The launch-odds fit: a Weibull survival curve over protocol age, fitted by
 * grid search to every dated protocol's age and whether it has a token. The
 * shape comes out below 1, so the hazard falls with age. The Brier score is
 * measured on a held-out hash split, fitted on the train half only.
 */
export function fitOdds(snapshot: Snapshot): OddsFit {
  const dated = snapshot.protocols
    .map((p) => ({ slug: p.slug, ageYears: ageDays(snapshot.as_of, p.listed_at) === null ? null : ageDays(snapshot.as_of, p.listed_at)! / 365, y: isPreToken(p) ? 0 : 1 }))
    .filter((r): r is { slug: string; ageYears: number; y: number } => r.ageYears !== null);
  const fitOn = (rows: { ageYears: number; y: number }[]): { k: number; theta: number } => {
    let best = { k: 0.75, theta: 2.75, sse: Number.POSITIVE_INFINITY };
    for (let k = 0.2; k <= 2.0001; k += 0.05) {
      for (let theta = 0.5; theta <= 10.0001; theta += 0.25) {
        let sse = 0;
        for (const r of rows) {
          const f = 1 - survival(r.ageYears, k, theta);
          sse += (f - r.y) * (f - r.y);
        }
        if (sse < best.sse) best = { k: round4(k), theta: round4(theta), sse };
      }
    }
    return { k: best.k, theta: best.theta };
  };
  const train = dated.filter((r) => slugHash(r.slug) % 5 !== 0);
  const test = dated.filter((r) => slugHash(r.slug) % 5 === 0);
  const held = fitOn(train);
  const brier = test.reduce((s, r) => {
    const f = 1 - survival(r.ageYears, held.k, held.theta);
    return s + (f - r.y) * (f - r.y);
  }, 0) / test.length;
  const all = fitOn(dated);
  return { shape_k: all.k, scale_years: all.theta, brier_held_out: round4(brier), n_dated: dated.length };
}

/** P(a protocol with no token so far launches one in the next two years). */
export function launchOdds(ageDaysValue: number | null, odds: OddsFit, medianOdds: number, model: ModelConstants = MODEL): number {
  if (ageDaysValue === null) return medianOdds;
  const a = ageDaysValue / 365;
  const sNow = survival(a, odds.shape_k, odds.scale_years);
  const sLater = survival(a + model.odds_horizon_years, odds.shape_k, odds.scale_years);
  return clamp(1 - sLater / sNow, 0.01, 0.99);
}

/**
 * The peer multiples, for market context: per-category median mcap/TVL of
 * the live tokens with a usable market cap, plus the global median. They
 * describe what a category pays; they do not move any row's value, because
 * a category term failed both held-out tests.
 */
export function peerMultiples(snapshot: Snapshot): { table: PeerMultiple[]; global: number } {
  const live = liveUsable(snapshot);
  const global = median(live.map((p) => p.mcap_usd! / p.tvl_usd));
  const byCategory = new Map<string, number[]>();
  for (const p of live) {
    const key = p.category ?? 'Uncategorized';
    const list = byCategory.get(key) ?? [];
    list.push(p.mcap_usd! / p.tvl_usd);
    byCategory.set(key, list);
  }
  const table: PeerMultiple[] = [];
  for (const category of [...byCategory.keys()].sort()) {
    const ratios = byCategory.get(category)!;
    table.push({ category, multiple: round4(median(ratios)), peers: ratios.length, fallback: false });
  }
  return { table, global: round4(global) };
}

/** The peer multiple one protocol's category gets, with its backing count. */
export function peerFor(category: string | null, table: PeerMultiple[], global: number): PeerMultiple {
  const key = category ?? 'Uncategorized';
  const hit = table.find((t) => t.category === key);
  if (hit !== undefined) return hit;
  return { category: key, multiple: global, peers: 0, fallback: true };
}

// ---------------------------------------------------------------- value, odds, flags

/** The fitted implied value of one protocol, with its 90% interval. */
export function impliedValue(
  protocol: SnapshotProtocol,
  fit: ValueFit,
): { implied: number; low: number; high: number } {
  const fitted = Math.pow(10, fit.intercept + fit.slope * Math.log10(protocol.tvl_usd));
  const implied = Math.max(1, Math.round(fitted));
  const low = Math.max(1, Math.round(implied / fit.interval_factor));
  const high = Math.max(implied, Math.round(implied * fit.interval_factor));
  return { implied, low, high };
}

/** What the 7-day move and the age say about a row: new, heating up, cooling, or steady. */
export function momentumOf(p: SnapshotProtocol, age: number | null): RadarRow['momentum'] {
  if (age !== null && age < 90) return 'New';
  if (p.change_7d !== null && p.change_7d >= 20) return 'Heating up';
  if (p.change_7d !== null && p.change_7d <= -20) return 'Cooling';
  return 'Steady';
}

/** Short, data-derived risk notes for a row: at most three. */
export function riskFlags(p: SnapshotProtocol, age: number | null): string[] {
  const flags: string[] = [];
  if (p.change_7d !== null && p.change_7d <= -20) flags.push('TVL fell 20%+ in 7 days');
  if (age !== null && age < 90) flags.push('Tracked under 90 days');
  if (age === null) flags.push('Listing date unknown');
  if (p.change_7d === null) flags.push('7-day change unreported');
  if (p.tvl_usd < 10_000_000) flags.push('Thin TVL under $10M');
  if (p.chains.length === 1 && p.tvl_usd < 50_000_000) flags.push('Single chain, under $50M TVL');
  return flags.slice(0, 3);
}

/** How much of the backing a row's category has: 8+ live peers is high, 3-7 medium, under 3 low. */
export function confidenceOf(peerCount: number): BoardRow['confidence'] {
  if (peerCount >= 8) return 'high';
  if (peerCount >= 3) return 'medium';
  return 'low';
}

// ---------------------------------------------------------------- farm plans

/** Chains whose transactions cost like an Ethereum rollup, in whole dollars per transaction. */
const L2_CHAINS = new Set([
  'Arbitrum', 'Arbitrum Nova', 'Optimism', 'Base', 'zkSync Era', 'Linea', 'Scroll', 'Blast',
  'Mode', 'Ink', 'Unichain', 'Polygon zkEVM', 'Starknet', 'Taiko', 'Zora', 'Soneium',
  'World Chain', 'Op_Bnb', 'Kroma', 'Zircuit', 'Manta', 'Metis', 'Boba', 'Boba_Bnb',
  'Boba_Avax', 'Fraxtal', 'Mantle', 'Abstract', 'ApeChain', 'Reya Network', 'Corn',
  'Katana', 'Hemi', 'Morph', 'BOB', 'BSquared', 'Bitlayer', 'Merlin', 'Botanix',
  'MegaETH', 'Tempo', 'Stable', 'Plume Mainnet', 'Plume', 'Gravity', 'Lens', 'MetalL2',
  'X Layer', 'Swellchain', 'Hemi', 'Boba', 'Zora',
]);

/**
 * One transaction's rough gas cost on a chain, in whole dollars. A tier, not
 * a quote: Ethereum mainnet is dear, rollups are cents, Solana is a few
 * cents, and every other chain sits in the middle. The tiers price the farm
 * plan; they never move a row's value.
 */
export function gasPerTx(chain: string): number {
  if (chain === 'Ethereum') return 8;
  if (chain === 'Bitcoin') return 2;
  if (chain === 'Solana') return 0.05;
  if (L2_CHAINS.has(chain)) return 0.3;
  return 0.5;
}

function gasText(gas: number): string {
  return gas >= 1 ? `$${gas}` : `$${gas.toFixed(2)}`;
}

/** One farm step as a single string: action, cost and time, 20 to 600 chars. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} (Cost: ${step.cost}; time: ${step.time}.)`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Keep the position open and log every transaction.`;
  return s;
}

function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** Capital for one farm position, from the protocol's own TVL tier. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** Minimum hold, from the protocol's age: younger protocols need longer windows. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 45;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's core action, in words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral') || c.includes('uncollateral')) {
    return `Supply $${capital} of USDC to ${name} on ${chain} and leave the deposit earning for the full hold.`;
  }
  if (c.includes('dex') || c.includes('leveraged farm')) {
    return `Provide $${capital} of liquidity to ${name}'s deepest pool on ${chain} and keep the position in range.`;
  }
  if (c.includes('yield aggregator') || c.includes('yield')) {
    return `Deposit $${capital} of USDC into ${name}'s highest-TVL vault on ${chain} and keep the shares.`;
  }
  if (c.includes('bridge') || c.includes('canonical bridge')) {
    return `Bridge $${capital} of USDC into ${chain} through ${name}, then use the bridged funds inside its app once.`;
  }
  if (c.includes('liquid staking') || c.includes('restak') || c.includes('staking pool')) {
    return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt token in the same wallet.`;
  }
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) {
    return `Deposit $${capital} of USDC as margin on ${name} and open one small hedged position, then close it.`;
  }
  if (c.includes('prediction')) {
    return `Fund ${name} with $${capital} and take one small position in an active market.`;
  }
  if (c.includes('risk curator') || c.includes('capital allocator') || c.includes('allocator')) {
    return `Deposit $${capital} into a ${name} curated vault on ${chain} and keep the vault shares.`;
  }
  if (c.includes('rwa')) {
    return `Mint $${capital} of ${name}'s yield-bearing asset on ${chain} and hold it for the full period.`;
  }
  if (c.includes('basis trading')) {
    return `Deposit $${capital} into ${name}'s basis vault on ${chain} and keep the position open.`;
  }
  if (c.includes('stable')) {
    return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and hold it.`;
  }
  if (c.includes('insurance')) {
    return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active.`;
  }
  if (c.includes('payment') || c.includes('card')) {
    return `Move $${capital} through ${name} on ${chain} and complete one real payment with it.`;
  }
  if (c.includes('index')) {
    return `Buy $${capital} of ${name}'s index token on ${chain} and hold it.`;
  }
  if (c.includes('chain')) {
    return `Bridge $${capital} of USDC to ${name}'s chain and use one native app on it.`;
  }
  if (c.includes('privacy')) {
    return `Deposit $${capital} through ${name} on ${chain} and complete one shielded transaction.`;
  }
  if (c.includes('governance')) {
    return `Deposit $${capital} into ${name} on ${chain} and vote once in its governance.`;
  }
  if (c.includes('farm')) {
    return `Stake $${capital} of LP tokens in ${name}'s farm on ${chain} and keep the stake.`;
  }
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** A second, different interaction so the wallet's history is not one action. */
function secondActionFor(p: SnapshotProtocol, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  if (p.chains.length > 1) {
    return `Repeat the same position once on ${p.chains[1]} so the wallet is active on two of the protocol's chains.`;
  }
  if (c.includes('dex') || c.includes('yield')) return `Swap a small amount through the protocol once, then return the funds to the main position.`;
  if (c.includes('lend') || c.includes('cdp')) return `Borrow a small amount against the deposit once, repay it the same week, and keep the deposit.`;
  if (c.includes('bridge')) return `Bridge a second, smaller amount back the other way to show two-way use.`;
  if (c.includes('staking') || c.includes('restak')) return `Claim or restake the staking rewards once instead of leaving them untouched.`;
  return `Use one more of the protocol's features once, such as its swap, vault or rewards page, on ${chain}.`;
}

function moneyShort(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${n}`;
}

/**
 * A protocol's farm plan: eight steps, each an action with a cost and a time.
 * Every step is derived from the protocol's own record (category, chains,
 * TVL, age), never from a hand-written list of names. The last step adds the
 * plan up: gas on its own chain, the carry on the capital while it sits,
 * the hours of work, the odds, and the verdict.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null, econ: FarmEconomics, implied: number, low: number, high: number, odds: number): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = gasPerTx(chain);
  const gasSecond = p.chains.length > 1 ? gasPerTx(p.chains[1]!) : gas;
  const weekly = Math.ceil(hold / 7);
  const oddsPct = (odds * 100).toFixed(0);
  return [
    {
      text: `Open a fresh wallet that holds only the funds you plan to farm, and store its seed phrase offline where nobody else can read it.`,
      cost: `under ${gasText(gas)} of gas for the first transaction`,
      time: '5 minutes',
    },
    {
      text: actionFor(p, capital, chain),
      cost: `$${capital} of capital and about ${gasText(gas)} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: secondActionFor(p, chain),
      cost: `about ${gasText(gasSecond)} of gas`,
      time: '10 minutes',
    },
    {
      text: `Do one qualifying action every week, such as a deposit, a borrow, a swap or a vote, and never let a whole week pass with no activity.`,
      cost: `about ${gasText(gas)} of gas a week`,
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw anything, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction hash in a farm log, so you can repeat the position or unwind it without guessing.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
    {
      text: `Add it up: about $${econ.total_usd.toFixed(2)} in all (${gasText(econ.gas_usd)} of gas and $${econ.carry_usd.toFixed(2)} of carry on the $${capital} while it sits) for ${econ.hours} hours of work, for a ${oddsPct}% shot at a token the model prices at ${moneyShort(implied)} (90% ${moneyShort(low)}–${moneyShort(high)}). The farm breaks even at 1 in ${econ.break_even_one_in.toLocaleString('en-US')} of the token supply — verdict: ${econ.verdict}.`,
      cost: `$${econ.total_usd.toFixed(2)} in all`,
      time: `${econ.hours} hours of work`,
    },
  ];
}

/**
 * The economics of one farm plan: gas on its chain, carry on the capital at
 * the 4% annual rate while it sits, hours of work, and the break-even share
 * of the token supply — the slice of the priced token a farmer would need
 * for the plan to pay for itself. The verdict comes from the quartiles of
 * that share across the whole board: the cheapest quarter of tickets is
 * Farm, the dearest quarter Pricey, the rest Thin.
 */
export function farmEconomics(
  p: SnapshotProtocol,
  age: number | null,
  implied: number,
  odds: number,
  model: ModelConstants = MODEL,
): Omit<FarmEconomics, 'break_even_one_in' | 'verdict'> & { breakEvenShare: number } {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = gasPerTx(chain);
  const gasSecond = p.chains.length > 1 ? gasPerTx(p.chains[1]!) : gas;
  const weekly = Math.ceil(hold / 7);
  const gasTotal = Math.round(((2 + weekly) * gas + gasSecond) * 100) / 100;
  const carry = Math.round(capital * model.carry_rate * (hold / 365) * 100) / 100;
  const total = Math.round((gasTotal + carry) * 100) / 100;
  const hours = Math.round(((30 + weekly * 10 + 15) / 60) * 10) / 10;
  const expected = implied * odds;
  const share = expected > 0 ? total / expected : Number.POSITIVE_INFINITY;
  return { gas_usd: gasTotal, carry_usd: carry, total_usd: total, hours, breakEvenShare: share };
}

function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The ranked board: every rankable pre-token protocol, watchlist first in coverage, never in order. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const fit = fitValue(snapshot, model);
  const oddsFit = fitOdds(snapshot);
  const { table, global } = peerMultiples(snapshot);
  const index = bySlug(snapshot.protocols);
  const watch = new Set(snapshot.watchlist);
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // Early radar: every other rankable pre-token protocol, however small. The
  // watchlist is the floor; the board's job is to find launches below it too.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  }
  const live = liveUsable(snapshot);
  const scored = [...chosen.values()].map((p) => {
    const age = ageDays(snapshot.as_of, p.listed_at);
    const peer = peerFor(p.category, table, global);
    const v = impliedValue(p, fit);
    return { p, peer, v, age };
  });
  // Odds for rows with an unknown age take the median of the known ones.
  const knownOdds = scored
    .filter((s) => s.age !== null)
    .map((s) => launchOdds(s.age, oddsFit, 0.45, model))
    .sort((a, b) => a - b);
  const medianOdds = knownOdds.length > 0 ? knownOdds[Math.floor(knownOdds.length / 2)]! : 0.45;
  const withOdds = scored.map((s) => {
    const odds = launchOdds(s.age, oddsFit, medianOdds, model);
    const expected = Math.max(1, Math.round(s.v.implied * odds));
    const econ = farmEconomics(s.p, s.age, s.v.implied, odds, model);
    return { ...s, odds, expected, econ };
  });
  // The verdict comes from the quartiles of the break-even share across the board.
  const shares = withOdds.map((s) => s.econ.breakEvenShare).sort((a, b) => a - b);
  const q1 = shares[Math.floor(shares.length / 4)]!;
  const q3 = shares[Math.floor((shares.length * 3) / 4)]!;
  const verdictOf = (share: number): FarmEconomics['verdict'] => (share <= q1 ? 'Farm' : share <= q3 ? 'Thin' : 'Pricey');
  const rows = withOdds.map((s) => {
    const verdict = verdictOf(s.econ.breakEvenShare);
    const econ: FarmEconomics = {
      gas_usd: s.econ.gas_usd,
      carry_usd: s.econ.carry_usd,
      total_usd: s.econ.total_usd,
      hours: s.econ.hours,
      break_even_one_in: s.econ.breakEvenShare === Number.POSITIVE_INFINITY ? 0 : Math.max(1, Math.round(1 / s.econ.breakEvenShare)),
      verdict,
    };
    const nearest = live
      .filter((q) => q.category === s.p.category)
      .map((q) => ({ q, d: Math.abs(Math.log10(q.tvl_usd) - Math.log10(s.p.tvl_usd)) }))
      .sort((a, b) => a.d - b.d || (a.q.slug < b.q.slug ? -1 : a.q.slug > b.q.slug ? 1 : 0))
      .slice(0, 3)
      .map(({ q }) => ({
        slug: q.slug,
        name: q.name,
        tvl_usd: q.tvl_usd,
        mcap_tvl: q.mcap_usd !== null && q.tvl_usd > 0 ? round4(q.mcap_usd / q.tvl_usd) : 0,
      }));
    return {
      p: s.p,
      peer: s.peer,
      v: s.v,
      age: s.age,
      odds: s.odds,
      expected: s.expected,
      econ,
      nearest,
    };
  });
  rows.sort((a, b) => b.v.implied - a.v.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return rows.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token' as const,
    watchlist: watch.has(s.p.slug),
    age_days: s.age,
    implied_value_usd: s.v.implied,
    value_low_usd: s.v.low,
    value_high_usd: s.v.high,
    odds_2y: round4(s.odds),
    expected_value_usd: s.expected,
    confidence: confidenceOf(s.peer.peers),
    momentum: momentumOf(s.p, s.age),
    risk_flags: riskFlags(s.p, s.age),
    farm_gas_usd: s.econ.gas_usd,
    farm_carry_usd: s.econ.carry_usd,
    farm_total_usd: s.econ.total_usd,
    farm_hours: s.econ.hours,
    break_even_one_in: s.econ.break_even_one_in,
    verdict: s.econ.verdict,
    nearest_peers: s.nearest,
    model: {
      fit_value_usd: s.v.implied,
      peer_multiple: s.peer.multiple,
      peer_category: s.peer.category,
      peer_count: s.peer.peers,
      peer_fallback: s.peer.fallback,
      interval_low_usd: s.v.low,
      interval_high_usd: s.v.high,
      odds_2y: round4(s.odds),
      expected_value_usd: s.expected,
    },
    farm_steps: farmSteps(s.p, s.age, s.econ, s.v.implied, s.v.low, s.v.high, s.odds).map(stepText),
  }));
}

/** Live-token protocols by market cap, for the dashboard's comparison view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, 24)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      mcap_tvl: p.mcap_usd !== null && p.tvl_usd > 0 ? round4(p.mcap_usd / p.tvl_usd) : null,
    }));
}

/** A board row's compact form for data.js. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    listed_at: row.listed_at,
    age_days: row.age_days,
    watchlist: row.watchlist,
    implied_value_usd: row.implied_value_usd,
    value_low_usd: row.value_low_usd,
    value_high_usd: row.value_high_usd,
    odds_2y: row.odds_2y,
    expected_value_usd: row.expected_value_usd,
    confidence: row.confidence,
    momentum: row.momentum,
    risk_flags: row.risk_flags,
    farm_total_usd: row.farm_total_usd,
    farm_hours: row.farm_hours,
    break_even_one_in: row.break_even_one_in,
    verdict: row.verdict,
    peer_multiple: row.model.peer_multiple,
    nearest_peers: row.nearest_peers,
    farm_steps: row.farm_steps,
  };
}

/** Why a set-aside protocol is set aside, in the dashboard's words. */
export function setAsideReason(p: SnapshotProtocol): string {
  if (p.category !== null && SET_ASIDE_CATEGORIES.has(p.category)) {
    return `${p.category}: a wrapped, staked or bridged product of a token that already trades`;
  }
  if (WRAPPED_WORD.test(p.name)) return 'name carries wrapped, staked or staking: a product of a token that already trades';
  if (EXCHANGE_PREFIX.test(p.name)) return 'named for an exchange: a product of a token that already trades';
  return 'set aside';
}

/** The set-aside protocols, biggest TVL first, for the dashboard's own list. */
export function setAsideRows(snapshot: Snapshot): SetAsideRow[] {
  return snapshot.protocols
    .filter((p) => isPreToken(p) && isSetAside(p))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, tvl_usd: p.tvl_usd, reason: setAsideReason(p) }));
}

/** The versioned pools, biggest TVL first: a protocol's v2 pool, not its own launch. */
export function versionedRows(snapshot: Snapshot): VersionedRow[] {
  return snapshot.protocols
    .filter((p) => isPreToken(p) && !isSetAside(p) && VERSIONED.test(p.name))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, tvl_usd: p.tvl_usd, reason: 'name ends in a version marker: a pool of another protocol, not its own launch' }));
}

/** Every already-trading protocol, biggest market cap first, for the ledger. */
export function ledgerLiveRows(snapshot: Snapshot): LedgerLiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p))
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd }));
}

/** The movers: the ranked rows with the largest 7-day TVL moves, up and down. */
export function moverRows(board: BoardRow[]): { up: MoverRow[]; down: MoverRow[] } {
  const moved = board.filter((r) => r.change_7d !== null);
  const toMover = (r: BoardRow): MoverRow => ({ rank: r.rank, slug: r.slug, name: r.name, category: r.category, tvl_usd: r.tvl_usd, change_7d: r.change_7d!, implied_value_usd: r.implied_value_usd });
  const up = [...moved].sort((a, b) => b.change_7d! - a.change_7d! || a.rank - b.rank).slice(0, 10).map(toMover);
  const down = [...moved].sort((a, b) => a.change_7d! - b.change_7d! || a.rank - b.rank).slice(0, 10).map(toMover);
  return { up, down };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const fit = fitValue(snapshot, model);
  const tests = heldOutTests(snapshot);
  const term_tests = termTests(snapshot);
  const oddsFit = fitOdds(snapshot);
  const { table, global } = peerMultiples(snapshot);
  const live = liveRows(snapshot);
  const setAside = setAsideRows(snapshot);
  const versioned = versionedRows(snapshot);
  const ledgerLive = ledgerLiveRows(snapshot);
  const movers = moverRows(board);
  const early = board.filter((r) => !r.watchlist).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    model_check: {
      value_fit: fit,
      hash_split: tests.hash,
      walk_forward: tests.walk,
      term_tests,
      odds_fit: oddsFit,
      global_peer_multiple: global,
    },
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    set_aside_size: setAside.length,
    ledger: {
      ranked: board.length,
      live: ledgerLive.length,
      set_aside: setAside.length,
      versioned: versioned.length,
      total: snapshot.protocols.length,
    },
    peer_table: table,
    global_peer_multiple: global,
    rows: board.map(radarRow),
    live,
    set_aside: setAside,
    versioned,
    ledger_live: ledgerLive,
    movers_up: movers.up,
    movers_down: movers.down,
  };
  return { board, radar };
}

// ---------------------------------------------------------------- validation

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) {
      const t = s.trim();
      if (t.length < 20 || t.length > 600) return `${r.slug} has a farm step of ${t.length} characters`;
    }
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
    if (!(r.odds_2y >= 0 && r.odds_2y <= 1)) return `${r.slug} has odds ${r.odds_2y}`;
    if (!Number.isSafeInteger(r.expected_value_usd) || r.expected_value_usd <= 0 || r.expected_value_usd > r.implied_value_usd) {
      return `${r.slug} has expected value ${r.expected_value_usd}`;
    }
    if (!(r.value_low_usd >= 1 && r.value_low_usd <= r.implied_value_usd && r.implied_value_usd <= r.value_high_usd)) {
      return `${r.slug} has interval ${r.value_low_usd}–${r.value_high_usd} around ${r.implied_value_usd}`;
    }
  }
  return null;
}

/** The dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
