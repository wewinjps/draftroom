// Series state: teams, series length, per-game draft log, Fearless locks.
import { stepsFor, fearlessLocks } from './rules.js';
import { indexTeams } from './analytics.js';

export function createStore(loadDataset, loadLedger) {
  const listeners = new Set();
  const state = {
    ds: null, ledger: null, teams: null,
    ourTeam: 'Cloud9', opponent: 'Team Liquid', bestOf: 3, side: 'blue',
    gameIndex: 0,
    games: [],          // committed games: { winner: 'us'|'them', side, usPicks:[{champion,role}], themPicks:[], usBans:[], themBans:[] }
    log: [],            // current game: [{ step: n, champion }]
    hover: null,
    roleFilter: 'All',
    search: '',
  };

  async function init() {
    const [ds, ledgerDoc] = await Promise.all([loadDataset(), loadLedger()]);
    state.ds = ds;
    state.ledger = ledgerDoc.games;
    state.teams = indexTeams(state.ledger);   // Map-based profiles used by the scout/prep views
    ds.champByName = state.champByName = new Map(ds.champions.map((c) => [c.name, c]));
    ds.topMeta = state.topMeta = new Set(ds.champions.slice()
      .sort((a, b) => b.picks - a.picks).slice(0, 20).map((c) => c.name));
    const teamNames = Object.keys(ds.teams).sort((a, b) => ds.teams[b].games - ds.teams[a].games);
    state.teamNames = teamNames;
    const params = new URLSearchParams(location.search);
    if (params.get('our') && ds.teams[params.get('our')]) state.ourTeam = params.get('our');
    else if (!ds.teams[state.ourTeam]) state.ourTeam = teamNames[0];
    if (params.get('opp') && ds.teams[params.get('opp')] && params.get('opp') !== state.ourTeam) state.opponent = params.get('opp');
    if (state.opponent === state.ourTeam) state.opponent = teamNames.find((t) => t !== state.ourTeam);
    if (params.get('bo') === '5') state.bestOf = 5;
    if (params.get('side') === 'red') state.side = 'red';
    restore();
    return state;
  }

  function restore() {
    try {
      const raw = JSON.parse(localStorage.getItem('draftroom.v2') || 'null');
      if (raw && raw.ourTeam === state.ourTeam && raw.opponent === state.opponent && raw.bestOf === state.bestOf) {
        state.games = raw.games || [];
        state.gameIndex = Math.min(raw.gameIndex || 0, state.bestOf - 1);
        state.log = raw.log || [];
        state.side = raw.side || state.side;
      }
    } catch { /* ignore corrupt storage */ }
  }

  function persist() {
    try {
      localStorage.setItem('draftroom.v2', JSON.stringify({
        ourTeam: state.ourTeam, opponent: state.opponent, bestOf: state.bestOf,
        games: state.games, gameIndex: state.gameIndex, log: state.log, side: state.side,
      }));
    } catch { /* storage may be full or blocked */ }
  }

  const emit = () => { persist(); listeners.forEach((fn) => fn(state)); };
  const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

  // ---- derived ----
  const steps = () => stepsFor(state.side);
  const currentStep = () => steps()[state.log.length] || null;

  function currentGame() {
    const st = steps();
    const usPicks = [], themPicks = [], usBans = [], themBans = [];
    for (const entry of state.log) {
      const step = st[entry.step];
      const target = step.type === 'ban'
        ? (step.team === 'us' ? usBans : themBans)
        : (step.team === 'us' ? usPicks : themPicks);
      target.push(step.type === 'ban' ? { champion: entry.champion } : { champion: entry.champion, role: '' });
    }
    return { steps: st, usPicks, themPicks, usBans, themBans };
  }

  const locks = () => fearlessLocks(state.games, state.gameIndex);

  function unavailable() {
    const g = currentGame();
    const set = new Map(locks());
    for (const b of [...g.usBans, ...g.themBans]) set.set(b.champion, set.get(b.champion) || 0);
    for (const p of [...g.usPicks, ...g.themPicks]) set.set(p.champion, set.get(p.champion) || 0);
    return set;
  }

  // ---- actions ----
  function set(key, value) {
    if (key === 'bestOf') {
      state.bestOf = Number(value);
      state.games = state.games.slice(0, state.bestOf);
      state.gameIndex = Math.min(state.gameIndex, state.bestOf - 1);
      state.log = [];
    } else if (key === 'ourTeam') {
      state.ourTeam = value;
      if (state.opponent === value) state.opponent = state.teamNames.find((t) => t !== value);
      resetAll();
    } else if (key === 'opponent') {
      state.opponent = value; resetAll();
    } else {
      state[key] = value;
    }
    emit();
  }

  function resetAll() {
    state.games = [];
    state.gameIndex = 0;
    state.log = [];
    state.side = 'blue';
  }

  function apply(champion) {
    const step = currentStep();
    if (!step || !champion) return false;
    if (unavailable().has(champion)) return false;
    state.log.push({ step: step.i, champion });
    emit();
    return true;
  }

  function undo() {
    if (!state.log.length) return;
    state.log.pop();
    emit();
  }

  function resetGame() {
    state.log = [];
    emit();
  }

  function commitGame(winner) {
    const g = currentGame();
    state.games[state.gameIndex] = {
      winner, side: state.side,
      usPicks: g.usPicks, themPicks: g.themPicks, usBans: g.usBans, themBans: g.themBans,
    };
    state.log = [];
    if (state.gameIndex < state.bestOf - 1) state.gameIndex += 1;
    state.side = state.side === 'blue' ? 'red' : 'blue';  // sides swap by default between games
    emit();
  }

  function gotoGame(i) {
    if (i < 0 || i >= state.bestOf) return;
    state.gameIndex = i;
    state.log = [];
    const prior = state.games[i];
    if (prior) state.side = prior.side;
    emit();
  }

  function setHover(champ) { state.hover = champ; listeners.forEach((fn) => fn(state, { hoverOnly: true })); }
  function setFilter(f) { state.roleFilter = f; emit(); }
  function setSearch(q) { state.search = q; listeners.forEach((fn) => fn(state, { poolOnly: true })); }

  const seriesScore = () => state.games.reduce((acc, g) => {
    if (g?.winner === 'us') acc.us += 1;
    if (g?.winner === 'them') acc.them += 1;
    return acc;
  }, { us: 0, them: 0 });

  return {
    state, init, subscribe, steps, currentStep, currentGame, locks, unavailable,
    set, apply, undo, resetGame, commitGame, gotoGame, setHover, setFilter, setSearch, seriesScore,
  };
}
