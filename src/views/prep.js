// Printable prep sheet — the thing a coach actually takes into the room.
import { ROLE_KO, ROLES } from '../rules.js';
import { headToHead, insights, top, pct } from '../analytics.js';

export function mountPrep(root, store) {
  const box = root.querySelector('#prep');

  function render() {
    const { state } = store;
    const t = state.teams.get(state.opponent);
    if (!t) return;
    const n = t.games;
    const h2h = headToHead(state.teams, state.opponent, state.ourTeam);
    const talks = insights(state.ds, state.teams, state.ourTeam, state.opponent);
    const bans = top(t.bansMade, 5);
    const taken = top(t.bansTaken, 5);
    const roleRows = ROLES.map((r) => {
      const m = t.byRole.get(r) || new Map();
      return { role: r, picks: top(m, 3), total: [...m.values()].reduce((a, b) => a + b, 0) };
    }).filter((r) => r.total);
    const g1 = top(t.g1, 6);
    const g3 = top(t.g3, 6);
    const g3set = new Set(g3.map((x) => x.name));
    const gone = g1.filter((x) => !g3set.has(x.name));

    box.innerHTML = `
      <h1>${state.ourTeam} vs ${state.opponent} — draft prep</h1>
      <p class="sub">Best of ${state.bestOf} · Fearless Draft · sample ${n} games (${t.matches.size} matches) from 2026 pro play · generated ${new Date().toISOString().slice(0, 10)}</p>

      <h2>1. Opponent snapshot</h2>
      <table><tbody>
        <tr><th>Record</th><td>${t.wins}W – ${n - t.wins}L (${pct(n ? t.wins / n : 0)})</td>
            <th>Side split</th><td>blue ${t.sides.blue || 0} / red ${t.sides.red || 0}</td></tr>
        <tr><th>Head-to-head</th><td colspan="3">${h2h ? `${h2h.wins}W – ${h2h.losses}L in ${h2h.games} games (last ${h2h.lastPlayed || '—'})` : 'no shared 2026 games'}</td></tr>
      </tbody></table>

      <h2>2. Ban phase plan</h2>
      <table><thead><tr><th>They ban</th><th>Times</th><th>They lose to / opponents ban</th><th>Times</th></tr></thead><tbody>
        <tr><td>${bans.map((b) => b.name).join('<br>')}</td><td>${bans.map((b) => b.count).join('<br>')}</td>
            <td>${taken.map((b) => b.name).join('<br>')}</td><td>${taken.map((b) => b.count).join('<br>')}</td></tr>
      </tbody></table>

      <h2>3. Role pools</h2>
      <table><thead><tr><th>Role</th><th>Comfort picks (count)</th><th>Picks in sample</th></tr></thead><tbody>
        ${roleRows.map((r) => `<tr><td>${ROLE_KO[r.role] || r.role}</td>
          <td>${r.picks.map((p) => `${p.name} (${p.count})`).join(', ')}</td>
          <td>${r.total}</td></tr>`).join('')}
      </tbody></table>

      <h2>4. Fearless plan — what disappears</h2>
      <p>Game 1 comfort picks: ${g1.map((x) => `${x.name} (${x.count})`).join(', ')}.</p>
      <p>${gone.length
    ? `Expect these to be unavailable by game 3: <b>${gone.slice(0, 5).map((x) => x.name).join(', ')}</b>. Have a second answer ready for each role before the series starts.`
    : 'Their game-1 picks mostly reappear later, so their pool holds up in a long series.'}</p>

      <h2>5. Talking points</h2>
      <ul>${talks.map((x) => `<li>${x.text}</li>`).join('')}</ul>

      <h2>6. Draft-day checklist</h2>
      <ul>
        <li>Confirm our side for game 1 and who calls the first ban.</li>
        <li>Lock the two champions we refuse to give up — write them down before the ban phase.</li>
        <li>Write the game-3 alternative for every role (Fearless removes ${g1.length ? 'roughly ten picks' : 'ten picks'} per game).</li>
        <li>Agree the side we want if we lose game 1.</li>
      </ul>
      <p class="sub">Source: Leaguepedia 2026 match records (CC BY-SA 3.0). Sample sizes are printed on every line so a small n is never read as certainty.</p>`;
  }

  store.subscribe(() => render());
  return { render };
}
