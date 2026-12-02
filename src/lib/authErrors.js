// Traduit les messages d'erreur (en anglais) du service de comptes Supabase
// en français clair. Un message déjà en français (nos propres erreurs) est
// gardé tel quel ; un message anglais inconnu devient le texte de repli.

const RULES = [
  [/email rate limit|over_email_send_rate_limit|email.*rate.*exceeded/i, () => 'Trop d’e-mails envoyés en peu de temps. Réessaie dans une heure.'],
  [/for security purposes, you can only request this after (\d+) seconds?/i, match => `Par sécurité, attends ${match[1]} secondes avant de réessayer.`],
  [/rate limit|too many requests|429/i, () => 'Trop de tentatives en peu de temps. Patiente quelques minutes puis réessaie.'],
  [/invalid login credentials|invalid_credentials/i, () => 'E-mail ou mot de passe incorrect.'],
  [/email not confirmed/i, () => 'Ton adresse e-mail n’est pas encore confirmée. Ouvre le lien reçu par e-mail.'],
  [/user already registered|already been registered|email_exists|user_already_exists/i, () => 'Cette adresse est déjà utilisée. Connecte-toi avec ton mot de passe.'],
  [/password should be at least (\d+)/i, match => `Le mot de passe doit contenir au moins ${match[1]} caractères.`],
  [/weak password|password is known to be weak|weak_password/i, () => 'Ce mot de passe est trop faible. Choisis-en un plus long et plus unique.'],
  [/new password should be different/i, () => 'Le nouveau mot de passe doit être différent de l’ancien.'],
  [/invalid format|unable to validate email|email address .* is invalid|invalid email/i, () => 'Cette adresse e-mail n’est pas valide.'],
  [/signups? not allowed|signup is disabled/i, () => 'Les inscriptions sont fermées pour le moment.'],
  [/token has expired|otp.*expired|invalid.*token|link is invalid|expired/i, () => 'Ce lien a expiré ou n’est plus valide. Demande-en un nouveau.'],
  [/auth session missing|session.*expired|jwt expired|not authenticated/i, () => 'Ta session a expiré. Reconnecte-toi.'],
  [/failed to fetch|network ?error|load failed|networkerror|fetch failed/i, () => 'Pas de connexion internet. Vérifie ton réseau puis réessaie.'],
  [/user not found/i, () => 'Aucun compte n’existe avec cette adresse.'],
  [/database error|unexpected_failure|internal server error|500/i, () => 'Le service est momentanément indisponible. Réessaie dans un instant.'],
];

const looksFrench = text => /[àâçéèêëîïôûùüÿœ’]|\b(le|la|les|une|des|ton|ta|tes|votre|est|pas|réessaie)\b/i.test(text);

export function frenchAuthError(error, fallback = 'Une erreur est survenue. Réessaie dans un instant.') {
  const text = String(error?.message || error?.error_description || error || '').trim();
  const code = String(error?.code || '');
  if (!text && !code) return fallback;
  for (const [pattern, build] of RULES) {
    const match = text.match(pattern) || code.match(pattern);
    if (match) return build(match);
  }
  return looksFrench(text) ? text : fallback;
}
