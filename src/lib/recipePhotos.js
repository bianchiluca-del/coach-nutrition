// Photos des recettes : vraies photos culinaires Unsplash (licence Unsplash,
// usage commercial gratuit, sans attribution obligatoire). Servies par le CDN
// Unsplash, redimensionnées à la volée ; si une image ne charge pas,
// l'interface retombe sur l'illustration de secours.
const PHOTO_IDS = {
  'porridge-skyr-fruits-rouges': '1614173295347-7746efae7126',
  'pancakes-banane-whey': '1597249637214-a85d31f434d6',
  'overnight-oats-choco-banane': '1541809570-cce873416d94',
  'tartines-avocat-oeufs': '1628556820645-63ba5f90e6a2',
  'bowl-skyr-banane-pb': '1640458348210-6c46cc136f18',
  'omelette-jambon-champignons': '1766146431872-a4472ccd3889',
  'smoothie-bowl-proteine': '1627308594190-a057cd4bfac8',
  'wrap-matin-oeufs-dinde': '1711488735428-27c6757beb5c',
  'tartines-saumon-cottage': '1608039867578-2bba47388911',
  'bowl-skyr-avoine-fruits': '1684403620650-81dc661a69db',
  'tartines-cottage-banane-miel': '1592825775149-7601218da7e7',
  'poulet-teriyaki-riz': '1771384552858-feb0574f958d',
  'poke-saumon-avocat': '1546069901-ba9599a7e63c',
  'pates-bolognaise': '1622973536968-3ead9e780960',
  'curry-pois-chiches-coco': '1516714435131-44d6b64dc6a2',
  'wrap-poulet-crudites': '1626700051175-6818013e1d4f',
  'tacos-boeuf-salsa': '1648437595587-e6a8b0cdf1f9',
  'cabillaud-patate-douce': '1598577103844-cdba3b2bf259',
  'tortilla-espagnole': '1639669794539-952631b44515',
  'wok-crevettes-soba': '1563379926898-05f4575a45d8',
  'salade-quinoa-feta-poulet': '1656853834420-51980b12a920',
  'burger-maison': '1757834787931-ddd70f3379a5',
  'pizza-tortilla-jambon': '1692737580563-7ba2d896f0f6',
  'dahl-lentilles-corail': '1788604619692-120407b7207c',
  'tofu-sesame-riz': '1619683548293-c74defe8d5d2',
  'saumon-pdt-sauce-aneth': '1770494660219-8699c954adf1',
  'chili-con-carne': '1658308766948-01c85ade2737',
  'salade-pates-thon': '1604497181015-76590d828b75',
  'poulet-quinoa-soleil': '1669490884223-ca6ca27c8766',
  'assiette-libanaise': '1687244433510-747e3fd97afe',
  'couscous-poulet-legumes': '1582576169831-5af7150192ad',
  'bowl-tofu-patate-douce': '1589442305595-62647c1514f9',
  'steak-frites-four': '1659881981676-33ab127152c0',
  'skyr-fruits-amandes': '1530259152377-3a014e1092e0',
  'shake-banane-whey': '1685967836529-b0e8d6938227',
  'galettes-cottage-miel': '1706467563677-d7980d75b58a',
  'energy-balls-avoine': '1678554500191-3885a6fbf8c2',
  'houmous-crudites-galettes': '1683725519288-eab9fa352335',
  'pomme-pb-skyr': '1642339800118-eb551cfa1434',
  'tartines-jambon-tomate': '1598675002071-3a568260609a',
  'galettes-jambon-banane': '1767876728081-446db5577f72',
  'tofu-brouille-pain': '1522803733288-80645f49342c',
  'oeufs-durs-pomme-galettes': '1577111064880-4601019411fe',
  // Recettes sans lait : même plat que la version d'origine, même photo.
  'porridge-vegetal-fruits-rouges': '1614173295347-7746efae7126',
  'pancakes-avoine-banane-blancs': '1597249637214-a85d31f434d6',
  'overnight-oats-pomme-cannelle': '1541809570-cce873416d94',
  'smoothie-bowl-vegetal': '1627308594190-a057cd4bfac8',
  'wrap-jambon-crudites': '1711488735428-27c6757beb5c',
  'omelette-blancs-pdt-poivrons': '1639669794539-952631b44515',
  'porridge-blancs-pomme': '1614173295347-7746efae7126',
  'yaourt-soja-fruits-amandes': '1530259152377-3a014e1092e0',
  'shake-vegetal-banane': '1685967836529-b0e8d6938227',
};

export function recipePhoto(recipeId, width = 640) {
  const id = PHOTO_IDS[recipeId];
  if (!id) return '';
  const height = Math.round(width * 0.7);
  return `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${width}&h=${height}&q=70`;
}

export const RECIPES_WITH_PHOTO = Object.keys(PHOTO_IDS);
