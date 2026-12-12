// Pool & model view — champion meta table plus the model card with its validation numbers.
import { ROLE_KO } from '../rules.js';
import { pct } from '../analytics.js';

export function mountPool(root, store) {
  const box = root.querySelector('#poolView');

  function render() {
    const { ds } = store.state;
    const m = ds.model;
    const fc = ds.meta;
    const labels = m.feature_labels;
    const champs = ds.champions.slice(0, 60);
    const fierce = ds.fearless;

    box.innerHTML = `
      <div class="grid-2">
        <section class="card">
          <h3>Win projection model <span class="muted">logistic regression · ${m.cv.folds}-fold CV by match</span></h3>
          <div class="kpis">
            <div class="kpi"><div class="k">Games</div><div class="v">${m.cv.n}</div></div>
            <div class="kpi"><div class="k">AUC</div><div class="v">${m.cv.auc.toFixed(3)}</div></div>
            <div class="kpi"><div class="k">Log loss</div><div class="v">${m.cv.logloss.toFixed(3)}</div></div>
            <div class="kpi"><div class="k">Accuracy</div><div class="v">${pct(m.cv.accuracy)}</div></div>
          </div>
          <p class="hint">Trained on 2026 pro games. Folds are split by match, so games from the same series never sit on both sides of the split.</p>
          <table><thead><tr><th>Feature</th><th>Weight</th><th>What it means</th></tr></thead><tbody>
            ${m.features.map((f, i) => `<tr><td class="mono">${f}</td><td class="num">${m.weights[i].toFixed(3)}</td><td>${labels[f] || 'bias'}</td></tr>`).join('')}
          </tbody></table>
          <h3 style="margin-top:14px">Calibration <span class="muted">predicted vs actual</span></h3>
          <table><thead><tr><th>Bucket</th><th>Games</th><th>Predicted</th><th>Actual</th></tr></thead><tbody>
            ${m.cv.calibration.map((c) => `<tr><td>${c.bucket}</td><td class="num">${c.n}</td><td class="num">${c.predicted.toFixed(3)}</td><td class="num">${c.actual.toFixed(3)}</td></tr>`).join('')}
          </tbody></table>
          <p class="hint">${m.note}</p>
          <h3 style="margin-top:14px">What the draft data can and cannot do</h3>
          <table><thead><tr><th>Model</th><th>AUC (5-fold CV)</th><th>Read</th></tr></thead><tbody>
            <tr><td>Team strength only</td><td class="num">${m.cv.auc.toFixed(3)}</td><td>the baseline shown on the draft board</td></tr>
            <tr><td>Draft features only</td><td class="num">${m.diagnostics.draft_only_auc.toFixed(3)}</td><td>no better than a coin flip</td></tr>
            <tr><td>Champion win rate only</td><td class="num">${m.diagnostics.champion_only_auc.toFixed(3)}</td><td>no signal in this sample</td></tr>
          </tbody></table>
          <p class="insight">${m.diagnostics.note}</p>
        </section>

        <section class="card">
          <h3>Fearless pool depletion <span class="muted">measured, not modelled</span></h3>
          <p class="hint">Average number of champions already locked when each game of a series starts, across ${fc.games} games and ${fc.matches} matches.</p>
          <table><thead><tr><th>Game</th><th>Series reaching it</th><th>Champions locked</th></tr></thead><tbody>
            ${fierce.by_game.map((b) => `<tr><td>G${b.game}</td><td class="num">${b.series}</td><td class="num">${b.avg_locked.toFixed(1)}</td></tr>`).join('')}
          </tbody></table>
          <p class="insight">By game 3 a coach is drafting from roughly <b>${ds.meta.champion_count - (fierce.by_game.find((b) => b.game === 3)?.avg_locked || 0)}</b> champions instead of ${ds.meta.champion_count} — the shrinking pool is the format, so the prep has to plan for it.</p>
          <h3 style="margin-top:14px">Dataset</h3>
          <table><tbody>
            <tr><td>Games</td><td class="num">${fc.games}</td></tr>
            <tr><td>Matches</td><td class="num">${fc.matches}</td></tr>
            <tr><td>Teams</td><td class="num">${fc.teams}</td></tr>
            <tr><td>Dates</td><td class="num">${fc.date_range.join(' → ')}</td></tr>
            <tr><td>Patches</td><td class="num">${fc.patches.join(', ')}</td></tr>
            <tr><td>Source</td><td>${fc.source}</td></tr>
          </tbody></table>
        </section>
      </div>

      <section class="card" style="margin-top:14px">
        <h3>Champion meta — 2026 sample <span class="muted">top ${champs.length} by pick + ban</span></h3>
        <table><thead><tr><th>Champion</th><th>Picks</th><th>Bans</th><th>Pick rate</th><th>Ban rate</th><th>Win rate</th><th>Main role</th></tr></thead><tbody>
          ${champs.map((c) => {
    const role = Object.entries(c.byRole || {}).sort((a, b) => b[1].picks - a[1].picks)[0];
    return `<tr><td>${c.name}</td><td class="num">${c.picks}</td><td class="num">${c.bans}</td>
      <td class="num">${pct(c.pickRate)}</td><td class="num">${pct(c.banRate)}</td><td class="num">${pct(c.winRate)}</td>
      <td>${role ? `${ROLE_KO[role[0]] || role[0]} <span class="muted">${role[1].picks}</span>` : '—'}</td></tr>`;
  }).join('')}
        </tbody></table>
      </section>`;
  }

  store.subscribe(() => render());
  return { render };
}
