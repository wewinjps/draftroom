# DraftRoom guidelines

- Vanilla JavaScript only: no framework, no build step, no network requests.
- Every fact shown must come from local state; never invent scouting numbers.
- Keep functions small and pure where possible (parseScout, planRows, lockedChampions) so they can be tested with `node tests/parse.test.js`.
- Accessibility: buttons, focus states, aria-selected on tabs; no colour-only meaning.
- Draft rules: one champion per role per side; fearless locks any champion used earlier in the series.
- Riot policy: text-only champion names, no artwork or logos, keep the disclaimer in the footer.
