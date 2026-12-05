# Étude : donner envie d'ouvrir Coach Nutrition chaque jour

_Décembre 2026 — base de la fonctionnalité « Parcours de Pépine »._

## Ce que montrent les données

| Constat | Source | Ce qu'on en tire |
|---|---|---|
| Chez Duolingo, un apprenant avec une série de 7 jours a 2,4× plus de chances de revenir le lendemain. | Blog Duolingo, « Improving the streak » | La série (🔥) est le levier n°1. |
| Quand Duolingo a séparé la série de l'objectif du jour (1 leçon suffit pour la garder), la rétention J14 a augmenté de 3,3 % et la part d'utilisateurs en série de 10,5 % (19 % chez les nouveaux). | Blog Duolingo | La série se garde avec **un seul aliment coché** : pas besoin d'une journée parfaite. |
| Autoriser 2 « Streak Freeze » en réserve a augmenté les actifs quotidiens de 0,38 %, sans pousser à sauter des jours. | Blog Duolingo | **Jokers** : 1 tous les 7 jours actifs, 2 maximum. |
| La rétention est la plus fragile pendant les 7 premiers jours. | Duolingo (Lenny's Newsletter) | Quêtes très simples, tutoriel dès le premier jour, premier badge à 3 jours. |
| Une habitude met en moyenne 66 jours à devenir automatique (18 à 254 selon les personnes), et rater un jour ne freine pas sa formation. | Lally et al., UCL, 2009 | Badge « Habitude ancrée » à 66 jours ; un oubli n'est pas dramatisé. |
| Le suivi alimentaire dans les apps chute vite (MyFitnessPal : 5,4 → 1,4 jour/semaine entre les semaines 4 et 12). | JMIR mHealth 2026, scoping review | Le problème est réel : il faut un moteur de retour quotidien. |
| Les rappels, le feedback personnalisé, la gamification et le soutien humain sont des moteurs d'adhérence identifiés. | Revue PMC9178451 | Combiner jeu + coach (Luca) + rappels. |
| La gamification du comptage de calories peut renforcer des comportements de troubles alimentaires chez certaines personnes. | Anderberg, Flinders University (AP, juin 2026) | Garde-fous ci-dessous. |

## Ce qui a été mis en place

- **Série 🔥** : un jour compte dès qu'un aliment est coché ou qu'une pesée est notée.
- **Jokers 🛡️** : 1 joker par tranche de 7 jours actifs, 2 maximum, consommés automatiquement.
- **XP et niveaux** : +10 journée, +5 par repas suivi, +15 si score ≥ 70 (+10 dès 85), +15 pesée, +10 si les 3 quêtes sont faites. Chaque niveau demande un peu plus d'XP (100, 150, 200…).
- **Pépine** : mascotte originale (une graine) qui avance d'une étape par niveau et change d'allure à chaque monde (5 mondes de 5 niveaux).
- **3 quêtes du jour** : premier aliment, 2 repas suivis, puis pesée (jour de pesée) ou score de 70.
- **Badges de régularité** : 3, 7, 14, 30, 66 et 100 jours.
- **Célébrations** : nouveau niveau et journée complète, une seule fois par événement.

## Garde-fous santé (troubles alimentaires)

- Manger moins que le plan ne fait **jamais** gagner plus de points : le score pénalise autant le manque que l'excès.
- Les pesées ne rapportent des points que les jours de pesée prévus : aucun intérêt à se peser tous les jours.
- **Alerte apports bas** : si 3 des 5 derniers jours notés sont sous 70 % des calories prévues, le client voit un message neutre (oubli de saisie possible, manger moins ne fait pas progresser plus vite, parles-en à ton coach) et le coach voit une alerte dans le dossier client.
- Notifications : aucune calorie, aucun poids, aucun reproche (vérifié par un test automatique). Rappel du soir seulement si rien n'est coché, une fois par jour maximum.
- Messages jamais culpabilisants ; le parcours peut être masqué du Journal.

## Prochaines étapes possibles

1. ~~Rappels push~~ : en place (PWA + Worker Cloudflare, toutes les 15 min).
2. **Défi de groupe Objectiv** : classement hebdomadaire par série, opt-in uniquement.
3. **Mesurer** : comparer le nombre de jours actifs par semaine avant/après (table `user_daily_state`).
