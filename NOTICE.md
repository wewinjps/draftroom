# NOTICE

## Match data — Leaguepedia

The data in `data/games.json` and `data/dataset.json` is derived from Leaguepedia — League of Legends
Esports Wiki, tables `PicksAndBansS7` and `ScoreboardGames`, retrieved through the wiki's Cargo API on
2026-12-13.

Leaguepedia content is licensed under Creative Commons Attribution-ShareAlike 3.0 (CC BY-SA 3.0):
https://lol.fandom.com/wiki/Leaguepedia:Copyrights

Attribution: "Match data from Leaguepedia (lol.fandom.com), CC BY-SA 3.0." Derived files in `data/`
are shared under the same licence. The application code under `src/` is MIT licensed (see LICENSE).

The fetch scripts in `data-pipeline/` are the reproducible path from the source to these files.

## Champion names — Riot Games

Champion names come from Riot Data Dragon, version 16.24.1, and are used as plain-text identifiers.
No Riot artwork, splash art, icons, logos or other game assets are bundled or reproduced. DraftRoom is
an independent, non-commercial coaching tool. It is not endorsed by Riot Games, Cloud9, JetBrains or
Leaguepedia.

Riot Games and League of Legends are trademarks or registered trademarks of Riot Games, Inc.

## Fonts

The CSS requests JetBrains Mono only if it is already installed on the viewer's machine; no font files
are bundled and no font is fetched from a third-party host.

## JetBrains

Built with JetBrains tooling under the hackathon's All Products Pack and AI Ultimate codes.
See TOOLING.md for exactly which tool did what.
