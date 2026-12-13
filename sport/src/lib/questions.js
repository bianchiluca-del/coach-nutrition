// Schéma de l'anamnèse (9 blocs). Chaque question écrit dans `answers` au chemin `path`.
// `show(a)` rend une question conditionnelle. Le contenu suit le document « Anamnèse Coach Sport ».

const YN = [['non', 'Non'], ['oui', 'Oui']];
const isWoman = (a) => a.vie?.sexe === 'femme';

export const ZONES = [
  'Cou', 'Épaule gauche', 'Épaule droite', 'Coude', 'Poignet', 'Haut du dos', 'Bas du dos',
  'Hanche gauche', 'Hanche droite', 'Genou gauche', 'Genou droit', 'Cheville / pied',
];

export const BLOCKS = [
  {
    id: 'sante', title: 'Feu vert santé', time: '1 min',
    intro: 'Ces questions décident si ton programme peut être créé tout de suite ou si ton coach le vérifie d’abord.',
    questions: [
      { path: 'sante.coeur', type: 'single', label: 'Un médecin t’a déjà dit que tu as un problème au cœur ou de tension artérielle ?', options: YN },
      { path: 'sante.poitrine', type: 'single', label: 'As-tu des douleurs à la poitrine au repos, dans la vie de tous les jours ou à l’effort ?', options: YN },
      { path: 'sante.malaise', type: 'single', label: 'As-tu eu des étourdissements, une perte d’équilibre ou un évanouissement depuis 12 mois ?', options: YN },
      { path: 'sante.maladies', type: 'multi', label: 'Une maladie diagnostiquée ?', options: [['aucune', 'Aucune'], ['diabete', 'Diabète'], ['asthme', 'Asthme'], ['arthrose', 'Arthrose'], ['osteoporose', 'Ostéoporose'], ['thyroide', 'Thyroïde'], ['autre', 'Autre']] },
      { path: 'sante.medicaments', type: 'text', label: 'Médicaments pour une maladie chronique (facultatif)', placeholder: 'Ex. : bêtabloquant, Ventolin…' },
      { path: 'sante.supervise', type: 'single', label: 'Un médecin t’a dit de ne faire que de l’activité supervisée ?', options: YN },
      { path: 'vie.sexe', type: 'single', label: 'Tu es', options: [['femme', 'Une femme'], ['homme', 'Un homme'], ['autre', 'Je préfère ne pas dire']] },
      { path: 'sante.enceinte', type: 'single', label: 'Es-tu enceinte en ce moment ?', options: YN, show: isWoman },
      { path: 'sante.semainesGrossesse', type: 'number', label: 'De combien de semaines ?', unit: 'semaines', show: (a) => a.sante?.enceinte === 'oui' },
    ],
  },
  {
    id: 'vie', title: 'Ta vie', time: '1 min',
    intro: 'Ton sommeil et ton stress disent combien d’entraînement ton corps peut vraiment encaisser.',
    questions: [
      { path: 'vie.age', type: 'number', label: 'Ton âge', unit: 'ans' },
      { path: 'vie.taille', type: 'number', label: 'Ta taille', unit: 'cm' },
      { path: 'vie.poids', type: 'number', label: 'Ton poids', unit: 'kg' },
      { path: 'vie.travail', type: 'single', label: 'Ton travail', options: [['assis', 'Surtout assis'], ['debout', 'Surtout debout'], ['physique', 'Physique']] },
      { path: 'vie.pas', type: 'single', label: 'Pas par jour (environ)', options: [['lt5', 'Moins de 5 000'], ['5a10', '5 000 à 10 000'], ['gt10', 'Plus de 10 000']] },
      { path: 'vie.sommeil', type: 'slider', label: 'Heures de sommeil par nuit', min: 4, max: 10, step: 0.5, unit: 'h', default: 7 },
      { path: 'vie.qualiteSommeil', type: 'slider', label: 'Qualité de ton sommeil', min: 1, max: 5, step: 1, default: 3, ends: ['Très mauvaise', 'Excellente'] },
      { path: 'vie.stress', type: 'slider', label: 'Ton stress en ce moment', min: 1, max: 10, step: 1, default: 5, ends: ['Zen', 'Au max'] },
      { path: 'vie.tabac', type: 'single', label: 'Tabac', options: [['jamais', 'Jamais'], ['parfois', 'Parfois'], ['souvent', 'Souvent']] },
    ],
  },
  {
    id: 'passe', title: 'Ton passé sportif', time: '2 min',
    intro: 'Pour choisir des exercices à ton niveau : ni trop simples, ni dangereux.',
    questions: [
      { path: 'passe.anciennete', type: 'single', label: 'Depuis combien de temps tu t’entraînes régulièrement ?', options: [['jamais', 'Jamais'], ['lt6m', 'Moins de 6 mois'], ['6m2a', '6 mois à 2 ans'], ['2a5a', '2 à 5 ans'], ['gt5a', 'Plus de 5 ans']] },
      { path: 'passe.arret', type: 'single', label: 'As-tu arrêté récemment ?', options: [['non', 'Non'], ['lt1m', 'Moins d’1 mois'], ['1a6m', '1 à 6 mois'], ['gt6m', 'Plus de 6 mois']] },
      { path: 'passe.actuel', type: 'text', label: 'Ce que tu fais en ce moment chaque semaine', placeholder: 'Ex. : 2 courses de 5 km, 1 cours de spin' },
      { path: 'passe.maitrise', type: 'mastery', label: 'Ces mouvements, tu les maîtrises ?', items: [['squat', 'Squat'], ['souleve', 'Soulevé de terre'], ['developpe', 'Développé couché'], ['traction', 'Traction'], ['fente', 'Fente'], ['gainage', 'Gainage']] },
      { path: 'passe.charges', type: 'text', label: 'Tes charges connues (facultatif)', placeholder: 'Ex. : squat 80 kg × 5, couché 60 kg × 5' },
      { path: 'passe.course', type: 'text', label: 'Course : ton meilleur temps récent (facultatif)', placeholder: 'Ex. : 10 km en 52 min, VMA 15' },
      { path: 'passe.abandon', type: 'multi', label: 'Pourquoi tu as arrêté les fois d’avant ?', options: [['jamais', 'Je n’ai jamais arrêté'], ['ennui', 'Ennui'], ['temps', 'Manque de temps'], ['blessure', 'Blessure'], ['resultats', 'Pas de résultats'], ['motivation', 'Motivation']] },
    ],
  },
  {
    id: 'douleurs', title: 'Douleurs et blessures', time: '2 min',
    intro: 'Touche les zones qui te font mal en ce moment. L’IA évite tout ce qui peut les aggraver.',
    questions: [
      { path: 'douleurs', type: 'pains', label: 'Douleurs actuelles' },
      { path: 'alarme', type: 'multi', label: 'As-tu un de ces signes ?', options: [['aucun', 'Aucun'], ['fourmis', 'Fourmillements dans un bras ou une jambe'], ['force', 'Perte de force'], ['choc', 'Douleur après une chute ou un choc récent'], ['poids', 'Perte de poids inexpliquée avec mal de dos']] },
      { path: 'blessures', type: 'list', label: 'Blessures passées', fields: [['type', 'Type (entorse, déchirure…)'], ['zone', 'Zone'], ['annee', 'Année']] },
      { path: 'operations', type: 'list', label: 'Opérations', fields: [['type', 'Opération'], ['annee', 'Année']] },
    ],
  },
  {
    id: 'femme', title: 'Santé de la femme', time: '2 min', show: isWoman,
    intro: 'Ces réponses décident du travail du périnée, du gainage et du retour aux sauts. Toutes sont facultatives.',
    questions: [
      { path: 'femme.cycles', type: 'single', label: 'Tes cycles sont', options: [['reguliers', 'Réguliers'], ['irreguliers', 'Irréguliers'], ['absents', 'Absents'], ['contraception', 'Contraception en continu'], ['menopause', 'Ménopause']] },
      { path: 'femme.symptomes', type: 'multi', label: 'Ce qui te gêne pour t’entraîner', options: [['rien', 'Rien'], ['douleurs', 'Douleurs de règles'], ['fatigue', 'Fatigue'], ['abondantes', 'Règles abondantes'], ['bouffees', 'Bouffées de chaleur']] },
      { path: 'femme.aAccouche', type: 'single', label: 'As-tu accouché ces 2 dernières années ?', options: YN },
      { path: 'femme.accouchement', type: 'date', label: 'Date de l’accouchement', show: (a) => a.femme?.aAccouche === 'oui' },
      { path: 'femme.typeAccouchement', type: 'single', label: 'Type d’accouchement', options: [['vb', 'Voie basse'], ['instrument', 'Avec forceps ou ventouse'], ['cesarienne', 'Césarienne']], show: (a) => a.femme?.aAccouche === 'oui' },
      { path: 'femme.dechirure', type: 'single', label: 'Déchirure ou épisiotomie', options: [['non', 'Non'], ['oui', 'Oui'], ['nsp', 'Je ne sais pas']], show: (a) => a.femme?.aAccouche === 'oui' },
      { path: 'femme.allaitement', type: 'single', label: 'Allaitement en cours', options: YN, show: (a) => a.femme?.aAccouche === 'oui' },
      { path: 'femme.reeducation', type: 'single', label: 'Rééducation du périnée avec une physio', options: [['finie', 'Faite'], ['encours', 'En cours'], ['non', 'Non']], show: (a) => a.femme?.aAccouche === 'oui' },
      { path: 'femme.fuites', type: 'multi', label: 'Fuites urinaires ?', options: [['jamais', 'Jamais'], ['toux', 'En toussant ou en riant'], ['saut', 'En sautant ou en courant'], ['soulever', 'En soulevant'], ['pressant', 'Envies pressantes']] },
      { path: 'femme.lourdeur', type: 'single', label: 'Sensation de lourdeur ou de « boule » dans le vagin', options: [['non', 'Non'], ['parfois', 'Parfois'], ['souvent', 'Souvent']] },
      { path: 'femme.douleurBassin', type: 'single', label: 'Douleur au bassin, au pubis ou à la cicatrice', options: YN },
      { path: 'femme.diastasis', type: 'single', label: 'Écart des abdos (allongée, tête relevée, doigts au-dessus du nombril)', options: [['0', '0 à 1 doigt'], ['2', '2 doigts'], ['3plus', '3 doigts ou plus'], ['nsp', 'Je ne sais pas']] },
      { path: 'femme.testsCourseOk', type: 'single', label: 'Les 4 tests de retour à la course sont réussis sans fuite ni lourdeur ? (marcher 30 min, 10 s sur une jambe, 10 sauts, 1 min de course sur place)', options: [[false, 'Pas encore'], [true, 'Oui, tous']], show: (a) => a.femme?.aAccouche === 'oui' },
    ],
  },
  {
    id: 'objectifs', title: 'Tes objectifs', time: '1 min',
    intro: 'Un seul objectif principal. Le reste devient des blocs courts dans tes séances.',
    questions: [
      { path: 'objectifs.prep', type: 'single', label: 'Type de préparation', options: [['generale', 'Générale : être en forme, en santé'], ['specifique', 'Spécifique : un sport, une compétition']] },
      { path: 'objectifs.sport', type: 'single', label: 'Pour quel sport ?', options: [['course', 'Course'], ['hyrox', 'HYROX'], ['ski', 'Ski'], ['hockey', 'Hockey / soccer'], ['raquette', 'Tennis / raquette'], ['escalade', 'Escalade'], ['autre', 'Autre']], show: (a) => a.objectifs?.prep === 'specifique' },
      { path: 'objectifs.date', type: 'date', label: 'Date de l’épreuve (facultatif)', show: (a) => a.objectifs?.prep === 'specifique' },
      { path: 'objectifs.principal', type: 'single', label: 'Ton objectif principal', options: [['force', 'Force'], ['muscle', 'Muscle'], ['gras', 'Perte de gras'], ['endurance', 'Endurance'], ['puissance', 'Puissance'], ['mobilite', 'Mobilité'], ['sante', 'Santé, douleurs'], ['reprise_pp', 'Reprise après accouchement'], ['forme', 'Être en forme']] },
      { path: 'objectifs.secondaires', type: 'multi', max: 2, label: 'Objectifs secondaires (2 maximum)', options: [['abdos', 'Abdos et gainage'], ['posture', 'Posture'], ['perinee', 'Périnée'], ['mobilite', 'Mobilité'], ['cardio', 'Cardio']] },
      { path: 'objectifs.mesurable', type: 'text', label: 'Ton objectif mesurable', placeholder: 'Je veux… d’ici… (ex. : 5 tractions d’ici juin)' },
      { path: 'objectifs.pourquoi', type: 'text', label: 'Pourquoi c’est important pour toi ?', placeholder: 'Ta vraie raison' },
      { path: 'objectifs.confiance', type: 'slider', label: 'À quel point tu te sens capable ?', min: 1, max: 10, step: 1, default: 7, ends: ['Pas du tout', 'Totalement'] },
    ],
  },
  {
    id: 'tests', title: 'Tes tests', time: '10 min',
    intro: 'Facultatif mais conseillé : sans tests, l’IA démarre prudemment. Tu les referas toutes les 8 semaines.',
    questions: [
      { path: 'tests.squat', type: 'single', label: 'Squat profond bras devant : tes talons restent au sol ?', options: [['oui', 'Oui, dos droit'], ['talons', 'Les talons décollent'], ['dos', 'Le dos s’arrondit']] },
      { path: 'tests.souplesse', type: 'single', label: 'Jambes tendues, tes mains touchent', options: [['genoux', 'Les genoux'], ['tibias', 'Les tibias'], ['orteils', 'Les orteils'], ['sol', 'Le sol']] },
      { path: 'tests.epaules', type: 'single', label: 'Dos au mur, bras tendus au-dessus de la tête : les pouces touchent le mur ?', options: [['oui', 'Oui'], ['non', 'Non']] },
      { path: 'tests.pompes', type: 'number', label: 'Pompes maximum (genoux ou classiques)', unit: 'reps' },
      { path: 'tests.planche', type: 'number', label: 'Planche : temps tenu', unit: 's' },
      { path: 'tests.chaise', type: 'number', label: 'Chaise contre le mur', unit: 's' },
      { path: 'tests.equilibre', type: 'number', label: 'Équilibre sur une jambe, yeux fermés (moins bon côté)', unit: 's' },
      { path: 'tests.cardio', type: 'number', label: 'Distance en 6 min de marche ou 12 min de course', unit: 'm' },
    ],
  },
  {
    id: 'semaine', title: 'Ta semaine', time: '1 min',
    intro: 'Le programme doit tenir dans ta vraie vie.',
    questions: [
      { path: 'semaine.jours', type: 'days', label: 'Quels jours tu peux t’entraîner ?' },
      { path: 'semaine.duree', type: 'single', label: 'Durée d’une séance', options: [[20, '20 min'], [30, '30 min'], [45, '45 min'], [60, '1 h'], [75, '1 h 15'], [90, '1 h 30']] },
      { path: 'semaine.lieu', type: 'single', label: 'Où ?', options: [['salle', 'En salle'], ['maison', 'À la maison'], ['dehors', 'Dehors']] },
      { path: 'semaine.materiel', type: 'multi', label: 'Ton matériel', show: (a) => a.semaine?.lieu !== 'salle', options: [['halteres', 'Haltères'], ['kettlebell', 'Kettlebell'], ['barre', 'Barre et disques'], ['elastiques', 'Élastiques'], ['banc', 'Banc'], ['barre_traction', 'Barre de traction'], ['trx', 'TRX'], ['swiss_ball', 'Swiss ball'], ['ergo', 'Rameur / vélo']] },
      { path: 'semaine.extra', type: 'multi', label: 'Matériel en plus à la salle', show: (a) => a.semaine?.lieu === 'salle', options: [['sled', 'Sled'], ['sandbag', 'Sandbag'], ['trx', 'TRX']] },
      { path: 'semaine.autres', type: 'text', label: 'Autres activités de la semaine', placeholder: 'Ex. : match de hockey le dimanche' },
    ],
  },
  {
    id: 'gouts', title: 'Tes goûts', time: '1 min',
    intro: 'Pour que tu ne t’ennuies jamais et que tu ne lâches pas.',
    questions: [
      { path: 'gouts.complexite', type: 'single', label: 'Complexité', options: [['simple', 'Simple et efficace'], ['equilibre', 'Équilibré'], ['varie', 'Varié et technique']] },
      { path: 'gouts.aime', type: 'multi', label: 'Tu aimes', options: [['poids_libres', 'Poids libres'], ['machines', 'Machines'], ['poids_du_corps', 'Poids du corps'], ['circuits', 'Circuits'], ['course', 'Course'], ['ergo', 'Rameur, vélo']] },
      { path: 'gouts.deteste', type: 'multi', label: 'Tu n’aimes pas', options: [['burpees', 'Burpees'], ['sauts', 'Sauts'], ['course', 'Course'], ['machines', 'Machines'], ['sol', 'Exercices au sol']] },
      { path: 'gouts.rotation', type: 'single', label: 'Changer les exercices', options: [['3', 'Toutes les 3 semaines'], ['5', 'Toutes les 4 à 6 semaines'], ['jamais', 'Garder mes favoris']] },
      { path: 'gouts.motivation', type: 'single', label: 'Ce qui te motive', options: [['records', 'Battre mes records'], ['corps', 'Voir mon corps changer'], ['bienetre', 'Me sentir bien'], ['defi', 'Le défi']] },
      { path: 'gouts.style', type: 'single', label: 'Style de coach préféré', options: [['encourageant', 'Encourageant'], ['exigeant', 'Direct et exigeant'], ['science', 'Explications scientifiques'], ['plan', 'Juste le plan']] },
    ],
  },
];

export function visibleBlocks(a) {
  return BLOCKS.filter((b) => !b.show || b.show(a));
}

export function getPath(obj, path) {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

export function setPath(obj, path, value) {
  const keys = path.split('.');
  const out = Array.isArray(obj) ? [...obj] : { ...obj };
  let cur = out;
  keys.forEach((k, i) => {
    if (i === keys.length - 1) cur[k] = value;
    else { cur[k] = { ...(cur[k] || {}) }; cur = cur[k]; }
  });
  return out;
}

// Prépare les réponses pour le moteur (matériel extra de salle, etc.).
export function engineAnswers(a) {
  const sem = a.semaine || {};
  const materiel = sem.lieu === 'salle' ? [...(sem.extra || [])] : [...(sem.materiel || [])];
  const femme = a.femme?.aAccouche === 'oui' ? a.femme : { ...(a.femme || {}), accouchement: null };
  return { ...a, femme, semaine: { ...sem, materiel, jours: sem.jours?.length ? sem.jours : [1, 3, 5] } };
}
