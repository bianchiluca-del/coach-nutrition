import test from 'node:test';
import assert from 'node:assert/strict';
import { feedbackComplete, feedbackState, summarizeFeedback, withFeedback } from '../src/lib/planFeedback.js';

const profile = { questionnaire_json: { goal: 'loss' } };
const ans = { satisfaction: '2', hunger: 'hungry', energy: 'low', ease: 'medium', missing: ['quick', 'snacks'], question: '  Pourquoi autant de riz ?  ' };

test('4 questions obligatoires, le reste facultatif', () => {
  assert.equal(feedbackComplete({ satisfaction: '4', hunger: 'ok', energy: 'ok' }), false);
  assert.equal(feedbackComplete({ satisfaction: '4', hunger: 'ok', energy: 'ok', ease: 'easy' }), true);
  assert.throws(() => withFeedback(profile, { satisfaction: '4' }));
});

test('enregistre et revient toutes les 4 semaines', () => {
  assert.equal(feedbackState(profile).due, true);
  const next = withFeedback(profile, ans, new Date('2026-12-17T12:00:00Z'));
  assert.equal(next.questionnaire_json.planFeedback.length, 1);
  assert.equal(next.questionnaire_json.planFeedback[0].answers.question, 'Pourquoi autant de riz ?');
  assert.equal(next.questionnaire_json.goal, 'loss');
  assert.equal(feedbackState(next, new Date('2027-01-07T12:00:00Z')).due, false);
  assert.equal(feedbackState(next, new Date('2027-01-15T12:00:00Z')).due, true);
});

test('le coach voit les signaux à traiter', () => {
  const next = withFeedback(profile, ans);
  const s = summarizeFeedback(next.questionnaire_json.planFeedback[0]);
  assert.deepEqual(s.flags, ['Pas satisfait du plan', 'A souvent faim', 'Énergie basse', 'Pose une question']);
  assert.equal(s.lines.find(([k]) => k === 'Ce qui manque')[1], 'Recettes plus rapides, D’autres collations');
});
