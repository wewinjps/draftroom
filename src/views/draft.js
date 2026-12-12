// Draft board view.
import { ROLES, ROLE_KO, stepLabel } from '../rules.js';
import { teamBaseline, draftEdges, championWinRate } from '../model.js';
import { championIntel, pct } from '../analytics.js';

const el = (tag, cls, html) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html != null) n.innerHTML = html;
  return n;
};

export function mountDraft(root, store) {
  const q = (sel) => root.querySelector(sel);
  const refs = {
    strip: q('#seriesStrip'), turn: q('#turnBanner'),
    banBlue: q('#banRowBlue'), banRed: q('#banRowRed'),
    sideBlue: q('#sideBlue'), sideRed: q('#sideRed'),
    projection: q('#projection'), lockCount: q('#lockCount'), lockTotal: q('#lockTotal'), lockList: q('#lockList'),
    pool: q('#pool'), poolCount: q('#poolCount'), detail: q('#detail'),
    search: q('#search'), roleFilter: q('#roleFilter'),
  };

  function renderSeries() {
    const { state } = store;
    const score = store.seriesScore();
    refs.strip.innerHTML = '';
    for (let i = 0; i < state.bestOf; i += 1) {
      const g = state.games[i];
      const chip = el('button', `game-chip${i === state.gameIndex ? ' is-current' : ''}`);
      chip.innerHTML = `<span class="n">G${i + 1}</span>`
        + `<span class="res ${g?.winner === 'us' ? 'win' : g?.winner === 'them' ? 'loss' : ''}">`
        + `${g?.winner === 'us' ? 'W' : g?.winner === 'them' ? 'L' : '—'}</span>`;
      chip.addEventListener('click', () => store.gotoGame(i));
      refs.strip.appendChild(chip);
    }
    const done = el('div', 'game-chip');
    done.innerHTML = `<span class="n">Σ</span><span class="res">${score.us} – ${score.them}</span>`;
    refs.strip.appendChild(done);
  }

  function slot({ filled, active, label, champion, onRemove }) {
    const s = el('div', `slot${filled ? ' filled' : ''}${active ? ' active' : ''}`);
    s.innerHTML = `<span class="role">${label}</span>`
      + (champion
        ? `<span class="name">${champion}</span><button class="x" title="Undo">×</button>`
        : '<span class="muted">—</span>');
    if (champion && onRemove) s.querySelector('.x').addEventListener('click', onRemove);
    return s;
  }

  function renderBoard() {
    const { state } = store;
    const g = store.currentGame();
    const step = store.currentStep();
    const ours = step?.team === 'us';

    if (step) {
      refs.turn.className = `turn ${step.side}`;
      refs.turn.innerHTML = `${stepLabel(step)} <span class="step">${step.type === 'ban'
        ? `${g[step.team === 'us' ? 'usBans' : 'themBans'].length + 1}/5`
        : `${g[step.team === 'us' ? 'usPicks' : 'themPicks'].length + 1}/5`} · game ${state.gameIndex + 1}</span>`;
    } else {
      refs.turn.className = 'turn';
      refs.turn.innerHTML = 'Draft complete — review and commit the result';
    }

    // bans
    refs.banBlue.innerHTML = '';
    refs.banBlue.appendChild(el('div', 'role', 'OUR BANS'));
    for (let i = 0; i < 5; i += 1) {
      const champion = g.usBans[i]?.champion;
      const active = step?.type === 'ban' && step.team === 'us' && g.usBans.length === i;
      const s = el('div', `slot ban-slot${champion ? ' filled' : ''}${active ? ' active' : ''}`);
      s.textContent = champion || '—';
      if (champion) s.title = champion;
      refs.banBlue.appendChild(s);
    }
    refs.banRed.innerHTML = '';
    refs.banRed.appendChild(el('div', 'role', 'THEIR BANS'));
    for (let i = 0; i < 5; i += 1) {
      const champion = g.themBans[i]?.champion;
      const active = step?.type === 'ban' && step.team === 'them' && g.themBans.length === i;
      const s = el('div', `slot ban-slot${champion ? ' filled' : ''}${active ? ' active' : ''}`);
      s.textContent = champion || '—';
      refs.banRed.appendChild(s);
    }

    refs.sideBlue.innerHTML = `<h2>${state.ourTeam} · ${state.side}</h2>`;
    g.usPicks.forEach((p, i) => {
      refs.sideBlue.appendChild(slot({
        filled: true, label: `P${i + 1}`, champion: p.champion, onRemove: store.undo,
      }));
    });
    for (let i = g.usPicks.length; i < 5; i += 1) {
      const active = step?.type === 'pick' && step.team === 'us' && g.usPicks.length === i;
      refs.sideBlue.appendChild(slot({ filled: false, active, label: `P${i + 1}` }));
    }

    refs.sideRed.innerHTML = `<h2>${state.opponent} · ${state.side === 'blue' ? 'red' : 'blue'}</h2>`;
    g.themPicks.forEach((p, i) => {
      refs.sideRed.appendChild(slot({ filled: true, label: `P${i + 1}`, champion: p.champion }));
    });
    for (let i = g.themPicks.length; i < 5; i += 1) {
      const active = step?.type === 'pick' && step.team === 'them' && g.themPicks.length === i;
      refs.sideRed.appendChild(slot({ filled: false, active, label: `P${i + 1}` }));
    }
  }

  function renderLocks() {
    const locks = store.locks();
    refs.lockCount.textContent = locks.size;
    refs.lockList.innerHTML = '';
    const entries = [...locks.entries()].sort((a, b) => a[1] - b[1]);
    if (!entries.length) {
      refs.lockList.innerHTML = '<li class="muted">Nothing locked yet — game 1 starts from the full pool.</li>';
      return;
    }
    for (const [champ, game] of entries) {
      const li = el('li', '', `${champ} <span class="g">G${game}</span>`);
      refs.lockList.appendChild(li);
    }
    const total = store.state.ds.meta.champion_count;
    refs.lockTotal.textContent = `/ ${total} champions`;
    refs.poolCount.textContent = `${total - locks.size} left of ${total}`;
  }

  function renderPool() {
    const { state } = store;
    const taken = store.unavailable();
    const locks = store.locks();
    const term = state.search.trim().toLowerCase();
    const role = state.roleFilter;
    const list = state.ds.champions
      .filter((c) => (role === 'All' ? true : (c.byRole?.[role]?.picks || 0) > 0))
      .filter((c) => !term || c.name.toLowerCase().includes(term))
      .slice(0, 260);
    refs.pool.innerHTML = '';
    const oppGames = state.ds.teams[state.opponent]?.games || 0;
    for (const c of list) {
      const isLocked = locks.has(c.name);
      const isTaken = !isLocked && taken.has(c.name);
      const oppPicks = state.ds.teams[state.opponent]
        ? picksOfTeam(state, state.opponent).get(c.name) || 0 : 0;
      const oppRate = oppGames ? oppPicks / oppGames : 0;
      const hot = oppRate >= 0.25;
      const b = el('button', `champ${isLocked ? ' locked' : ''}${isTaken ? ' taken' : ''}${hot ? ' hot' : ''}`);
      b.dataset.champ = c.name;
      b.innerHTML = `<span class="nm">${c.name}</span>`
        + `<span class="st">${hot ? `opp ${pct(oppRate)}` : `${pct(c.pickRate)} p · ${pct(c.banRate)} b`}</span>`
        + `<i class="bar" style="width:${Math.min(100, c.pickRate * 300)}%"></i>`;
      b.title = `${c.name} — ${c.picks} picks / ${c.bans} bans in 2026 sample`;
      b.addEventListener('click', () => {
        if (store.apply(c.name)) refs.search.value = '';
      });
      b.addEventListener('mouseenter', () => showDetail(c.name));
      b.addEventListener('focus', () => showDetail(c.name));
      refs.pool.appendChild(b);
    }
  }

  const picksCache = new WeakMap();
  function picksOfTeam(state, team) {
    // team pick counts straight from the dataset aggregates
    const ds = state.ds;
    const key = team;
    if (!picksCache.has(ds)) picksCache.set(ds, new Map());
    const byTeam = picksCache.get(ds);
    if (!byTeam.has(key)) {
      const m = new Map();
      for (const p of ds.teams[team]?.picks || []) m.set(p.name, p.count);
      byTeam.set(key, m);
    }
    return byTeam.get(key);
  }

  function showDetail(champ) {
    const { state } = store;
    const info = championIntel(state.ds, state.teams, champ, state.opponent);
    const c = state.ds.champByName.get(champ);
    const roles = c ? Object.entries(c.byRole || {}).sort((a, b) => b[1].picks - a[1].picks) : [];
    const roleTxt = roles.length ? roles.slice(0, 2).map(([r, v]) => `${ROLE_KO[r] || r} ${v.picks}`).join(' · ') : '—';
    refs.detail.innerHTML = `<h3>${champ}</h3>
      <dl>
        <dt>2026 sample</dt><dd>${info.n} picks · ${info.pickRate * 100 >= 1 ? pct(info.pickRate) : '—'} pick rate</dd>
        <dt>Ban rate</dt><dd>${pct(info.banRate)}</dd>
        <dt>Win rate</dt><dd>${pct(info.winRate)}</dd>
        <dt>Their picks</dt><dd>${info.opponentPicks} / ${info.opponentGames} games (${pct(info.opponentPickRate)})</dd>
        <dt>Banned vs them</dt><dd>${info.bannedAgainstThem} (${pct(info.bannedAgainstThemRate)})</dd>
        <dt>They ban it</dt><dd>${info.theyBanIt} (${pct(info.theyBanRate)})</dd>
        <dt>Role split</dt><dd>${roleTxt}</dd>
        <dt>Smoothed WR (model)</dt><dd>${championWinRate(state.ds, champ).rate.toFixed(3)}</dd>
      </dl>`;
  }

  function renderProjection() {
    const { state } = store;
    const g = store.currentGame();
    const base = teamBaseline(state.ds, state.ourTeam, state.opponent);
    const edge = draftEdges(state.ds, g.usPicks, g.themPicks);
    const wpct = Math.round(base.probability * 100);
    const pctOr = (v) => (v == null ? '—' : `${Math.round(v * 100)}%`);
    const delta = (a, b) => (a == null || b == null ? '—' : `${a - b >= 0 ? '+' : ''}${Math.round((a - b) * 100)}pt`);
    refs.projection.innerHTML = `
      <div class="proj-head">
        <span class="muted">Team baseline — ${state.ourTeam} vs ${state.opponent}, from 2026 season win rate</span>
        <span class="proj-value">${wpct}<span class="muted" style="font-size:14px">%</span></span>
      </div>
      <div class="proj-bar"><i style="width:${wpct}%"></i></div>
      <div class="proj-legend"><span>${state.opponent} ${pctOr(base.theirs)}</span><span>${state.ourTeam} ${pctOr(base.ours)}</span></div>
      <div class="contrib">
        <span class="${edge.metaOurs == null || edge.metaTheirs == null ? '' : ''}">meta picks ${pctOr(edge.metaOurs)} vs ${pctOr(edge.metaTheirs)} <b>${delta(edge.metaOurs, edge.metaTheirs)}</b></span>
        <span>role-slot WR ${edge.wrOurs == null ? '—' : edge.wrOurs.toFixed(3)} vs ${edge.wrTheirs == null ? '—' : edge.wrTheirs.toFixed(3)}</span>
        <span>picks ${edge.nOurs}/${edge.nTheirs}</span>
      </div>
      <p class="hint">The % is <b>not</b> a draft verdict: in our 738-game test, draft features alone predicted no better than chance (AUC ${state.ds.model.diagnostics.champion_only_auc.toFixed(2)}), so they are shown above as descriptive edges only. Baseline model AUC ${state.ds.model.cv.auc} (match-grouped 5-fold CV).</p>`;
  }

  function renderAll() {
    renderSeries();
    renderLocks();
    renderBoard();
    renderPool();
    renderProjection();
    if (store.state.hover) showDetail(store.state.hover);
  }

  // role filter buttons
  refs.roleFilter.innerHTML = '';
  for (const r of ['All', ...ROLES]) {
    const b = el('button', '', r === 'All' ? 'All' : ROLE_KO[r]);
    b.dataset.role = r;
    b.addEventListener('click', () => {
      store.setFilter(r);
      [...refs.roleFilter.children].forEach((x) => x.classList.toggle('is-active', x.dataset.role === r));
      renderPool();
    });
    refs.roleFilter.appendChild(b);
  }
  refs.roleFilter.firstChild.classList.add('is-active');

  refs.search.addEventListener('input', (e) => { store.setSearch(e.target.value); renderPool(); });

  document.addEventListener('keydown', (e) => {
    if (!root.classList.contains('is-active')) return;
    const typing = ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName);
    if (e.key === '/' && !typing) { e.preventDefault(); refs.search.focus(); return; }
    if (e.key === 'Escape' && document.activeElement === refs.search) { refs.search.blur(); return; }
    if (e.key === 'Enter' && typing) {
      const q = refs.search.value.trim().toLowerCase();
      const all = [...refs.pool.querySelectorAll('.champ:not(.locked):not(.taken)')];
      const exact = all.find((c) => c.dataset.champ.toLowerCase() === q);
      const pick = exact || all[0];
      if (pick) {
        store.apply(pick.dataset.champ);
        refs.search.value = '';
        store.setSearch('');
        renderPool();
      }
      return;
    }
    if (e.key === 'Backspace' && !typing) { e.preventDefault(); store.undo(); }
  });

  store.subscribe((state, opts) => {
    if (opts?.poolOnly) { renderPool(); return; }
    if (opts?.hoverOnly) { showDetail(state.hover); return; }
    renderAll();
  });

  return { render: renderAll, renderAll };
}
