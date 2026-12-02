import test from 'node:test';
import assert from 'node:assert/strict';
import { frenchAuthError } from '../src/lib/authErrors.js';

test('les erreurs du service de comptes sont traduites en français', () => {
  assert.equal(frenchAuthError({ message: 'email rate limit exceeded' }), 'Trop d’e-mails envoyés en peu de temps. Réessaie dans une heure.');
  assert.equal(frenchAuthError({ message: 'Invalid login credentials' }), 'E-mail ou mot de passe incorrect.');
  assert.equal(frenchAuthError({ message: 'User already registered' }), 'Cette adresse est déjà utilisée. Connecte-toi avec ton mot de passe.');
  assert.equal(frenchAuthError({ message: 'For security purposes, you can only request this after 42 seconds.' }), 'Par sécurité, attends 42 secondes avant de réessayer.');
  assert.equal(frenchAuthError({ message: 'Failed to fetch' }), 'Pas de connexion internet. Vérifie ton réseau puis réessaie.');
  assert.equal(frenchAuthError({ message: 'Email not confirmed' }), 'Ton adresse e-mail n’est pas encore confirmée. Ouvre le lien reçu par e-mail.');
  assert.equal(frenchAuthError({ message: 'Password should be at least 12 characters.' }), 'Le mot de passe doit contenir au moins 12 caractères.');
  assert.equal(frenchAuthError({ code: 'over_email_send_rate_limit', message: '' }), 'Trop d’e-mails envoyés en peu de temps. Réessaie dans une heure.');
  // Nos propres messages en français sont gardés tels quels.
  assert.equal(frenchAuthError(new Error('Ce code bêta est invalide, expiré ou déjà utilisé.')), 'Ce code bêta est invalide, expiré ou déjà utilisé.');
  // Un message anglais inconnu ne s'affiche jamais en anglais.
  assert.equal(frenchAuthError({ message: 'Something odd happened' }), 'Une erreur est survenue. Réessaie dans un instant.');
  assert.equal(frenchAuthError(null, 'Repli'), 'Repli');
});
