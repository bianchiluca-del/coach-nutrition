import test from 'node:test';
import assert from 'node:assert/strict';
import { ANNOUNCEMENTS, markAnnouncementSeen, nextAnnouncement, readSeenAnnouncements } from '../src/lib/announcements.js';

const memory = () => { const data = {}; return { getItem: key => data[key] ?? null, setItem: (key, value) => { data[key] = String(value); } }; };

test('une annonce s’affiche une seule fois', () => {
  const storage = memory();
  const first = nextAnnouncement({ seen: readSeenAnnouncements(storage), todayKey: '2026-12-10' });
  assert.equal(first.id, 'batch-cooking-2026-12');
  markAnnouncementSeen(first.id, storage);
  assert.equal(nextAnnouncement({ seen: readSeenAnnouncements(storage), todayKey: '2026-12-11' }), null);
});

test('une annonce expirée n’est plus montrée', () => {
  assert.equal(nextAnnouncement({ seen: [], todayKey: '2027-03-01' }), null);
});

test('chaque annonce mène vers un onglet existant', () => {
  for (const item of ANNOUNCEMENTS) assert.ok(['journal', 'plan', 'semaine', 'recettes', 'suivi', 'mesures', 'settings'].includes(item.section));
});
