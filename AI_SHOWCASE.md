# AI_SHOWCASE — how Junie was used on DraftRoom

This is the honest record of one build day with JetBrains Junie as a CLI agent, including the two
places it was wrong.

## The setup

Junie CLI (GA build) was authenticated with a JetBrains account token and pointed at this repository
with `--project`. The repository carries `.junie/guidelines.md` — rules written before the agent ran:
vanilla ES modules only, every on-screen number must come from the data files, sample size next to
every rate, no Riot artwork, draft rules must cite the rulebook. Those rules did real work: it meant
the agent's output could be reviewed against something specific instead of "looks fine".

## Session 1 — write the tests

Brief: create `tests/logic.test.mjs` with five tests over the pure logic (draft order shape, side
perspective, Fearless lock accumulation, team indexing, neutral baseline), make them pass, and don't
touch `src/` unless something is broken.

What happened: Junie produced a compact `node:test` suite with no dependencies, which is exactly what
was wanted — five tests, one per rule, each small enough to read. It also edited two source files.
Both edits were rejected on review:

1. it re-declared `teamBaseline` and `draftEdges` (the copy of `model.js` it read was one revision
   behind the working tree);
2. it changed `championWinRate(ds, champ).rate` back to `championWinRate(ds, champ)`, which throws at
   runtime because that function now returns `{ rate, n }`.

That second one is the interesting part. An agent that says "fixed a bug in draft.js" while
introducing a runtime crash is not a bug in the agent — it is a review that did not happen. The fix
was mechanical: diff every file it touched, keep the tests, drop the rest.

## Session 2 — review, read-only

Brief: read `src/` and `index.html`, change nothing, report up to five correctness risks with
file:line, any place where the UI could show a number the data does not support, and the one
suggestion you would rank first.

This session earned its keep. Five findings, all real:

| Finding | Why it mattered |
|---|---|
| `store.js` truncated a Bo3 to two games | the third game of every series silently vanished |
| `prep.js` interpolated a `Set` | the printable brief showed `[object Object]` where the match count goes |
| "opens the ban phase on X" | the ledger carries no ban order, so the sentence asserted something the data cannot support |
| "deepest role pool" measured by pick volume | that is activity, not depth |
| smoothed champion win rate labelled "Champion WR" | it sat next to the raw dataset figure and disagreed with it |

All five were fixed. Its sixth point — hardcoded champion count — is now `meta.champion_count`.

## What carried over to the product

The review's second question ("where could the UI show a number the data does not support?") became a
product principle rather than a cleanup: the app now separates the team-strength baseline from the
draft edges, and prints the failed draft-only test in the UI. The honesty of the interface improved
because a reviewer was asked to hunt for exactly that.

## What would be done differently

- Give the agent a clean working tree and tell it to re-read before editing; both rejected edits came
  from stale context.
- Ask for the diff as the deliverable, not a summary. Junie's summaries are confident; its diffs are
  checkable.
- Use the review session before writing the last 20% of the code, not after — three of the five
  findings would have saved time had they arrived earlier.
