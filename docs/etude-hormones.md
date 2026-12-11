# Étude — Alimentation et hormones (femmes et hommes)

*Décembre 2026 · base des questions « Hormones et énergie » et du module `src/lib/hormoneProfile.js`*

## Ce que disent les études, et ce que l'app en fait

| Situation | Ce que montrent les études | Dans l'assiette (règle appliquée) | Niveau de preuve |
|---|---|---|---|
| **Tout le monde : lipides** | Chez l'homme, une alimentation pauvre en gras (environ 20 % des calories contre 40 %) fait baisser la testostérone de 10 à 15 % (méta-analyse Whittaker & Wu, 2021, 6 essais, 206 hommes) | Lipides ≥ 0,8 g/kg **et** ≥ 25 % des calories de base | Modéré (essais croisés, peu randomisés) |
| **Manque d'énergie (REDs), femmes et hommes** | Un manque d'énergie prolongé perturbe les hormones sexuelles et d'autres axes hormonaux. Chez la femme, cela se traduit par des troubles des règles, avec des effets sur les os (consensus CIO 2023) | 2 signes ou plus (fatigue, froid, blessures, libido, performances) : **aucun déficit, +150 kcal**, orientation médecin. 1 signe et objectif perte : déficit limité à –200 | Consensus d'experts. Le lien de cause à effet reste discuté (Sports Med 2024) |
| **Règles absentes ≥ 3 mois** | Triade de l'athlète féminine : une hausse modérée des apports et une prise de poids modeste font revenir les règles (consensus 2025) | **Aucun déficit, +200 kcal**, protocole déficit désactivé, bilan médical conseillé | Consensus d'experts |
| **Cycles naturels** | Métabolisme au repos un peu plus élevé en phase lutéale, d'environ 30 à 120 kcal/j (revue systématique 2026, méta-analyse PLoS One 2020). Apports spontanés plus élevés en phase lutéale (méta-analyse Nutr Rev 2025) | Mode **🌙 Fin de cycle** : +120 kcal (surtout des glucides), à utiliser 5 à 7 jours avant les règles | Faible à modéré (petits effectifs) |
| **Cycles irréguliers + objectif perte** | Un apport d'énergie trop bas fait partie des causes possibles | Déficit réduit à –150 kcal + conseil médical | Prudence |
| **Règles abondantes** | Première cause de manque de fer chez la femme : 5 à 6 fois plus de fer perdu par cycle. Touche 18 à 38 % des femmes | Les protéines riches en fer que la cliente aime passent en premier, avec un fruit riche en vitamine C ; dosage de la ferritine conseillé | Fort |
| **Grossesse** | Pas de perte de poids. Besoins +340 kcal au 2e trimestre, +450 au 3e | **Aucun déficit** ; +0 / +340 / +450 kcal selon le trimestre ; fer prioritaire ; avis de la sage-femme | Recommandations officielles |
| **Allaitement** | Environ +450 à 500 kcal/j. Moins de 1 800 kcal peut réduire le lait. Perte douce possible une fois l'allaitement installé | +450 kcal (ou perte douce), **jamais moins de 1 800 kcal** | Recommandations officielles |
| **Préménopause / ménopause** | La baisse des œstrogènes accélère la perte de muscle et d'os. Protéines, calcium, vitamine D et musculation | Protéines ≥ 1,2 g/kg (le plan en donne ~1,8), collation laitière ou soja enrichi, poisson gras mis en avant | Modéré |
| **SOPK** | Recommandation internationale 2023 : **aucune composition de diète n'est supérieure**. Une perte de 5 à 10 % améliore les symptômes | Féculents riches en fibres en priorité, protéines à chaque repas, déficit classique si objectif perte | Fort (sur l'absence de « diète miracle ») |
| **Homme en surpoids** | La perte de poids fait remonter la testostérone, proportionnellement aux kilos perdus (méta-analyse Corona 2013) | Déficit classique, protéines élevées | Fort |
| **Homme mince très entraîné** | Un gros déficit fait chuter la testostérone, avec plus de perte de muscle (Marines, 2022) | Déficit limité à –200 kcal | Modéré |

## Principes de conception

1. **Chaque réponse change l'assiette.** Pas de question « pour info » : sinon le client ne voit pas pourquoi on la pose.
2. **Chaque changement est expliqué** dans l'onglet Plan (« Pourquoi ton assiette est comme ça ») : pourquoi, ce qui change dans l'assiette, et quand consulter.
3. **On respecte les goûts.** Les priorités (fer, oméga-3, fibres) réordonnent seulement les aliments que le client a choisis. On n'impose jamais un aliment non choisi ou exclu.
4. **Sécurité avant résultat.** Dès qu'un signal d'alerte apparaît (règles absentes, plusieurs signes de manque d'énergie, grossesse), le déficit disparaît. Aucun diagnostic n'est posé.
5. **Pas de restriction encouragée.** Les questions servent à protéger (repérer le manque d'énergie), jamais à serrer davantage.

## Suivi du cycle (cycles naturels)

- **Questionnaire d'entrée** : durée habituelle du cycle et 1er jour des dernières règles.
- **Journal** : carte « Jour X · phase » avec un conseil concret par phase (règles : fer + vitamine C ; folliculaire : bon moment pour les séances exigeantes ; ovulation ; lutéale ; fin de cycle : mode 🌙). Bouton « Mes règles ont commencé » pour recaler le suivi.
- **Mode 🌙 proposé automatiquement** les 7 derniers jours du cycle estimé, dans le journal et dans Batch (type de journée par défaut).
- Estimation : la 2e moitié du cycle (~14 jours) est la plus stable ; l'ovulation est estimée à J(durée − 14). Ce n'est pas une méthode de contraception.

## Membres existants : complément séparé

Pas de nouveau questionnaire complet : une carte « Complément · 1 min » dans l'onglet Plan ouvre seulement les questions hormones / cycle / énergie, montre ce qui change, puis recalcule le plan. Le reste des réponses ne change pas. La carte disparaît une fois le complément rempli ; « Ma situation a changé » permet de modifier ses réponses plus tard.

## Limites

- Les effets du cycle sur le métabolisme sont faibles et varient d'une femme à l'autre : le mode 🌙 est un confort, pas une obligation.
- Le seuil de « disponibilité énergétique » ne se mesure pas sur le terrain. On s'appuie donc sur les signes, comme le recommande le consensus 2025.
- Les membres existants en profitent après avoir rempli le complément (facultatif).
- La date des règles saisie dans le journal est gardée sur le téléphone (non synchronisée entre appareils pour l'instant).

## Sources

- Whittaker J, Wu K. *Low-fat diets and testosterone in men*, J Steroid Biochem Mol Biol, 2021 — https://arxiv.org/pdf/2204.00007
- Corona G et al. *Body weight loss reverts obesity-associated hypogonadotropic hypogonadism*, Eur J Endocrinol, 2013 — https://pubmed.ncbi.nlm.nih.gov/23482592/
- Berryman CE et al. *Testosterone status following short-term, severe energy deficit…*, Physiol Rep, 2022 — https://pmc.ncbi.nlm.nih.gov/articles/PMC9483439
- *Low energy availability, endocrinology and female athletes*, Sports Med, 2024 — https://link.springer.com/article/10.1007/s40279-024-02065-6
- *Does REDs syndrome exist?*, Sports Med, 2024 — https://link.springer.com/article/10.1007/s40279-024-02108-y
- *Female Athlete Triad consensus*, Sports Med, 2025 — https://link.springer.com/article/10.1007/s40279-025-02332-0
- Benton MJ et al. *Effect of menstrual cycle on resting metabolism*, PLoS One, 2020 — https://pmc.ncbi.nlm.nih.gov/articles/PMC7357764
- Tucker JAL et al. *The effect of the menstrual cycle on energy intake*, Nutr Rev, 2025 — https://pubmed.ncbi.nlm.nih.gov/39008822/
- Hurtová A et al. *Resting metabolic rate fluctuations across the menstrual cycle*, Front Physiol, 2026 — https://doaj.org/article/087d2bf4caf04440ae66ec7b61b9feb8
- Teede HJ et al. *2023 International Evidence-based Guideline for PCOS* — https://pubmed.ncbi.nlm.nih.gov/37580861/
- *Heavy menstrual bleeding and iron deficiency* (revue des recommandations), Adv Ther, 2021 — https://link.springer.com/article/10.1007/s12325-020-01564-y
- NICHD, *Calories et allaitement* — https://www.nichd.nih.gov/health/topics/breastfeeding/conditioninfo/calories
- Academy of Nutrition and Dietetics, *Losing weight while breastfeeding* — https://www.eatright.org/health/pregnancy/breast-feeding/losing-weight-while-breastfeeding
- *Muscle and bone health in postmenopausal women*, Nutrients, 2018 — https://pubmed.ncbi.nlm.nih.gov/30115856/
