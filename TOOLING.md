# TOOLING — which JetBrains tools built this

The hackathon requires the project to be built using at least one JetBrains tool and to explain
what each tool did. This is the honest ledger, including what was rejected.

## 1. JetBrains Account + All Products Pack + AI Ultimate (the licensed toolchain)

The hackathon registration supplies an All Products Pack code and an AI Ultimate code. Both were
redeemed on the JetBrains account used for this entry, which is what makes the Junie CLI sessions
below licensed rather than trial usage. No JetBrains product is needed to *run* DraftRoom — the app
is plain HTML/CSS/ES modules — but the build used JetBrains tooling with a valid licence.

## 2. JetBrains Junie (CLI, agent session) — authoring and review

Junie CLI (`junie`, GA build, authenticated with a JetBrains account token through
`junie.jetbrains.com/cli`) ran two agent sessions with `--project` pointed at this repository.

### Session A — logic test suite (code authored by Junie)

Prompt (abridged): *"Create tests/logic.test.mjs: a dependency-free Node test suite using node:test
that imports ../src/rules.js, ../src/analytics.js and ../src/model.js and verifies (1) draft order
shape, (2) side perspective, (3) Fearless lock accumulation, (4) team indexing on a fake ledger,
(5) neutral baseline. Make every test pass. Do not change src/ unless you find a real bug."*

Result: `tests/logic.test.mjs`, five tests, all passing (`node --test tests/logic.test.mjs` → 5/5).
Junie also proposed two edits under `src/`: a second copy of `teamBaseline`/`draftEdges` and a change
of `championWinRate(...).rate` back to `championWinRate(...)`. Both were **rejected in review** — the
first duplicated an existing implementation (the file it read was one revision behind), the second
would have thrown at runtime because that function returns an object. The reviewed versions are what
is committed. This is recorded rather than hidden because a reviewer should be able to see who wrote
what.

### Session B — read-only code review (findings adopted)

Prompt: *"Read-only code review of src/ and index.html: up to five correctness risks with file:line,
any place where the UI could show a number the data does not support, and your top suggestion."*

Junie found five real issues. The fixes are in commit `38a02c0`:

| Finding | Fix |
|---|---|
| `store.js` truncated a Bo3 to two games (`slice(0, bestOf - 1)`) | `slice(0, bestOf)` |
| `prep.js` interpolated a `Set` → printed `[object Set]` | `t.matches.size` |
| `analytics.js` claimed "they open the ban phase on X", but the ledger has no ban order | reworded to "their most-used ban" |
| `analytics.js` measured "deepest pool" by pick volume, not depth | reworded to "busiest slot" with both numbers |
| `model.js`'s Laplace-smoothed rate was labelled "Champion WR", next to the raw dataset figure | relabelled "Smoothed WR (model)" |

Its sixth point — replace the hardcoded champion count (173) with the dataset value — was also taken:
`meta.champion_count` now drives the pool counter.

## 3. What was not Junie

The application source (`src/`), the data pipeline, and this documentation were written by the
entrant. Junie's role is stated above exactly as it happened: it wrote the test suite and produced the
review that led to five fixes. No other JetBrains tool (IDE, Air, DataGrip) was used in the build, and
none is claimed.

## Reproducing the Junie sessions

```bash
# install (macOS/Linux)
curl -fsSL https://junie.jetbrains.com/install.sh | bash

# token from https://junie.jetbrains.com/cli
junie --auth="$JUNIE_TOKEN" --project=/path/to/draftroom \
      "Create tests/logic.test.mjs …"            # Session A brief
junie --auth="$JUNIE_TOKEN" --project=/path/to/draftroom \
      "Read-only code review of src/ …"          # Session B brief
```

`.junie/guidelines.md` in this repository holds the project rules the agent sessions were given
(vanilla JS, no invented numbers, Riot policy on assets).
