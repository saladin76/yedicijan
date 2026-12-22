// Shared, single source of truth for the "باقات رمضان" feature: item/region
// keys, their Arabic + translated labels, display order, and which icon group
// each item belongs to. Used by the seed script, the admin API, and the
// public page loader, so the three never drift apart.
//
// No new DB tables: regions are Category rows (name === `${REGION_CATEGORY_PREFIX}${ar name}`)
// and items are Campaign rows (title === `${item ar label} — ${region ar name}`).
// The on/off switch for the whole public page is the settings Category's isActive.

export const SETTINGS_CATEGORY_NAME = "رمضان — إعدادات الصفحة";
export const REGION_CATEGORY_PREFIX = "رمضان — ";

export type ItemKey = "quran" | "mushaf" | "meal" | "sofra" | "zakat" | "eid" | "basket" | "jerry" | "tank";
export type RegionKey = "gaza" | "jerusalem" | "syria" | "sudan" | "yemen" | "turkey" | "rohingya" | "africa";
export type ItemGroup = "book" | "food" | "care" | "water";

export const REGION_ORDER: RegionKey[] = [
  "gaza",
  "jerusalem",
  "syria",
  "sudan",
  "yemen",
  "turkey",
  "rohingya",
  "africa",
];

export const ITEM_ORDER: ItemKey[] = [
  "quran",
  "mushaf",
  "meal",
  "sofra",
  "zakat",
  "eid",
  "basket",
  "jerry",
  "tank",
];

export const ITEM_GROUPS: Record<ItemKey, ItemGroup> = {
  quran: "book",
  mushaf: "book",
  meal: "food",
  sofra: "food",
  zakat: "care",
  eid: "care",
  basket: "care",
  jerry: "water",
  tank: "water",
};

export const REGION_NAMES_AR: Record<RegionKey, string> = {
  gaza: "غزة",
  jerusalem: "القدس",
  syria: "سوريا",
  sudan: "السودان",
  yemen: "اليمن",
  turkey: "لاجئو تركيا",
  rohingya: "الروهينغا",
  africa: "إفريقيا",
};

// en, fr, tr, id, pt, es, de
export const REGION_NAMES_I18N: Record<RegionKey, Record<string, string>> = {
  gaza: { en: "Gaza", fr: "Gaza", tr: "Gazze", id: "Gaza", pt: "Gaza", es: "Gaza", de: "Gaza" },
  jerusalem: { en: "Jerusalem", fr: "Jérusalem", tr: "Kudüs", id: "Yerusalem", pt: "Jerusalém", es: "Jerusalén", de: "Jerusalem" },
  syria: { en: "Syria", fr: "Syrie", tr: "Suriye", id: "Suriah", pt: "Síria", es: "Siria", de: "Syrien" },
  sudan: { en: "Sudan", fr: "Soudan", tr: "Sudan", id: "Sudan", pt: "Sudão", es: "Sudán", de: "Sudan" },
  yemen: { en: "Yemen", fr: "Yémen", tr: "Yemen", id: "Yaman", pt: "Iêmen", es: "Yemen", de: "Jemen" },
  turkey: { en: "Refugees in Türkiye", fr: "Réfugiés en Turquie", tr: "Türkiye'deki mülteciler", id: "Pengungsi di Turki", pt: "Refugiados na Turquia", es: "Refugiados en Turquía", de: "Flüchtlinge in der Türkei" },
  rohingya: { en: "Rohingya", fr: "Rohingyas", tr: "Arakanlı Müslümanlar (Rohingya)", id: "Rohingya", pt: "Rohingya", es: "Rohinyás", de: "Rohingya" },
  africa: { en: "Africa", fr: "Afrique", tr: "Afrika", id: "Afrika", pt: "África", es: "África", de: "Afrika" },
};

export const ITEM_LABELS_AR: Record<ItemKey, string> = {
  quran: "رمضاننا مع القرآن (حلقة)",
  mushaf: "المصحف",
  meal: "وجبة إفطار",
  sofra: "سفرة إفطار (أسرة ٤)",
  zakat: "زكاة الفطر",
  eid: "كسوة العيد",
  basket: "السلة الغذائية",
  jerry: "سقيا — العبوة",
  tank: "سقيا — الوايت",
};

export const ITEM_LABELS_I18N: Record<ItemKey, Record<string, string>> = {
  quran: { en: "Our Ramadan with the Qur'an (circle)", fr: "Notre Ramadan avec le Coran", tr: "Kur'an'la Ramazanımız (halka)", id: "Ramadan Kami bersama Al-Qur'an", pt: "Nosso Ramadã com o Alcorão", es: "Nuestro Ramadán con el Corán", de: "Unser Ramadan mit dem Koran" },
  mushaf: { en: "The Mushaf", fr: "Le Coran (exemplaire)", tr: "Mushaf", id: "Mushaf", pt: "O Alcorão (exemplar)", es: "El Corán (ejemplar)", de: "Der Koran (Exemplar)" },
  meal: { en: "Iftar meal", fr: "Repas d'Iftar", tr: "İftar yemeği", id: "Makanan buka puasa", pt: "Refeição do Iftar", es: "Comida de Iftar", de: "Iftar-Mahlzeit" },
  sofra: { en: "Iftar table (family of 4)", fr: "Table d'Iftar (famille de 4)", tr: "İftar sofrası (4 kişilik)", id: "Meja buka puasa (4 orang)", pt: "Mesa do Iftar (família de 4)", es: "Mesa de Iftar (familia de 4)", de: "Iftar-Tisch (4 Personen)" },
  zakat: { en: "Zakat al-Fitr", fr: "Zakat al-Fitr", tr: "Fitre", id: "Zakat Fitrah", pt: "Zakat al-Fitr", es: "Zakat al-Fitr", de: "Zakat al-Fitr" },
  eid: { en: "Eid clothing", fr: "Vêtements de l'Aïd", tr: "Bayram kıyafeti", id: "Pakaian Lebaran", pt: "Roupas do Eid", es: "Ropa del Eid", de: "Eid-Kleidung" },
  basket: { en: "Food basket", fr: "Panier alimentaire", tr: "Gıda sepeti", id: "Paket sembako", pt: "Cesta de alimentos", es: "Cesta de alimentos", de: "Lebensmittelkorb" },
  jerry: { en: "Water — jerry can", fr: "Eau — bidon", tr: "Su — bidon", id: "Air — jeriken", pt: "Água — galão", es: "Agua — bidón", de: "Wasser — Kanister" },
  tank: { en: "Water — tanker", fr: "Eau — camion-citerne", tr: "Su — tanker", id: "Air — truk tangki", pt: "Água — caminhão-pipa", es: "Agua — camión cisterna", de: "Wasser — Tankwagen" },
};

/** Given a Campaign.title built as `${item ar label} — ${region ar name}`, recover the item key. */
export function itemKeyFromTitle(title: string): ItemKey | null {
  for (const key of ITEM_ORDER) {
    if (title.startsWith(ITEM_LABELS_AR[key] + " — ")) return key;
  }
  return null;
}

/** Given a region Category.name built as `${REGION_CATEGORY_PREFIX}${region ar name}`, recover the region key. */
export function regionKeyFromCategoryName(name: string): RegionKey | null {
  const arName = name.startsWith(REGION_CATEGORY_PREFIX) ? name.slice(REGION_CATEGORY_PREFIX.length) : name;
  for (const key of REGION_ORDER) {
    if (REGION_NAMES_AR[key] === arName) return key;
  }
  return null;
}

/** The slug segment this page is reachable at, per locale. */
export function ramadanSlugForLocale(locale: string): string {
  if (locale === "ar") return "رمضان";
  if (locale === "tr") return "ramazan";
  return "ramadan";
}
