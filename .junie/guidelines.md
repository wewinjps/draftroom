# DraftRoom guidelines

- Vanilla JavaScript ES modules: no framework, no build step. The app must run from a static file
  server as-is.
- Every fact on screen comes from `data/dataset.json` or `data/games.json`. Never invent a number;
  if the data does not carry it (ban order, player identity), do not claim it.
- Print the sample size next to every rate. A small n must never read as certainty.
- Keep probability separate from description: the baseline model may show a percentage, draft
  features are shown as edges, and the failed draft-only test is disclosed in the UI.
- Draft rules are cited, not assumed: LEC 2026 Rulebook v3.1 §6.9.1 (Fearless locks) and §7.8.6
  (ban/pick order). `src/rules.js` is the single place those rules live.
- Pure logic (rules, analytics, model) stays importable by tests with `node --test tests/logic.test.mjs`.
- Accessibility: real buttons, visible focus states, and no meaning carried by colour alone.
- Riot policy: champion names only, no artwork or logos; keep the disclaimer in the footer and NOTICE.
