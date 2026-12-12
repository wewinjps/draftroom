import test from 'node:test';
import assert from 'node:assert';
import { ORDER, stepsFor, fearlessLocks } from '../src/rules.js';
import { indexTeams } from '../src/analytics.js';
import { teamBaseline } from '../src/model.js';

// (1) ORDER has 20 steps, 10 bans and 10 picks, 5 per side per type
test('ORDER structure', () => {
  assert.strictEqual(ORDER.length, 20);
  const bans = ORDER.filter(s => s[0] === 'ban');
  const picks = ORDER.filter(s => s[0] === 'pick');
  assert.strictEqual(bans.length, 10);
  assert.strictEqual(picks.length, 10);

  const blueBans = bans.filter(s => s[1] === 'blue');
  const redBans = bans.filter(s => s[1] === 'red');
  assert.strictEqual(blueBans.length, 5);
  assert.strictEqual(redBans.length, 5);

  const bluePicks = picks.filter(s => s[1] === 'blue');
  const redPicks = picks.filter(s => s[1] === 'red');
  assert.strictEqual(bluePicks.length, 5);
  assert.strictEqual(redPicks.length, 5);
});

// (2) stepsFor('red') maps blue-side steps to team 'them' and red-side steps to 'us'
test('stepsFor perspective', () => {
  const steps = stepsFor('red');
  steps.forEach(s => {
    if (s.side === 'blue') assert.strictEqual(s.team, 'them');
    if (s.side === 'red') assert.strictEqual(s.team, 'us');
  });
});

// (3) fearlessLocks only counts champions picked in games before the given game index, and keeps the earliest game number
test('fearlessLocks tracking', () => {
  const games = [
    { usPicks: [{ champion: 'Gnar' }], themPicks: [{ champion: 'Azir' }] },
    { usPicks: [{ champion: 'Vi' }], themPicks: [{ champion: 'Gnar' }] },
    { usPicks: [{ champion: 'Ahri' }], themPicks: [{ champion: 'Jax' }] },
  ];
  const locks = fearlessLocks(games, 2); // after 2 games, before game index 2 (game 3)
  assert.strictEqual(locks.size, 3);
  assert.strictEqual(locks.get('Gnar'), 1); // Earliest
  assert.strictEqual(locks.get('Azir'), 1);
  assert.strictEqual(locks.get('Vi'), 2);
  assert.strictEqual(locks.has('Ahri'), false);
});

// (4) indexTeams on a two-game fake ledger reports the right games/wins/sides/picks counts
test('indexTeams analytics', () => {
  const ledger = [
    { id: 'm1_1', t1: 'T1', t2: 'GEN', p1: [['Azir', 'mid']], p2: [['Vi', 'jgl']], b1: ['Maokai'], b2: ['Jax'], w: 1, d: '2026-01-01', gim: 1 },
    { id: 'm1_2', t1: 'GEN', t2: 'T1', p1: [['Gnar', 'top']], p2: [['Azir', 'mid']], b1: ['Vi'], b2: ['Ahri'], w: 2, d: '2026-01-01', gim: 2 },
  ];
  const teams = indexTeams(ledger);
  const t1 = teams.get('T1');
  assert.strictEqual(t1.games, 2);
  assert.strictEqual(t1.wins, 2);
  assert.strictEqual(t1.sides.blue, 1);
  assert.strictEqual(t1.sides.red, 1);
  assert.strictEqual(t1.picks.get('Azir'), 2);
});

// (5) teamBaseline(ds, a, b) returns exactly 0.5 when both teams have the same win rate
test('teamBaseline baseline', () => {
  const ds = {
    model: {
      weights: [0, 0, 0, 1], // intercept, strength, meta, winrate_diff
      normalization: { mean: [0, 0, 0], std: [1, 1, 1] }
    },
    teams: {
      'T1': { winRate: 0.6 },
      'GEN': { winRate: 0.6 }
    }
  };
  const base = teamBaseline(ds, 'T1', 'GEN');
  assert.strictEqual(base.probability, 0.5);
});
