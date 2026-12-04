[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/lmt2026/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/lmt2026/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# Token Launch Radar

A program that ranks pre-token DeFi protocols by implied value and shows how
to farm each one — built for the make.fun bounty `token-radar-01`.

## What it is

`main.ts` (Node 22, standard library only) reads the sealed DefiLlama
snapshot at `/input/snapshot.json`, scores every pre-token protocol with the
radar-3 model in `lib/model.ts`, and writes:

- `board.json` — the ranked board (all rankable pre-token protocols)
- `data.js` — the dashboard's dataset
- `dashboard/` — the static page (board, movers, detail view, live-token
  comparison, the full 758-protocol ledger, method explainer; sortable and
  filterable, no network)
- `screenshots/` — board, detail and filtered views
- `dossier.json` — the judge's dossier, built with `vendor/makefun-board.ts`

## The model (radar-3)

Implied value is a fitted size curve, not a hand-picked multiple:

```
log10(market cap) = 3.02 + 0.52 × log10(TVL)
implied value = 10 ^ (3.02 + 0.52 × log10(TVL))
```

The curve is fitted by least squares on the 128 live tokens in the snapshot
that carry a usable market cap (R² 0.19, residual spread 0.90 in log10), and
every row carries the 90% interval the spread implies (about ×30 either way:
treat the point as an order of magnitude, not a price).

Every other candidate term was fitted and scored on the same two held-out
tests — a hash split (every fifth slug held out) and a walk-forward split
(fitted on the older half by listing age, tested on the newer half) — against
a flat median-multiple baseline. A term is kept only if it beats the size
curve on both splits:

| term | hash miss | walk miss | kept? |
| --- | --- | --- | --- |
| size curve | ×3.48 | ×3.74 | yes |
| flat median multiple | ×4.33 | ×3.92 | baseline |
| 7-day growth (±10% cap) | ×3.75 | ×3.54 | no |
| log age | ×3.86 | ×4.24 | no |
| category multiple (shrunk) | ×3.67 | ×4.56 | no |

So growth does not move the value — it moves the momentum tag and the
movers view. Age does not move the value — it moves the launch odds. The
category multiple does not move the value — the peer table is market context,
and each detail view shows the row's nearest priced peers in its category.

Launch odds come from the peers' own record: a Weibull survival curve over
protocol age, fitted to all 645 dated protocols (shape 0.80, scale 2.75
years, held-out Brier 0.22). The shape is below 1, so the hazard falls with
age — an old protocol with no token is less likely to launch in the next two
years than a young one. Expected value is implied × odds.

Wrapped, staked and bridged products of a token that already trades (WBTC,
Binance staked ETH, bridges, liquid staking) are set aside, never ranked as
launches — their "token" is the underlying asset. They are listed apart in
the dashboard's ledger, with their TVLs, so nothing is hidden. Every one of
the snapshot's 758 protocols sits in one of four named lanes — 197 ranked,
416 already trading, 134 set aside, 11 versioned pools — and the ledger view
lists all of them.

Every row also carries an 8-step farm plan derived from its own category,
chains, TVL and age, with a cost and a time for each step. The plan is
costed on its own chain's gas tier (Ethereum about $8 a transaction,
rollups about $0.30, Solana about $0.05, other chains about $0.50 — tiers,
not quotes), plus the carry on the capital at 4% a year while it sits. The
verdict comes from the quartiles of the break-even share across the board —
the slice of the token supply a farmer would need for the plan to pay for
itself: the cheapest quarter is Farm, the dearest quarter Pricey, the rest
Thin.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path to snapshot.json>
```

Then open `out/dashboard/index.html` in a browser (it reads `out/data.js`
beside it) and check it:

```sh
node <kit>/cli/makefun.mjs check --kit <kit> --repo . --transcripts transcripts.tar.gz
```

## The dashboard

- **Board** — all ranked protocols, sortable by rank, name, category,
  implied value, expected value, odds, TVL, 7-day change or age; filter by
  search text, category, chain, minimum TVL or watchlist-only; momentum tags
  and farm verdicts on every row; "Show more" pages through the list. The
  top strip accounts for all 758 protocols and prints the model check.
- **Movers** — the ten fastest risers and ten fastest fallers by 7-day TVL.
- **Already trading** — the live-token peers at the market's own value.
- **Ledger** — every protocol in the snapshot in one of four named lanes.
- **Detail** — per protocol: implied value, expected value, odds, 90%
  interval, peer confidence, nearest priced peers, risk flags, the value
  breakdown, and the 8-step costed farm plan with its verdict.
- **How it ranks** — the fitted curve, both held-out tests, the dropped
  terms, the odds model, the peer table, the verdict rule and the coverage.
