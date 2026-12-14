// Moteur de programme de Coach Sport.
// Il applique les règles de l'anamnèse (voir le document « Anamnèse Coach Sport ») :
// tri sanitaire, filtrage de la banque, choix du split, des séries, des variantes
// et explications. Tout est déterministe pour une même graine : testable et
// reproductible.

export const PATTERN_LABELS = {
  squat: 'Squat', charniere: 'Charnière de hanche', fente: 'Fente / unilatéral',
  poussee_h: 'Poussée horizontale', poussee_v: 'Poussée verticale',
  tirage_h: 'Tirage horizontal', tirage_v: 'Tirage vertical', gainage: 'Gainage',
  porter: 'Porter', cardio: 'Cardio', pliometrie: 'Pliométrie', mollets: 'Mollets',
  isolation_bras: 'Bras / épaules', isolation_jambes: 'Jambes (isolation)',
  mobilite: 'Mobilité', perinee: 'Périnée', respiration: 'Respiration',
};

export const MUSCLE_LABELS = {
  quadriceps: 'Quadriceps', ischios: 'Ischios', fessiers: 'Fessiers', adducteurs: 'Adducteurs',
  abducteurs: 'Abducteurs', mollets: 'Mollets', abdos: 'Abdos', lombaires: 'Lombaires',
  dorsaux: 'Dorsaux', milieu_dos: 'Milieu du dos', trapezes: 'Trapèzes', epaules: 'Épaules',
  pectoraux: 'Pectoraux', biceps: 'Biceps', triceps: 'Triceps', avant_bras: 'Avant-bras',
  cou: 'Cou', perinee: 'Périnée',
};

export const EQUIPMENT_LABELS = {
  barre: 'Barre et disques', halteres: 'Haltères', kettlebell: 'Kettlebell', elastiques: 'Élastiques',
  machine: 'Machines', poulie: 'Poulie', poids_du_corps: 'Poids du corps', ballon_medicinal: 'Ballon médicinal / wall ball',
  swiss_ball: 'Swiss ball', rouleau: 'Rouleau de massage', barre_ez: 'Barre EZ', banc: 'Banc',
  barre_traction: 'Barre de traction', trx: 'TRX / sangles', ergo: 'Rameur, vélo, ski-erg',
  sled: 'Sled (traîneau)', sandbag: 'Sandbag', autre: 'Autre',
};

const GYM_EQUIPMENT = ['barre', 'halteres', 'kettlebell', 'elastiques', 'machine', 'poulie', 'ballon_medicinal',
  'swiss_ball', 'rouleau', 'barre_ez', 'banc', 'barre_traction', 'ergo', 'autre'];

// ---------- Utilitaires ----------

export function seededRandom(seed = 1) {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function hashString(text) {
  let h = 2166136261;
  for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return Math.abs(h);
}

const has = (list, value) => Array.isArray(list) && list.includes(value);
const n = (v, fallback = null) => (v === '' || v === null || v === undefined || Number.isNaN(Number(v)) ? fallback : Number(v));

export function weeksSince(dateKey, today = new Date()) {
  if (!dateKey) return null;
  const d = new Date(dateKey + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return null;
  return Math.floor((today - d) / (7 * 24 * 3600 * 1000));
}

// ---------- 1. Tri sanitaire (rouge / orange / vert) ----------

export function triage(a = {}, today = new Date()) {
  const red = [];
  const orange = [];
  const s = a.sante || {};
  if (s.poitrine === 'oui') red.push('Douleur à la poitrine signalée');
  if (s.supervise === 'oui') red.push('Activité supervisée médicalement demandée');
  if (s.coeur === 'oui') orange.push('Problème cardiaque ou de tension');
  if (s.malaise === 'oui') orange.push('Étourdissements ou malaise depuis 12 mois');
  if (s.enceinte === 'oui') orange.push('Grossesse en cours');

  for (const d of a.douleurs || []) {
    const i = n(d.intensite, 0);
    if (i >= 7) red.push(`Douleur forte (${i}/10) : ${d.zone}`);
    else if (i >= 4) orange.push(`Douleur modérée (${i}/10) : ${d.zone}`);
    if (has(d.quand, 'repos') || has(d.quand, 'nuit')) red.push(`Douleur au repos ou la nuit : ${d.zone}`);
  }
  if ((a.alarme || []).some((x) => x !== 'aucun')) red.push('Signal d’alarme (fourmillements, choc récent, perte de force…)');
  for (const op of a.operations || []) {
    const year = n(op.annee);
    if (year && today.getFullYear() - year < 1) orange.push(`Opération récente : ${op.type || 'non précisée'}`);
  }

  const f = a.femme || {};
  const pp = weeksSince(f.accouchement, today);
  if (pp !== null && pp >= 0) {
    if (pp < 6) red.push('Accouchement il y a moins de 6 semaines');
    else if (pp < 52) orange.push('Post-partum de moins d’un an');
  }
  if (has(f.fuites, 'saut') || has(f.fuites, 'soulever')) orange.push('Fuites urinaires à l’effort');
  if (f.lourdeur && f.lourdeur !== 'non') orange.push('Sensation de lourdeur au bassin');
  if (f.cycles === 'absents') orange.push('Cycles absents (hors grossesse ou ménopause)');

  const level = red.length ? 'rouge' : orange.length ? 'orange' : 'vert';
  return { level, reasons: red.length ? red : orange };
}

// ---------- 2. Profil d'entraînement ----------

export function buildProfile(a = {}, today = new Date()) {
  const vie = a.vie || {};
  const passe = a.passe || {};
  const tests = a.tests || {};
  const f = a.femme || {};
  const sem = a.semaine || {};
  const obj = a.objectifs || {};

  const years = { jamais: 0, lt6m: 0, '6m2a': 1, '2a5a': 2, gt5a: 3 }[passe.anciennete] ?? 0;
  let level = years >= 2 ? 'avance' : years >= 1 ? 'intermediaire' : 'debutant';
  if (passe.arret === 'gt6m' && level !== 'debutant') level = level === 'avance' ? 'intermediaire' : 'debutant';

  let recovery = 0;
  const sleep = n(vie.sommeil, 7);
  if (sleep < 6) recovery -= 1;
  if (n(vie.qualiteSommeil, 3) <= 2) recovery -= 1;
  if (n(vie.stress, 5) >= 8) recovery -= 1;
  if (vie.travail === 'physique') recovery -= 1;
  if (sleep >= 8 && n(vie.stress, 5) <= 4) recovery += 1;
  const recoveryLabel = recovery <= -2 ? 'bas' : recovery >= 1 ? 'haut' : 'moyen';
  const volumeFactor = recoveryLabel === 'bas' ? 0.8 : 1;

  // Zones : 4 à 6/10 → exclues ; 1 à 3/10 → variantes douces (zones « à ménager »).
  const excludedZones = new Set();
  const gentleZones = new Set();
  for (const d of a.douleurs || []) {
    const i = n(d.intensite, 0);
    const zone = normalizeZone(d.zone);
    if (!zone) continue;
    if (i >= 4 || d.depuis === 'lt2s') excludedZones.add(zone);
    else if (i > 0) gentleZones.add(zone);
  }
  const preventionZones = new Set((a.blessures || []).map((b) => normalizeZone(b.zone)).filter(Boolean));

  const ppWeeks = weeksSince(f.accouchement, today);
  const postpartum = ppWeeks !== null && ppWeeks >= 0 && ppWeeks < 104;
  let ppPhase = 0;
  if (postpartum) ppPhase = ppWeeks < 6 ? 0 : ppWeeks < 12 ? 1 : ppWeeks < 26 ? 2 : 3;
  const leaks = (f.fuites || []).filter((x) => x !== 'jamais');
  const pelvicSymptoms = leaks.length > 0 || (f.lourdeur && f.lourdeur !== 'non');
  const diastasis = f.diastasis === '2' || f.diastasis === '3plus';
  const pregnant = a.sante?.enceinte === 'oui';
  const pregnancyWeeks = n(a.sante?.semainesGrossesse, 0);

  const runTestsOk = Boolean(f.testsCourseOk);
  const noImpact = pregnant || (postpartum && ppPhase < 3 && !runTestsOk) || has(leaks, 'saut') || (f.lourdeur && f.lourdeur !== 'non');
  const noPressure = pregnant || diastasis || (postpartum && ppPhase < 3);
  const noSupine = pregnant && pregnancyWeeks >= 16;
  const pelvicFocus = pelvicSymptoms || postpartum || has(obj.secondaires, 'perinee') || obj.principal === 'reprise_pp';

  // Maîtrise des mouvements : « jamais fait » → variantes débutant pour ce schéma.
  const mastery = passe.maitrise || {};
  const patternCap = {};
  const map = { squat: 'squat', souleve: 'charniere', developpe: 'poussee_h', traction: 'tirage_v', fente: 'fente', gainage: 'gainage' };
  for (const [k, pattern] of Object.entries(map)) {
    if (mastery[k] === 'jamais') patternCap[pattern] = 'debutant';
    else if (mastery[k] === 'connais' && level === 'avance') patternCap[pattern] = 'intermediaire';
  }

  let equipment;
  if (sem.lieu === 'salle') equipment = new Set([...GYM_EQUIPMENT, ...(sem.materiel || [])]);
  else equipment = new Set(sem.materiel || []);
  equipment.add('poids_du_corps');
  if (sem.lieu === 'dehors') equipment.add('poids_du_corps');

  return {
    level, recovery: recoveryLabel, volumeFactor,
    excludedZones: [...excludedZones], gentleZones: [...gentleZones], preventionZones: [...preventionZones],
    postpartum, ppPhase, ppWeeks, pelvicFocus, diastasis, pregnant, noImpact, noPressure, noSupine,
    patternCap, equipment: [...equipment],
    complexity: a.gouts?.complexite || 'equilibre',
    goal: obj.principal || 'forme',
    secondary: obj.secondaires || [],
    sport: obj.prep === 'specifique' ? obj.sport : null,
    sessionMinutes: n(sem.duree, 60),
    days: (sem.jours || []).length || 3,
    likes: a.gouts?.aime || [],
    dislikes: a.gouts?.deteste || [],
    tests,
  };
}

export function normalizeZone(zone) {
  const z = String(zone || '').toLowerCase();
  if (z.includes('genou')) return 'genou';
  if (z.includes('épaule') || z.includes('epaule')) return 'epaule';
  if (z.includes('dos') || z.includes('lomb')) return 'dos';
  if (z.includes('hanche')) return 'hanche';
  if (z.includes('cheville') || z.includes('pied')) return 'cheville';
  if (z.includes('poignet')) return 'poignet';
  if (z.includes('coude')) return 'coude';
  if (z.includes('cou')) return 'cou';
  return z || null;
}

// ---------- 3. Filtrage de la banque ----------

const LEVEL_RANK = { debutant: 0, intermediaire: 1, avance: 2 };

const DISLIKE_RX = {
  burpees: /burpee/i, sauts: /jump|saut|hop|bond/i, course: /run|course|footing|sprint/i,
  machines: null, sol: /floor|sol|lying|allong/i, poids_libres: null,
};

export function isAllowed(ex, p) {
  if (!ex) return false;
  if (!ex.equipment.every((e) => p.equipment.includes(e))) return false;
  if (LEVEL_RANK[ex.level] > LEVEL_RANK[p.patternCap[ex.pattern] || p.level]) return false;
  if (ex.zones.some((z) => p.excludedZones.includes(z))) return false;
  if (p.noImpact && ex.impact) return false;
  if (p.noPressure && ex.pressionAbdo) return false;
  if (p.noSupine && /lying|allong|bench press|développé couché|pont/i.test(ex.name + ' ' + (ex.nameEn || ''))) return false;
  if (p.ppPhase === 1 && !ex.tags.includes('postpartum') && !ex.tags.includes('rehab')) return false;
  if (ex.category === 'halterophilie' && p.level !== 'avance') return false;
  for (const d of p.dislikes) {
    if (d === 'machines' && (ex.equipment.includes('machine') || ex.equipment.includes('poulie'))) return false;
    const rx = DISLIKE_RX[d];
    if (rx && rx.test(ex.name + ' ' + (ex.nameEn || ''))) return false;
  }
  return true;
}

function score(ex, p, role, rand) {
  let s = rand() * 2;
  if (ex.images.length) s += 3;
  if (ex.video) s += 1;
  if (ex.instructionsLang === 'fr') s += 1.5;
  if (role === 'principal' && ex.compose) s += 3;
  if (role === 'principal' && ex.equipment.some((e) => e === 'barre' || e === 'halteres' || e === 'kettlebell')) s += 1;
  if (ex.zones.some((z) => p.gentleZones.includes(z))) s -= 2;
  if (ex.level === p.level) s += 1;
  if (p.likes.includes('poids_libres') && ex.equipment.some((e) => ['barre', 'halteres', 'kettlebell'].includes(e))) s += 1;
  if (p.likes.includes('machines') && ex.equipment.includes('machine')) s += 1;
  if (p.likes.includes('poids_du_corps') && ex.equipment.length === 1 && ex.equipment[0] === 'poids_du_corps') s += 1;
  if (ex.source === 'coach-sport') s += 1;
  if (ex.staple) s += role === 'principal' ? 6 : role === 'secondaire' || role === 'cible' ? 3 : 0.5;
  if (ex.exotic) s -= role === 'principal' ? 8 : role === 'secondaire' ? 5 : 2;
  if (role === 'principal' && !ex.compose) s -= 4;
  if (p.complexity === 'simple' && ex.source === 'wger') s -= 1;
  if (/stretch|smr|étirement/i.test(ex.name) && role !== 'mobilite') s -= 3;
  return s;
}

export function pick(bank, p, { pattern, role = 'accessoire', tag = null, muscles = null, exclude = new Set(), rand = Math.random }) {
  const pool = bank.filter((ex) => {
    if (exclude.has(ex.id)) return false;
    if (pattern && ex.pattern !== pattern) return false;
    if (tag && !ex.tags.includes(tag)) return false;
    if (muscles && !ex.muscles.some((m) => muscles.includes(m))) return false;
    return isAllowed(ex, p);
  });
  if (!pool.length) return null;
  const ranked = pool.map((ex) => ({ ex, s: score(ex, p, role, rand) })).sort((x, y) => y.s - x.s);
  const top = ranked.slice(0, Math.max(1, p.complexity === 'varie' ? 8 : 4));
  return top[Math.floor(rand() * top.length)].ex;
}

export function alternatives(bank, p, ex, limit = 12) {
  if (!ex) return [];
  return bank
    .filter((x) => x.id !== ex.id && x.pattern === ex.pattern && x.muscles.some((m) => ex.muscles.includes(m)) && isAllowed(x, p))
    .map((x) => ({ x, s: (x.images.length ? 2 : 0) + (x.instructionsLang === 'fr' ? 1 : 0) + (x.level === ex.level ? 1 : 0) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map((o) => o.x);
}

// ---------- 4. Split et gabarits de séance ----------

const TEMPLATES = {
  complet: ['squat', 'tirage_h', 'charniere', 'poussee_h', 'fente', 'tirage_v', 'poussee_v', 'gainage'],
  completB: ['charniere', 'poussee_v', 'fente', 'tirage_v', 'squat', 'poussee_h', 'tirage_h', 'gainage'],
  haut: ['poussee_h', 'tirage_h', 'poussee_v', 'tirage_v', 'isolation_bras', 'isolation_bras', 'gainage', 'tirage_h'],
  bas: ['squat', 'charniere', 'fente', 'isolation_jambes', 'mollets', 'gainage', 'charniere', 'fente'],
  pousse: ['poussee_h', 'poussee_v', 'poussee_h', 'isolation_bras', 'isolation_bras', 'gainage'],
  tire: ['tirage_v', 'tirage_h', 'charniere', 'tirage_h', 'isolation_bras', 'gainage'],
  jambes: ['squat', 'charniere', 'fente', 'isolation_jambes', 'mollets', 'gainage'],
  hyrox: ['porter', 'squat', 'tirage_h', 'fente', 'cardio', 'gainage'],
  pp1: ['respiration', 'perinee', 'gainage', 'charniere', 'squat', 'mobilite'],
  pp2: ['perinee', 'squat', 'tirage_h', 'charniere', 'poussee_h', 'gainage', 'porter'],
};

export function chooseSplit(p) {
  const d = Math.min(6, Math.max(2, p.days));
  if (p.postpartum && p.ppPhase === 1) return Array.from({ length: Math.min(d, 3) }, (_, i) => ({ key: 'pp1', name: `Reprise douce ${String.fromCharCode(65 + i)}` }));
  if (p.postpartum && p.ppPhase === 2) return Array.from({ length: Math.min(d, 3) }, (_, i) => ({ key: 'pp2', name: `Renfo post-partum ${String.fromCharCode(65 + i)}` }));
  const hyrox = p.sport === 'hyrox';
  let days;
  if (d === 2) days = [{ key: 'complet', name: 'Corps entier A' }, { key: 'completB', name: 'Corps entier B' }];
  else if (d === 3) days = p.goal === 'muscle'
    ? [{ key: 'haut', name: 'Haut du corps' }, { key: 'bas', name: 'Bas du corps' }, { key: 'complet', name: 'Corps entier' }]
    : [{ key: 'complet', name: 'Corps entier A' }, { key: 'completB', name: 'Corps entier B' }, { key: 'complet', name: 'Corps entier C' }];
  else if (d === 4) days = [{ key: 'haut', name: 'Haut A' }, { key: 'bas', name: 'Bas A' }, { key: 'haut', name: 'Haut B' }, { key: 'bas', name: 'Bas B' }];
  else if (d === 5) days = [{ key: 'haut', name: 'Haut A' }, { key: 'bas', name: 'Bas A' }, { key: 'cardio', name: 'Cardio et gainage' }, { key: 'haut', name: 'Haut B' }, { key: 'bas', name: 'Bas B' }];
  else days = [{ key: 'pousse', name: 'Pousser A' }, { key: 'tire', name: 'Tirer A' }, { key: 'jambes', name: 'Jambes A' }, { key: 'pousse', name: 'Pousser B' }, { key: 'tire', name: 'Tirer B' }, { key: 'jambes', name: 'Jambes B' }];
  if (hyrox && d >= 3) days[days.length - 1] = { key: 'hyrox', name: 'Spécifique HYROX' };
  if ((p.goal === 'endurance' || p.sport === 'course') && d >= 3) days[1] = { key: 'cardio', name: p.sport === 'course' ? 'Course : fractionné' : 'Cardio' };
  return days;
}

// ---------- 5. Schémas séries × reps selon l'objectif ----------

export function scheme(goal, role, level) {
  const beginner = level === 'debutant';
  const S = {
    force: { principal: [5, '5', 180, 2, '2-0-1-0'], secondaire: [3, '8', 120, 2, '2-0-1-0'], accessoire: [3, '10', 75, 2, '2-0-1-0'] },
    muscle: { principal: [4, '8', 120, 2, '3-0-1-0'], secondaire: [3, '10', 90, 1, '3-0-1-0'], accessoire: [3, '12-15', 60, 1, '2-0-1-1'] },
    gras: { principal: [3, '10', 90, 2, '2-0-1-0'], secondaire: [3, '12', 60, 2, '2-0-1-0'], accessoire: [3, '15', 45, 2, '2-0-1-0'] },
    endurance: { principal: [3, '12', 60, 2, '2-0-1-0'], secondaire: [3, '15', 45, 2, '2-0-1-0'], accessoire: [2, '15', 45, 2, '2-0-1-0'] },
    puissance: { principal: [5, '3', 180, 3, 'X-0-X-0'], secondaire: [3, '5', 120, 2, '2-0-X-0'], accessoire: [3, '8', 75, 2, '2-0-1-0'] },
    mobilite: { principal: [3, '10', 60, 3, '3-1-1-0'], secondaire: [2, '12', 60, 3, '3-1-1-0'], accessoire: [2, '12', 45, 3, '3-1-1-0'] },
    sante: { principal: [3, '10', 90, 3, '3-1-1-0'], secondaire: [3, '12', 60, 3, '3-1-1-0'], accessoire: [2, '12', 60, 3, '3-1-1-0'] },
    reprise_pp: { principal: [3, '10', 75, 3, '3-1-1-0'], secondaire: [2, '12', 60, 3, '3-1-1-0'], accessoire: [2, '10', 60, 3, '3-1-1-0'] },
    forme: { principal: [3, '8-10', 90, 2, '2-0-1-0'], secondaire: [3, '10-12', 75, 2, '2-0-1-0'], accessoire: [2, '12-15', 60, 2, '2-0-1-0'] },
  };
  const [sets, reps, rest, rir, tempo] = (S[goal] || S.forme)[role] || (S[goal] || S.forme).accessoire;
  return beginner
    ? { sets: Math.min(sets, 3), reps: role === 'principal' && goal === 'force' ? '8' : reps, rest, rir: Math.max(rir, 3), tempo: '3-1-1-0' }
    : { sets, reps, rest, rir, tempo };
}

const SPECIAL_BLOCKS = {
  perinee: { sets: 3, reps: '10 × 5 s', rest: 30, rir: null, tempo: null },
  respiration: { sets: 2, reps: '5 respirations', rest: 20, rir: null, tempo: null },
  mobilite: { sets: 2, reps: '8 / côté', rest: 20, rir: null, tempo: null },
  cardio: { sets: 1, reps: '20 min', rest: 0, rir: null, tempo: null },
  gainage: { sets: 3, reps: '30 s', rest: 45, rir: null, tempo: null },
  porter: { sets: 3, reps: '40 m', rest: 90, rir: null, tempo: null },
};

// Durée réelle estimée d'une séance : échauffement + (temps d'effort + repos) de chaque série.
export const WARMUP_MINUTES = 8;
function workSeconds(b) {
  const r = String(b.reps || '');
  const min = r.match(/(\d+)\s*min/);
  if (min) return (Number(min[1]) * 60) / Math.max(1, b.sets);
  const sec = r.match(/(\d+)\s*s\b/);
  if (sec) return Number(sec[1]);
  const reps = parseInt(r, 10);
  return reps ? Math.max(25, reps * 4) : 45;
}
export function estimateMinutes(blocks) {
  return Math.round(WARMUP_MINUTES + blocks.reduce((t, b) => t + (b.sets * (workSeconds(b) + (b.rest || 0))) / 60, 0));
}

const FILLERS = {
  complet: ['gainage', 'isolation_bras', 'mollets', 'isolation_jambes', 'porter', 'tirage_h', 'poussee_h', 'mobilite'],
  completB: ['gainage', 'isolation_jambes', 'isolation_bras', 'porter', 'mollets', 'tirage_v', 'fente', 'mobilite'],
  haut: ['isolation_bras', 'poussee_h', 'tirage_v', 'gainage', 'isolation_bras', 'mobilite'],
  bas: ['isolation_jambes', 'squat', 'gainage', 'mollets', 'porter', 'mobilite'],
  pousse: ['poussee_v', 'isolation_bras', 'gainage', 'mobilite'],
  tire: ['tirage_v', 'isolation_bras', 'porter', 'mobilite'],
  jambes: ['fente', 'isolation_jambes', 'mollets', 'gainage', 'mobilite'],
  hyrox: ['porter', 'fente', 'cardio', 'gainage'],
  pp1: ['perinee', 'gainage', 'mobilite', 'respiration'],
  pp2: ['gainage', 'perinee', 'fente', 'tirage_h', 'mobilite'],
};

function exercisesForMinutes(min) {
  if (min <= 20) return 3;
  if (min <= 30) return 4;
  if (min <= 45) return 5;
  if (min <= 60) return 6;
  if (min <= 75) return 7;
  return 8;
}

// ---------- 6. Génération ----------

export function generateProgram(bank, answers, { seed, today = new Date() } = {}) {
  const p = buildProfile(answers, today);
  const tri = triage(answers, today);
  const rand = seededRandom(seed ?? hashString(JSON.stringify(answers)));
  const split = chooseSplit(p);
  const used = new Set();
  const goal = p.postpartum && p.ppPhase <= 2 ? 'reprise_pp' : p.goal;
  const count = Math.max(3, Math.round(exercisesForMinutes(p.sessionMinutes) * (p.volumeFactor < 1 ? 0.85 : 1)));
  const target = p.sessionMinutes;
  const maxBlocks = target >= 90 ? 13 : target >= 75 ? 11 : target >= 60 ? 9 : target >= 45 ? 8 : 6;

  const rehab = p.postpartum && p.ppPhase <= 2;
  const days = split.map((day, di) => {
    // En reprise post-partum, les mêmes exercices de rééducation reviennent chaque séance : c'est voulu.
    if (rehab) used.clear();
    const blocks = [];
    if (day.key === 'cardio') {
      const cardio = pick(bank, p, { pattern: 'cardio', role: 'principal', exclude: used, rand });
      if (cardio) used.add(cardio.id);
      if (cardio) blocks.push(block(cardio, 'principal', { sets: 1, reps: p.sport === 'course' ? '6 × 800 m' : '30 min', rest: 90, rir: null, tempo: null }));
      for (const pat of ['gainage', 'gainage', 'mobilite']) {
        const ex = pick(bank, p, { pattern: pat, role: 'accessoire', exclude: used, rand });
        if (ex) { used.add(ex.id); blocks.push(block(ex, 'accessoire', SPECIAL_BLOCKS[pat])); }
      }
      return { id: `j${di + 1}`, name: day.name, key: day.key, blocks };
    }
    const template = TEMPLATES[day.key] || TEMPLATES.complet;
    const slots = template.slice(0, count);
    slots.forEach((pattern, si) => {
      const role = si === 0 ? 'principal' : si <= 2 ? 'secondaire' : 'accessoire';
      let ex = null;
      if (day.key === 'hyrox' && (pattern === 'porter' || pattern === 'cardio' || si === 1)) {
        ex = pick(bank, p, { pattern, tag: 'hyrox', role, exclude: used, rand });
      }
      if (!ex && (pattern === 'perinee' || pattern === 'respiration')) ex = pick(bank, p, { pattern, tag: 'perinee', role, exclude: used, rand });
      if (!ex && p.postpartum && p.ppPhase <= 2) ex = pick(bank, p, { pattern, tag: 'postpartum', role, exclude: used, rand });
      if (!ex) ex = pick(bank, p, { pattern, role, exclude: used, rand });
      if (!ex) return;
      used.add(ex.id);
      const special = SPECIAL_BLOCKS[ex.pattern];
      const base = special && ['perinee', 'respiration', 'mobilite', 'cardio', 'porter'].includes(ex.pattern) ? special
        : ex.pattern === 'gainage' && !ex.compose ? SPECIAL_BLOCKS.gainage
          : scheme(goal, role, p.level);
      blocks.push(block(ex, role, base, p.volumeFactor));
    });

    // Blocs ciblés (besoins secondaires, prévention, périnée).
    const extras = [];
    if (p.pelvicFocus && !blocks.some((b) => b.pattern === 'perinee')) extras.push({ pattern: 'perinee', tag: 'perinee' });
    if (has(p.secondary, 'posture') && di % 2 === 0) extras.push({ pattern: 'tirage_h', tag: 'posture' });
    if (has(p.secondary, 'mobilite')) extras.push({ pattern: 'mobilite' });
    if (has(p.secondary, 'abdos') && !blocks.some((b) => b.pattern === 'gainage')) extras.push({ pattern: 'gainage' });
    if (has(p.secondary, 'cardio') && di === split.length - 1) extras.push({ pattern: 'cardio' });
    if (p.preventionZones.includes('cheville') && di === 0) extras.push({ tag: 'cheville' });
    if (p.preventionZones.includes('genou') && di === 1) extras.push({ tag: 'genou' });
    if (p.preventionZones.includes('hanche') && di === 0) extras.push({ tag: 'hanche' });
    for (const x of extras) {
      const ex = pick(bank, p, { pattern: x.pattern, tag: x.tag, role: 'cible', exclude: used, rand })
        || (x.tag ? pick(bank, p, { pattern: x.pattern, role: 'cible', exclude: used, rand }) : null);
      if (!ex) continue;
      used.add(ex.id);
      blocks.push(block(ex, 'cible', SPECIAL_BLOCKS[ex.pattern] || scheme(goal, 'accessoire', p.level)));
    }

    // Remplir jusqu'à la durée choisie : d'abord des exercices, puis des séries.
    const fillers = [...(FILLERS[day.key] || FILLERS.complet), ...template];
    let fi = 0;
    while (estimateMinutes(blocks) < target - 4 && blocks.length < maxBlocks && fi < fillers.length * 2) {
      const pattern = fillers[fi % fillers.length];
      fi += 1;
      const ex = (p.postpartum && p.ppPhase <= 2 ? pick(bank, p, { pattern, tag: 'postpartum', role: 'accessoire', exclude: used, rand }) : null)
        || pick(bank, p, { pattern, role: 'accessoire', exclude: used, rand });
      if (!ex) continue;
      used.add(ex.id);
      const special = SPECIAL_BLOCKS[ex.pattern];
      const base = special && ['perinee', 'respiration', 'mobilite', 'cardio', 'porter'].includes(ex.pattern) ? special
        : ex.pattern === 'gainage' && !ex.compose ? SPECIAL_BLOCKS.gainage : scheme(goal, 'accessoire', p.level);
      blocks.push(block(ex, 'accessoire', base, p.volumeFactor));
    }
    const maxSets = p.level === 'debutant' ? 3 : 5;
    let guard = 0;
    while (estimateMinutes(blocks) < target - 4 && guard < 30) {
      guard += 1;
      const b = blocks.filter((x) => x.sets < maxSets && x.role !== 'cible' && !['perinee', 'respiration', 'mobilite', 'cardio'].includes(x.pattern))
        .sort((x, y) => x.sets - y.sets)[0];
      if (!b) break;
      b.sets += 1;
    }
    // Trop long (séance courte avec un objectif force) : on retire des séries, puis des accessoires.
    guard = 0;
    while (estimateMinutes(blocks) > target + 5 && guard < 40) {
      guard += 1;
      const b = blocks.filter((x) => x.sets > 2).sort((x, y) => (x.role === 'principal') - (y.role === 'principal') || y.sets - x.sets)[0];
      if (b) { b.sets -= 1; continue; }
      if (blocks.length > 3) { blocks.pop(); continue; }
      break;
    }
    return { id: `j${di + 1}`, name: day.name, key: day.key, blocks, minutes: estimateMinutes(blocks) };
  });

  return {
    version: 1,
    createdAt: today.toISOString(),
    weeks: 8,
    goal,
    level: p.level,
    triage: tri,
    status: tri.level === 'vert' ? 'actif' : tri.level === 'orange' ? 'a_valider' : 'bloque',
    days,
    reasons: explain(answers, p, split),
    profile: { level: p.level, recovery: p.recovery, excludedZones: p.excludedZones, ppPhase: p.ppPhase, noImpact: p.noImpact, noPressure: p.noPressure },
  };
}

function block(ex, role, base, factor = 1) {
  const sets = Math.max(1, Math.round((base.sets || 3) * (role === 'principal' ? 1 : factor)));
  return {
    uid: `${ex.id}-${Math.random().toString(36).slice(2, 7)}`,
    exerciseId: ex.id,
    name: ex.name,
    pattern: ex.pattern,
    role,
    sets,
    reps: base.reps,
    rest: base.rest,
    rir: base.rir,
    tempo: base.tempo,
    note: '',
  };
}

const GOAL_TEXT = {
  force: 'devenir plus fort : séries courtes et lourdes, et un peu plus de charge chaque semaine',
  muscle: 'prendre du muscle : séries de 8 à 15 reps, proches de l’échec',
  gras: 'perdre du gras : séances denses, récupérations courtes, et du cardio en plus',
  endurance: 'l’endurance : plus de cardio et des séries longues',
  puissance: 'la puissance : mouvements explosifs, peu de reps, longues récupérations',
  mobilite: 'la mobilité : amplitudes contrôlées et tempo lent',
  sante: 'la santé et les douleurs : charges modérées, technique avant tout',
  reprise_pp: 'une reprise après l’accouchement : périnée, gainage profond et force progressive',
  forme: 'être en forme : un équilibre entre force, cardio et mobilité',
};

export function explain(a, p, split) {
  const out = [];
  out.push(`Ton objectif principal est ${GOAL_TEXT[p.postpartum && p.ppPhase <= 2 ? 'reprise_pp' : p.goal] || GOAL_TEXT.forme}.`);
  out.push(`${split.length} séances par semaine (${split.map((d) => d.name).join(', ')}), pensées pour ${p.sessionMinutes} minutes.`);
  if (p.level === 'debutant') out.push('Niveau débutant : 3 séries maximum, 3 reps en réserve et tempo lent pour apprendre les gestes.');
  if (p.recovery === 'bas') out.push('Ton sommeil et ton stress limitent la récupération : volume réduit de 20 % au départ.');
  if (p.excludedZones.length) out.push(`Douleur à ménager (${p.excludedZones.join(', ')}) : les exercices qui chargent cette zone sont retirés.`);
  if (p.gentleZones.length) out.push(`Légère gêne (${p.gentleZones.join(', ')}) : l’IA privilégie les variantes les plus douces.`);
  if (p.postpartum) out.push(`Post-partum (${p.ppWeeks} semaines) : ${p.noImpact ? 'pas de course ni de sauts pour l’instant, ' : ''}${p.noPressure ? 'pas d’abdos qui poussent sur le ventre, ' : ''}périnée à chaque séance.`);
  else if (p.pelvicFocus) out.push('Travail du périnée ajouté à chaque séance.');
  if (p.pregnant) out.push('Grossesse : intensité modérée, pas de Valsalva, et pas d’exercice allongée sur le dos après 16 semaines.');
  if (p.sport) out.push(`Préparation spécifique ${p.sport} : une séance de la semaine cible ton sport.`);
  if (Object.keys(p.patternCap).length) out.push('Les mouvements que tu ne maîtrises pas encore commencent par leurs versions les plus simples.');
  out.push('Semaine 4 plus légère pour récupérer, puis tests en semaine 8.');
  return out;
}

// ---------- 7. Progression semaine par semaine ----------

export function weekPrescription(b, week) {
  const w = Math.max(1, Math.min(8, week));
  if (w === 4 || w === 8) {
    return { ...b, sets: Math.max(1, b.sets - 1), rir: b.rir === null ? null : b.rir + 1, weekNote: w === 4 ? 'Semaine légère : garde la technique parfaite.' : 'Semaine test : refais tes tests de départ.' };
  }
  const step = w > 4 ? w - 5 : w - 1;
  const repsNum = /^\d+$/.test(String(b.reps)) ? Number(b.reps) : null;
  if (repsNum && repsNum >= 8 && b.role !== 'principal') return { ...b, reps: String(repsNum + Math.min(step, 2)), weekNote: step ? `+${Math.min(step, 2)} rep par série` : '' };
  return { ...b, weekNote: step ? 'Ajoute un peu de charge (+2,5 à 5 %) si la semaine dernière était propre.' : '' };
}

// ---------- 8. Charges et progrès ----------

export function e1rm(kg, reps) {
  const k = Number(kg), r = Number(reps);
  if (!k || !r) return 0;
  return r === 1 ? k : Math.round(k * (1 + r / 30) * 10) / 10;
}

export function lastPerformance(logs = [], exerciseId) {
  for (let i = logs.length - 1; i >= 0; i -= 1) {
    const entry = (logs[i].entries || []).find((e) => e.exerciseId === exerciseId);
    if (entry && entry.sets.some((s) => s.done)) return { date: logs[i].date, sets: entry.sets.filter((s) => s.done) };
  }
  return null;
}

export function suggestLoad(logs, b) {
  const last = lastPerformance(logs, b.exerciseId);
  if (!last) return null;
  const target = parseInt(String(b.reps), 10) || null;
  const kgs = last.sets.map((s) => Number(s.kg) || 0);
  const best = Math.max(...kgs);
  if (!best) return { kg: null, text: `Dernière fois : ${last.sets.map((s) => s.reps).join(', ')} reps` };
  const allHit = target ? last.sets.every((s) => Number(s.reps) >= target) : false;
  const inc = b.pattern === 'isolation_bras' || b.pattern === 'isolation_jambes' ? 1 : 2.5;
  const kg = allHit ? best + inc : best;
  return { kg, text: `Dernière fois : ${last.sets.length} × ${last.sets[0].reps} à ${fmtKg(best)} kg.${allHit ? ` Essaie ${fmtKg(kg)} kg.` : ' Garde la même charge.'}` };
}

export function fmtKg(v) {
  return String(Math.round(v * 10) / 10).replace('.', ',');
}

export function progressSeries(logs = [], exerciseId) {
  return logs
    .map((l) => {
      const e = (l.entries || []).find((x) => x.exerciseId === exerciseId);
      if (!e) return null;
      const best = Math.max(0, ...e.sets.filter((s) => s.done).map((s) => e1rm(s.kg, s.reps)));
      return best ? { date: l.date, value: best } : null;
    })
    .filter(Boolean);
}
