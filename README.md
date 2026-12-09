# DraftRoom

A coach-first draft and scouting workspace for League of Legends. Runs entirely in the browser — no account, no server, no data leaving the machine.

Built for the **Cloud9 x JetBrains: Sky's The Limit Hackathon 2026**, Category 2 (LoL: Macro Scouting & Draft Management System).

![Draft board](docs/draft.png)

## Why it exists

A coach's week is split between three jobs that live in three places: a scouting document, a draft spreadsheet, and a notes app. DraftRoom puts them in one screen so the draft happens with the scouting in front of you:

1. **Scouting** — paste the opponent's recent games, get their ban priority and each player's champion pool.
2. **Draft** — a real draft board with five roles per side, bans, a pick clock, and **fearless draft** tracking across the series.
3. **Brief** — a one-page scouting brief for the team, printable or copyable as Markdown.

![Scouting](docs/scouting.png)

## Features

- **Fearless draft**: champions picked or banned in an earlier game of the series are locked in the next game. Toggle it off for a normal draft.
- **Series score** for Bo1/Bo3/Bo5 with side swap between games.
- **Scouting import**: `team,player,role,champion,result,side,date` rows; computes presence, win rate and a "must answer / contested / low priority" read per champion.
- **Champion pools** per player, with games and win rate.
- **Objective plan** generated from the win condition (early / mid / late) and the priority lane.
- **Local persistence**: the series survives a refresh; Reset clears it.

## Run it

No build step. Open `index.html`, or serve the folder:

```bash
python3 -m http.server 8080
# then open http://localhost:8080
```

Deployed copy: https://wewinjps.github.io/draftroom/

## How it was built

- Vanilla JavaScript, HTML and CSS — no framework, no dependencies, so a coach can open it from a USB stick or a phone on the team bus.
- Data model: `series` → `games[]` → `picks`/`bans` per side, plus a separate `scout[]` list. Derived values (score, locked champions, presence, win rate) are computed on render, never stored twice.
- The draft board only allows one champion per role per side, and blocks any champion already used in the series while fearless is on.
- `.junie/guidelines.md` records the project rules for an AI coding agent (vanilla JS only, no invented scouting numbers, pure functions for the parser).
- `node tests/parse.test.js` covers the parser, the fearless lock set and the ban ordering.

## Tests

```bash
node tests/parse.test.js
```

Covers the scouting parser (valid rows, header line, short rows, result normalisation) and the fearless lock calculation.

## Files

```
index.html      layout and sections
styles.css      design system, print styles
app.js          draft, scouting, plan, brief
tests/          parser and fearless tests
.junie/         JetBrains Junie guidelines used while developing
```

## Legal

Not endorsed by Riot Games. Champion names are used as plain text data for a coaching tool; the project contains no Riot artwork, logos or game assets. Riot Games and League of Legends are trademarks of Riot Games, Inc.

MIT licensed — see `LICENSE`.
