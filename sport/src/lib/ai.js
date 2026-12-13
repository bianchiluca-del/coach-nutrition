// Pont entre le moteur de règles et l'IA (tâche « sport_program » du serveur Cloudflare).
// 1) Le moteur calcule un programme sûr et, pour chaque emplacement, les exercices autorisés.
// 2) L'IA choisit parmi ces exercices et règle les paramètres.
// 3) Tout ce qu'elle renvoie est revérifié ici ; sinon on garde le choix du moteur.
import { alternatives, buildProfile } from './engine.js';

const DEFAULT_ENDPOINT = 'https://claude-proxy-luca.bianchi-luca.workers.dev/v1/messages';

export function buildAiContext(bank, answers, program) {
  const byId = new Map(bank.map((x) => [x.id, x]));
  const p = buildProfile(answers);
  const perSlot = program.days.length > 4 ? 5 : 8;
  const constraints = [];
  if (p.noImpact) constraints.push('pas de course ni de sauts');
  if (p.noPressure) constraints.push('pas d’exercice qui pousse fort sur le ventre');
  if (p.noSupine) constraints.push('pas d’exercice allongé sur le dos');
  if (p.pregnant) constraints.push('grossesse en cours');
  if (p.postpartum) constraints.push(`post-partum depuis ${p.ppWeeks} semaines`);
  if (p.pelvicFocus) constraints.push('travail du périnée à chaque séance');
  for (const r of program.triage?.reasons || []) constraints.push(r);

  const a = answers || {};
  return {
    profile: {
      level: p.level, goal: program.goal, secondary: p.secondary, sport: p.sport || '',
      sessionMinutes: p.sessionMinutes, daysPerWeek: program.days.length, recovery: p.recovery,
      excludedZones: p.excludedZones, gentleZones: p.gentleZones, constraints: constraints.slice(0, 10),
      likes: p.likes, dislikes: p.dislikes, complexity: p.complexity,
      coachingStyle: a.gouts?.style || '', age: a.vie?.age || null, sex: a.vie?.sexe || '',
    },
    notes: {
      measurableGoal: a.objectifs?.mesurable || '', why: a.objectifs?.pourquoi || '',
      currentTraining: a.passe?.actuel || '', knownLoads: a.passe?.charges || '', otherActivities: a.semaine?.autres || '',
    },
    days: program.days.map((d) => ({
      id: d.id,
      name: d.name,
      slots: d.blocks.map((b) => {
        const ex = byId.get(b.exerciseId);
        const alts = ex ? alternatives(bank, p, ex, perSlot - 1) : [];
        const candidates = [ex, ...alts].filter(Boolean).map((x) => ({ id: x.id, name: x.name, equipment: x.equipment }));
        return { role: b.role, pattern: b.pattern, defaults: { sets: b.sets, reps: String(b.reps), rest: b.rest, tempo: b.tempo, rir: b.rir }, candidates };
      }),
    })),
  };
}

const clampInt = (v, lo, hi, fallback) => (Number.isInteger(v) && v >= lo && v <= hi ? v : fallback);
const text = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

// Applique la réponse de l'IA au programme du moteur, sans jamais lui faire confiance aveuglément.
export function mergeAiProgram(program, context, ai, bankById) {
  if (!ai || !Array.isArray(ai.days)) return { program, applied: 0 };
  let applied = 0;
  const used = new Set();
  const days = program.days.map((day, di) => {
    const ctxDay = context.days[di];
    const aiDay = ai.days.find((d) => d.id === day.id) || ai.days[di];
    if (!ctxDay || !aiDay) return day;
    const blocks = day.blocks.map((b, bi) => {
      const slot = ctxDay.slots[bi];
      const choice = (aiDay.blocks || []).find((x) => x.slot === bi);
      if (!slot || !choice) { used.add(b.exerciseId); return b; }
      const allowed = slot.candidates.some((c) => c.id === choice.exercise_id);
      const exId = allowed && !used.has(choice.exercise_id) ? choice.exercise_id : b.exerciseId;
      used.add(exId);
      const ex = bankById.get(exId);
      const tempo = choice.tempo === null ? null : /^[0-9X]-[0-9X]-[0-9X]-[0-9X]$/.test(String(choice.tempo)) ? choice.tempo : b.tempo;
      const reps = text(choice.reps, 20) || String(b.reps);
      if (allowed) applied += 1;
      return {
        ...b,
        exerciseId: exId,
        name: ex?.name || b.name,
        pattern: ex?.pattern || b.pattern,
        sets: clampInt(choice.sets, 1, 8, b.sets),
        reps,
        rest: clampInt(choice.rest_seconds, 15, 300, b.rest),
        tempo,
        rir: choice.rir === null ? null : clampInt(choice.rir, 0, 4, b.rir),
        note: text(choice.note, 120),
      };
    });
    return { ...day, name: text(aiDay.name, 40) || day.name, blocks };
  });
  const reasons = (Array.isArray(ai.reasons) ? ai.reasons : []).map((r) => text(r, 220)).filter(Boolean).slice(0, 6);
  return {
    applied,
    program: {
      ...program,
      days,
      reasons: reasons.length ? reasons : program.reasons,
      ai: { summary: text(ai.summary, 240), coachNote: text(ai.coach_note, 240), at: new Date().toISOString() },
    },
  };
}

export async function requestAiProgram({ bank, answers, program, accessToken, endpoint }) {
  const context = buildAiContext(bank, answers, program);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90000);
  try {
    const res = await fetch(endpoint || import.meta.env?.VITE_API_ENDPOINT || DEFAULT_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ taskType: 'sport_program', context }),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const code = data?.code || `http_${res.status}`;
      const messages = {
        invalid_task_type: 'le serveur IA n’est pas encore mis à jour',
        no_credits: 'plus de crédits IA',
        ai_disabled: 'IA désactivée',
        global_quota_reached: 'limite du jour atteinte',
        ai_rate_limited: 'trop de demandes, réessaie dans une minute',
      };
      throw Object.assign(new Error(messages[code] || 'IA indisponible pour le moment'), { code });
    }
    const bankById = new Map(bank.map((x) => [x.id, x]));
    return mergeAiProgram(program, context, data.analysis, bankById);
  } finally {
    clearTimeout(timer);
  }
}
