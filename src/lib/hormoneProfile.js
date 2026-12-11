// ---------------------------------------------------------------------------
// Hormones et énergie : traduit les réponses du questionnaire en changements
// CONCRETS dans l'assiette, avec une explication simple pour le client.
// Sources et niveau de preuve : docs/etude-hormones.md
// Rien ici ne pose de diagnostic : quand un signe le justifie, on oriente vers
// un professionnel de santé et on retire tout déficit calorique.
// ---------------------------------------------------------------------------

export const LIFE_STAGES = [
  ['cycles', 'Cycles naturels', 'Sans contraception hormonale'],
  ['contraception', 'Contraception hormonale', 'Pilule, stérilet hormonal, implant…'],
  ['pregnant', 'Enceinte'],
  ['breastfeeding', 'J’allaite'],
  ['perimenopause', 'Préménopause', 'Cycles qui changent, bouffées de chaleur…'],
  ['menopause', 'Ménopausée', 'Plus de règles depuis 12 mois'],
  ['skip', 'Je préfère ne pas répondre'],
];

export const PERIOD_PATTERNS = [
  ['regular', 'Régulières'],
  ['irregular', 'Irrégulières'],
  ['absent', 'Absentes depuis 3 mois ou +'],
];

export const KNOWN_CONDITIONS = [
  ['pcos', 'SOPK'],
  ['endometriosis', 'Endométriose'],
  ['hypothyroid', 'Hypothyroïdie'],
  ['none', 'Aucun'],
];

// Signes possibles d'un manque d'énergie (modèle REDs, CIO 2023), femmes ET hommes.
export const ENERGY_SIGNS = [
  ['fatigue', 'Fatigue qui ne passe pas'],
  ['cold', 'Souvent froid'],
  ['injuries', 'Blessures à répétition'],
  ['libido', 'Libido en baisse'],
  ['performance', 'Performances en baisse'],
  ['none', 'Rien de tout ça'],
];

const list = value => (Array.isArray(value) ? value : []);
const realSigns = answers => list(answers.energySigns).filter(sign => sign !== 'none');
const bmiOf = answers => {
  const weight = Number(answers.weight); const height = Number(answers.height) / 100;
  return weight > 0 && height > 0 ? weight / (height * height) : null;
};

// Le questionnaire « hormones » est-il complet ?
export function hormoneAnswersValid(answers = {}) {
  if (answers.sex === 'female') {
    if (!answers.lifeStage) return false;
    if (answers.lifeStage === 'pregnant' && !answers.pregnancyTrimester) return false;
    if (answers.lifeStage === 'cycles' && !answers.periodPattern) return false;
    if (answers.lifeStage === 'cycles' && answers.periodPattern !== 'absent' && !answers.cycleLength) return false;
  }
  return list(answers.energySigns).length > 0;
}

// Toutes les règles appliquées au plan.
export function hormoneAdjustments(answers = {}) {
  const female = answers.sex === 'female';
  const stage = female ? answers.lifeStage || 'skip' : null;
  const conditions = female ? list(answers.knownConditions).filter(item => item !== 'none') : [];
  const signs = realSigns(answers);
  const loss = answers.goal === 'loss';
  const bmi = bmiOf(answers);
  const trainingDays = Number(answers.trainingDays) || 0;
  const rules = {
    extraKcal: 0, minKcal: 0, noDeficit: false, deficitKcal: null, keepGoalSurplus: true,
    fatMinShare: 0.25, ironFirst: false, calciumFirst: false, omega3First: false, slowCarbsFirst: false,
    cycleMode: false, deficitProtocol: true, notes: [],
  };
  const note = (id, icon, title, why, plate, extra = {}) => rules.notes.push({ id, icon, title, why, plate, ...extra });

  // Pour tout le monde : les lipides servent à fabriquer les hormones.
  note('fats', '🫒', 'Assez de bons gras, toujours',
    'Les hormones sexuelles sont fabriquées à partir des graisses. Chez l’homme, passer à une alimentation très pauvre en gras fait baisser la testostérone d’environ 10 à 15 %.',
    'Au moins 25 % de tes calories de base viennent des lipides (huile d’olive, avocat, oléagineux, poissons gras). Les jours d’entraînement, on ajoute surtout des glucides.');

  // --- Femmes : étape de vie -------------------------------------------------
  if (stage === 'pregnant') {
    rules.noDeficit = true; rules.keepGoalSurplus = false; rules.deficitProtocol = false;
    rules.extraKcal = ({ 1: 0, 2: 340, 3: 450 })[answers.pregnancyTrimester] ?? 0;
    rules.ironFirst = true;
    note('pregnant', '🤰', 'Grossesse : on nourrit, on ne restreint pas',
      'Pendant la grossesse, on ne cherche pas à perdre du poids. Les besoins augmentent surtout aux 2e et 3e trimestres.',
      rules.extraKcal ? `+${rules.extraKcal} kcal par jour pour ton trimestre, et des sources de fer à chaque repas principal.` : 'Mêmes calories qu’en temps normal au 1er trimestre, sans aucun déficit, avec des sources de fer.',
      { referral: 'Valide ton alimentation avec ta sage-femme ou ton médecin, en particulier les aliments à éviter pendant la grossesse.' });
  } else if (stage === 'breastfeeding') {
    rules.deficitProtocol = false; rules.minKcal = 1800; rules.keepGoalSurplus = false;
    rules.extraKcal = loss ? 150 : 450; rules.noDeficit = !loss; rules.deficitKcal = loss ? -300 : null;
    note('breastfeeding', '🍼', 'Allaitement : plus de carburant',
      'Fabriquer le lait demande environ 450 à 500 kcal de plus par jour. Manger moins de 1 800 kcal peut réduire la quantité de lait.',
      loss ? 'Ton plan reste au-dessus de 1 800 kcal avec une perte très douce, compensée en partie par les réserves de la grossesse.' : '+450 kcal par jour, jamais moins de 1 800 kcal.',
      { referral: 'Attends que l’allaitement soit bien installé (environ 2 mois) avant de chercher à perdre du poids.' });
  } else if (stage === 'cycles') {
    if (answers.periodPattern === 'absent') {
      rules.noDeficit = true; rules.deficitProtocol = false; rules.extraKcal = 200;
      note('amenorrhea', '⚠️', 'Tes règles sont absentes : on remet de l’énergie',
        'L’absence de règles est un signal classique d’énergie insuffisante. Le consensus sur la triade de l’athlète féminine montre qu’une hausse modérée des apports aide à les faire revenir, et protège tes os.',
        '+200 kcal par jour et aucun déficit, même si ton objectif est la perte de graisse.',
        { referral: 'Parles-en à ton médecin : des règles absentes depuis 3 mois ou plus méritent un bilan.', important: true });
    } else {
      rules.cycleMode = true;
      note('cycle', '🌙', 'Un mode « Fin de cycle »',
        'Dans la semaine avant tes règles, ton métabolisme au repos monte légèrement (environ 30 à 120 kcal par jour) et la faim aussi. Ce n’est pas un manque de volonté, c’est physiologique.',
        'Le mode 🌙 ajoute un peu de glucides et de calories, déjà calculés. L’app suit ton cycle et te le propose les 7 jours avant tes règles, dans ton journal comme dans Batch.');
      if (answers.periodPattern === 'irregular' && loss) {
        rules.deficitKcal = -150;
        note('irregular', '🔄', 'Cycles irréguliers : déficit plus doux',
          'Des cycles irréguliers peuvent avoir plusieurs causes, dont un apport d’énergie trop bas.',
          'Ton déficit est réduit de moitié (–150 kcal au lieu de –300).',
          { referral: 'Si l’irrégularité est nouvelle ou persiste, parles-en à ton médecin.' });
      }
    }
    if (answers.heavyPeriods === 'yes') {
      rules.ironFirst = true;
      note('iron', '🩸', 'Règles abondantes : priorité au fer',
        'Les règles abondantes sont la première cause de manque de fer chez la femme : on perd en moyenne 5 à 6 fois plus de fer par cycle.',
        'Tes protéines riches en fer (viande rouge maigre, lentilles, œufs, tofu) passent en premier, avec un fruit riche en vitamine C pour mieux l’absorber.',
        { referral: 'Demande un dosage de ta ferritine à ton médecin, surtout si tu es souvent fatiguée.' });
    }
  } else if (stage === 'perimenopause' || stage === 'menopause') {
    rules.calciumFirst = true; rules.omega3First = true;
    note('menopause', '🦴', stage === 'menopause' ? 'Ménopause : protéger muscles et os' : 'Préménopause : protéger muscles et os',
      'La baisse des œstrogènes accélère la perte de muscle et de densité osseuse. Les protéines, le calcium, la vitamine D et la musculation sont les meilleurs alliés.',
      'Des protéines à chaque repas (au moins 1,2 g par kilo), une collation riche en calcium et du poisson gras dès que possible. Garde 2 séances de renforcement par semaine.');
  } else if (stage === 'contraception') {
    note('contraception', '💊', 'Contraception hormonale',
      'Avec une contraception hormonale, les variations du cycle sont lissées : un mode spécial fin de cycle n’est pas utile.',
      'Ton plan reste le même tout le mois.');
  }

  if (conditions.includes('pcos')) {
    rules.slowCarbsFirst = true;
    note('pcos', '🧬', 'SOPK : la régularité avant tout',
      'D’après la recommandation internationale de 2023, aucune « diète SOPK » n’est supérieure aux autres. Ce qui aide vraiment : une perte de poids modeste si besoin (5 à 10 %), du mouvement et un rythme régulier.',
      'Des féculents riches en fibres en priorité (quinoa, patate douce, lentilles…) et des protéines à chaque repas pour une glycémie plus stable.');
  }
  if (conditions.includes('hypothyroid')) {
    note('thyroid', '🦋', 'Hypothyroïdie', 'Ton traitement règle ta thyroïde ; ton plan, lui, reste calé sur tes besoins mesurés.',
      'Aucun changement dans l’assiette.', { referral: 'Demande à ton pharmacien comment espacer ton médicament du petit déjeuner, du soja, du calcium et du fer.' });
  }
  if (conditions.includes('endometriosis')) {
    rules.omega3First = true;
    note('endometriosis', '🌿', 'Endométriose', 'Les preuves restent limitées, mais une alimentation riche en végétaux et en oméga-3 est une base raisonnable.',
      'Poisson gras et légumes mis en avant.', { referral: 'Ton gynécologue reste ton interlocuteur principal.' });
  }

  // --- Femmes et hommes : signes de manque d'énergie ---------------------
  if (signs.length >= 2) {
    rules.noDeficit = true; rules.deficitProtocol = false; rules.extraKcal = Math.max(rules.extraKcal, 150);
    note('energy', '🔋', 'Plusieurs signes de manque d’énergie',
      'Fatigue, froid, blessures, libido ou performances en baisse : ensemble, ce sont des signes possibles que ton corps ne reçoit pas assez d’énergie pour ce que tu lui demandes. Il ralentit alors certaines fonctions, dont les hormones.',
      'Pas de déficit pour l’instant et +150 kcal par jour. On réévaluera avec ton coach dans quelques semaines.',
      { referral: 'Si ces signes durent, parles-en à un médecin.', important: true });
  } else if (signs.length === 1 && loss) {
    rules.deficitKcal = Math.max(rules.deficitKcal ?? -300, -200);
    note('energy-watch', '🔋', 'On garde un œil sur ton énergie', 'Un signe de fatigue isolé n’est pas alarmant, mais on évite de trop serrer.',
      'Déficit limité à –200 kcal.');
  }

  // --- Hommes ---------------------------------------------------------------
  if (answers.sex === 'male' && loss) {
    if (bmi && bmi >= 30) {
      note('men-weight', '📈', 'Perdre du gras aide ta testostérone',
        'Chez l’homme en surpoids, la perte de poids fait remonter la testostérone, proportionnellement aux kilos perdus.',
        'Ton déficit est classique (–300 kcal) avec des protéines élevées pour garder ton muscle.');
    } else if (bmi && bmi < 25 && trainingDays >= 4) {
      rules.deficitKcal = Math.max(rules.deficitKcal ?? -300, -200);
      note('men-lean', '🏋️', 'Déjà sec et très actif : déficit doux',
        'Chez un homme mince qui s’entraîne beaucoup, un gros déficit fait chuter la testostérone et coûte du muscle.',
        'Déficit limité à –200 kcal et lipides jamais sous 25 %.');
    }
  }
  return rules;
}

// Applique les règles aux calories / macros calculées par la formule.
export function applyHormoneTargets({ maintenance, goalAdjust, weight, bmrFloor }, rules) {
  let adjust = goalAdjust;
  if (adjust < 0 && rules.deficitKcal !== null) adjust = Math.max(adjust, rules.deficitKcal);
  if (rules.noDeficit && adjust < 0) adjust = 0;
  if (!rules.keepGoalSurplus && adjust > 0) adjust = 0;
  let calories = maintenance + adjust + rules.extraKcal;
  calories = Math.max(calories, bmrFloor, rules.minKcal || 0);
  calories = Math.round(calories / 25) * 25;
  const fat = Math.round(Math.max(weight * 0.8, (calories * rules.fatMinShare) / 9));
  return { calories, fat, adjust };
}

// Réordonne une liste d'aliments en gardant les préférences du client
// (on ne force jamais un aliment qu'il n'a pas choisi ou qu'il exclut).
export function prioritize(keys, first) {
  if (!first?.length) return keys;
  const rank = key => { const index = first.indexOf(key); return index < 0 ? 99 : index; };
  return [...keys].map((key, index) => ({ key, index })).sort((a, b) => (rank(a.key) - rank(b.key)) || (a.index - b.index)).map(item => item.key);
}

export const IRON_PROTEINS = ['leanBeef', 'lentils', 'eggs', 'tofu'];
export const OMEGA3_PROTEINS = ['salmon', 'tuna'];
export const SLOW_CARBS = ['quinoa', 'sweetPotato', 'pasta', 'potato', 'rice', 'bread'];

// Contexte pour l'IA (uniquement avec le consentement santé).
export function hormoneContextForAi(answers = {}) {
  const out = {};
  if (answers.sex === 'female' && answers.lifeStage && answers.lifeStage !== 'skip') out.etape_de_vie = answers.lifeStage;
  if (answers.pregnancyTrimester) out.trimestre = answers.pregnancyTrimester;
  if (answers.periodPattern) out.regles = answers.periodPattern;
  if (answers.heavyPeriods === 'yes') out.regles_abondantes = true;
  const conditions = list(answers.knownConditions).filter(item => item !== 'none');
  if (conditions.length) out.diagnostics = conditions;
  const signs = realSigns(answers);
  if (signs.length) out.signes_energie_basse = signs;
  return out;
}
