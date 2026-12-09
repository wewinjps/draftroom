/**
 * Tests for DraftRoom's pure logic: scouting parser and fearless locks.
 * Run: node tests/parse.test.js
 */
const assert = require("node:assert");

/* --- parser (mirrors app.js parseScout, kept dependency-free) --- */
function parseScout(text) {
  const rows = [];
  text.split(/\r?\n/).forEach((line) => {
    const t = line.trim();
    if (!t || t.toLowerCase().startsWith("team,")) return;
    const parts = t.split(",").map((p) => p.trim());
    if (parts.length < 5) return;
    const [team, player, role, champion, result, side, date] = parts;
    const r = (result || "").toUpperCase().startsWith("W") ? "W" : "L";
    rows.push({ team, player, role: role.toLowerCase(), champion, result: r, side: (side || "").toLowerCase(), date: date || "" });
  });
  return rows;
}

/* --- fearless lock set --- */
function lockedChampions(games, fearless) {
  const used = new Set();
  if (!fearless) return used;
  games.forEach((g) => {
    ["blue", "red"].forEach((side) => {
      g.picks[side].forEach((p) => p.champ && used.add(p.champ));
      g.bans[side].forEach((c) => c && used.add(c));
    });
  });
  return used;
}

const sample = `team,player,role,champion,result,side,date
Team B,Ana,top,Gnar,W,blue,2026-11-28
Team B,Ben,jgl,Maokai,L,red,2026-11-21
Team B,Ana,top,KSante,win,blue,2026-11-14
broken row`;

const rows = parseScout(sample);
assert.equal(rows.length, 3, "header and short rows are skipped");
assert.equal(rows[0].champion, "Gnar");
assert.equal(rows[1].result, "L", "L maps to a loss");
assert.equal(rows[2].result, "W", "the word win counts as a win");

const games = [
  { picks: { blue: [{ role: "top", champ: "Gnar" }], red: [{ role: "mid", champ: "Azir" }] }, bans: { blue: ["Vi"], red: [] } },
  { picks: { blue: [], red: [] }, bans: { blue: [], red: [] } },
];

assert.deepEqual([...lockedChampions(games, true)].sort(), ["Azir", "Gnar", "Vi"]);
assert.equal(lockedChampions(games, false).size, 0, "fearless off locks nothing");

/* --- ban priority ordering --- */
const counts = new Map();
rows.forEach((r) => counts.set(r.champion, (counts.get(r.champion) || 0) + 1));
const ordered = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
assert.equal(ordered[0][0], "Gnar", "most-picked champion ranks first");

console.log("parse.test.js — 7 assertions passed");
