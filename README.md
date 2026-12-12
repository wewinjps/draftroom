# DraftRoom

**A Fearless-draft war room for League of Legends coaches.** Run the series, watch the champion
pool shrink game by game, and scout the opponent from real 2026 pro match records — in one screen,
with every number carrying its sample size.

Built for the **Cloud9 x JetBrains: Sky's The Limit Hackathon 2026** — Category 2 (LoL: Macro
Scouting & Draft Management System).

**Live app:** https://wewinjps.github.io/draftroom/
**Demo video (87s):** https://youtu.be/zBDOpdkzfTQ
**Data:** 738 games · 290 matches · 51 teams · 2026-01-24 → 2026-10-16 (Leaguepedia)

![Draft board](docs/draft.png)

## The problem

Fearless Draft turned draft preparation into series preparation. In the 2026 rulebook a champion
picked in any game of a match is gone for the rest of that match, for both teams
(LEC 2026 Rulebook v3.1 §6.9.1). We measured what that costs: across 738 real games, the average
series reaches game 3 with **30 champions already locked** and game 5 with **50**.

A coach therefore needs three things on one screen, and usually has them in three places:

1. **What the opponent does** — bans they spend, first-pick signatures, role pools, how their picks
   change once Fearless takes their comfort champions away.
2. **What the pool allows** — who is left, what is already gone, and what their game-3 list will look
   like before the series starts.
3. **A one-page brief** the players can take into the room.

DraftRoom is those three things, driven by one dataset.

## What it does

| View | What you get |
|---|---|
| **Draft board** | The real pro draft order (bans ABABAB · picks ABBAAB · bans BABA · picks BAAB), both sides, five bans per team, Fearless locks carried across games, live pool of what is still available, and a searchable champion list annotated with how *this opponent* uses each champion. |
| **Opponent scout** | Ban priority, what opponents ban against them, role-by-role pools, game-1 vs game-3+ pick lists, head-to-head record with the actual picks, and a talk track where every sentence cites its sample. |
| **Pool & model** | Measured Fearless depletion per game, the champion meta table for the whole sample, and the projection model with its cross-validated numbers and calibration — plus what the draft data *cannot* predict. |
| **Prep sheet** | The printable brief: snapshot, ban plan, role pools, Fearless plan, talking points, draft-day checklist. |

![Opponent scout](docs/scouting.png)

## What is real, and what is not

This is the part most scouting tools fudge, so it is explicit here.

- **Every number is computed from the dataset in this repository.** No estimates, no placeholders.
  `data/dataset.json` and `data/games.json` are produced by `data-pipeline/build_dataset.py` from
  Leaguepedia records pulled by the two fetch scripts.
- **Sample size travels with the number.** Each table header shows `n=…`; the champion pool shows
  pick rates over the same 738 games.
- **The projection is a team-strength baseline, and the app says so.** A logistic regression on team
  season win rate reaches AUC 0.738 (5-fold CV, folds split by match). Draft-only features reach
  AUC 0.447 on the same games — no better than a coin flip. So the percentage is labelled as a
  baseline, draft signals are shown as descriptive edges, and the diagnostic is printed in the UI
  rather than hidden.
- **Fearless rules are cited, not invented.** §6.9.1 (lock rule) and §7.8.6 (draft order) of the LEC
  2026 Rulebook, referenced at the top of `src/rules.js`.

## Run it

No build step, no framework, no account. The app is static files plus two JSON documents.

```bash
git clone https://github.com/wewinjps/draftroom.git
cd draftroom
python3 -m http.server 8080
# open http://localhost:8080
```

Rebuild the dataset (network access to Leaguepedia's Cargo API required):

```bash
cd data-pipeline
python3 fetch_leaguepedia.py     # Cloud9 history (2026 rows are used)
python3 fetch_opponents.py       # 2026 games for their opponents
python3 build_dataset.py         # writes ../data/dataset.json + ../data/games.json
```

## Tests

```bash
node --test tests/logic.test.mjs
```

Five tests over the pure logic: draft order shape, side perspective, Fearless lock accumulation,
team indexing, and the baseline model's neutral case. The suite was written by JetBrains Junie
during the build — see [TOOLING.md](TOOLING.md). The legacy parser test is at `tests/parse.test.js`.

## How it fits together

```
data-pipeline/     fetch (Leaguepedia Cargo API) → build_dataset.py → data/*.json
src/rules.js       draft order + Fearless locks (cites the rulebook)
src/store.js       series state, persistence, URL parameters (?our=Cloud9&opp=Team%20Liquid&bo=5)
src/analytics.js   team profiles, head-to-head, champion intel, talking points
src/model.js       team baseline + draft edges (kept separate on purpose)
src/views/         draft board · scout · pool & model · prep sheet
```

## Limits and next steps

- The sample is 2026 LCS/LCK/LEC plus Cloud9's international games. A production build would pull the
  current split daily and cache it per patch.
- No player-level identity in the data yet, so role pools are champion-based, not player-based. GRID
  telemetry would add player attribution and, for Category 1, map coordinates.
- Ban order is not in the source records, so the tool never claims "they open on X" — only frequency.
- Everything runs client-side; a coach's own notes could be layered on top without a server.

## Legal

Not endorsed by Riot Games. Champion names are used as plain-text data identifiers for a
non-commercial coaching tool; the project bundles no Riot artwork, logos, or game assets.
Riot Games and League of Legends are trademarks of Riot Games, Inc. Match records come from
Leaguepedia under CC BY-SA 3.0 — see [NOTICE.md](NOTICE.md).

MIT licensed — see [LICENSE](LICENSE).
