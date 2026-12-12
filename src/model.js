// Win-projection model — mirrors data-pipeline/build_dataset.py exactly.
// Logistic regression on four features; coefficients and normalisation come from the dataset
// file, so the browser never retrains and always shows the same numbers the pipeline reported.

const sigmoid = (z) => 1 / (1 + Math.exp(-z));

export function championWinRate(ds, name) {
  const c = ds.champByName.get(name);
  if (!c) return 0.5;
  return (c.wins + 0.5) / (c.picks + 1.0); // same Laplace smoothing as the pipeline
}

export function buildFeatures(ds, ourPicks, theirPicks, ourTeam, themTeam) {
  const ours = ourPicks.filter(Boolean).map((p) => p.champion);
  const theirs = theirPicks.filter(Boolean).map((p) => p.champion);
  const strength = avg(ours.map((c) => championWinRate(ds, c))) - avg(theirs.map((c) => championWinRate(ds, c)));
  const meta = share(ours, (c) => ds.topMeta.has(c)) - share(theirs, (c) => ds.topMeta.has(c));
  const tw1 = ds.teams[ourTeam]?.winRate ?? 0.5;
  const tw2 = ds.teams[themTeam]?.winRate ?? 0.5;
  return [1, strength || 0, meta || 0, tw1 - tw2];
}

const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const share = (a, f) => (a.length ? a.filter(f).length / a.length : 0);

export function project(ds, features) {
  const m = ds.model;
  const [w, mean, std] = [m.weights, m.normalization.mean, m.normalization.std];
  const xn = features.map((x, i) => (i === 0 ? x : (x - mean[i - 1]) / (std[i - 1] || 1)));
  const parts = xn.map((x, i) => w[i] * x);
  const z = parts.reduce((a, b) => a + b, 0);
  const p = sigmoid(z);
  return {
    probability: p,
    contributions: [
      { key: 'champion_strength_diff', value: parts[1] },
      { key: 'meta_pick_diff', value: parts[2] },
      { key: 'team_winrate_diff', value: parts[3] },
    ],
    features,
    z,
  };
}

/** Probability change if one more champion were added on our side (for "what does this pick buy us"). */
export function marginal(ds, features, slot) {
  const before = project(ds, features).probability;
  const f2 = features.slice();
  f2[1] += slot.strength;
  f2[2] += slot.meta;
  const after = project(ds, f2).probability;
  return after - before;
}
