import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../proxy-cloudflare-worker/worker.js';
import { buildCoachEmail } from '../proxy-cloudflare-worker/sportNotify.js';

const ORIGIN = 'https://bianchiluca-del.github.io';
const req = (auth = 'Bearer tok') => new Request('https://w.dev/v1/sport/notify-coach', {
  method: 'POST', headers: { Origin: ORIGIN, Authorization: auth, 'Content-Type': 'application/json' }, body: '{}',
});
const env = { RESEND_API_KEY: 're_test', SPORT_NOTIFY_TO: 'coach@example.com', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_x' };

function mockFetch(notice, { resendOk = true } = {}) {
  const calls = [];
  globalThis.fetch = async (url, opts = {}) => {
    calls.push({ url: String(url), opts });
    if (String(url).includes('/auth/v1/user')) return new Response(JSON.stringify({ id: 'u1', email: 'c@x.com' }), { status: 200 });
    if (String(url).includes('/rpc/sport_claim_coach_notice')) return new Response(JSON.stringify(notice), { status: 200 });
    if (String(url).includes('api.resend.com')) return new Response(resendOk ? '{"id":"e1"}' : '{"message":"bad"}', { status: resendOk ? 200 : 403 });
    throw new Error('unexpected ' + url);
  };
  return calls;
}

test('e-mail : texte clair, nom échappé, lien vers les clients', () => {
  const mail = buildCoachEmail({ label: '<b>Marie</b>', status: 'a_valider', email: 'm@x.com' }, { to: 'coach@example.com' });
  assert.equal(mail.subject, '<b>Marie</b> attend ta validation');
  assert.ok(mail.html.includes('&lt;b&gt;Marie&lt;/b&gt;'));
  assert.ok(!mail.html.includes('<b>Marie'));
  assert.match(mail.text, /\?onglet=clients/);
  assert.deepEqual(mail.to, ['coach@example.com']);
  assert.match(buildCoachEmail({ label: 'Paul', status: 'bloque' }, { to: 'a@b.c' }).subject, /signal rouge/);
});

test('route : envoie l’e-mail quand la base l’autorise', async () => {
  const calls = mockFetch({ notify: true, label: 'Marie', status: 'a_valider' });
  const res = await worker.fetch(req(), env);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { emailed: true });
  const sent = calls.find((c) => c.url.includes('api.resend.com'));
  assert.ok(sent);
  assert.equal(sent.opts.headers.Authorization, 'Bearer re_test');
  assert.deepEqual(JSON.parse(sent.opts.body).to, ['coach@example.com']);
});

test('route : pas de doublon si la base dit déjà envoyé', async () => {
  const calls = mockFetch({ notify: false, reason: 'already_sent' });
  const res = await worker.fetch(req(), env);
  assert.deepEqual(await res.json(), { emailed: false, reason: 'already_sent' });
  assert.ok(!calls.some((c) => c.url.includes('api.resend.com')));
});

test('route : refuse sans connexion', async () => {
  mockFetch({ notify: true });
  globalThis.fetch = async () => new Response('{}', { status: 401 });
  const res = await worker.fetch(req('Bearer nope'), env);
  assert.equal(res.status, 401);
});

test('route : sans clé Resend, rien n’est envoyé', async () => {
  const calls = mockFetch({ notify: true, label: 'X', status: 'a_valider' });
  const res = await worker.fetch(req(), { SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_x' });
  assert.deepEqual(await res.json(), { emailed: false, reason: 'email_not_configured' });
  assert.ok(!calls.some((c) => c.url.includes('rpc')));
});

test('route : échec Resend signalé', async () => {
  mockFetch({ notify: true, label: 'X', status: 'a_valider' }, { resendOk: false });
  const res = await worker.fetch(req(), env);
  assert.equal(res.status, 502);
});
