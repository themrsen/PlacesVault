// Invented places for measuring automatic categories. Most real archives built from Takeout lists have no
// Google type, so most cases carry only a name and list names, like those archives.
// Each case: [name, lists, expected, sourceCategory]. Expected is a rule key, null when the right answer is
// to leave the place uncategorized, or an array of acceptable answers.
export const categoryCases = [
  // Cafés
  ['Kahve Molası Kadıköy', ['Gitmek istediklerim'], 'cafes'],
  ['Café Lumière', ['Favori yerler'], 'cafes'],
  ['Brew Lab Coffee Roasters', ['Lizbon'], 'cafes'],
  ['Northside Espresso', [], 'cafes'],
  ['Kahveci Hüseyin', ['Hafta sonu'], 'cafes'],
  ['Moda Çay Bahçesi', [], 'cafes'],
  ['Kitap Kafe', ['Kadıköy'], 'cafes'],
  ['Caffè Nero Vicolo', [], 'cafes'],
  ['Lucca', ['Lizbon kahve'], 'cafes'],
  ['Sırma', ['Kahveciler'], 'cafes'],
  ['Mavi Ev', ['Kahve durakları'], 'cafes'],
  ['Museum Café', [], 'cafes'],
  ['Park Cafe Yıldız', [], 'cafes'],

  // Restaurants
  ['Trattoria da Marco', [], 'restaurants'],
  ['Pizzeria Napoli', ['Madrid'], 'restaurants'],
  ['Lokanta 1741', [], 'restaurants'],
  ['Köfteci Arif', ['İstanbul'], 'restaurants'],
  ['Kebapçı Halil Usta', [], 'restaurants'],
  ['Ocakbaşı Yaşar', [], 'restaurants'],
  ['Meyhane Asmalı', [], 'restaurants'],
  ['Taberna El Sol', ['Madrid'], 'restaurants'],
  ['Marisquería del Puerto', [], 'restaurants'],
  ['Asador Castilla', [], 'restaurants'],
  ['Burger Lab', [], 'restaurants'],
  ['Sushi Ko', [], 'restaurants'],
  ['Ramen Ichiban', [], 'restaurants'],
  ['Tasca do Bairro', ['Lizbon'], 'restaurants'],
  ['Psarotaverna Thalassa', ['Atina'], 'restaurants'],
  ['Döner Sarayı', [], 'restaurants'],
  ['Kahvaltı Evi Cihangir', [], 'restaurants'],
  ['Brunch & Co', [], 'restaurants'],
  ['Bistro Lumen', [], 'restaurants'],
  ['Osteria Verde', [], 'restaurants'],
  ['Mesón del Norte', [], 'restaurants'],
  ['Pizza Il Forno', [], 'restaurants'],
  ['Steakhouse Gaucho', [], 'restaurants'],
  ['Beach Restaurant Kalamaki', [], 'restaurants'],
  ['Mila', ['Madrid - Pizza'], 'restaurants'],
  ['Bonjour', ['Kahvaltı yerleri'], 'restaurants'],
  ['Deniz Yıldızı', ['Balıkçılar'], 'restaurants'],
  ['Nevra', ['Akşam yemeği'], 'restaurants'],
  ['Kuzu', ['Restoranlarım'], 'restaurants'],
  ['Balıkçı Kenan', [], ['restaurants', null]],

  // Bakeries and desserts
  ['Pastane Çiçek', [], 'bakeries'],
  ['Panadería Real', ['Madrid'], 'bakeries'],
  ['Pastelaria Nova', ['Lizbon'], 'bakeries'],
  ['Gelateria Fiore', [], 'bakeries'],
  ['Dondurmacı Ali Usta', [], 'bakeries'],
  ['Baklavacı Güllüce', [], 'bakeries'],
  ['Fırın Kemal', [], 'bakeries'],
  ['Simitçi Dünyası', [], 'bakeries'],
  ['Boulangerie Margot', [], 'bakeries'],
  ['Padaria Central', [], 'bakeries'],
  ['Leman', ['Tatlıcılar'], 'bakeries'],
  ['Börekçi Ahmet', [], ['bakeries', 'restaurants']],
  ['Churrería La Esquina', [], ['bakeries', 'cafes']],

  // Bars
  ['Cocktail Bar Ilios', [], 'bars'],
  ['Wine Bar Vino', [], 'bars'],
  ['The Old Pub', [], 'bars'],
  ['Cervecería La Fábrica', [], 'bars'],
  ['Rooftop Bar 360', [], 'bars'],
  ['Bar Manolo', ['Madrid barlar'], 'bars'],
  ['Rafa', ['Atina - Barlar'], 'bars'],
  ['Ece', ['Barlar', 'Gitmek istediklerim'], 'bars'],
  ['Brewery Taproom Kuzey', [], 'bars'],
  ['Beach Bar Sol', [], 'bars'],

  // Museums and art
  ['Museo de la Ciudad', [], 'museums'],
  ['Kent Sanat Galerisi', [], 'museums'],
  ['Arkeoloji Müzesi', [], 'museums'],
  ['Museu da Cidade', ['Lizbon'], 'museums'],
  ['Castle Museum', [], 'museums'],
  ['Nadir', ['Müzeler'], 'museums'],
  ['Kariye Müzesi', [], 'museums'],

  // Parks and nature
  ['Parque Central', [], 'nature'],
  ['Yıldız Parkı', [], 'nature'],
  ['Botanik Bahçesi', [], 'nature'],
  ['Jardim Botânico', ['Lizbon'], 'nature'],
  ['Erikli Şelalesi', [], 'nature'],
  ['Belgrad Ormanı', [], 'nature'],
  ['Moda Sahil', ['Parklar'], 'nature'],
  ['Fethiye Korusu', [], 'nature'],

  // Beaches
  ['Playa de las Arenas', [], 'beaches'],
  ['Mavi Koy Plajı', [], 'beaches'],
  ['Praia da Rocha Alta', [], 'beaches'],
  ['Paralia Kalamaki', [], 'beaches'],
  ['Altın Kum', ['Plajlar'], 'beaches'],

  // Viewpoints
  ['Mirador del Sol', [], 'viewpoints'],
  ['Miradouro Alto', ['Lizbon'], 'viewpoints'],
  ['Galata Seyir Terası', [], 'viewpoints'],
  ['Kuleli Seyir Tepesi', [], 'viewpoints'],
  ['Tepe', ['Manzara noktaları'], 'viewpoints'],

  // History
  ['Kuzey Hisarı', [], 'history'],
  ['Castelo Velho', [], 'history'],
  ['Castillo de Santa Cruz', [], 'history'],
  ['Antik Kent Lykos', [], 'history'],
  ['Eski Kale', ['Tarihi yerler'], 'history'],

  // Places of worship
  ['Yeni Cami', [], 'worship'],
  ['Mihrimah Camii', [], 'worship'],
  ['Iglesia de San Pedro', [], 'worship'],
  ['Agios Nikolaos Church', [], 'worship'],
  ['Aya Yorgi Kilisesi', [], 'worship'],

  // Hotels
  ['Hotel Sol', ['Tatil'], 'stays'],
  ['Boutique Otel Pera', [], 'stays'],
  ['Hostel Lisboa Central', [], 'stays'],
  ['Pansiyon Deniz', [], 'stays'],
  ['Park Otel Taksim', [], 'stays'],
  ['Acropolis View Hotel', ['Atina'], 'stays'],
  ['Beach Resort Kalamaki', [], 'stays'],

  // Shopping
  ['Arasta Çarşısı', [], 'shopping'],
  ['Livraria Antiga', ['Lizbon'], 'shopping'],
  ['Sahaf Ali', [], 'shopping'],
  ['Vintage Store Malasaña', [], 'shopping'],
  ['Mercado Central', [], ['shopping', 'restaurants', null]],

  // Transport and culture
  ['Estación de Atocha Norte', [], 'transport'],
  ['Kuzey Garı', [], 'transport'],
  ['Moda İskelesi', [], 'transport'],
  ['Teatro Real Nuevo', [], 'culture'],
  ['Sinema Pera', [], 'culture'],

  // Nothing in the name or the lists says what kind of place this is
  ['Mikla', ['Gitmek istediklerim'], null],
  ['Zeytin', ['Favoriler'], null],
  ["Ahmet'in Yeri", ['Hafta sonu'], null],
  ['Casa Paco', ['Madrid'], null],
  ['Kapı', ['İstanbul yeme içme'], null],
  ['Ev', ['Ev'], null],
  ['Ofis', [], null],
  ['Rıza Usta', ['Atina gezilecek'], null],
  ['Pizzeria Roma', ['Kahve'], ['restaurants', null]],

  // A Google type is present
  ['Kuzey', ['Gitmek istediklerim'], 'restaurants', 'Restoran'],
  ['Sabah', [], 'cafes', 'Kafe'],
  ['Mirador Alto', [], 'viewpoints', 'Turistik yer'],
  ['Cafe Mavi', [], 'cafes', 'Yemek ve içecek'],
  ['Deniz', ['Plajlar'], 'beaches', 'Plaj'],
  ['Galeri Nur', ['Kahve'], 'museums', 'Sanat galerisi'],

  // A longer Google type read by its head word
  ['Taş Mektep', [], 'museums', 'Arkeoloji müzesi'],
  ['Konak 1890', [], 'stays', 'Butik otel'],
  ['Atölye', [], 'museums', 'Science museum'],
  ['Casa Azul', [], 'museums', 'Museo de arte'],
  ['San Ginés', [], 'worship', 'Iglesia católica'],
  ['Maç Önü', [], 'bars', 'Spor barı'],
  ['Masal Diyarı', [], 'attractions', 'Tema parkı'],
  ['Splash', [], 'attractions', 'Water park'],
  ['Çemberlitaş', [], 'wellness', 'Türk hamamı'],
  ['Yeşil Köşe', [], null, 'Kitapçı ve kafe'],
  ['Merkez', [], 'health', 'Eczane'],
  // A hospital saved in a pizza list is still a hospital.
  ['Infant Cristina University Hospital', ['Madrid - Pizza'], 'health', 'Tam Teşekküllü Hastane'],
  ['Hospital Universitario La Paz', ['Madrid - Pizza'], 'health'],
];
