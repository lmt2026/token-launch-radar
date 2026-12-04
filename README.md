[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/lmt2026/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/lmt2026/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# Token Launch Radar

A program that ranks pre-token DeFi protocols by implied value and shows how
to farm each one — built for the make.fun bounty `token-radar-01`.

## What it is

`main.ts` (Node 22, standard library only) reads the sealed DefiLlama
snapshot at `/input/snapshot.json`, scores every pre-token protocol with the
radar-2 model in `lib/model.ts`, and writes:

- `board.json` — the ranked board (all rankable pre-token protocols)
- `data.js` — the dashboard's dataset
- `dashboard/` — the static page (board, detail view, live-token comparison,
  method explainer; sortable and filterable, no network)
- `screenshots/` — board, detail and filtered views
- `dossier.json` — the judge's dossier, built with `vendor/makefun-board.ts`

## The model (radar-2)

Implied value follows from the snapshot's own figures — never from a
hand-written list of names:

```
implied value = TVL × peer multiple × growth factor × maturity factor × breadth factor
```

- **Peer multiple**: the median market-cap / TVL ratio of the live-token
  protocols in the same category (≥ 3 peers, clamped to 0.05×–1.50×);
  categories with too few peers fall back to the global median.
- **Growth factor**: 7-day TVL change, clamped to −50%…+150%, weight 0.40.
- **Maturity factor**: 0.70 + min(age, 1095d) / 1095 × 0.30; unknown age = 365d.
- **Breadth factor**: +2% per extra chain, up to four.

Wrapped, staked and bridged products of a token that already trades (WBTC,
Binance staked ETH, bridges, liquid staking) are set aside, never ranked as
launches — their "token" is the underlying asset. They are listed apart in
the dashboard's method view, with their TVLs, so nothing is hidden.

Every row also carries a 7-step farm plan derived from its own category,
chains, TVL tier and age, with a cost and a time for each step.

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
  implied value, TVL, 7-day change or age; filter by search text, category,
  chain, minimum TVL or watchlist-only; "Show more" pages through the list.
- **Detail** — click any row: key figures, the full value breakdown (base,
  growth, maturity and breadth factors), and the 7-step farm plan with a
  "Copy plan" button; previous/next buttons walk the ranking, Esc goes back.
- **Already trading** — the live-token protocols the model prices against,
  at the market's own values.
- **How it ranks** — the formula, the peer-multiple table the model
  computed, coverage, and the full set-aside list.

Views are hash-routed, so any state links directly: `#detail=<slug>`,
`#view=live`, `#view=method`, `#cat=Dexs`, `#chain=Solana`, `#q=...`,
`#watch=1`, `#sort=implied:desc`, `#min=100000000`.

## Honesty notes

- An implied value is this radar's own claim, not a prediction that a token
  will launch, or when.
- "Records no token" is what the snapshot says; it is not proof a protocol
  has no token.
- A farm plan never promises an airdrop. Never pay to claim.
