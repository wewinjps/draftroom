// Client-side analytics over the 2026 game ledger.
// Everything here is derived from data/games.json — no numbers are hard-coded.

export function indexTeams(ledger) {
  const teams = new Map();
  const touch = (name) => {
    if (!teams.has(name)) {
      teams.set(name, {
        name, games: 0, wins: 0, matches: new Set(), opponents: new Map(), sides: { blue: 0, red: 0 },
        bansMade: new Map(), bansTaken: new Map(), picks: new Map(),
        byRole: new Map(), firstPick: new Map(), g1: new Map(), g3: new Map(),
        winsByPick: new Map(), gamesArr: [],
      });
    }
    return teams.get(name);
  };
  for (const g of ledger) {
    for (const side of [1, 2]) {
      const me = side === 1 ? g.t1 : g.t2;
      const opp = side === 1 ? g.t2 : g.t1;
      const mine = side === 1 ? g.p1 : g.p2;
      const theirBans = side === 1 ? g.b2 : g.b1;
      const myBans = side === 1 ? g.b1 : g.b2;
      const won = (side === 1) === (g.w === 1);
      const t = touch(me);
      t.games += 1;
      t.wins += won ? 1 : 0;
      t.sides[side === 1 ? 'blue' : 'red'] += 1;
      t.matches.add(g.id.split('_').slice(0, -1).join('_'));
      if (!t.opponents.has(opp)) t.opponents.set(opp, { games: 0, wins: 0, losses: 0, last: '', picks: new Map(), bansAgainst: new Map() });
      const o = t.opponents.get(opp);
      o.games += 1;
      won ? (o.wins += 1) : (o.losses += 1);
      if (g.d > o.last) o.last = g.d;
      for (const [champ] of mine) {
        bump(t.picks, champ, 1);
        bump(o.picks, champ, 1);
        (won ? bump(t.winsByPick, champ, 1) : null);
        if (g.gim === 1) bump(t.g1, champ, 1);
        if (g.gim >= 3) bump(t.g3, champ, 1);
      }
      if (mine.length) bump(t.firstPick, mine[0][0], 1);
      for (const [champ, role] of mine) {
        if (!role) continue;
        if (!t.byRole.has(role)) t.byRole.set(role, new Map());
        bump(t.byRole.get(role), champ, 1);
      }
      for (const b of myBans) bump(t.bansMade, b, 1);
      for (const b of theirBans) { bump(t.bansTaken, b, 1); bump(o.bansAgainst, b, 1); }
      t.gamesArr.push({ opponent: opp, won, date: g.d, gim: g.gim, mine: mine.map((p) => p[0]) });
    }
  }
  return teams;
}

export const bump = (m, k, v) => m.set(k, (m.get(k) || 0) + v);

export function top(map, n = 10) {
  return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([name, count]) => ({ name, count }));
}

export function share(map, name) {
  const total = [...map.values()].reduce((a, b) => a + b, 0);
  return total ? (map.get(name) || 0) / total : 0;
}

export function headToHead(teams, a, b) {
  const rec = teams.get(a)?.opponents.get(b);
  if (!rec) return null;
  const last = teams.get(a).gamesArr.filter((g) => g.opponent === b).sort((x, y) => (x.date < y.date ? 1 : -1));
  return {
    games: rec.games, wins: rec.wins, losses: rec.losses, lastPlayed: rec.last,
    matches: new Set(last.map((g) => g.date)).size,
    recent: last.slice(0, 6),
    picksIntoUs: rec.picks,
    bansAgainst: rec.bansAgainst,
  };
}

/** How a champion is used by one team and against them. */
export function championIntel(ds, teams, champ, opponent) {
  const global = ds.champByName.get(champ);
  const t = teams.get(opponent);
  const picks = t?.picks.get(champ) || 0;
  const games = t?.games || 0;
  const banned = t?.bansTaken.get(champ) || 0;
  const bannedByThem = t?.bansMade.get(champ) || 0;
  return {
    name: champ,
    pickRate: global?.pickRate ?? 0,
    banRate: global?.banRate ?? 0,
    winRate: global?.winRate ?? 0,
    n: global?.picks ?? 0,
    opponentPicks: picks,
    opponentGames: games,
    opponentPickRate: games ? picks / games : 0,
    bannedAgainstThem: banned,
    bannedAgainstThemRate: games ? banned / games : 0,
    theyBanIt: bannedByThem,
    theyBanRate: games ? bannedByThem / games : 0,
  };
}

/** Rule-based, number-backed talking points. Every sentence cites its sample size. */
export function insights(ds, teams, ourTeam, opponent) {
  const t = teams.get(opponent);
  if (!t) return [];
  const out = [];
  const n = t.games;

  const theirBans = top(t.bansMade, 60);
  const banTarget = theirBans.find((b) => (t.bansTaken.get(b.name) || 0) < b.count);
  if (banTarget) {
    out.push({
      text: `Their most-used ban is <b>${banTarget.name}</b> — ${banTarget.count} of ${n} games (${pct(banTarget.count / n)}).`,
      weight: 'ban',
    });
  }
  const firstPick = top(t.firstPick, 5)[0];
  if (firstPick) {
    out.push({
      text: `First-pick signature: <b>${firstPick.name}</b> in ${firstPick.count} of ${n} games (${pct(firstPick.count / n)}).`,
      weight: 'pick',
    });
  }
  const counter = [...t.bansTaken.entries()].sort((a, b) => b[1] - a[1])[0];
  if (counter) {
    out.push({
      text: `Opponents keep banning <b>${counter[0]}</b> against them (${counter[1]}/${n}, ${pct(counter[1] / n)}) — the pick they deny most is their comfort pick, not a counter.`,
      weight: 'ban',
    });
  }
  const g1 = top(t.g1, 8);
  const g3 = top(t.g3, 8);
  const g3names = new Set(g3.map((x) => x.name));
  const forced = g1.filter((x) => !g3names.has(x.name)).slice(0, 3);
  if (forced.length && t.g3.size) {
    out.push({
      text: `Fearless tax: in game 1 they lean on ${forced.map((f) => `<b>${f.name}</b>`).join(', ')} (${forced.map((f) => f.count).join('/')} game-1 uses) — by game 3 those are gone and their pick list changes.`,
      weight: 'fearless',
    });
  }
  const h2h = headToHead(teams, opponent, ourTeam);
  if (h2h && h2h.games >= 2) {
    out.push({
      text: `Head-to-head ${h2h.wins}-${h2h.losses} in ${h2h.games} games (last ${h2h.lastPlayed}). Plan for the team you actually faced, not the season average.`,
      weight: 'h2h',
    });
  }
  const roleKeys = [...t.byRole.keys()];
  if (roleKeys.length) {
    const role = roleKeys.map((r) => ({ r, n: [...t.byRole.get(r).values()].reduce((a, b) => a + b, 0) }))
      .sort((a, b) => b.n - a.n)[0];
    const star = top(t.byRole.get(role.r), 1)[0];
    if (star) out.push({ text: `Their busiest slot is ${role.r}: <b>${star.name}</b> leads it with ${star.count} picks (${role.n} picks in the role overall).`, weight: 'role' });
  }
  return out;
}

export const pct = (x) => `${(x * 100).toFixed(0)}%`;
