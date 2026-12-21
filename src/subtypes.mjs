import { fold } from './places.mjs';

// Each row is a meaning, not a folder. The first two labels are the TR and
// US English tag suggestions. The remaining labels match exact source types.
// Short, unambiguous phrases in the last column may also match a place name.
const typeRows = [
  ['cafes', 'Kahve', 'Coffee', 'coffee shop|kahve dükkanı|kahveci|tienda de café|kaffeehaus|coffeehouse', 'coffee|kahve|kaffeehaus|coffeehouse|кофейня'],
  ['cafes', 'Kahve kavurma', 'Coffee roasting', 'coffee roasters|coffee roastery|kahve kavurma yeri|kahve kavurma şirketi|tostador de café|kaffeerösterei', 'roastery|coffee roasters|kaffeerösterei'],
  ['cafes', 'Çay evi', 'Tea house', 'tea room|salón de té|salon de thé|teehaus|sala da tè', 'tea house|tea room|çay evi|salón de té|salon de thé|teehaus'],
  ['cafes', 'Bubble tea', 'Bubble tea', 'bubble tea store|boba tea shop|tienda de té de burbujas', 'bubble tea|boba tea'],
  ['cafes', 'Espresso', 'Espresso', 'espresso bar|bar de espresso', 'espresso bar|espresso'],
  ['restaurants', 'Pizza', 'Pizza', 'pizza restaurant|pizza restoranı|pizzacı|pizzería|πιτσαρία|пиццерия', 'pizza|pizzeria|pizzacı|πιτσαρία|пиццерия|пицца'],
  ['restaurants', 'Suşi', 'Sushi', 'sushi restaurant|suşi restoranı|sushi restoranı|restaurante de sushi|sushi bar|σούσι', 'suşi|sushi|σούσι|суши'],
  ['restaurants', 'Hamburger', 'Burgers', 'hamburger restaurant|burger restaurant|hamburger restoranı|hamburgerci|hamburguesería|burger joint', 'burgers|burger|hamburguesería|hamburger'],
  ['restaurants', 'Kebap', 'Kebab', 'kebapçı|kebab shop|kebap restoranı|restaurante de kebab|kebab restaurant', 'kebap|kebab|kebapçı|kebabs'],
  ['restaurants', 'Kahvaltı', 'Breakfast', 'breakfast restaurant|kahvaltıcı|kahvaltı restoranı|restaurante de desayunos|πρωινό', 'kahvaltı|breakfast|desayunos'],
  ['restaurants', 'Geç kahvaltı', 'Brunch', 'brunch restaurant|restaurante de brunch|brunch restoranı', 'brunch|geç kahvaltı'],
  ['restaurants', 'Deniz ürünleri', 'Seafood', 'seafood restaurant|deniz ürünleri restoranı|marisquería|restaurante de mariscos|ψαροταβέρνα', 'marisquería|ψαροταβέρνα|seafood restaurant'],
  ['restaurants', 'Tapas', 'Tapas', 'tapas bar|bar de tapas|tapas restoranı|tapas restaurant', 'tapas bar|bar de tapas'],
  ['restaurants', 'Ramen', 'Ramen', 'ramen restaurant|ramen restoranı|restaurante de ramen|ラーメン店', 'ramen|ラーメン'],
  ['restaurants', 'Döner', 'Doner kebab', 'dönerci|döner kebab restaurant|dönerrestaurant|dönerladen', 'dönerci|döner|dönerladen'],
  ['restaurants', 'Meksika mutfağı', 'Mexican food', 'meksika restoranı|mexican restaurant|restaurante mexicano|taquería|μεξικάνικο εστιατόριο', 'taquería|mexican grill|mexican kitchen'],
  ['restaurants', 'İtalyan mutfağı', 'Italian food', 'italyan restoranı|italian restaurant|restaurante italiano|ristorante italiano|ιταλικό εστιατόριο|italienisches restaurant', 'trattoria|ristorante italiano|italian restaurant'],
  ['restaurants', 'Türk mutfağı', 'Turkish food', 'türk restoranı|turkish restaurant|restaurante turco|τουρκικό εστιατόριο|türkisches restaurant', 'türk mutfağı|turkish restaurant'],
  ['restaurants', 'Yunan mutfağı', 'Greek food', 'yunan restoranı|greek restaurant|restaurante griego|ελληνικό εστιατόριο', 'greek restaurant|ελληνικό εστιατόριο'],
  ['restaurants', 'Hint mutfağı', 'Indian food', 'hint restoranı|indian restaurant|restaurante indio|ινδικό εστιατόριο', 'indian restaurant|indian cuisine'],
  ['restaurants', 'Tayland mutfağı', 'Thai food', 'tayland restoranı|thai restaurant|restaurante tailandés|ταϊλανδέζικο εστιατόριο', 'thai restaurant|thai kitchen'],
  ['restaurants', 'Çin mutfağı', 'Chinese food', 'çin restoranı|chinese restaurant|restaurante chino|κινέζικο εστιατόριο', 'chinese restaurant|chinese kitchen'],
  ['restaurants', 'Akdeniz mutfağı', 'Mediterranean food', 'akdeniz restoranı|mediterranean restaurant|restaurante mediterráneo|μεσογειακό εστιατόριο', 'mediterranean kitchen|mediterranean restaurant'],
  ['restaurants', 'Lübnan mutfağı', 'Lebanese food', 'lübnan restoranı|lebanese restaurant|restaurante libanés|λιβανέζικο εστιατόριο', 'lebanese kitchen|lebanese restaurant'],
  ['restaurants', 'İspanyol mutfağı', 'Spanish food', 'ispanyol restoranı|spanish restaurant|restaurante español|ισπανικό εστιατόριο', 'spanish restaurant'],
  ['restaurants', 'Japon mutfağı', 'Japanese food', 'japon restoranı|japanese restaurant|restaurante japonés|ιαπωνικό εστιατόριο', 'japanese kitchen|japanese restaurant'],
  ['restaurants', 'Kore mutfağı', 'Korean food', 'kore restoranı|korean restaurant|restaurante coreano|κορεάτικο εστιατόριο', 'korean bbq|korean restaurant'],
  ['restaurants', 'İran mutfağı', 'Persian food', 'iran restoranı|persian restaurant|iranian restaurant|restaurante persa|restaurante iraní', 'persian restaurant'],
  ['restaurants', 'Vejetaryen', 'Vegetarian', 'vejetaryen restoranı|vegetarian restaurant|restaurante vegetariano|χορτοφαγικό εστιατόριο', ''],
  ['restaurants', 'Vegan', 'Vegan', 'vegan restoranı|vegan restaurant|restaurante vegano|εστιατόριο βίγκαν', ''],
  ['restaurants', 'Biftek', 'Steak', 'biftek restoranı|steak house|steakhouse|steak restaurant|restaurante especializado en filetes', 'steak house|steakhouse'],
  ['restaurants', 'Sandviç', 'Sandwiches', 'sandwich shop|sandviç dükkanı|bocatería|sandwicherie|paninoteca', 'sandwich shop|bocatería|paninoteca'],
  ['restaurants', 'Izgara', 'Grill', 'bar ve ızgara lokantası|bar and grill|parrilla|asador|restaurante de carnes asadas', 'grill|asador|parrilla'],
  ['bakeries', 'Tatlı', 'Desserts', 'tatlı dükkanı|dessert shop|tienda de postres|tatlıcı|dessert restaurant', 'desserts|tatlıcı'],
  ['bakeries', 'Fırın', 'Bakery', 'panadería|αρτοποιείο|φούρνος|bäckerei|boulangerie|panificio|padaria|пекарня', 'bakery|panadería|αρτοποιείο|φούρνος|bäckerei|boulangerie|panificio|padaria|пекарня'],
  ['bakeries', 'Pastane', 'Pastry shop', 'pastelería|pâtisserie|pasticceria|ζαχαροπλαστείο|konditorei|cake shop', 'pastane|pastelería|pâtisserie|pasticceria|ζαχαροπλαστείο|konditorei|cake shop'],
  ['bakeries', 'Dondurma', 'Ice cream', 'dondurma dükkanı|dondurmacı|ice cream shop|heladería|gelateria|παγωτατζίδικο|eisdiele|glacier artisanal|sorveteria', 'ice cream|gelato|gelateria|dondurma|heladería|παγωτατζίδικο|eisdiele|sorveteria'],
  ['bakeries', 'Çikolata', 'Chocolate', 'çikolata dükkanı|chocolate shop|chocolatería|chocolaterie|cioccolateria', 'chocolatería|chocolaterie|cioccolateria|chocolatier'],
  ['bakeries', 'Simit', 'Simit', 'simitçi|simit shop', 'simitçi'],
  ['bakeries', 'Bagel', 'Bagels', 'bagel shop|bagel store', 'bagel|bagels'],
  ['bars', 'Kokteyl', 'Cocktails', 'cocktail bar|kokteyl bar|coctelería|cocktailbar|μπαρ κοκτέιλ', 'cocktail bar|coctelería|cocktailbar'],
  ['bars', 'Şarap barı', 'Wine bar', 'bar de vinos|bar à vin|weinbar', 'wine bar|bar de vinos|weinbar'],
  ['hiking', 'Yürüyüş parkuru', 'Hiking trail', 'sendero|ruta de senderismo|μονοπάτι πεζοπορίας|wanderweg|sentier de randonnée', 'hiking trail|yürüyüş parkuru|ruta de senderismo|wanderweg'],
  ['nature', 'Köpek parkı', 'Dog park', 'parque canino|parque para perros|área canina|πάρκο σκύλων|hundepark|parc canin|area cani', 'dog park|köpek parkı|parque canino|parque para perros|área canina|πάρκο σκύλων|hundepark|parc canin|area cani'],
  ['nature', 'Botanik bahçesi', 'Botanical garden', 'jardín botánico|βοτανικός κήπος|botanischer garten|jardin botanique|orto botanico', 'botanical garden|botanik bahçesi|jardín botánico|βοτανικός κήπος|jardin botanique'],
  ['nature', 'Milli park', 'National park', 'parque nacional|εθνικός δρυμός|nationalpark|parc national|parco nazionale', 'national park|milli park|parque nacional|εθνικός δρυμός|nationalpark'],
  ['nature', 'Şelale', 'Waterfall', 'cascada|καταρράκτης|cascata|wasserfall|cascade', 'şelale|waterfall|cascada|καταρράκτης|wasserfall'],
  ['nature', 'Şehir parkı', 'City park', 'parque urbano|αστικό πάρκο|stadtpark|parco cittadino', 'city park|şehir parkı|parque urbano|stadtpark'],
  ['nature', 'Piknik alanı', 'Picnic area', 'picnic ground|merendero|área de pícnic|aire de pique-nique', 'picnic area|piknik alanı|área de pícnic'],
  ['beaches', 'Plaj', 'Beach', 'kumsal|halk plajı|playa|παραλία|spiaggia|plage|strand|praia', 'beach|plajı|playa|παραλία|spiaggia|plage|praia'],
  ['viewpoints', 'Manzara', 'Scenic view', 'scenic spot|viewpoint|manzara seyir noktası|seyir noktası|mirador|σημείο θέας|aussichtspunkt|belvédère', 'mirador|aussichtspunkt|seyir noktası|viewpoint'],
  ['viewpoints', 'Seyir terası', 'Observation deck', 'plataforma de observación|aussichtsplattform|terrasse panoramique', 'observation deck|seyir terası|aussichtsplattform'],
  ['museums', 'Sanat galerisi', 'Art gallery', 'galería de arte|πινακοθήκη|galerie d’art|kunstgalerie|galleria d’arte', 'art gallery|galería de arte|πινακοθήκη|galerie d’art|kunstgalerie'],
  ['museums', 'Arkeoloji müzesi', 'Archaeology museum', 'archaeological museum|museo arqueológico|αρχαιολογικό μουσείο|archäologisches museum', 'archaeological museum|museo arqueológico|αρχαιολογικό μουσείο|arkeoloji müzesi'],
  ['history', 'Antik kent', 'Ancient city', 'ciudad antigua|αρχαία πόλη|città antica', 'antik kenti|αρχαία πόλη|ancient city'],
  ['history', 'Kale', 'Castle', 'castillo|κάστρο|castello|burg|château', 'castle|kalesi|castillo|κάστρο|castello|château'],
  ['worship', 'Katedral', 'Cathedral', 'catedral|καθεδρικός ναός|cattedrale|cathédrale|kathedrale', 'cathedral|katedral|catedral|καθεδρικός ναός|cattedrale|cathédrale'],
  ['stays', 'Kamp alanı', 'Campground', 'camping|campsite|zona de acampada|κάμπινγκ|campingplatz|campeggio', 'camping|campground|kamp alanı|κάμπινγκ|campingplatz|campeggio'],
  ['stays', 'Hostel', 'Hostel', 'youth hostel|albergue juvenil|ξενώνας νέων|jugendherberge', 'hostel|albergue juvenil|jugendherberge'],
  ['shopping', 'Gurme market', 'Gourmet groceries', 'gurme marketi|gourmet grocery store|tienda de alimentación gourmet|épicerie fine', 'épicerie fine'],
  ['shopping', 'Kitapçı', 'Bookstore', 'book shop|book store|bookshop|librería|βιβλιοπωλείο|buchhandlung|librairie|libreria', 'kitapçı|bookstore|bookshop|librería|βιβλιοπωλείο|buchhandlung|librairie|booksellers'],
  ['shopping', 'Süpermarket', 'Supermarket', 'supermercado|σούπερ μάρκετ|supermarkt|supermarché|supermercato|супермаркет', 'supermarket|supermercado|supermercados|σούπερ μάρκετ|supermarkt|supermarché|supermercato|супермаркет'],
  ['shopping', 'Alışveriş merkezi', 'Shopping mall', 'centro comercial|εμπορικό κέντρο|einkaufszentrum|centre commercial|centro commerciale', 'shopping mall|centro comercial|εμπορικό κέντρο|einkaufszentrum|centre commercial'],
  ['wellness', 'Spor salonu', 'Gym', 'fitness center|fitness centre|gimnasio|γυμναστήριο|fitnessstudio|salle de sport|palestra', 'spor salonu|gym|gyms|fitness|gimnasio|γυμναστήριο|fitnessstudio|salle de sport|фитнес'],
  ['wellness', 'Yoga', 'Yoga', 'yoga studio|yoga stüdyosu|centro de yoga|στούντιο γιόγκα', 'yoga studio|centro de yoga|yoga stüdyosu'],
  ['health', 'Eczane', 'Pharmacy', 'farmacia|φαρμακείο|apotheke|pharmacie|drogaria|аптека', 'eczane|pharmacy|pharmacies|farmacia|farmacias|φαρμακείο|apotheke|pharmacie|drogaria|аптека'],
  ['transport', 'Tren istasyonu', 'Train station', 'estación de tren|σιδηροδρομικός σταθμός|bahnhof|gare ferroviaire|stazione ferroviaria', 'train station|tren istasyonu|estación de tren|σιδηροδρομικός σταθμός|bahnhof'],
  ['transport', 'Benzin istasyonu', 'Gas station', 'petrol station|gasolinera|πρατήριο καυσίμων|tankstelle|station-service|stazione di servizio', 'gas station|petrol station|gasolinera|tankstelle|station service'],
  ['attractions', 'Akvaryum', 'Aquarium', 'acuario|ενυδρείο|acquario|aquário', 'aquarium|akvaryum|ενυδρείο|acquario'],
  ['settlements', 'Ada', 'Island', 'isla|νησί|isola|insel', ''],
  ['culture', 'Sinema', 'Cinema', 'movie theater|cine|κινηματογράφος|kino|cinéma|кинотеатр', 'sinema|cinema|cinemas|cine|cines|κινηματογράφος|kino|кинотеатр|cineplex|cinémas|theatres|movie theater'],
  ['culture', 'Kütüphane', 'Library', 'biblioteca|βιβλιοθήκη|bibliothek|bibliothèque', 'library|kütüphane|biblioteca|βιβλιοθήκη|bibliothek|bibliothèque'],
];

const typeKey = value => fold(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const subtypeIndex = new Map();
const typePhrases = new Map();
for (const [kind, tr, en, aliases, cues] of typeRows) {
  const subtype = { kind, tr, en };
  for (const label of [tr, en, ...aliases.split('|')]) subtypeIndex.set(typeKey(label), subtype);
  for (const cue of cues.split('|').filter(Boolean)) typePhrases.set(typeKey(cue), subtype);
}

export const sourceSubtype = type => subtypeIndex.get(typeKey(type));

// Try longer phrases first, with whole words only. Never inspect private notes.
export function namedSubtypes(name) {
  const words = typeKey(name).split(' ');
  const found = new Set();
  for (let i = 0; i < words.length; i++) {
    for (let n = Math.min(4, words.length - i); n > 0; n--) {
      const match = typePhrases.get(words.slice(i, i + n).join(' '));
      if (!match) continue;
      found.add(match);
      i += n - 1;
      break;
    }
  }
  return [...found];
}

// Synonyms share feedback across interface languages. Never combine unrelated
// source types simply because their parent categories happen to match.
export function feedbackKey(type) {
  const subtype = sourceSubtype(type);
  return subtype ? 'subtype:' + subtype.en : typeKey(type);
}

export const tagKey = tag => sourceSubtype(tag)?.en || fold(tag);

// At most one personal tag, supported by three distinct names and at least
// 75% of tagged examples. Rebuild on demand so deletion and edits take effect.
function habitualTag(places, place, subtype) {
  const votes = new Map();
  const names = new Set();
  for (const other of places) {
    if (!other.personalTags?.length || other.id === place.id || sourceSubtype(other.sourceCategory) !== subtype) continue;
    const name = typeKey(other.name);
    if (!name || name === typeKey(place.name)) continue;
    names.add(name);
    for (const label of other.personalTags) {
      if (label.length > 48 || /[,|\n]/u.test(label) || sourceSubtype(label)) continue;
      const key = fold(label);
      if (!votes.has(key)) votes.set(key, { label, support: new Set() });
      votes.get(key).support.add(name);
    }
  }
  const [best, next] = [...votes.values()].sort((a, b) => b.support.size - a.support.size);
  if (best && best.support.size >= 3 && best.support.size / names.size >= 0.75 && best.support.size !== next?.support.size) return best.label;
}

export function suggestedTags(place, places, kind, locale) {
  const source = sourceSubtype(place.sourceCategory);
  const known = new Set((place.personalTags || []).map(tagKey));
  const result = [];
  const add = (label, reason) => {
    const key = tagKey(label);
    if (!known.has(key)) result.push({ label, reason });
    known.add(key);
  };
  const display = subtype => locale === 'en-US' ? subtype.en : subtype.tr;
  if (source) add(display(source), 'type');
  for (const match of namedSubtypes(place.name)) {
    if (match.kind === kind) add(display(match), 'name');
  }
  if (source) {
    const tag = habitualTag(places, place, source);
    if (tag) add(tag, 'personal');
  }
  return result.slice(0, 3);
}
