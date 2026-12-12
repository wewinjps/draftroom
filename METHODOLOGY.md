# METHODOLOGY

How the dataset was built, what was measured, and what the model can honestly claim.

## 1. Question

Category questions are concrete — "what pick/ban tendencies repeat for this opponent", "how does their
draft change in a Fearless game 3". A tool that answers them has to survive two tests: the numbers must
come from real matches, and the Fearless part must reflect the 2026 rule, not a guess about it.

## 2. Data

| Item | Value |
|---|---|
| Source | Leaguepedia (League of Legends Esports Wiki) — `PicksAndBansS7` + `ScoreboardGames`, via the Cargo API |
| Scope | 2026 LCS, LCK and LEC, plus Cloud9's international games and, for each 2026 opponent, their 2026 season |
| Games | 738 |
| Matches | 290 |
| Teams | 51 |
| Date range | 2026-01-24 → 2026-10-16 |
| Patches | 26.04 – 26.20 (as recorded per game) |
| Champion names | Riot Data Dragon 16.24.1, names only (no artwork) |

Recorded per game: both teams, side, game number in the match, winner, picks with role, bans, date,
patch, tournament. Games without five recorded picks per side or a decisive winner were dropped rather
than patched — the builder counts what it drops.

Fields absent from the source are absent from the tool: there is **no ban order** and **no player
identity** in `PicksAndBansS7`. Both are handled by not claiming them (see §5).

## 3. Fearless rules, cited

From the LEC 2026 Official Rulebook v3.1:

- §6.9.1 — "Champions that get selected to be played in any Game of a Match become restricted from
  being selected again by any Player for the remainder of a Match, regardless of which side selected
  it."
- §7.8.6 — draft order: "Bans: ABABAB Picks: ABBAAB Bans: BABA Picks: BAAB".

`src/rules.js` implements exactly these two rules; the Fearless lock set is the union of both teams'
picks from earlier games of the same match, and bans reset every game.

## 4. What was measured

- **Pool depletion** (measured, not modelled): for every series in the sample, the number of champions
  already locked when game *n* starts. Across 248 series reaching game 2, 141 reaching game 3, 44
  reaching game 4 and 15 reaching game 5, the averages are 20.0 / 30.0 / 40.0 / 50.0 champions locked —
  ten per game played, exactly as the rule implies, which is also a useful check that the pipeline and
  the rule agree.
- **Team profiles**: bans made, bans suffered, picks, first-pick frequency, picks by role, game-1 vs
  game-3+ pick lists, side split, head-to-head with the actual pick lists.
- **Champion meta**: pick rate, ban rate (counted once per game, from both teams' ban lists), win rate,
  role split.

All rates are printed with their denominator in the UI. Ban rate is per game; pick rate is picks per
game across the sample.

## 5. The projection model, and its honest limit

Two questions were tested separately before anything was shown to a coach.

**Q1: does team strength predict results?** Yes. Logistic regression on the difference in season win
rate (leave-one-game-out within each team) gives:

| Metric | Value |
|---|---|
| AUC | 0.738 |
| Log loss | 0.608 |
| Accuracy | 66.4% |
| n | 738 |
| Validation | 5-fold CV, folds grouped by match so a series cannot sit on both sides |

Calibration by predicted bucket (CV): 0–20% → 18.4% actual, 20–40% → 28.7%, 40–60% → 48.7%,
60–80% → 75.4%, 80–100% → 76.1%.

**Q2: do draft features predict results?** No. On the same games, a model using champion win rate and
meta-pick share scores AUC 0.447; champion win rate alone scores 0.449. Both are coin flips.

That second answer decided the UI. A draft tool that displays a win probability built on draft features
would be selling noise. So:

- the percentage is labelled **team baseline** and shows only what Q1 supports;
- meta-pick share and role-slot champion strength are shown as **descriptive edges**, never as
  probabilities;
- the failed test is printed in the app under "What the draft data can and cannot do".

This is a product decision as much as a statistical one: a coach can override a baseline with what they
know about form and match-ups, but they cannot reason with a number that pretends to be a forecast when
it is not.

## 6. Known limits

- Sample is a single season; the meta shifts with each patch, so a production build should recompute per
  patch window and show the window it used.
- No player identity → role pools are champion-based. GRID telemetry would fix that, and would add map
  coordinates for a Category 1 build.
- Categories of game (regular season vs playoffs) are not weighted differently.
- Fearless statistics assume the recorded games used Fearless; the rulebook requires it for the leagues
  in scope, but the source does not tag each game with the draft format.

## 7. Reproducing

```bash
cd data-pipeline
python3 fetch_leaguepedia.py   # rate-limited politely (≥10s between calls, backoff on 429)
python3 fetch_opponents.py
python3 build_dataset.py       # prints games/teams/matches, CV metrics, Fearless averages
```

`build_dataset.py` prints the numbers quoted above, so any reviewer can re-run it and compare.
