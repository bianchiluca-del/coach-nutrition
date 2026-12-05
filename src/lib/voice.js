// --- Voix (celle du téléphone) ---------------------------------------------
// On choisit une voix FÉMININE et la plus naturelle disponible (voix « améliorées »,
// « Premium » ou « Natural ») ; jamais de hauteur modifiée, ce qui sonnait robotique.
export const voiceSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance !== 'undefined';
const FEMALE = /am[ée]lie|audrey|aur[ée]lie|marie|virginie|julie|denise|sylvie|vivienne|eloise|élise|elise|brigitte|celine|céline|chantal|claire|hortense|caroline|sabina|lea|léa|charlotte|google fran[cç]ais/i;
const MALE = /thomas|daniel|nicolas|jacques|antoine|henri|paul|alain|claude|fabrice|guillaume|jean|remi|rémy|yves|maurice|eddy|grandpa|reed|rocko|jérôme|jerome/i;
const NATURAL = /premium|enhanced|améliorée|amelioree|natural|neural|online/i;
const NOVELTY = /bad news|bells|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|bahh|boing|albert|fred|junior|kathy|ralph/i;

export function scoreVoice(voice, preferredLang = 'fr-fr') {
  if (!/^fr([-_]|$)/i.test(voice.lang) || NOVELTY.test(voice.name)) return -1;
  let score = 0;
  if (FEMALE.test(voice.name)) score += 50;
  if (MALE.test(voice.name)) score -= 60;
  if (NATURAL.test(voice.name)) score += 30;
  if (voice.localService === false && /google|microsoft/i.test(voice.name)) score += 10;
  if (voice.lang.toLowerCase().replace('_', '-') === preferredLang) score += 8;
  return score;
}
export function pickVoice(voices = [], preferredLang = 'fr-fr') {
  return voices
    .map(voice => ({ voice, score: scoreVoice(voice, preferredLang) }))
    .filter(item => item.score >= 0)
    .sort((a, b) => b.score - a.score)[0]?.voice || null;
}
function pickFrenchVoice() {
  const lang = (navigator.language || 'fr-FR').toLowerCase();
  return pickVoice(window.speechSynthesis.getVoices() || [], lang.startsWith('fr') ? lang : 'fr-fr');
}
// Les voix se chargent parfois après coup (Chrome, iOS) : on les attend un instant.
if (voiceSupported()) window.speechSynthesis.getVoices();
export function speak(text) {
  if (!voiceSupported()) return;
  window.speechSynthesis.cancel();
  const voice = pickFrenchVoice();
  // Phrase par phrase : plus de respiration, moins de débit « robot ».
  const sentences = text.split(/(?<=[.!?…])\s+/).filter(Boolean);
  for (const sentence of sentences) {
    const utterance = new window.SpeechSynthesisUtterance(sentence);
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang || 'fr-FR';
    utterance.rate = 0.96;
    utterance.pitch = 1;
    window.speechSynthesis.speak(utterance);
  }
}
export const stopVoice = () => { if (voiceSupported()) window.speechSynthesis.cancel(); };
