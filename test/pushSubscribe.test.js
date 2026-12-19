import test from 'node:test';
import assert from 'node:assert/strict';
import { PUSH_REFUSED_MESSAGE, subscribeWithKey } from '../src/lib/pushSubscribe.js';

const key = Uint8Array.from([4, 1, 2, 3]);
const other = Uint8Array.from([4, 9, 9, 9]);
const domError = name => Object.assign(new Error(name), { name });

function fakeManager({ existing = null, failures = [] } = {}) {
  const state = { current: existing, subscribeCalls: 0, unsubscribed: 0 };
  const makeSub = k => ({ endpoint: `https://push/${state.subscribeCalls}`, options: { applicationServerKey: k.buffer }, unsubscribe: async () => { state.unsubscribed += 1; state.current = null; return true; } });
  if (existing) state.current = makeSub(existing);
  return {
    state,
    getSubscription: async () => state.current,
    subscribe: async ({ applicationServerKey }) => {
      state.subscribeCalls += 1;
      const failure = failures.shift();
      if (failure) throw domError(failure);
      state.current = makeSub(applicationServerKey);
      return state.current;
    },
  };
}

test('réutilise un abonnement qui a la bonne clé', async () => {
  const m = fakeManager({ existing: key });
  await subscribeWithKey(m, key);
  assert.equal(m.state.subscribeCalls, 0);
});

test('clé changée : retire l’ancien abonnement puis se réabonne', async () => {
  const m = fakeManager({ existing: other });
  const sub = await subscribeWithKey(m, key);
  assert.equal(m.state.unsubscribed, 1);
  assert.equal(m.state.subscribeCalls, 1);
  assert.ok(sub.endpoint);
});

test('InvalidAccessError : nettoie et réessaie une seule fois', async () => {
  const m = fakeManager({ failures: ['InvalidAccessError'] });
  const sub = await subscribeWithKey(m, key);
  assert.equal(m.state.subscribeCalls, 2);
  assert.ok(sub.endpoint);
});

test('deux refus : message clair, sans boucle', async () => {
  const m = fakeManager({ failures: ['InvalidAccessError', 'InvalidAccessError'] });
  await assert.rejects(subscribeWithKey(m, key), error => error.message === PUSH_REFUSED_MESSAGE && error.expected === true);
  assert.equal(m.state.subscribeCalls, 2);
});

test('autre erreur (permission) : remontée telle quelle', async () => {
  const m = fakeManager({ failures: ['NotAllowedError'] });
  await assert.rejects(subscribeWithKey(m, key), error => error.name === 'NotAllowedError');
});
