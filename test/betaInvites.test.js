import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canDeleteInvite } from '../src/lib/betaInvites.js';

test('seules les invitations non utilisées sont supprimables', () => {
  assert.equal(canDeleteInvite({ status: 'pending' }), true);
  assert.equal(canDeleteInvite({ status: 'revoked' }), true);
  assert.equal(canDeleteInvite({ status: 'expired' }), true);
  assert.equal(canDeleteInvite({ status: 'active', email: 'client@example.com', used_at: '2026-10-14' }), false);
  assert.equal(canDeleteInvite({ status: 'revoked', used_at: '2026-10-14' }), false);
  assert.equal(canDeleteInvite(null), false);
});

test('la suppression côté base est réservée au coach et aux codes non utilisés', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261201100000_coach_delete_beta_invite.sql', import.meta.url), 'utf8');
  assert.match(sql, /current_user_is_coach\(\)/);
  assert.match(sql, /and used_by is null/);
  assert.match(sql, /revoke all on function public\.coach_delete_beta_invite\(uuid\) from public, anon, authenticated/);
  assert.doesNotMatch(sql, /grant execute[^;]*to anon/);
});
