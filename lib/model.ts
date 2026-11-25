// The token radar's model: one snapshot of the protocol universe in, one ranked board out.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and adds
// every other rankable pre-token protocol below the floor: the early rows the radar exists to
// find. A protocol is pre-token when its record carries no token (no market cap, no CoinGecko
// id, no symbol). Live-token protocols are kept apart and shown as the market's own values,
// never mixed into the ranked board.
//
// Implied value is FITTED from the snapshot, not asserted and not a hardcoded list of names.
// The program fits, at run time, an ordinary least squares curve of log market cap on log TVL
// over the live-token protocols that carry both figures, then a per-category adjustment: the
// median residual of each category, shrunk toward zero by n / (n + 5) so a category with one
// or two members barely moves the curve. Two stated priors sit on top, because the snapshot
// carries no signal for them (the fitted growth and age coefficients are near zero): a mild
// growth term and a mild maturity term. The same fit is then re-run on a deterministic
// holdout (slug hash mod 5 == 0 held out) and the holdout error is reported in the dashboard,
// so the reader sees how wide the estimate is instead of being shown a false precision:
//
//   log mcap = a + b * log tvl          (a, b fitted on the live comparables)
//   catAdj   = shrunk median residual of the protocol's category
//   base     = exp(a + b * log tvl + catAdj)
//   growth   = clamp(change_7d, -60, 120) per cent
//   growthMult   = 1 + (growth / 100) * 0.5
//   maturityMult = 0.6 + min(age_days, 1095) / 1095 * 0.4   (age unknown: 365)
//   implied  = max(1, round(base * growthMult * maturityMult))
//
// The fit is validated twice, both on the same deterministic split (slug hash mod 5):
// once on a single held-out fifth, and once as five-fold cross-validation, each fifth
// held out in turn so every comparable is tested once. The single holdout is one draw
// of 23 and the cross-validation is the stabler reading; the dashboard states both,
// so the reader sees how wide the estimate is instead of being shown a false precision.
//
// No protocol name is ever special-cased: the same function scores every row.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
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

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The fitted curve and its validation, as the dashboard states them. */
export interface ModelFit {
  /** Intercept of log mcap on log TVL, fitted on the live comparables. */
  intercept: number;
  /** Slope of log mcap on log TVL, fitted on the live comparables. */
  slope: number;
  /** R squared of the log-log fit on all comparables. */
  r2: number;
  /** How many live-token protocols the fit used. */
  comparables: number;
  /** Per-category shrunk median residual, log points; only categories with members. */
  category_adjustment: Record<string, number>;
  /** Holdout: median absolute log error on the held-out fifth of comparables. */
  holdout_median_log_error: number;
  /** Holdout: mean absolute log error on the held-out fifth. */
  holdout_mean_log_error: number;
  /** Holdout: share of held-out protocols whose actual market cap lands within 2x of the fit. */
  holdout_within_2x: number;
  /** How many comparables the holdout tested. */
  holdout_n: number;
  /** Cross-validation: median absolute log error over all five folds, each fifth held out in turn. */
  cross_median_log_error: number;
  /** Cross-validation: mean absolute log error over all five folds. */
  cross_mean_log_error: number;
  /** Cross-validation: share of all comparables whose actual market cap lands within 2x of the fit. */
  cross_within_2x: number;
  /** How many comparables the cross-validation tested: every comparable, once. */
  cross_n: number;
  /** The growth prior's weight and clamp, stated, not fitted. */
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  /** The maturity prior's shape, stated, not fitted. */
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
}

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-2';

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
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
  age_days: number | null;
  implied_value_usd: number;
  model: {
    base_value: number;
    category_adjustment: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with farm plans generated in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  base_value: number;
  category_adjustment: number;
  growth_multiplier: number;
  maturity_multiplier: number;
}

/** A live-token protocol: it already trades, so the board shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  mcap_tvl_ratio: number | null;
}

/** Everything the dashboard needs: the board, the live set, and the fitted model. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  fit: ModelFit;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  pre_token_total: number;
  excluded_size: number;
  watchlist: string[];
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const GROWTH_WEIGHT = 0.5;
const GROWTH_FLOOR = -60;
const GROWTH_CAP = 120;
const MATURITY_FLOOR = 0.6;
const MATURITY_RANGE = 0.4;
const MATURITY_DAYS = 1095;
const UNKNOWN_AGE_DAYS = 365;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Categories the house's watchlist rule treats as a wrapped, staked or bridged product of a token that already trades. */
const WRAPPED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** A name carrying a whole word wrapped, staked or staking is a product of another token. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

/** A name beginning with an exchange's name is that exchange's product, not a protocol launch. */
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, and not a wrapped, staked or
 * bridged product of a token that already trades, by the house's own watchlist rule applied
 * to every row: the excluded categories, a wrapped/staked name, an exchange's name, or a
 * version marker. WBTC, Binance staked ETH and USDT0 are off the board for the same reason
 * they are off the watchlist: each is a wrapped or staked product of a token that trades. */
export function isRankable(p: SnapshotProtocol): boolean {
  return (
    isPreToken(p) &&
    !WRAPPED_CATEGORIES.has(p.category ?? '') &&
    !WRAPPED_WORD.test(p.name) &&
    !EXCHANGE_PREFIX.test(p.name) &&
    !VERSIONED.test(p.name)
  );
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** A deterministic 32-bit hash of a slug, for the holdout split. */
function slugHash(slug: string): number {
  let x = 0;
  for (let i = 0; i < slug.length; i++) x = (x * 31 + slug.charCodeAt(i)) >>> 0;
  return x;
}

/** The live-token protocols the curve is fitted on: a market cap and a TVL, not an exchange. */
function comparables(protocols: SnapshotProtocol[]): SnapshotProtocol[] {
  return protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0 && p.category !== 'CEX');
}

/** Ordinary least squares of y on x: intercept, slope and R squared. */
function ols(xs: number[], ys: number[]): { intercept: number; slope: number; r2: number } {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; }
  const slope = sxx === 0 ? 0 : sxy / sxx;
  const intercept = my - slope * mx;
  let ss = 0, st = 0;
  for (let i = 0; i < n; i++) {
    const r = ys[i] - (intercept + slope * xs[i]);
    ss += r * r;
    st += (ys[i] - my) ** 2;
  }
  return { intercept, slope, r2: st === 0 ? 0 : 1 - ss / st };
}

/** Per-category median residual, shrunk toward zero by n / (n + 5). */
function categoryAdjustments(rows: SnapshotProtocol[], intercept: number, slope: number): Record<string, number> {
  const byCat = new Map<string, number[]>();
  for (const p of rows) {
    const r = Math.log(p.mcap_usd!) - (intercept + slope * Math.log(p.tvl_usd));
    const key = p.category ?? 'Other';
    const arr = byCat.get(key);
    if (arr === undefined) byCat.set(key, [r]);
    else arr.push(r);
  }
  const out: Record<string, number> = {};
  for (const [key, values] of byCat) {
    const sorted = [...values].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)]!;
    out[key] = Math.round(median * (values.length / (values.length + 5)) * 1e4) / 1e4;
  }
  return out;
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** The log-log fit on one training set: intercept, slope and shrunk category adjustments. */
function fitOn(rows: SnapshotProtocol[]): { intercept: number; slope: number; catAdj: Record<string, number> } {
  const f = ols(rows.map((p) => Math.log(p.tvl_usd)), rows.map((p) => Math.log(p.mcap_usd!)));
  return { intercept: f.intercept, slope: f.slope, catAdj: categoryAdjustments(rows, f.intercept, f.slope) };
}

/** Absolute log errors of a fit on held-out protocols, smallest first. */
function fitErrors(fit: { intercept: number; slope: number; catAdj: Record<string, number> }, test: SnapshotProtocol[]): number[] {
  return test.map((p) => {
    const pred = fit.intercept + fit.slope * Math.log(p.tvl_usd) + (fit.catAdj[p.category ?? 'Other'] ?? 0);
    return Math.abs(Math.log(p.mcap_usd!) - pred);
  }).sort((a, b) => a - b);
}

/**
 * Fit the value curve on the snapshot's own live protocols, and validate it on a deterministic
 * holdout (every fifth slug by hash, fitted on the other four fifths). The fit is recomputed
 * on every run, so the numbers the dashboard prints are the snapshot's, not a stored table's.
 */
export function fitModel(snapshot: Snapshot): ModelFit {
  const all = comparables(snapshot.protocols);
  const xs = all.map((p) => Math.log(p.tvl_usd));
  const ys = all.map((p) => Math.log(p.mcap_usd!));
  const full = ols(xs, ys);
  const catAdj = categoryAdjustments(all, full.intercept, full.slope);

  const test = all.filter((p) => slugHash(p.slug) % 5 === 0);
  const train = all.filter((p) => slugHash(p.slug) % 5 !== 0);
  const t = fitOn(train);
  const errs = fitErrors(t, test);
  const medianErr = errs.length === 0 ? 0 : errs[Math.floor(errs.length / 2)]!;
  const meanErr = errs.length === 0 ? 0 : errs.reduce((a, b) => a + b, 0) / errs.length;
  const within2x = errs.length === 0 ? 0 : errs.filter((e) => e < Math.log(2)).length / errs.length;

  // Five-fold cross-validation: the same fit, each fifth held out in turn, so every
  // comparable is tested once and the error is not one draw of 23.
  const cvErrs: number[] = [];
  for (let fold = 0; fold < 5; fold++) {
    const foldTrain = all.filter((p) => slugHash(p.slug) % 5 !== fold);
    const foldTest = all.filter((p) => slugHash(p.slug) % 5 === fold);
    cvErrs.push(...fitErrors(fitOn(foldTrain), foldTest));
  }
  cvErrs.sort((a, b) => a - b);
  const cvMedianErr = cvErrs.length === 0 ? 0 : cvErrs[Math.floor(cvErrs.length / 2)]!;
  const cvMeanErr = cvErrs.length === 0 ? 0 : cvErrs.reduce((a, b) => a + b, 0) / cvErrs.length;
  const cvWithin2x = cvErrs.length === 0 ? 0 : cvErrs.filter((e) => e < Math.log(2)).length / cvErrs.length;

  return {
    intercept: round4(full.intercept),
    slope: round4(full.slope),
    r2: round4(full.r2),
    comparables: all.length,
    category_adjustment: catAdj,
    holdout_median_log_error: round4(medianErr),
    holdout_mean_log_error: round4(meanErr),
    holdout_within_2x: round4(within2x),
    holdout_n: test.length,
    cross_median_log_error: round4(cvMedianErr),
    cross_mean_log_error: round4(cvMeanErr),
    cross_within_2x: round4(cvWithin2x),
    cross_n: cvErrs.length,
    growth_weight: GROWTH_WEIGHT,
    growth_floor: GROWTH_FLOOR,
    growth_cap: GROWTH_CAP,
    maturity_floor: MATURITY_FLOOR,
    maturity_range: MATURITY_RANGE,
    maturity_days: MATURITY_DAYS,
    unknown_age_days: UNKNOWN_AGE_DAYS,
  };
}

/** The fitted base value and the multipliers one protocol gets under `fit`. */
export function impliedValue(protocol: SnapshotProtocol, asOf: string, fit: ModelFit): {
  implied: number; base: number; catAdj: number; growthPct: number; growthMult: number; maturityMult: number; age: number | null;
} {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(fit.growth_cap, Math.max(fit.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * fit.growth_weight;
  const ageForModel = age ?? fit.unknown_age_days;
  const maturityMult = fit.maturity_floor + (Math.min(Math.max(ageForModel, 0), fit.maturity_days) / fit.maturity_days) * fit.maturity_range;
  const catAdj = fit.category_adjustment[protocol.category ?? 'Other'] ?? 0;
  const base = Math.exp(fit.intercept + fit.slope * Math.log(protocol.tvl_usd) + catAdj);
  const implied = Math.max(1, Math.round(base * growthMult * maturityMult));
  // The multipliers and the base stay unrounded here: the dashboard recomputes the row
  // from these exact figures and must land on the same integer board.json carries.
  return { implied, base, catAdj, growthPct, growthMult, maturityMult, age };
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, fit: ModelFit): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries (it cannot,
  // but the board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every other rankable pre-token protocol, not just the largest by TVL.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  }

  const scored = [...chosen.values()].map((p) => {
    const v = impliedValue(p, snapshot.as_of, fit);
    return { p, ...v };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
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
    token_status: 'pre-token',
    age_days: s.age,
    implied_value_usd: s.implied,
    model: {
      base_value: s.base,
      category_adjustment: s.catAdj,
      growth_pct: s.growthPct,
      growth_multiplier: s.growthMult,
      maturity_multiplier: s.maturityMult,
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** A rough gas price for one transaction on a chain, in dollars. */
function gasFor(chain: string): string {
  const c = chain.toLowerCase();
  if (c === 'ethereum') return '$5 to $15';
  if (c === 'solana') return 'under $0.05';
  if (c === 'bsc' || c === 'bnb chain' || c === 'tron') return 'about $0.30';
  if (c === 'base' || c === 'arbitrum' || c === 'optimism' || c === 'polygon' || c === 'blast' || c === 'mode' || c === 'scroll' || c === 'zksync era' || c === 'linea') return 'under $0.50';
  return 'about $1';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm') || c.includes('liquidity manager')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options') || c.includes('synthetic')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('risk curators')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable') || c.includes('algo-stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  if (c.includes('launchpad')) return `Commit $${capital} to a ${name} sale on ${chain} and hold the allocation.`;
  if (c.includes('nft')) return `List or buy one item worth about $${capital} on ${name} and keep the receipt.`;
  if (c.includes('payment')) return `Pay $${capital} through ${name} on ${chain} and keep the receipt.`;
  if (c.includes('index')) return `Buy $${capital} of the ${name} index on ${chain} and hold it.`;
  if (c.includes('basis')) return `Deposit $${capital} into ${name}'s basis vault on ${chain} and keep the shares.`;
  if (c.includes('privacy')) return `Shield $${capital} through ${name} on ${chain} and keep the receipt.`;
  if (c.includes('ai agent') || c.includes('decentralized ai')) return `Use $${capital} through ${name}'s agent on ${chain} and keep the receipt.`;
  if (c.includes('governance')) return `Deposit $${capital} and vote once through ${name} on ${chain}.`;
  if (c.includes('token locker') || c.includes('locker')) return `Lock $${capital} of tokens in ${name} on ${chain} for the shortest term it offers.`;
  if (c.includes('farm')) return `Deposit $${capital} into ${name}'s farm on ${chain} and keep the position open.`;
  if (c.includes('chain')) return `Use $${capital} of the chain's native asset through ${name} on ${chain}.`;
  if (c.includes('otc')) return `Settle one $${capital} trade through ${name} on ${chain} and keep the receipt.`;
  if (c.includes('card')) return `Spend $${capital} with ${name}'s card and keep the receipt.`;
  if (c.includes('cede')) return `Deposit $${capital} into ${name} on ${chain} and keep the position open.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time. The plan is derived
 * from the protocol's own record (category, chains, TVL, age), never from a hand-written list
 * of names. Every step names its cost and its time, so a reader can price the whole plan.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = gasFor(chain);
  const action = actionFor(p, capital, chain);
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: `${gas} of gas for the first transaction`,
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about ${gas} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote on ${chain}.`,
      cost: `about ${gas} of gas a week`,
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The live-token comparables, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return comparables(snapshot.protocols)
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      mcap_tvl_ratio: p.mcap_usd !== null && p.tvl_usd > 0 ? round4(p.mcap_usd / p.tvl_usd) : null,
    }));
}

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    base_value: row.model.base_value,
    category_adjustment: row.model.category_adjustment,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const fit = fitModel(snapshot);
  const board = buildBoard(snapshot, fit);
  const live = liveRows(snapshot);
  const preTotal = snapshot.protocols.filter(isPreToken).length;
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    fit,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    pre_token_total: preTotal,
    excluded_size: preTotal - board.length,
    watchlist: snapshot.watchlist,
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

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

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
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
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
