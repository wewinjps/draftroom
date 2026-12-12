// App bootstrap: load data, wire the shell, switch views.
import { createStore } from './store.js';
import { mountDraft } from './views/draft.js';
import { mountScout } from './views/scout.js';
import { mountPool } from './views/pool.js';
import { mountPrep } from './views/prep.js';

const loadJSON = (url) => fetch(url, { cache: 'no-cache' }).then((r) => {
  if (!r.ok) throw new Error(`${url} → ${r.status}`);
  return r.json();
});

const toast = (msg) => {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 1800);
};

async function main() {
  const store = createStore(() => loadJSON('data/dataset.json'), () => loadJSON('data/games.json'));
  const state = await store.init();

  // dataset badge
  const badge = document.getElementById('datasetBadge');
  badge.textContent = `${state.ds.meta.games} games · ${state.ds.meta.teams} teams · ${state.ds.meta.date_range[0]}→${state.ds.meta.date_range[1]}`;

  // selectors
  const ourSel = document.getElementById('ourTeam');
  const oppSel = document.getElementById('opponent');
  const boSel = document.getElementById('bestOf');
  const sideSel = document.getElementById('side');
  ourSel.innerHTML = state.teamNames.map((t) => `<option ${t === state.ourTeam ? 'selected' : ''}>${t}</option>`).join('');
  oppSel.innerHTML = state.teamNames.filter((t) => t !== state.ourTeam)
    .map((t) => `<option ${t === state.opponent ? 'selected' : ''}>${t}</option>`).join('');
  boSel.value = String(state.bestOf);
  sideSel.value = state.side;

  ourSel.addEventListener('change', (e) => {
    store.set('ourTeam', e.target.value);
    oppSel.innerHTML = store.state.teamNames.filter((t) => t !== e.target.value)
      .map((t) => `<option ${t === store.state.opponent ? 'selected' : ''}>${t}</option>`).join('');
  });
  oppSel.addEventListener('change', (e) => store.set('opponent', e.target.value));
  boSel.addEventListener('change', (e) => { store.set('bestOf', e.target.value); renderSide(); });
  sideSel.addEventListener('change', (e) => store.set('side', e.target.value));

  const renderSide = () => { sideSel.value = store.state.side; };

  document.getElementById('resetDraft').addEventListener('click', () => {
    store.resetGame();
    toast('Current game cleared');
  });
  document.getElementById('finishGame').addEventListener('click', () => {
    const step = store.currentStep();
    if (step) { toast('Finish the draft first — then commit the result'); return; }
    askWinner();
  });
  document.getElementById('printPrep').addEventListener('click', () => window.print());

  function askWinner() {
    const banner = document.getElementById('turnBanner');
    banner.className = 'turn';
    banner.innerHTML = `<span>Who won game ${store.state.gameIndex + 1}?</span>
      <button class="btn btn-primary" data-win="us">${store.state.ourTeam} won</button>
      <button class="btn" data-win="them">${store.state.opponent} won</button>`;
    banner.querySelectorAll('[data-win]').forEach((b) => b.addEventListener('click', () => {
      store.commitGame(b.dataset.win);
      renderSide();
      toast(`Game ${store.state.gameIndex} committed — Fearless locks updated`);
    }));
  }

  // views
  const views = {
    draft: mountDraft(document.getElementById('view-draft'), store),
    scout: mountScout(document.getElementById('view-scout'), store),
    pool: mountPool(document.getElementById('view-pool'), store),
    prep: mountPrep(document.getElementById('view-prep'), store),
  };
  let active = 'draft';
  document.querySelectorAll('.tab').forEach((tab) => tab.addEventListener('click', () => {
    active = tab.dataset.view;
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('is-active', t === tab));
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('is-active', v.id === `view-${active}`));
    if (views[active]) views[active].render();
  }));

  // a finished draft shows the winner buttons instead of a next step
  store.subscribe((s) => {
    renderSide();
    if (active === 'draft' && !store.currentStep() && !document.querySelector('#turnBanner [data-win]')) askWinner();
  });

  views.draft.renderAll();
  views.scout.render();
  views.pool.render();
  views.prep.render();

  // expose for debugging / screenshots
  window.__draftroom = { store };
}

main().catch((err) => {
  console.error(err);
  document.body.insertAdjacentHTML('afterbegin',
    `<div style="padding:16px;background:#3a1a20;border:1px solid #7a2b36;margin:16px;border-radius:8px">
       Could not start DraftRoom: ${err.message}</div>`);
});
