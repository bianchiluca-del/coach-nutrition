// Coach Sport : e-mail au coach quand un programme attend sa validation (envoi par Resend).
// Secret : RESEND_API_KEY. Variables : SPORT_NOTIFY_TO (adresse du coach), SPORT_NOTIFY_FROM, SPORT_APP_URL.

export const DEFAULT_SPORT_APP_URL = 'https://bianchiluca-del.github.io/coach-sport/';
export const DEFAULT_SPORT_NOTIFY_FROM = 'Coach Sport <onboarding@resend.dev>';

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const oneLine = (value, max = 80) => String(value ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max);

export function buildCoachEmail(notice, { to, from, appUrl } = {}) {
  const name = oneLine(notice?.label) || 'Un client';
  const blocked = notice?.status === 'bloque';
  const link = `${String(appUrl || DEFAULT_SPORT_APP_URL).replace(/\?.*$/, '')}?onglet=clients`;
  const subject = blocked
    ? `${name} : signal rouge dans son bilan, appelle-le`
    : `${name} attend ta validation`;
  const intro = blocked
    ? `${name} a fini son bilan, mais une réponse demande un avis avant de s'entraîner. Son programme reste bloqué tant que tu ne l'as pas appelé.`
    : `${name} a fini son bilan. Son programme est prêt et attend ta validation avant qu'il puisse commencer.`;
  const who = notice?.email ? ` (${oneLine(notice.email, 120)})` : '';
  const text = `${intro}\n\nClient : ${name}${who}\n\nOuvre l'onglet Clients : ${link}\n\n— Coach Sport`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#111">
<p>${escapeHtml(intro)}</p>
<p><strong>Client :</strong> ${escapeHtml(name)}${escapeHtml(who)}</p>
<p><a href="${escapeHtml(link)}" style="display:inline-block;background:#C8F031;color:#0B0F14;padding:12px 18px;border-radius:10px;font-weight:bold;text-decoration:none">Ouvrir mes clients</a></p>
<p style="color:#666;font-size:13px">— Coach Sport</p></div>`;
  return { from: from || DEFAULT_SPORT_NOTIFY_FROM, to: [to], subject, text, html };
}

export async function sendResendEmail(apiKey, email, fetchImpl = fetch) {
  const response = await fetchImpl('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(email),
  });
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`resend_${response.status}:${body.slice(0, 200)}`);
  }
  return response.json().catch(() => ({}));
}
