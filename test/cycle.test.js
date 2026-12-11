import test from 'node:test';
import assert from 'node:assert/strict';
import { cycleInfo, readCycleStart, saveCycleStart, suggestsCycleMode, tracksCycle } from '../src/lib/cycle.js';

test('phases d’un cycle de 28 jours', () => {
  const at = today => cycleInfo({ lastStart: '2026-12-01', length: 28, today });
  assert.equal(at('2026-12-01').day, 1);
  assert.equal(at('2026-12-03').phase, 'menstrual');
  assert.equal(at('2026-12-08').phase, 'follicular');
  assert.equal(at('2026-12-14').phase, 'ovulation'); // jour 14
  assert.equal(at('2026-12-18').phase, 'luteal');
  assert.equal(at('2026-12-24').phase, 'lateLuteal'); // jour 24
  assert.equal(at('2026-12-24').daysToNext, 5);
  assert.equal(at('2026-12-24').nextStart, '2026-12-29');
  assert.ok(suggestsCycleMode(at('2026-12-26')));
  assert.ok(!suggestsCycleMode(at('2026-12-10')));
});

test('dates impossibles ou trop anciennes : on redemande', () => {
  assert.equal(cycleInfo({ lastStart: '2027-01-05', today: '2026-12-10' }), null);
  assert.equal(cycleInfo({ lastStart: '2026-06-01', today: '2026-12-10' }), null);
  assert.equal(cycleInfo({ lastStart: '' }), null);
});

test('la date la plus récente gagne', () => {
  const data = {}; const storage = { getItem: k => data[k] ?? null, setItem: (k, v) => { data[k] = v; } };
  assert.equal(readCycleStart('u', { lastPeriodStart: '2026-11-20' }, storage), '2026-11-20');
  saveCycleStart('u', '2026-12-18', storage);
  assert.equal(readCycleStart('u', { lastPeriodStart: '2026-11-20' }, storage), '2026-12-18');
});

test('suivi réservé aux cycles naturels présents', () => {
  assert.ok(tracksCycle({ sex: 'female', lifeStage: 'cycles', periodPattern: 'regular' }));
  assert.ok(!tracksCycle({ sex: 'female', lifeStage: 'cycles', periodPattern: 'absent' }));
  assert.ok(!tracksCycle({ sex: 'female', lifeStage: 'contraception' }));
  assert.ok(!tracksCycle({ sex: 'male' }));
});
