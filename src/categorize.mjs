import { fold, uniqueLabels } from './places.mjs';
import { placeCity } from './location.mjs';
import { feedbackKey, namedSubtypes, sourceSubtype, suggestedTags } from './subtypes.mjs';

const categoryKey = value => fold(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

// Keep the labels observed in Maps separate from the user's archive categories.
const categoryRules = [
  ['cafes', 'Kafeler', 'Cafés', '☕', 'cafe|coffee shop|καφετέρια|καφενείο|kaffeehaus|coffee roastery|cafeteria|cat cafe|tea house|kafe|kafeler|kahve dükkanı|kahve mağazası|kahveci|çay evi|çay bahçesi|cafetería|salón de té|espresso bar|tea room|kahve kavurma yeri|bubble tea store|boba tea shop|coffee roasters|coffee|kahve|kahveciler|coffee shops|juice bar|juice shop|meyve suyu dükkanı|kafeterya|cafeteria restaurant|meyve/sebze suları|kahve kavurma şirketi'],
  ['restaurants', 'Restoranlar', 'Restaurants', '🍽️', 'restaurant|εστιατόριο|ταβέρνα|ristorante|restoran|restoranlar|lokanta|restaurante|yemek salonu|fast food|fast food restoranı|pizza|pizzeria|pizzacı|kebapçı|kebab shop|dönerci|brunch|bistro|bar and grill|steak house|suşi|sushi|sandviç|sandviç dükkanı|sandwich shop|bocatería|tavern|taverna|meyhane|tapas bar|kahvaltı|kahvaltıcı|breakfast|breakfast restaurant|brunch restaurant|hafif yemek büfesi|büfe|snack bar|bar ve ızgara lokantası|biftek restoranı|steakhouse|hamburger restoranı|hamburger restaurant|hamburgerci|diners|diner|food truck|barbecue restaurant|burger joint|hamburguesería|tapas restoranı|tapas restaurant|mantıcı|çorbacı|yeme içme bölümü|meal takeaway|takeout restaurant|food court'],
  ['bakeries', 'Fırınlar ve Tatlıcılar', 'Bakeries & Desserts', '🥐', 'bakery|bakeries|boulangerie|bäckerei|panificio|αρτοποιείο|ζαχαροπλαστείο|pastane|pastaneler|fırın|fırıncı|panadería|pastelería|pâtisserie|cake shop|tatlıcı|dessert shop|ice cream shop|dondurma dükkanı|dondurmacı|heladería|donut shop|cookie shop|chocolate shop|dondurma|gelateria|hamur işi|hamur işi dükkanı|hamur işleri|börekçi|churros shop|tatlı dükkanı|kek dükkanı|kurabiye|kurabiye dükkanı|cookie store|şekerleme dükkanı|şekerlemeci|şekerci|candy store|confectionery|simitçi|bagel shop|donmuş yoğurt|frozen yogurt shop|çikolata dükkanı|çörek|çörekçi'],
  ['bars', 'Barlar ve Gece Hayatı', 'Bars & Nightlife', '🍸', 'bar|bars|barlar|pubs|pub|cocktail bar|kokteyl bar|wine bar|şarap barı|cervecería|bira bahçesi|brewpub|brewery|taproom|beer garden|night club|nightclub|gece kulübü|discoteca|disco|disko|dance club|yemekli birahane|gastropub|birahane|meyhane|şarap evi'],
  ['hiking', 'Yürüyüş', 'Hiking', '🥾', 'hiking area|hiking trail|trailhead|sendero|trekking route|yürüyüş alanı|yürüyüş parkuru|doğa yürüyüşü|yürüyüş|senderismo|zona de senderismo|ruta de senderismo|circuit de randonnée|wandergebiet'],
  ['nature', 'Parklar ve Doğa', 'Parks & Nature', '🌿', 'park|parks|parklar|şehir parkı|city park|parque|parque urbano|garden|bahçe|jardín|botanical garden|botanik bahçesi|national park|milli park|parque nacional|state park|nature preserve|nature reserve|doğa koruma alanı|doğal park|reserva natural|dog park|köpek parkı|picnic ground|piknik alanı|waterfall|şelale|cascada|mountain peak|dağ zirvesi|lake|göl|lago|national forest|ulusal orman|orman|kanyon|canyon|dağ|mountain|vadi|valle|oyun alanı|playground'],
  ['beaches', 'Plajlar', 'Beaches', '🏖️', 'beach|plaj|plajlar|halk plajı|kumsal|playa|plage|strand'],
  ['viewpoints', 'Seyir Noktaları', 'Viewpoints', '🔭', 'viewpoint|scenic spot|observation deck|lookout|manzara seyir noktası|manzara noktası|seyir noktası|seyir terası|mirador|belvedere|seyir balkonu'],
  ['museums', 'Müzeler ve Sanat', 'Museums & Art', '🖼️', 'museum|museums|μουσείο|αρχαιολογικό μουσείο|müze|müzeler|museo|museu|musée|art museum|sanat müzesi|history museum|tarih müzesi|art gallery|galería de arte|galería|sanat galerisi|galeri'],
  ['history', 'Tarihî Yerler', 'History & Landmarks', '🏰', 'castle|kale|şato|castillo|château|fortress|hisar|fortaleza|historical landmark|historic landmark|tarihi kalıntı|tarihi eser|historical place|historic site|tarihi yer|tarihî yer|tarihi mekan|tarihi yapı|lugar histórico|monument|anıt|monumento|archaeological site|arkeolojik alan|yacimiento arqueológico|cultural landmark|önemli kültürel nokta'],
  ['worship', 'İbadethaneler', 'Places of Worship', '🛕', 'place of worship|ibadethane|mosque|cami|mezquita|church|kilise|iglesia|cathedral|katedral|catedral|synagogue|sinagog|sinagoga|temple|tapınak|templo|monastery|manastır|monasterio|bazilika|basilica|basílica|abadía|abbey|abadia'],
  ['stays', 'Oteller ve Konaklama', 'Hotels & Stays', '🛏️', 'hotel|ξενοδοχείο|albergo|student housing center|öğrenci barınma merkezi|residencia de estudiantes|tatil evi|günlük kiralık daire|holiday apartment|vacation home rental agency|holiday home|apartamento turístico|casa de vacaciones|oteller|otel|hostel|hostal|motel|resort hotel|tatil köyü|guest house|pansiyon|bed and breakfast|lodging|konaklama|alojamiento|resort|cottage|campground|kamp alanı|camping'],
  ['shopping', 'Alışveriş', 'Shopping', '🛍️', 'shopping mall|alışveriş merkezi|centro comercial|market|supermarket|süpermarket|mercado|department store|alışveriş|bookstore|farmers market|book store|bookshop|kitapçı|librería|clothing store|giyim mağazası|mağaza|tienda|gift shop|souvenir shop|bridal shop|gelin eşyaları dükkanı|hediyelik eşya dükkanı|hediyelik eşya mağazası|pet store|pet shop|tienda de regalos|tienda de mascotas|peynirci|cheese shop|aktar|herbalist|kuruyemişçi|nut store|bakkal|grocery store|çiçekçi|florist|parfümeri|perfume store|şarküteri|delicatessen'],
  ['wellness', 'Spor ve Sağlık', 'Sports & Wellness', '🏋️', 'yoga studio|pilates studio|swimming pool|yüzme havuzu|gym|fitness center|spor salonu|gimnasio|sports complex|spor kompleksi|spa|hamam|hammam|hair salon|barber shop|barbershop|kuaför|berber dükkanı|peluquería|barbería|massage spa|masaj salonu|sauna|thermal baths|kaplıca|balneario|jimnastik merkezi|gymnastics center|basketbol sahası|basketball court|stadyum|stadium|estadio|futbol sahası|soccer field|spor kulübü|sports club|golf kulübü|golf club|golf course|at binme hizmeti|horseback riding service'],
  ['health', 'Sağlık Hizmetleri', 'Health Care', '🏥', 'hospital|hospitals|hastane|hastaneler|devlet hastanesi|özel hastane|tam teşekküllü hastane|' +
    'üniversite hastanesi|eğitim ve araştırma hastanesi|general hospital|university hospital|private hospital|children\'s hospital|' +
    'hospital universitario|hospital general|hospital privado|clinic|klinik|kliniği|medical clinic|medical center|tıp merkezi|sağlık merkezi|' +
    'health center|health centre|centro de salud|centro médico|clínica|emergency room|acil servis|urgencias|pharmacy|eczane|farmacia|' +
    'dentist|diş hekimi|dişçi|dental clinic|diş kliniği|clínica dental|doctor|doktor|médico|veterinarian|veteriner|veterinario|' +
    'physiotherapist|fizyoterapist|fisioterapeuta'],
  ['transport', 'Ulaşım', 'Transport', '🚉', 'transit station|light rail station|bus stop|otobüs durağı|otopark|parking lot|parking garage|gas station|petrol station|benzin istasyonu|akaryakıt istasyonu|gasolinera|train station|tren istasyonu|estación de tren|subway station|metro istasyonu|estación de metro|bus station|otobüs terminali|estación de autobuses|airport|havalimanı|havaalanı|aeropuerto|ferry terminal|feribot terminali|marina|yat limanı'],
  ['attractions', 'Gezilecek Yerler', 'Attractions', '📷', 'tourist attraction|turistik yer|turistik cazibe merkezi|atracción turística|animal park|zoo|hayvanat bahçesi|aquarium|akvaryum|theme park|amusement park|eğlence parkı|tema parkı|lunapark|water park|su parkı|aquapark|parque de atracciones|parque temático|parque acuático|meydan|town square|plaza|lighthouse|deniz feneri|oyun/eğlence merkezi|amusement center|boğa güreşi arenası|bullring|plaza de toros|vahşi yaşam ve safari parkı|wildlife and safari park|safari park'],
  ['settlements', 'Şehirler ve Bölgeler', 'Cities & Regions', '🏘️', 'city|town|village|locality|municipality|neighborhood|neighbourhood|region|island|şehir|kasaba|köy|mahalle|ilçe|bölge|ada|ciudad|pueblo|municipio|isla'],
  ['culture', 'Kültür ve Eğlence', 'Arts & Entertainment', '🎭', 'performing arts theater|music venue|live music venue|library|bibliothek|bibliothèque|βιβλιοθήκη|kütüphane|biblioteca|cinema|movie theater|sinema|theater|theatre|tiyatro|teatro|opera house|opera binası|concert hall|konser salonu|cultural center|kültür merkezi|etkinlik mekânı|event venue'],
];

const categoryByLabel = new Map(categoryRules.flatMap(([key, name, legacyName, emoji, aliases]) => {
  const rule = { key, name, emoji };
  return [name, legacyName, ...aliases.split('|')].filter(Boolean).map(label => [categoryKey(label), rule]);
}));
const byKind = new Map([...categoryByLabel.values()].map(rule => [rule.key, rule]));

const legacyNames = new Map(categoryRules.map(([, name, english]) => [fold(english), name]));
const localizedCategory = name => legacyNames.get(fold(name)) || name;

// Saved-list cards in Maps shorten a restaurant's type to its cuisine ("Türk" for "Türk restoranı",
// "Italian" for "Italian restaurant"). These are the short labels in the languages Maps most often uses here.
const cuisineWords = {
  tr: 'Türk|Osmanlı|Anadolu|Karadeniz|Ege|Kıbrıs|İtalyan|Japon|Çin|Kore|Tay|Tayland|Hint|Meksika|Yunan|İspanyol|Fransız|Alman|' +
    'Amerikan|Lübnan|Vietnam|Arap|Suriye|Irak|Orta Doğu|Akdeniz|Asya|Avrupa|Afrika|Portekiz|Peru|Arjantin|Brezilya|Rus|Ukrayna|' +
    'Gürcü|Ermeni|Kafkas|Azerbaycan|Özbek|İran|Fars|Afgan|Pakistan|Etiyopya|Fas|Tunus|Mısır|Kürt|İsrail|Endonezya|Malezya|' +
    'Filipin|Avustralya|İngiliz|İrlanda|Belçika|Hollanda|Avusturya|İsviçre|İskandinav|Macar|Polonya|Çek|Balkan|Boşnak|Sırp|' +
    'Hırvat|Bulgar|Romen|Arnavut|Bask|Katalan|Küba|Karayip|Kolombiya|Venezuela|Şili|Latin Amerika|Hawaii|Vegan|Vejetaryen|' +
    'Deniz ürünleri|Füzyon|Helal|Asturyan|Galiçya|Endülüs|Toskana|Biftek|Hamburger|Mantı|Çorba|Pankek|Küçük Porsiyon|Tako|Izgara|Mangal|Doğu Avrupa|Eklektik|Glütensiz|Kaşer|Sağlıklı Besinler',
  en: 'Turkish|Ottoman|Anatolian|Cypriot|Italian|Japanese|Chinese|Korean|Thai|Indian|Mexican|Greek|Spanish|French|German|' +
    'American|Lebanese|Vietnamese|Arab|Arabic|Syrian|Iraqi|Middle Eastern|Mediterranean|Asian|European|Modern European|African|' +
    'Portuguese|Peruvian|Argentinian|Argentine|Brazilian|Russian|Ukrainian|Georgian|Armenian|Caucasian|Azerbaijani|Uzbek|' +
    'Persian|Iranian|Afghan|Afghani|Pakistani|Ethiopian|Moroccan|Tunisian|Egyptian|Kurdish|Israeli|Indonesian|Malaysian|' +
    'Filipino|Australian|British|English|Irish|Scottish|Belgian|Dutch|Austrian|Swiss|Scandinavian|Hungarian|Polish|Czech|' +
    'Balkan|Bosnian|Serbian|Croatian|Bulgarian|Romanian|Albanian|Basque|Catalan|Cuban|Caribbean|Colombian|Venezuelan|' +
    'Chilean|Latin American|Hawaiian|Gluten-free|Health food|Cajun|Tex-Mex|Vegan|Vegetarian|Seafood|Fusion|Halal|Kosher|Fine dining|Asturian|Galician|' +
    'Andalusian|Tuscan|Hamburger|Burger|Steak|Tapas|Soup|Pancake',
  es: 'Turco|Otomano|Chipriota|Italiano|Japonés|Chino|Coreano|Tailandés|Indio|Hindú|Mexicano|Griego|Español|Francés|Alemán|' +
    'Americano|Estadounidense|Libanés|Vietnamita|Árabe|Sirio|Iraquí|De Oriente Medio|Mediterráneo|Asiático|Europeo|Africano|' +
    'Portugués|Peruano|Argentino|Brasileño|Ruso|Ucraniano|Georgiano|Armenio|Persa|Iraní|Afgano|Pakistaní|Etíope|Marroquí|' +
    'Tunecino|Egipcio|Kurdo|Israelí|Indonesio|Malasio|Británico|Inglés|Irlandés|Belga|Holandés|Austriaco|Austríaco|Suizo|' +
    'Escandinavo|Húngaro|Polaco|Checo|Balcánico|Bosnio|Serbio|Croata|Búlgaro|Rumano|Albanés|Vasco|Catalán|Gallego|Asturiano|' +
    'Andaluz|Canario|Valenciano|Navarro|Riojano|Castellano|Cubano|Caribeño|Colombiano|Venezolano|Chileno|Latinoamericano|' +
    'Hawaiano|Vegano|Vegetariano|Halal|Kosher|Toscano|Hamburguesas|Tapas',
};
const cuisineLanguages = new Map();
for (const [language, words] of Object.entries(cuisineWords)) {
  for (const word of words.split('|')) {
    const key = categoryKey(word);
    cuisineLanguages.set(key, [...cuisineLanguages.get(key) || [], language]);
  }
}
const cuisineFormats = {
  tr: label => `${label} restoranı`,
  en: label => `${label} restaurant`,
  es: label => `Restaurante ${label.toLocaleLowerCase('es')}`,
};

// A word such as "Vegan" reads the same in several languages, so the archive's other Maps labels decide.
function mapsLanguage(places) {
  const votes = { tr: 0, en: 0, es: 0 };
  for (const place of places) {
    const key = categoryKey(place.sourceCategory);
    const languages = cuisineLanguages.get(key);
    if (languages?.length === 1) votes[languages[0]] += 1;
    else if (/\brestoran/u.test(key)) votes.tr += 1;
    else if (/\brestaurant$/u.test(key)) votes.en += 1;
    else if (/^restaurante\b/u.test(key)) votes.es += 1;
  }
  return Object.keys(votes).reduce((best, language) => votes[language] > votes[best] ? language : best, 'tr');
}

export function fullTypeLabel(label, language = 'tr') {
  const languages = cuisineLanguages.get(categoryKey(label));
  if (!languages) return label;
  return cuisineFormats[languages.includes(language) ? language : languages[0]](label.trim());
}

// A card's price range ("€20–40", "L 20–40") was once read as the place's Google type.
export const priceLabel = /^\s*(?:\p{Sc}+|(?:\p{Sc}+|\p{L}{1,3}\.?)?\s*\d[\d.,\s]*(?:[–—-]\s*\d[\d.,\s]*)?\+?\s*(?:\p{Sc}+|\p{L}{1,3}\.?)?)\s*$/u;

export function normalizeVaultLabels(vault, preserveNames = false) {
  // New archives support both languages. Only an explicit legacy conversion may merge personal names.
  const normalizeName = preserveNames ? name => name : localizedCategory;
  const names = vault.categories.map(normalizeName);
  const namesChanged = names.some((name, index) => name !== vault.categories[index]);
  let language;
  const places = vault.places.map(place => {
    const category = normalizeName(place.category);
    if (priceLabel.test(place.sourceCategory)) return { ...place, category, sourceCategory: '', categoryLabelSource: '' };
    const short = cuisineLanguages.has(categoryKey(place.sourceCategory));
    if (short) language ??= mapsLanguage(vault.places);
    const sourceCategory = short ? fullTypeLabel(place.sourceCategory, language) : place.sourceCategory;
    if (category === place.category && sourceCategory === place.sourceCategory) return place;
    const normalized = { ...place, category, sourceCategory };
    if (sourceCategory !== place.sourceCategory) normalized.originalSourceCategory = place.sourceCategory;
    return normalized;
  });
  if (!namesChanged && places.every((place, index) => place === vault.places[index])) return vault;
  return { ...vault, categories: namesChanged ? uniqueLabels(names) : vault.categories, places };
}

const foodAndDrink = new Set(['food', 'food and drink', 'yemek ve icecek', 'yiyecek ve icecek', 'comida y bebida']);
const sightseeing = new Set(['tourist attraction', 'turistik yer', 'turistik cazibe merkezi', 'atraccion turistica']);
// Words in place names, read after folding (lowercase, no accents, "ı" as "i"). Turkish words take any suffix
// ("parkı", "kahvecisi", "köftecisi").
const signal = (label, words) => [label, new RegExp(`(?:^| )(?:${words})(?= |$)`, 'u')];
const stayNames = [
  signal('hotel', 'ξενοδοχειο|albergo|hotel\\w*|otel\\w*|hostel\\w*|pansiyon\\w*|motel|resort|suites|guest ?house|bed and breakfast|campground|camping'),
];
// A hospital, clinic or pharmacy says so in its name in most languages, and no list it is saved in changes that.
const healthNames = [
  signal('hospital', 'hospital\\w*|hastane\\w*|klinik\\w*|clinic\\w*|clinica|eczane\\w*|pharmacy|farmacia|saglik merkezi|' +
    'tip merkezi|medical cent\\w+|centro de salud|centro medico|veteriner\\w*|veterinari\\w*'),
];
const foodNames = [
  signal('cafe', 'καφετερια|καφενειο|kaffeehaus|cafe|cafes|caffe|kafe\\w*|coffee|coffee roasters|cafeteria|kahve\\w*|espresso|cay bahcesi|cay evi|tea house|teahouse|tea room|bubble tea|matcha bar|roastery|tostador de cafe|cay ocagi'),
  signal('restaurant', 'εστιατοριο|ταβερνα|restaurant\\w*|restaurante|ristorante|restoran\\w*|lokanta\\w*|trattoria|osteria|\\w*taverna|tavern|taberna|tasca|' +
    'marisqueria|asador|meson|pizzeria|pizza|pizzaci\\w*|burger\\w*|sushi|ramen|kebap\\w*|kebab\\w*|kofte\\w*|doner\\w*|' +
    'ocakbasi\\w*|meyhane\\w*|pide\\w*|lahmacun\\w*|mantici\\w*|corbaci\\w*|kokorec\\w*|balikci\\w*|kahvalti\\w*|brunch|breakfast|' +
    'bistro|brasserie|steakhouse|steak house|grill|churrasqueira|ouzeri|sandvic dukkani|bocadillos|tacos|taqueria|hamburgueseria|arroceria|tapas bar|kebapcisi|tantuni|cigkofte|durumcu|esnaf lokantasi|dumplings|noodle house|shawarma|smokehouse|fish and chips|souvlaki|σουβλακι'),
  signal('bakery', 'bakery|bakeries|αρτοποιειο|ζαχαροπλαστειο|panificio|pastane\\w*|firin\\w*|panaderia|pasteleria|pastelaria|patisserie|boulangerie|padaria|' +
    'gelateria|gelato|heladeria|dondurma\\w*|ice cream|baklava\\w*|tatlici\\w*|simit\\w*|borekci\\w*|churreria|confiteria|reposteria|croissanterie|cheesecake|waffles|cupcakes|desserts|kunefe|muhallebicisi|donut\\w*|backerei'),
  signal('bar', 'cocktail\\w*|kokteyl\\w*|wine bar|sarap bari|pub|pubs|cerveceria|cervejaria|brewery|brewpub|taproom|biergarten|' +
    'rooftop bar|beach bar|nightclub|night club|gece kulubu'),
];
const venueNames = [
  signal('museum', 'μουσειο|museum\\w*|museo\\w*|museu|musee|muze\\w*|art gallery|galeria de arte|sanat galerisi'),
  signal('theater', 'theatre|theater|teatro|tiyatro\\w*|concert hall|opera house|sinema\\w*|cinema\\w*|kutuphane\\w*|library|biblioteca|sahnesi|kultur merkezi|centro cultural|arts center|concert venue'),
  signal('train station', 'train station|tren istasyonu|istasyon\\w*|estacion|estacao|gare|gari|otogar\\w*|havalimani|havaalani|' +
    'airport|aeropuerto|aeroporto|ferry terminal|iskele\\w*'),
];
const outdoorNames = [
  signal('park', 'park|parki|parque|parc|parco|jardim|jardin|botanical garden|botanik bahcesi|bahcesi|koru\\w*|orman\\w*|' +
    'selale\\w*|national park|nature reserve|cascada|waterfall|bosque|tabiat parki|milli park|golu|lake|lago|lagoa|kanyon\\w*|canyon'),
  signal('beach', 'beach|playa|praia|plaj\\w*|paralia|plage|spiaggia|kumsal\\w*'),
  signal('viewpoint', 'mirador|miradouro|viewpoint|lookout|observation deck|belvedere|seyir\\w*|manzara\\w*'),
  signal('castle', 'castle|castillo|alcazar|murallas|castelo|chateau|schloss|fortress|fortaleza|kale|kalesi|hisar\\w*|antik kent\\w*|harabe\\w*|' +
    'ruins|ruinas|akropol\\w*|acropolis|arkeolojik alan'),
  signal('place of worship', 'mosque|cami|camii|camisi|mescit\\w*|kilise\\w*|church|iglesia|igreja|chiesa|cathedral|catedral|' +
    'katedral\\w*|synagogue|sinagog\\w*|monastery|monasterio|mosteiro|manastir\\w*|basilica|bazilika|chapel|capilla|capela'),
  signal('hiking trail', 'hiking trail|trailhead|sendero|trekking route|yuruyus parkuru|ruta de senderismo'),
  signal('shopping mall', 'carsi\\w*|bazaar|mercado|alisveris merkezi|avm|centro comercial|shopping mall|supermercado|supermarket|kitabevi|kitapci\\w*|sahaf\\w*|bookstore|bookshop|' +
    'livraria|libreria|librairie|vintage|concept store'),
];
// A hotel's name often mentions what it overlooks, and a café what it sits in ("Beach Bar", "Park Otel", "Museum Café"),
// so earlier tiers win. Two different kinds in the same tier ("Kafe Restoran") leave the name undecided.
// Only match a small set of distinctive whole brand names. These are never checked by default.
const brandNames = [
  signal('shopping mall', 'mercadona|decathlon|ikea|sephora|leroy merlin|carrefour|lidl|migros|alcampo|el corte ingles|trader joe s|whole foods market|costco'),
  signal('gym', 'basic fit|anytime fitness|macfit|pilates|yoga studio|spor salonu|gimnasio'),
  signal('restaurant', 'burger king|mcdonald s|mcdonalds|taco bell|five guys|kfc|popeyes|shake shack|domino s|little caesars'),
  signal('hotel', 'hilton|marriott|holiday inn|radisson blu|ibis budget'),
  signal('cafe', 'starbucks|costa coffee|espresso house|kahve dunyasi'),
];
const nameTiers = {
  food: [foodNames],
  sightseeing: [venueNames, outdoorNames],
  missing: [stayNames, healthNames, foodNames, venueNames, outdoorNames, brandNames],
};

function nameRule(name, tiers) {
  for (const tier of tiers) {
    const rules = new Set(tier.filter(([, pattern]) => pattern.test(name)).map(([label]) => categoryByLabel.get(label)));
    // Keep a collision distinct from a missing clue. A learned word must not
    // turn "Cafe Restaurant" into a confident choice for either side.
    if (rules.size) return rules.size === 1 ? [...rules][0] : null;
  }
  return undefined;
}

export function sourceCategoryRule(label) {
  const key = categoryKey(label);
  return categoryByLabel.get(key) ||
    (/\b(?:restaurant|restoran|restorani)$|^restaurante\b/u.test(key) || cuisineLanguages.has(key) ? categoryByLabel.get('restaurant') : undefined) ||
    (/^[1-5] yildizli otel$/u.test(key) ? categoryByLabel.get('hotel') : undefined);
}

// A longer Google type usually ends in a known one ("Arkeoloji müzesi", "Science museum", "Butik otel"), with a Turkish
// possessive ending when it has one. Spanish types start with it instead ("Museo de arte", "Iglesia católica").
// Types joining two kinds ("Kafe ve restoran") stay undecided.
const spanishHeads = new Set(['museo', 'iglesia', 'catedral', 'mezquita', 'sinagoga', 'templo', 'monasterio', 'parque', 'jardin',
  'playa', 'mirador', 'castillo', 'monumento', 'mercado', 'tienda', 'hotel', 'hostal', 'bar', 'cafeteria', 'panaderia',
  'pasteleria', 'heladeria', 'galeria']);
const conjunctions = new Set(['ve', 'veya', 'ile', 'and', 'or', 'y', 'o', 'e']);

function headRule(key) {
  const words = key.split(' ');
  if (words.length < 2 || words.some(word => conjunctions.has(word))) return undefined;
  const last = words.at(-1);
  return categoryByLabel.get(words.slice(-2).join(' ')) || categoryByLabel.get(last) ||
    categoryByLabel.get(last.replace(/(?:si|su|i|u)$/u, '')) || (spanishHeads.has(words[0]) ? categoryByLabel.get(words[0]) : undefined);
}

// A specific source label can match a subtype without reinterpreting a
// personal folder with the same name as a default for the whole category.
export const googleTypeRule = label => byKind.get(sourceSubtype(label)?.kind) || sourceCategoryRule(label) || headRule(categoryKey(label));

// Words people use in their own list names, such as "Napoli - Pizza" or "Kahve durakları".
const listSignals = [
  signal('cafe', 'cafes?|kafe\\w*|coffee|kahve\\w*|espresso'),
  signal('restaurant', 'restaurants?|restoran\\w*|lokanta\\w*|pizza\\w*|pizzeria|burger\\w*|sushi|susi|kebap\\w*|kebab|doner\\w*|' +
    'tapas|brunch|kahvalti\\w*|breakfast|dinner|aksam yemeg\\w*|lunch|ogle yemeg\\w*|ramen|meyhane\\w*|taverna|food|yemek\\w*|' +
    'balik\\w*|kofte\\w*|meze\\w*'),
  signal('bakery', 'bakery|bakeries|pastane\\w*|firin\\w*|tatli\\w*|desserts?|dondurma\\w*|gelato|ice cream|heladeria|panaderia|' +
    'pasteleria|baklava\\w*'),
  signal('bar', 'bars?|barlar\\w*|pubs?|cocktails?|kokteyl\\w*|wine|sarap\\w*|beer|bira\\w*|nightlife|gece hayati'),
  signal('museum', 'museums?|muze\\w*|museo\\w*|galleries|gallery|galeri\\w*|sanat\\w*'),
  signal('park', 'parks?|parklar\\w*|parque\\w*|gardens?|bahceler\\w*|doga\\w*|nature|orman\\w*'),
  signal('beach', 'beach\\w*|plaj\\w*|playa\\w*|praia\\w*|kumsal\\w*'),
  signal('viewpoint', 'viewpoints?|manzara\\w*|seyir\\w*|mirador\\w*|miradouro\\w*'),
  signal('hotel', 'hotels?|otel\\w*|hostels?|konaklama|stays?|pansiyon\\w*'),
  signal('shopping mall', 'shopping|alisveris\\w*|shops|magaza\\w*|vintage|carsi\\w*|kitap\\w*'),
  signal('hiking trail', 'hiking|trekking|yuruyus\\w*|senderismo|patika\\w*'),
  signal('place of worship', 'churches|kilise\\w*|mosques|camiler\\w*|iglesias|temples|tapinak\\w*'),
  signal('castle', 'castles?|kaleler\\w*|ruins|antik kent\\w*|tarihi yerler|tarihi mekanlar|harabeler'),
];
const foodRules = new Set(['cafes', 'restaurants', 'bakeries', 'bars']);
const sightseeingRules = new Set(['nature', 'viewpoints', 'history', 'museums', 'beaches']);

function uniqueRule(rules) {
  const unique = new Set(rules.filter(Boolean));
  return unique.size === 1 ? [...unique][0] : undefined;
}

function listRule(place, allowed) {
  const rules = place.lists.flatMap(list => {
    const key = categoryKey(list);
    const parts = list.split(/\s*[-–—|:/,•·]\s*/u).map(categoryKey);
    const exact = uniqueRule([key, ...parts].map(part => categoryByLabel.get(part)));
    return exact ? [exact] : listSignals.filter(([, pattern]) => pattern.test(key)).map(([label]) => categoryByLabel.get(label));
  });
  const rule = uniqueRule(rules);
  return rule && (!allowed || allowed.has(rule.key)) ? rule : undefined;
}

// Whole towns sometimes arrive with nothing but a postal locality. Require
// two matching signals from the imported address itself. No street or POI.
function localityMatch(place) {
  if (!place.address || place.rating || place.reviewCount || place.phone || place.website || place.hours) return false;
  const name = categoryKey(place.name);
  const first = place.address.split(',')[0].replace(/^\d[\d -]*\s+|\s+\d[\d -]*$/gu, '');
  return name.length >= 3 && name === categoryKey(first) && name === categoryKey(placeCity({ address: place.address }));
}

// Google's own type wins. A generic or missing type falls back to the place name and the person's list names.
function suggestedRule(place, direct) {
  const key = categoryKey(place.sourceCategory);
  if (direct && !sightseeing.has(key)) return direct;
  const generic = foodAndDrink.has(key) ? 'food' : sightseeing.has(key) ? 'sightseeing' : !key ? 'missing' : '';
  if (!generic) return direct;
  let byName = nameRule(categoryKey(place.name), nameTiers[generic]);
  if (byName === undefined) {
    const kinds = new Set(namedSubtypes(place.name).map(match => match.kind));
    if (kinds.size > 1) byName = null;
    else if (kinds.size) {
      const [kind] = kinds;
      if (generic === 'missing' || (generic === 'food' ? foodRules : sightseeingRules).has(kind)) byName = byKind.get(kind);
    }
  }
  const byList = listRule(place, generic === 'food' ? foodRules : generic === 'sightseeing' ? sightseeingRules : null);
  // When the name and the lists point to different kinds of place, leave the decision to the person, except for a
  // hospital, clinic or pharmacy: its name settles it whatever list it was saved in.
  if (byName && byList && byName !== byList) return byName.key === 'health' ? byName : direct || null;
  if (byName === null && !byList) return direct || null;
  if (!byName && !byList && !key && localityMatch(place)) return byKind.get('settlements');
  return byName || byList || direct;
}

export function tagSuggestions(place, places, locale = 'tr') {
  const rule = suggestedRule({ ...place, lists: place.lists || [] }, googleTypeRule(place.sourceCategory));
  return suggestedTags(place, places, rule?.key, locale);
}

function existingCategoryNames(categories) {
  const existing = new Map();
  for (const name of categories) {
    const rule = sourceCategoryRule(name);
    if (rule && (!existing.has(rule.key) || categoryKey(name) === categoryKey(rule.name))) existing.set(rule.key, name);
  }
  return existing;
}

// Settled categories teach the archive the person's own habits. Categories still waiting for review do not count.
const settled = place => place.category && !place.categoryNew;

function addVote(votes, key, category) {
  if (!votes.has(key)) votes.set(key, new Map());
  const counts = votes.get(key);
  const folded = fold(category);
  counts.set(folded, { name: counts.get(folded)?.name || category, count: (counts.get(folded)?.count || 0) + 1 });
}

function leader(counts) {
  const [first, second] = [...counts.values()].sort((left, right) => right.count - left.count);
  const total = [...counts.values()].reduce((sum, entry) => sum + entry.count, 0);
  return { ...first, total, tied: second?.count === first.count };
}

// If the person files what the rules call restaurants under "Yeme içme", later restaurants go there too.
function learnedRuleNames(places) {
  const votes = new Map();
  for (const place of places.filter(settled)) {
    // A correction to one specific type must not rename its entire parent category.
    if (place.categoryReview) continue;
    const rule = suggestedRule(place, googleTypeRule(place.sourceCategory));
    if (rule) addVote(votes, rule.key, place.category);
  }
  const names = new Map();
  for (const [key, counts] of votes) {
    const { name, count, total, tied } = leader(counts);
    if (total >= 2 && !tied && count / total >= 0.75) names.set(key, name);
  }
  return names;
}

// A list whose places the person has mostly categorized, almost all the same way, passes that category on, with the
// Google types of the places that taught it. Mixed lists such as "Want to go" teach nothing.
function learnedListCategories(places) {
  const lists = new Map();
  for (const place of places) {
    for (const list of place.lists) {
      const key = fold(list);
      if (!lists.has(key)) lists.set(key, { size: 0, votes: new Map(), types: [] });
      const entry = lists.get(key);
      entry.size += 1;
      if (!settled(place)) continue;
      addVote(entry.votes, 'list', place.category);
      entry.types.push([fold(place.category), categoryKey(place.sourceCategory)]);
    }
  }
  const categories = new Map();
  for (const [key, { size, votes, types }] of lists) {
    if (!votes.size) continue;
    const { name, count, total } = leader(votes.get('list'));
    if (total < 3 || total / size < 0.6 || count / total < 0.9) continue;
    categories.set(key, { name, types: new Set(types.filter(([category, type]) => category === fold(name) && type).map(([, type]) => type)) });
  }
  return categories;
}

// The category every list of the place agrees on, with the types its places had; none when the lists disagree.
function listCategory(place, learned) {
  const found = place.lists.map(list => learned.get(fold(list))).filter(Boolean);
  if (new Set(found.map(item => fold(item.name))).size !== 1) return null;
  return { name: found[0].name, types: new Set(found.flatMap(item => [...item.types])) };
}

// Train only on confirmed, distinct place names. An unknown Maps type is a stronger feature
// than a name token. Never infer from a name when Maps supplies a specific, unfamiliar type.
const commonWords = new Set('central center centre merkez hotel house place downtown north south east west plaza international grand royal garden madrid istanbul athens centro ciudad calle avenida street square bulvari caddesi sokak subesi mahalle mahallesi nueva nuevo branch location airport'.split(' '));
function nameFeatures(place) {
  const excluded = new Set(categoryKey([place.city, place.country, place.region].join(' ')).split(' '));
  const words = categoryKey(place.name).split(' ');
  const features = new Set();
  let previous = '';
  for (const word of words) {
    if (!/^\p{L}{3,}$/u.test(word) || commonWords.has(word) || excluded.has(word)) {
      previous = '';
      continue;
    }
    if (word.length >= 5) features.add(word);
    // Short, ambiguous tokens are useful together, never on their own.
    if (previous) features.add(previous + ' ' + word);
    previous = word;
  }
  return [...features];
}

function featuresFor(place, training = false) {
  const type = categoryKey(place.sourceCategory);
  const keys = type && !foodAndDrink.has(type) ? ['type:' + type] : [];
  // A labeled Maps row can teach a name pattern even when the next import lacks a type.
  return training || !type ? keys.concat(nameFeatures(place)) : keys;
}

function trainCategories(known) {
  const votes = new Map();
  const examples = new Map();
  for (const place of known.filter(settled)) {
    const name = categoryKey(place.name);
    if (!name) continue;
    for (const feature of featuresFor(place, true)) {
      if (!examples.has(feature)) examples.set(feature, new Set());
      const seen = examples.get(feature);
      // Repeated imports cannot manufacture evidence. Conflicting labels still count.
      const sample = JSON.stringify([name, fold(place.category)]);
      if (seen.has(sample)) continue;
      seen.add(sample);
      addVote(votes, feature, place.category);
    }
  }
  const learned = new Map();
  for (const [feature, counts] of votes) {
    const { name, count, total } = leader(counts);
    // Beta(1,1) smoothing of the leading category vs. all other categories.
    // Three unanimous examples qualify. One disagreement needs seven matches.
    if ((count + 1) / (total + 2) >= 0.8) learned.set(feature, name);
  }
  return place => {
    const matches = featuresFor(place).map(key => learned.get(key)).filter(Boolean);
    return new Set(matches.map(fold)).size === 1 ? matches[0] : null;
  };
}

// A missing type may learn from one distinctive name cue, in a separate
// namespace. Never transfer guesses to places with explicit Maps types.
function correctionSignal(place) {
  if (place.sourceCategory) return feedbackKey(place.sourceCategory);
  const cues = namedSubtypes(place.name);
  if (cues.length !== 1 || suggestedRule(place)?.key !== cues[0].kind) return '';
  return 'name:' + cues[0].en;
}

// Two independent corrections for exactly the same type can override a broad rule
// for review only. A conflicting decision blocks the override. No separate history is stored.
function correctedTypes(places) {
  const decisions = new Map();
  for (const place of places) {
    if (!place.categoryReview || place.categoryNew) continue;
    const type = correctionSignal(place);
    if (!type || foodAndDrink.has(type) || sightseeing.has(type)) continue;
    if (!decisions.has(type)) decisions.set(type, { labels: new Set(), changed: new Set() });
    const row = decisions.get(type);
    row.labels.add(fold(place.category));
    if (place.categoryReview === 'changed') {
      row.changed.add(categoryKey(place.name));
      row.name = place.category;
    }
  }
  const corrected = new Map();
  for (const [type, row] of decisions) {
    row.changed.delete('');
    if (row.changed.size >= 2 && row.labels.size === 1) corrected.set(type, row.name);
  }
  return corrected;
}

const typeGroupMinimum = 8;
// The archive's own spelling of each category; the first one wins when two differ only in case.
const spellings = names => names.reduce((map, name) => map.has(fold(name)) ? map : map.set(fold(name), name), new Map());

// Proposes categories for uncategorized places. Nothing changes until the person applies the plan.
// Answers read from the Google type, or from a list the person has categorized consistently, form `groups`.
// Guesses from a place's name or list names form `guesses`, grouped the same way, for the person to check.
// When `ids` is given, only those places are proposed for, and they do not count as known places.
export function categoryPlan(vault, ids, locale = 'tr') {
  const known = ids ? vault.places.filter(place => settled(place) || !ids.has(place.id)) : vault.places;
  const names = new Map([...existingCategoryNames(vault.categories), ...learnedRuleNames(known)]);
  const lists = learnedListCategories(known);
  const corrections = correctedTypes(known);
  const existing = spellings(vault.categories);
  const groups = new Map();
  const guesses = new Map();
  const byType = new Map();
  const entry = (key, name, emoji) => {
    const label = existing.get(fold(name)) || name;
    return { key, name: label, emoji, isNew: !existing.has(fold(label)) };
  };
  // Rows that end up with the same name, such as a learned list's category and the rule it matches, are one row,
  // and a guess under that name follows the ticked row's name.
  const keyByName = new Map();
  const join = (into, target, place) => {
    const key = keyByName.get(fold(target.name)) ?? keyByName.set(fold(target.name), target.key).get(fold(target.name));
    if (!into.has(key)) into.set(key, { ...target, key, places: [] });
    into.get(key).places.push(place);
  };
  let predict;
  const learnedIds = new Set();
  let considered = 0;
  for (const place of vault.places) {
    if (place.category || place.categorySuggestionDismissed || (ids && !ids.has(place.id))) continue;
    considered += 1;
    const corrected = corrections.size && corrections.get(correctionSignal(place));
    if (corrected) {
      learnedIds.add(place.id);
      join(guesses, entry('corrected:' + fold(corrected), corrected, categoryEmoji(corrected)), place);
      continue;
    }
    const direct = googleTypeRule(place.sourceCategory);
    const rule = suggestedRule(place, direct);
    // A name/list conflict is an explicit abstention, not a missing clue to fill from past choices.
    if (rule === null) continue;
    if (rule) {
      const target = entry(rule.key, names.get(rule.key) || (locale === 'en-US' ? englishCategories.get(rule.name) : rule.name), rule.emoji);
      join(rule === direct ? groups : guesses, target, place);
      continue;
    }
    // A list sorted one way passes its category to places of the kinds it already holds. With no type of its own, or
    // only a general one, the place gets it as a guess to check. A different kind of place, such as a hospital saved in
    // a pizza list, gets nothing from the list: the list's name says what the person meant to save, not what this is.
    const learned = listCategory(place, lists);
    const type = categoryKey(place.sourceCategory);
    const vague = !type || foodAndDrink.has(type) || sightseeing.has(type);
    if (learned && (vague || learned.types.has(type))) {
      join(vague ? guesses : groups, entry(`list:${fold(learned.name)}`, learned.name, categoryEmoji(learned.name)), place);
      continue;
    }
    // With no decision from the rules or lists, offer personal predictions for review only.
    predict ??= trainCategories(known);
    const prediction = predict(place);
    if (prediction) {
      learnedIds.add(place.id);
      join(guesses, entry('learned:' + fold(prediction), prediction, categoryEmoji(prediction)), place);
      continue;
    }
    if (!type || foodAndDrink.has(type) || !existing.has(fold(place.sourceCategory))) continue;
    if (!byType.has(type)) byType.set(type, []);
    byType.get(type).push(place);
  }
  // Unrecognized types only reuse a category the person already has. Never create
  // a new sidebar item just because an arbitrary Maps label appears many times.
  for (const [type, places] of byType) {
    if (places.length < typeGroupMinimum) continue;
    const target = entry(`type:${type}`, places[0].sourceCategory.trim(), '');
    for (const place of places) join(groups, target, place);
  }
  const ordered = map => [...map.values()].sort((left, right) => right.places.length - left.places.length ||
    left.name.localeCompare(right.name, locale));
  return { groups: ordered(groups), guesses: ordered(guesses), considered, ...(learnedIds.size ? { learnedIds } : {}) };
}

const placeCount = groups => groups.reduce((total, group) => total + group.places.length, 0);
export const planCount = plan => placeCount(plan.groups);
export const guessCount = plan => placeCount(plan.guesses);

// Writes the chosen categories (place id to category name). A place categorized in the meantime keeps its category.
export function applyCategoryPlan(vault, assignments, proposed = assignments) {
  const existing = spellings(vault.categories);
  const applied = new Map();
  const places = vault.places.map(place => {
    const chosen = String(assignments.get(place.id) || '').trim();
    // A category chosen or cleared by hand in the meantime wins over an older preview.
    if (!chosen || place.category || place.categorySuggestionDismissed) return place;
    const category = existing.get(fold(chosen)) || chosen;
    applied.set(place.id, category);
    const categoryReview = fold(proposed.get(place.id)) === fold(category) ? 'kept' : 'changed';
    const updated = { ...place, category, categoryReview };
    delete updated.categoryNew;
    return updated;
  });
  if (!applied.size) return { vault, applied, created: [] };
  const created = uniqueLabels([...applied.values()].filter(name => !existing.has(fold(name))));
  return { vault: { ...vault, places, categories: uniqueLabels([...vault.categories, ...created]) }, applied, created };
}

// Takes back an applied plan: places still in the category it gave lose it, and the categories it made go if empty.
export function undoCategoryPlan(vault, { applied, created }) {
  const places = vault.places.map(place =>
    applied.has(place.id) && fold(place.category) === fold(applied.get(place.id)) ? clearCategory(place) : place);
  const used = new Set(places.map(place => fold(place.category)));
  const removable = new Set(created.map(fold).filter(name => !used.has(name)));
  return { ...vault, places, categories: vault.categories.filter(name => !removable.has(fold(name))) };
}

// Categories the rules do not know, often ones the person named or one made from a Google type ("Tatlı Dükkanı",
// "Hamburger"), get an emoji from a word in their name. Earlier rows win, so "Burger Bar" is a burger place.
// A word ending in * may carry a suffix ("burgerciler", "dondurmacı"); other words must match whole.
const nameEmojis = [
  ['🍔', 'hamburger* burger*'], ['🍕', 'pizza* pizzeria*'], ['🍣', 'sushi* suşi*'], ['🍜', 'ramen noodle* erişte* pho'],
  ['🥙', 'kebap* kebab* döner* dürüm* falafel shawarma lahmacun*'], ['🌮', 'taco* tacos burrito*'],
  ['🥩', 'steak* biftek* et asado* mangal* ızgara* grill* kasap*'], ['🐟', 'balık* fish* seafood marisco*'],
  ['🍳', 'kahvaltı* breakfast brunch desayuno*'], ['🍦', 'dondurma* gelato* helado* ice'], ['🍫', 'çikolata* chocolate*'],
  ['🍪', 'kurabiye* cookie*'], ['🍩', 'donut* churro*'], ['🍰', 'tatlı* dessert* cake* kek postre* pastane*'],
  ['🥐', 'fırın* bakery börek* simit* croissant* panader*'], ['☕', 'kahve* coffee* cafe* kafe* espresso*'],
  ['🍵', 'çay tea matcha'], ['🍺', 'bira* beer* pub cerveza*'], ['🍷', 'şarap* wine* vino* meyhane* bodega*'],
  ['🍸', 'kokteyl* cocktail* bar barlar'], ['🥗', 'vegan* vejetaryen* vegetarian* salata* salad* healthy'],
  ['🍽️', 'restoran* restaurant* lokanta* yemek* food helal halal'], ['🚗', 'otopark* parking'],
  ['🏖️', 'plaj* beach* playa* kumsal* sahil*'], ['⛰️', 'dağ dağlar mountain* montaña* zirve*'],
  ['🏞️', 'göl gölü lake* lago* kanyon* canyon* şelale* waterfall*'], ['⛺', 'kamp* camping camp'],
  ['🌳', 'park* orman* forest* bahçe* garden* doğa* nature*'], ['🛏️', 'otel* hotel* hostel* pansiyon* konaklama*'],
  ['🕌', 'cami camii mosque* mezquita*'], ['⛪', 'kilise* church* iglesia* katedral* cathedral*'],
  ['🏰', 'kale kalesi castle* castillo* saray* palace*'], ['🏺', 'antika* antikacı* antique* vintage* eskici*'],
  ['🏛️', 'müze* museum* museo* tarih* history antik*'],
  ['🎭', 'tiyatro* theater* theatre* teatro* opera*'], ['🎬', 'sinema* cinema* film*'], ['🎵', 'konser* concert* müzik* music*'],
  ['📚', 'kitap* book* kütüphane* library librer*'], ['🎁', 'hediye* gift* souvenir*'], ['💐', 'çiçek* flower* florist*'],
  ['🛍️', 'alışveriş* shopping mağaza* store* shop* çarşı* bazaar* market* pazar*'],
  ['🧖', 'spa hamam* masaj* massage* sauna*'], ['🏋️', 'spor* gym* fitness* sport*'], ['💇', 'kuaför* berber* barber* hair*'],
  ['🏥', 'hastane* hospital* doktor* doctor* klinik* clinic*'], ['💊', 'eczane* pharmacy farmacia*'],
  ['🐾', 'köpek* dog* kedi* hayvan* pet* veteriner*'], ['🧸', 'çocuk* kids child* oyun* playground*'],
  ['🚉', 'tren* train* metro* istasyon* station*'], ['✈️', 'havalimanı* airport* uçuş* seyahat* travel* tatil*'],
  ['🏫', 'okul* school* üniversite* university*'], ['💼', 'iş ofis* office* work'], ['🏠', 'ev evim home house'],
].map(([emoji, words]) => [emoji, words.split(' ').map(word => ({ word: fold(word.replace('*', '')), prefix: word.endsWith('*') }))]);

// The built-in categories by their Turkish name and the English one earlier versions used.
export const builtInCategories = categoryRules.map(([, name, legacyName]) => ({ name, legacyName }));

// Localize confirmed defaults for display. Storage, icon keys, backups and routes
// keep their original names. Two existing spellings may represent distinct folders.
export function categoryAliases(vault, locale) {
  const confirmed = new Set(vault.places.filter(p => p.categoryReview === 'kept' || p.categoryNew).map(p => p.category));
  const taken = new Set(vault.categories.map(fold));
  const display = new Map();
  const original = new Map();
  for (const { name, legacyName } of builtInCategories) {
    const [stored, label] = locale === 'en-US' ? [name, legacyName] : [legacyName, name];
    if (!confirmed.has(stored) || taken.has(fold(label))) continue;
    display.set(stored, label);
    original.set(fold(label), stored);
  }
  return { display, original };
}

const englishCategories = new Map(builtInCategories.map(({ name, legacyName }) => [name, legacyName]));

const builtInEmojis = new Map(categoryRules.flatMap(([, name, legacyName, emoji]) =>
  [name, legacyName].filter(Boolean).map(label => [fold(label), emoji])));

// The built-in categories keep their own emoji. Any other name is read word by word first, so "Hamburger" and
// "Napoli - Pizza" look like what they hold rather than like Restoranlar, then by the rules.
export function categoryEmoji(category) {
  const builtIn = builtInEmojis.get(fold(category));
  if (builtIn) return builtIn;
  const words = categoryKey(category).split(' ');
  const named = nameEmojis.find(([, keys]) => keys.some(({ word, prefix }) =>
    words.some(part => part === word || (prefix && part.startsWith(word)))))?.[0];
  return named || (sourceCategoryRule(category) || headRule(categoryKey(category)))?.emoji || '';
}

// Takes the category away without turning down proposals for the place, as when the category itself is deleted.
export function clearCategory(place) {
  const cleared = { ...place, category: '' };
  delete cleared.categoryNew;
  delete cleared.categoryReview;
  return cleared;
}

export function setManualCategory(place, category) {
  if (category && fold(place.category) === fold(category)) return { ...place, category };
  const updated = { ...place, category };
  delete updated.categoryNew;
  if (place.categoryReview) updated.categoryReview = category ? 'changed' : 'removed';
  if (category) delete updated.categorySuggestionDismissed;
  else updated.categorySuggestionDismissed = true;
  return updated;
}
