// Opponent scout view.
import { ROLE_KO, ROLES } from '../rules.js';
import { insights, headToHead, top, pct } from '../analytics.js';

const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };

const kpi = (label, value, sub) => `<div class="kpi"><div class="k">${label}</div><div class="v">${value}</div>${sub ? `<div class="k" style="text-transform:none;letter-spacing:0">${sub}</div>` : ''}</div>`;

function table(rows, cols, n) {
  if (!rows.length) return '<p class="hint">No games in the sample.</p>';
  return `<table><thead><tr>${cols.map((c) => `<th>${c.label}</th>`).join('')}</tr></thead><tbody>${
    rows.map((r) => `<tr>${cols.map((c) => `<td class="${c.num ? 'num' : ''}">${c.render(r, n)}</td>`).join('')}</tr>`).join('')
  }</tbody></table>`;
}

export function mountScout(root, store) {
  const box = root.querySelector('#scout');
  let mode = 'opponent';

  function render() {
    const { state } = store;
    const { ds } = state;
    const team = mode === 'opponent' ? state.opponent : state.ourTeam;
    const t = state.teams.get(team);
    if (!t) { box.innerHTML = '<p class="hint">Pick a team above.</p>'; return; }
    const n = t.games;
    const winRate = n ? t.wins / n : 0;
    const banTop = top(t.bansMade, 8);
    const takenTop = top(t.bansTaken, 8);
    const first = top(t.firstPick, 3);
    const h2h = headToHead(state.teams, team, mode === 'opponent' ? state.ourTeam : state.opponent);
    const talks = insights(ds, state.teams, state.ourTeam, team);
    const g1 = top(t.g1, 8);
    const g3 = top(t.g3, 8);
    const g3set = new Set(g3.map((x) => x.name));
    const g1Only = g1.filter((x) => !g3set.has(x.name));

    const roleRows = ROLES.map((r) => {
      const m = t.byRole.get(r) || new Map();
      const total = [...m.values()].reduce((a, b) => a + b, 0);
      const lead = top(m, 3);
      return { role: r, total, lead };
    }).filter((r) => r.total);

    const h2hGames = h2h?.recent || [];

    box.innerHTML = `
      <div class="card" style="margin-bottom:14px">
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
          <h3 style="margin:0">${team} <span class="muted">${mode === 'opponent' ? '— scouted opponent' : '— self scout'}</span></h3>
          <div style="margin-left:auto;display:flex;gap:6px">
            <button class="btn" data-mode="opponent" style="${mode === 'opponent' ? 'border-color:#f2c14e;color:#f2c14e' : ''}">Opponent</button>
            <button class="btn" data-mode="self" style="${mode === 'self' ? 'border-color:#f2c14e;color:#f2c14e' : ''}">Our team</button>
          </div>
        </div>
        <div class="kpis">
          ${kpi('Games', n, `${t.matches.size} matches`)}
          ${kpi('Win rate', pct(winRate), `${t.wins}W ${n - t.wins}L`)}
          ${kpi('Blue / Red', `${t.sides.blue || 0} / ${t.sides.red || 0}`, 'side split')}
          ${kpi('First-pick pool', first.length ? first[0].name : '—', first.length ? `${first[0].count}× (${pct(first[0].count / n)})` : '')}
          ${kpi('Bans they use', banTop.length ? banTop[0].name : '—', banTop.length ? `${banTop[0].count}×` : '')}
          ${kpi('Most banned on them', takenTop.length ? takenTop[0].name : '—', takenTop.length ? `${takenTop[0].count}× (${pct(takenTop[0].count / n)})` : '')}
        </div>
      </div>

      <div class="grid-2">
        <section class="card">
          <h3>Ban phase — what they take off the board <span class="muted">n=${n}</span></h3>
          ${table(banTop, [
    { label: 'Champion', render: (r) => r.name },
    { label: 'Times', num: true, render: (r) => r.count },
    { label: 'Of their games', num: true, render: (r) => pct(r.count / n) },
  ], n)}
        </section>

        <section class="card">
          <h3>What opponents ban against them <span class="muted">n=${n}</span></h3>
          ${table(takenTop, [
    { label: 'Champion', render: (r) => r.name },
    { label: 'Times', num: true, render: (r) => r.count },
    { label: 'Of their games', num: true, render: (r) => pct(r.count / n) },
  ], n)}
          <p class="hint">A champion banned against them this often is usually the pick they would take if you left it up.</p>
        </section>

        <section class="card">
          <h3>Role pools <span class="muted">${roleRows.reduce((a, r) => a + r.total, 0)} picks</span></h3>
          ${roleRows.length ? `<table><thead><tr><th>Role</th><th>Top three</th><th>Picks</th></tr></thead><tbody>${
            roleRows.map((r) => `<tr><td>${ROLE_KO[r.role] || r.role}</td><td>${r.lead.map((x) => `${x.name} <span class="muted">${x.count}</span>`).join(' · ')}</td><td class="num">${r.total}</td></tr>`).join('')
          }</tbody></table>` : '<p class="hint">No role data.</p>'}
        </section>

        <section class="card">
          <h3>Fearless shift — game 1 vs game 3+ <span class="muted">G1 ${g1.reduce((a, b) => a + b.count, 0)} · G3+ ${g3.reduce((a, b) => a + b.count, 0)}</span></h3>
          <p class="hint">Their game-1 comfort picks and what disappears once Fearless takes them away.</p>
          <table><thead><tr><th>Game 1 picks</th><th>Still picked in game 3+</th></tr></thead><tbody>
            <tr><td>${g1.slice(0, 5).map((x) => `${x.name} <span class="muted">${x.count}</span>`).join(' · ') || '—'}</td>
                <td>${g3.slice(0, 5).map((x) => `${x.name} <span class="muted">${x.count}</span>`).join(' · ') || '—'}</td></tr>
          </tbody></table>
          ${g1Only.length ? `<p class="insight"><b>Gone by game 3:</b> ${g1Only.slice(0, 4).map((x) => x.name).join(', ')}. If the series goes long their draft gets thinner exactly here.</p>` : ''}
        </section>

        <section class="card">
          <h3>Head-to-head ${h2h ? `<span class="muted">${h2h.wins}W ${h2h.losses}L · ${h2h.games} games</span>` : ''}</h3>
          ${h2h ? `<p class="hint">Last met ${h2h.lastPlayed || '—'}.</p>
            <table><thead><tr><th>Date</th><th>Game</th><th>Result</th><th>Their picks</th></tr></thead><tbody>
              ${h2hGames.map((g) => `<tr><td class="num">${g.date}</td><td class="num">G${g.gim}</td>
                 <td>${g.won ? '<span style="color:#45d6a1">W</span>' : '<span style="color:#ff6070">L</span>'}</td>
                 <td>${g.mine.join(', ')}</td></tr>`).join('')}
            </tbody></table>` : '<p class="hint">No shared games in the 2026 sample.</p>'}
        </section>

        <section class="card">
          <h3>Talk track <span class="muted">every line cites its sample</span></h3>
          ${talks.length ? talks.map((x) => `<p class="insight">${x.text}</p>`).join('') : '<p class="hint">Not enough games to build talking points.</p>'}
        </section>
      </div>`;

    box.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { mode = b.dataset.mode; render(); }));
  }

  store.subscribe(() => render());
  return { render };
}
