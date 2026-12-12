// Draft rules — Fearless Draft, pro tournament draft order.
// Order source: LEC 2026 Rulebook v3.1 §7.8.6 — "Bans: ABABAB Picks: ABBAAB Bans: BABA Picks: BAAB"
// Fearless rule source: same rulebook §6.9.1 — a champion selected in any game of a match is
// unavailable to both teams for the rest of the match. Bans reset every game.

export const ROLES = ['Top', 'Jungle', 'Mid', 'Bot', 'Support'];
export const ROLE_KO = { Top: '탑', Jungle: '정글', Mid: '미드', Bot: '원딜', Support: '서폿' };

/** A = blue side, B = red side. Each entry is [action, side]. */
export const ORDER = [
  ['ban', 'blue'], ['ban', 'red'], ['ban', 'blue'], ['ban', 'red'], ['ban', 'blue'], ['ban', 'red'],
  ['pick', 'blue'], ['pick', 'red'], ['pick', 'red'], ['pick', 'blue'], ['pick', 'blue'], ['pick', 'red'],
  ['ban', 'red'], ['ban', 'blue'], ['ban', 'red'], ['ban', 'blue'],
  ['pick', 'red'], ['pick', 'blue'], ['pick', 'blue'], ['pick', 'red'],
];

/** Steps for one game, translated to our/their perspective. */
export function stepsFor(ourSide) {
  return ORDER.map(([type, side], i) => ({
    i,
    type,
    team: side === ourSide ? 'us' : 'them',
    side,
  }));
}

export const BANS_PER_TEAM = 5;
export const PICKS_PER_TEAM = 5;

/** Every champion that is unavailable in `gameIndex` because of Fearless (games before it). */
export function fearlessLocks(games, gameIndex) {
  const locks = new Map(); // champion -> game number it was picked in
  games.slice(0, gameIndex).forEach((g, gi) => {
    if (!g || !g.usPicks || !g.themPicks) return;
    for (const p of [...g.usPicks, ...g.themPicks]) {
      if (p && p.champion && !locks.has(p.champion)) locks.set(p.champion, gi + 1);
    }
  });
  return locks;
}

export function stepLabel(step) {
  if (!step) return '';
  const who = step.team === 'us' ? 'OUR' : 'THEIR';
  return `${who} ${step.type === 'ban' ? 'BAN' : 'PICK'}`;
}
