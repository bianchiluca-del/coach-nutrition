# Étude — Planif de la semaine & liste de courses

*Décembre 2026 · base de la fonctionnalité « Ma semaine » (onglet Plan)*

## 1. Est-ce que d'autres le font déjà ?

Oui. Le combo « planning de la semaine → liste de courses automatique » est devenu la norme du marché :

| App | Planifie selon les macros | Liste de courses auto | Point fort | Limite |
|---|---|---|---|---|
| **Eat This Much** | ✅ génère la semaine sur tes macros | ✅ (Instacart, Walmart…) | « pilote automatique » : un bouton, tout est rempli | plats utilitaires, peu de plaisir ; abonnement |
| **Mealime** | ❌ (filtres de régime) | ✅ | très simple, recettes de 30 min | pas pensé pour les macros |
| **Plan to Eat** | ⚠️ comptage de macros basique | ✅ triée par rayon | tes propres recettes, copier une semaine | il faut tout faire soi-même |
| **Paprika** | ❌ | ⚠️ pas relié au calendrier | gestionnaire de recettes | ajouter au calendrier n'ajoute pas les ingrédients |
| **Prepear / eMeals** | ❌ | ✅ + livraison | gros catalogue | généraliste |

**Le trou dans le marché :** les apps « macros » génèrent la semaine mais les plats sont tristes, et les apps « recettes » sont agréables mais ignorent les macros. Notre calculateur cale **déjà chaque recette au gramme près** sur le repas du plan : on peut avoir les deux.

## 2. Ce qui rend la planification simple et agréable

| Constat | Source | Ce qu'on en fait |
|---|---|---|
| Planifier ses repas est associé à une meilleure qualité d'alimentation et plus de variété | Étude NutriNet-Santé, ~40 000 adultes (Ducrot et al., 2017) | ça vaut le coup de pousser la fonctionnalité |
| Trop de choix paralyse ; il faut peu de décisions, et seulement des choix qui comptent | Picnic, conception de leur planificateur de repas | **1 bouton** remplit tout ; ensuite on ne retouche que ce qu'on veut |
| Les gens tournent sur des plats connus (« plats connus = résultat connu ») | Picnic | bouton **Répéter** (batch cooking) |
| La vie change : il faut pouvoir modifier au dernier moment | Picnic | changer un repas = 2 touches, la liste suit |
| L'échec n°1 des apps : trop de friction → abandon en quelques jours | revues 2026 | un jour à la fois, pas de grille de 28 cases à l'écran |
| Une liste non triée par rayon = « la moitié d'un outil » | revues 2026 | liste groupée par rayon, quantités additionnées |
| Le sel, le poivre et les épices polluent les listes | test Fortune de Plan to Eat | placards exclus, simple rappel en bas |
| Cocher « je l'ai déjà » avant d'aller au magasin fait gagner du temps | avis utilisateurs Plan to Eat | toucher un article = coché (panier ou placard) |

## 3. Choix de conception retenus

1. **« Remplir ma semaine automatiquement »** : 28 repas en un tap, calés sur les macros, variés (un plat max 2×/semaine, jamais 2× le même jour).
2. **Macros garanties à la journée** : si un repas dépasse un peu (ex. +4 g de lipides au petit-déj), les repas suivants compensent. Si le catalogue ne suffit pas pour un régime, on met la *version simple du plan* (exacte) plutôt qu'un plat mal calé. Tolérance : ±10 % par macro.
3. **Type de journée par jour** (Standard / Hard…) : les grammages suivent.
4. **Bouton Liste de courses** collé en bas, qui affiche le nombre d'articles et « pulse » à chaque ajout.
5. **Liste pensée pour le magasin** : féculents en poids **sec** (riz cuit ÷ 2,6), légumineuses en **boîtes**, œufs en **boîtes de 6**, avocats et bananes **à l'unité**, partage en un tap (Messages, Notes, WhatsApp).
6. **Pépine** guide sans juger : aucun message rouge, aucun « tu dépasses ». Choix volontaire pour ne pas renforcer les troubles alimentaires.
7. **Lien avec la journée** : le plat prévu aujourd'hui apparaît en premier dans le plan du jour (« Prévu dans ta semaine »).

## 4. Pistes suivantes (non faites)

- Synchronisation cloud (Supabase) de la semaine. Aujourd'hui, elle est stockée sur le téléphone.
- « Copier la semaine dernière ».
- Restes : cuisiner 2 portions le soir → midi du lendemain.
- Export vers un service de livraison d'épicerie au Québec.

## Sources

- Ducrot P. et al., *Meal planning is associated with food variety, diet quality and body weight status in a large sample of French adults*, IJBNPA 2017 — https://pubmed.ncbi.nlm.nih.gov/28153017/
- Picnic, *Solving the most complex task of grocery shopping — meal planning* (2024) — https://jobs.picnic.app/en/blogs/solving-the-most-complex-task-of-grocery-shopping-meal-planning
- Eat This Much — https://www.eatthismuch.com/meal-planning-with-grocery-list
- Fortune, *Best meal planning apps (2026)* — https://fortune.com/article/best-meal-planning-apps/
- Plan to Eat, revue de Paprika — https://www.plantoeat.com/?p=3709
- Plan to Eat sur l'App Store — https://apps.apple.com/us/app/plan-to-eat/id1215348056
