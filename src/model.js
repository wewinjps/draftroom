// Projection — two separate things, kept separate on purpose.
//
// 1) BASELINE: a logistic regression on team season win rate only. That is the part that
//    actually predicts results in our 738-game sample (AUC 0.738, 5-fold CV grouped by match).
// 2) DRAFT EDGES: descriptive numbers computed from the live draft (meta-pick share, role-slot
//    champion strength). We tested these as predictors too — they did not beat a coin flip
//    (AUC 0.45), so they are never shown as a probability. See dataset.model.diagnostics.

const sigmoid = (z) => 1 / (1 + Math.exp(-z));

export function teamBaseline(ds, ourTeam, themTeam) {
  const m = ds.model;
  const w = m.weights;
  const [mean, std] = [m.normalization.mean[0], m.normalization.std[0] || 1];
  const tw1 = ds.teams[ourTeam]?.win_rate ?? 0.5;
  const tw2 = ds.teams[themTeam]?.win_rate ?? 0.5;
  const raw = tw1 - tw2;
  const xn = (raw - mean) / std;
  const z = w[0] + w[1] * xn;
  return { probability: sigmoid(z), raw, ours: tw1, theirs: tw2, z };
}

export function championWinRate(ds, name, role) {
  const c = ds.champByName.get(name);
  if (!c) return { rate: 0.5, n: 0 };
  if (role && c.byRole?.[role]?.picks >= 3) return { rate: c.byRole[role].winRate, n: c.byRole[role].picks };
  if (!c.picks) return { rate: 0.5, n: 0 };
  return { rate: (c.wins + 0.5) / (c.picks + 1), n: c.picks };
}

const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

export function draftEdges(ds, ourPicks, theirPicks) {
  const ours = ourPicks.filter(Boolean).map((p) => p.champion);
  const theirs = theirPicks.filter(Boolean).map((p) => p.champion);
  const meta = (list) => (list.length ? list.filter((c) => ds.topMeta.has(c)).length / list.length : null);
  const wr = (list) => avg(list.map((c) => championWinRate(ds, c).rate));
  return {
    metaOurs: meta(ours),
    metaTheirs: meta(theirs),
    wrOurs: wr(ours),
    wrTheirs: wr(theirs),
    nOurs: ours.length,
    nTheirs: theirs.length,
  };
}

export function contestedPick(ds, ourTeam, themTeam) {
  // Champions both teams actually pick: the real contested pool for this match-up.
  const a = new Map((ds.teams[ourTeam]?.picks || []).map((p) => [p.name, p.count]));
  const b = new Map((ds.teams[themTeam]?.picks || []).map((p) => [p.name, p.count]));
  return [...a.entries()]
    .filter(([name]) => (b.get(name) || 0) >= 3)
    .map(([name, count]) => ({ name, ours: count, theirs: b.get(name) }))
    .sort((x, y) => (y.ours / (ds.teams[ourTeam].games)) + (y.theirs / ds.teams[themTeam].games)
      - ((x.ours / ds.teams[ourTeam].games) + (x.theirs / ds.teams[themTeam].games)))
    .slice(0, 6);
}
