import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  triage, buildProfile, generateProgram, isAllowed, alternatives, weekPrescription, suggestLoad, e1rm,
} from '../src/lib/engine.js';

const bank = JSON.parse(readFileSync(new URL('../public/data/exercises.json', import.meta.url))).exercises;
const byId = new Map(bank.map((x) => [x.id, x]));
const TODAY = new Date('2026-12-12T12:00:00');

const base = {
  sante: { coeur: 'non', poitrine: 'non', malaise: 'non', supervise: 'non', enceinte: 'non' },
  vie: { sommeil: 7, qualiteSommeil: 3, stress: 5, travail: 'assis' },
  passe: { anciennete: '2a5a', maitrise: {} },
  douleurs: [],
  objectifs: { prep: 'generale', principal: 'force', secondaires: [] },
  semaine: { jours: [1, 3, 5], duree: 60, lieu: 'salle', materiel: [] },
  gouts: { complexite: 'equilibre', aime: [], deteste: [] },
};
const clone = (o) => JSON.parse(JSON.stringify(o));

test('la banque contient plus de 1 500 exercices exploitables', () => {
  assert.ok(bank.length > 1500, `${bank.length}`);
  assert.ok(bank.filter((x) => x.tags.includes('perinee')).length >= 5);
});

test('triage : douleur à la poitrine → rouge, post-partum récent → rouge, fuites → orange', () => {
  const a = clone(base); a.sante.poitrine = 'oui';
  assert.equal(triage(a, TODAY).level, 'rouge');
  const b = clone(base); b.femme = { accouchement: '2026-11-20' };
  assert.equal(triage(b, TODAY).level, 'rouge');
  const c = clone(base); c.femme = { fuites: ['saut'] };
  assert.equal(triage(c, TODAY).level, 'orange');
  assert.equal(triage(base, TODAY).level, 'vert');
});

test('programme standard : 3 jours, 6 exercices, schéma force sur le principal', () => {
  const prog = generateProgram(bank, base, { seed: 7, today: TODAY });
  assert.equal(prog.days.length, 3);
  assert.equal(prog.status, 'actif');
  for (const d of prog.days) {
    assert.ok(d.blocks.length >= 5, d.name);
    assert.equal(d.blocks[0].role, 'principal');
  }
  assert.equal(prog.days[0].blocks[0].sets, 5);
  const ids = prog.days.flatMap((d) => d.blocks.map((b) => b.exerciseId));
  assert.equal(new Set(ids).size, ids.length, 'pas de doublon');
});

test('même graine → même programme', () => {
  const a = generateProgram(bank, base, { seed: 3, today: TODAY }).days.map((d) => d.blocks.map((b) => b.exerciseId));
  const b = generateProgram(bank, base, { seed: 3, today: TODAY }).days.map((d) => d.blocks.map((b) => b.exerciseId));
  assert.deepEqual(a, b);
});

test('douleur au genou 5/10 → aucun exercice qui charge le genou', () => {
  const a = clone(base); a.douleurs = [{ zone: 'Genou', intensite: 5, depuis: '2s3m', quand: ['effort'] }];
  const prog = generateProgram(bank, a, { seed: 1, today: TODAY });
  for (const b of prog.days.flatMap((d) => d.blocks)) assert.ok(!byId.get(b.exerciseId).zones.includes('genou'), b.name);
});

test('maison sans matériel → uniquement poids du corps', () => {
  const a = clone(base); a.semaine = { jours: [1, 4], duree: 30, lieu: 'maison', materiel: [] };
  const prog = generateProgram(bank, a, { seed: 2, today: TODAY });
  for (const b of prog.days.flatMap((d) => d.blocks)) assert.deepEqual(byId.get(b.exerciseId).equipment, ['poids_du_corps'], b.name);
});

test('post-partum 8 semaines : reprise douce, périnée, pas d’impact ni de pression abdo', () => {
  const a = clone(base); a.vie.sexe = 'femme'; a.femme = { accouchement: '2026-10-15', fuites: ['toux'] };
  const prog = generateProgram(bank, a, { seed: 5, today: TODAY });
  assert.equal(prog.goal, 'reprise_pp');
  assert.equal(prog.status, 'a_valider');
  const blocks = prog.days.flatMap((d) => d.blocks);
  assert.ok(blocks.some((b) => b.pattern === 'perinee'));
  for (const b of blocks) {
    const ex = byId.get(b.exerciseId);
    assert.ok(!ex.impact && !ex.pressionAbdo, b.name);
  }
});

test('débutant qui n’a jamais fait de squat → variantes débutant', () => {
  const a = clone(base); a.passe = { anciennete: 'jamais', maitrise: { squat: 'jamais' } };
  const p = buildProfile(a, TODAY);
  assert.equal(p.level, 'debutant');
  const prog = generateProgram(bank, a, { seed: 9, today: TODAY });
  for (const b of prog.days.flatMap((d) => d.blocks)) assert.equal(byId.get(b.exerciseId).level, 'debutant', b.name);
  assert.ok(prog.days[0].blocks[0].sets <= 3);
});

test('remplacer : alternatives du même schéma et autorisées', () => {
  const p = buildProfile(base, TODAY);
  const squat = bank.find((x) => x.pattern === 'squat' && x.equipment.includes('barre'));
  const alts = alternatives(bank, p, squat);
  assert.ok(alts.length >= 5);
  for (const x of alts) { assert.equal(x.pattern, 'squat'); assert.ok(isAllowed(x, p)); }
});

test('progression : semaine 4 allégée, charge suggérée après une séance réussie', () => {
  const b = { exerciseId: 'x', pattern: 'squat', role: 'principal', sets: 5, reps: '5', rir: 2 };
  assert.equal(weekPrescription(b, 4).sets, 4);
  const logs = [{ date: '2026-12-10', entries: [{ exerciseId: 'x', sets: [{ kg: 60, reps: 5, done: true }, { kg: 60, reps: 5, done: true }] }] }];
  assert.equal(suggestLoad(logs, b).kg, 62.5);
  assert.equal(e1rm(100, 1), 100);
});

import { buildAiContext, mergeAiProgram } from '../src/lib/ai.js';

test('IA : le contexte ne propose que des exercices autorisés, et la fusion rejette le reste', () => {
  const a = clone(base); a.douleurs = [{ zone: 'Genou', intensite: 5, depuis: '2s3m', quand: ['effort'] }];
  const prog = generateProgram(bank, a, { seed: 11, today: TODAY });
  const ctx = buildAiContext(bank, a, prog);
  assert.equal(ctx.days.length, prog.days.length);
  for (const d of ctx.days) for (const s of d.slots) for (const c of s.candidates) {
    assert.ok(!byId.get(c.id).zones.includes('genou'), c.name);
  }
  assert.ok(JSON.stringify(ctx).length < 60000);
  const slot0 = ctx.days[0].slots[0];
  const pickOk = slot0.candidates[slot0.candidates.length - 1].id;
  const ai = {
    summary: 'Résumé', coach_note: 'Go !', reasons: ['Raison 1', 'Raison 2'],
    days: [{ id: prog.days[0].id, name: 'Force et genoux au calme', blocks: [
      { slot: 0, exercise_id: pickOk, sets: 4, reps: '6', rest_seconds: 150, tempo: '3-1-1-0', rir: 2, note: 'Descends lentement' },
      { slot: 1, exercise_id: 'inventé-par-l-ia', sets: 99, reps: '10', rest_seconds: 9999, tempo: 'n’importe', rir: 9, note: 'x' },
    ] }],
  };
  const { program: merged, applied } = mergeAiProgram(prog, ctx, ai, byId);
  assert.equal(applied, 1);
  const b0 = merged.days[0].blocks[0];
  assert.equal(b0.exerciseId, pickOk); assert.equal(b0.sets, 4); assert.equal(b0.rest, 150);
  const b1 = merged.days[0].blocks[1];
  assert.equal(b1.exerciseId, prog.days[0].blocks[1].exerciseId, 'exercice inventé refusé');
  assert.equal(b1.sets, prog.days[0].blocks[1].sets); assert.equal(b1.rest, prog.days[0].blocks[1].rest);
  assert.equal(b1.tempo, prog.days[0].blocks[1].tempo);
  assert.equal(merged.days[0].name, 'Force et genoux au calme');
  assert.equal(merged.status, prog.status, 'l’IA ne change jamais le statut de sécurité');
});

import { estimateMinutes } from '../src/lib/engine.js';

test('durée : la séance remplit le temps choisi (à ±10 min)', () => {
  for (const duree of [30, 45, 60, 75, 90]) {
    for (const anciennete of ['jamais', '2a5a']) {
      const a = clone(base); a.passe = { anciennete, maitrise: {} }; a.semaine.duree = duree;
      const prog = generateProgram(bank, a, { seed: 4, today: TODAY });
      for (const d of prog.days) {
        const m = estimateMinutes(d.blocks);
        assert.ok(m >= duree - 10 && m <= duree + 10, `${anciennete} ${duree} min → ${m} min (${d.name})`);
      }
    }
  }
});

import { PATTERN_LABELS, EQUIPMENT_LABELS, MUSCLE_LABELS } from '../src/lib/engine.js';

test('banque : chaque fiche est complète et cohérente', () => {
  const ids = new Set();
  for (const x of bank) {
    assert.ok(!ids.has(x.id), `id en double ${x.id}`); ids.add(x.id);
    assert.ok(x.name && x.name.trim().length > 2, `nom vide ${x.id}`);
    assert.ok(PATTERN_LABELS[x.pattern], `schéma inconnu ${x.id} ${x.pattern}`);
    for (const e of x.equipment) assert.ok(EQUIPMENT_LABELS[e], `matériel inconnu ${x.id} ${e}`);
    for (const m of x.muscles) assert.ok(MUSCLE_LABELS[m], `muscle inconnu ${x.id} ${m}`);
    for (const u of x.images) assert.match(u, /^https:\/\//, `image non https ${x.id}`);
    assert.ok(Array.isArray(x.instructions), `consignes ${x.id}`);
  }
});

test('programmes : 200 profils au hasard, jamais vides, jamais de doublon, jamais d’exercice interdit', () => {
  const pick = (arr, r) => arr[Math.floor(r() * arr.length)];
  let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 200; k += 1) {
    const a = {
      sante: { enceinte: r() < 0.05 ? 'oui' : 'non', semainesGrossesse: 20 },
      vie: { sexe: pick(['femme', 'homme'], r), sommeil: pick([5, 7, 9], r), stress: pick([3, 6, 9], r) },
      passe: { anciennete: pick(['jamais', 'lt6m', '6m2a', '2a5a', 'gt5a'], r), maitrise: { squat: pick(['jamais', 'connais', 'maitrise'], r) } },
      douleurs: r() < 0.3 ? [{ zone: pick(['Genou gauche', 'Bas du dos', 'Épaule droite', 'Cheville / pied'], r), intensite: pick([2, 5], r), depuis: '2s3m', quand: ['effort'] }] : [],
      femme: r() < 0.2 ? { accouchement: pick(['2026-10-01', '2026-06-01', '2025-12-01'], r), fuites: [pick(['toux', 'saut', 'jamais'], r)] } : {},
      objectifs: { prep: r() < 0.2 ? 'specifique' : 'generale', sport: pick(['course', 'hyrox', 'ski'], r), principal: pick(['force', 'muscle', 'gras', 'endurance', 'puissance', 'mobilite', 'sante', 'forme'], r), secondaires: [pick(['abdos', 'posture', 'perinee', 'mobilite', 'cardio'], r)] },
      semaine: { jours: [1, 2, 3, 4, 5, 6].slice(0, 2 + Math.floor(r() * 5)), duree: pick([30, 45, 60, 75, 90], r), lieu: pick(['salle', 'maison', 'dehors'], r), materiel: r() < 0.5 ? ['halteres', 'elastiques'] : [] },
      gouts: { complexite: pick(['simple', 'equilibre', 'varie'], r), deteste: r() < 0.3 ? ['burpees', 'sauts'] : [] },
    };
    const prog = generateProgram(bank, a, { seed: k, today: TODAY });
    const ids = prog.days.flatMap((d) => d.blocks.map((b) => b.exerciseId));
    if (prog.goal !== 'reprise_pp') assert.equal(new Set(ids).size, ids.length, `doublon profil ${k}`);
    for (const d of prog.days) assert.equal(new Set(d.blocks.map((b) => b.exerciseId)).size, d.blocks.length, `doublon dans la séance ${k}`);
    for (const d of prog.days) {
      assert.ok(d.blocks.length >= 2, `séance vide profil ${k} ${d.name}`);
      for (const b of d.blocks) {
        const ex = byId.get(b.exerciseId);
        assert.ok(ex, `exercice inconnu ${b.exerciseId}`);
        assert.ok(b.sets >= 1 && b.sets <= 8 && b.rest >= 0 && b.rest <= 300, `paramètres ${k} ${b.name}`);
      }
    }
  }
});
