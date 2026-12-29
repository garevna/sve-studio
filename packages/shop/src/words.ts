// The shop's own words on the site, in its three languages (like the
// site's other blocks keep theirs). The goods and departments are the
// client's content (shop.json); these are only the frame around them.
const WORDS = {
  grow: { uk: 'Торкніться плану — і будівля виросте', en: 'Touch the plan and the building grows', de: 'Berühren Sie den Plan – und das Gebäude wächst' },
  build: { uk: 'Звести будівлю', en: 'Raise the building', de: 'Gebäude errichten' },
  plan: { uk: 'Показати план поверху', en: 'Show the floor plan', de: 'Grundriss zeigen' },
  floor: { uk: 'Поверх', en: 'Floor', de: 'Etage' },
  toDepartment: { uk: 'До відділу →', en: 'To the department →', de: 'Zur Abteilung →' },
  goods: { uk: 'товарів', en: 'items', de: 'Artikel' },
  service: { uk: 'послуга', en: 'service', de: 'Service' },
  departments: { uk: 'відділів', en: 'departments', de: 'Abteilungen' },
  floors: { uk: 'поверхи', en: 'floors', de: 'Etagen' },
  allGoods: { uk: 'Усі товари', en: 'All goods', de: 'Alle Artikel' },
  allDepartments: { uk: 'Усі відділи', en: 'All departments', de: 'Alle Abteilungen' },
  allCategories: { uk: 'Усе', en: 'All', de: 'Alle' },
  search: { uk: 'Пошук у магазині', en: 'Search the shop', de: 'Im Shop suchen' },
  price: { uk: 'Ціна', en: 'Price', de: 'Preis' },
  color: { uk: 'Колір', en: 'Colour', de: 'Farbe' },
  size: { uk: 'Розмір', en: 'Size', de: 'Größe' },
  inStock: { uk: 'Лише в наявності', en: 'In stock only', de: 'Nur vorrätig' },
  filters: { uk: 'Фільтри', en: 'Filters', de: 'Filter' },
  reset: { uk: 'Скинути', en: 'Reset', de: 'Zurücksetzen' },
  sort: { uk: 'Спершу', en: 'First', de: 'Zuerst' },
  sortPopular: { uk: 'популярні', en: 'popular', de: 'beliebte' },
  sortCheap: { uk: 'дешевші', en: 'cheaper', de: 'günstigere' },
  sortDear: { uk: 'дорожчі', en: 'dearer', de: 'teurere' },
  sortNew: { uk: 'новинки', en: 'new', de: 'neue' },
  badgeNew: { uk: 'Новинка', en: 'New', de: 'Neu' },
  badgeSale: { uk: 'Знижка', en: 'Sale', de: 'Rabatt' },
  badgeHit: { uk: 'Хіт', en: 'Bestseller', de: 'Bestseller' },
  found: { uk: 'Знайдено', en: 'Found', de: 'Gefunden' },
  nothing: { uk: 'Нічого не знайшлося — спробуйте прибрати якийсь фільтр', en: 'Nothing found — try removing a filter', de: 'Nichts gefunden – entfernen Sie einen Filter' },
  toBasket: { uk: 'У кошик', en: 'Add to basket', de: 'In den Warenkorb' },
  inBasket: { uk: 'У кошику', en: 'In the basket', de: 'Im Warenkorb' },
  outOfStock: { uk: 'Немає в наявності', en: 'Out of stock', de: 'Nicht vorrätig' },
  fewLeft: { uk: 'Залишилось', en: 'Left', de: 'Noch' },
  from: { uk: 'від', en: 'from', de: 'ab' },
  to: { uk: 'до', en: 'to', de: 'bis' },
  close: { uk: 'Закрити', en: 'Close', de: 'Schließen' },
  quantity: { uk: 'Кількість', en: 'Quantity', de: 'Menge' },
  basket: { uk: 'Кошик', en: 'Basket', de: 'Warenkorb' },
  enter: { uk: 'Вхід', en: 'Entrance', de: 'Eingang' },
  back: { uk: 'Назад', en: 'Back', de: 'Zurück' },
  toMall: { uk: 'До схеми центру', en: 'Back to the centre', de: 'Zurück zum Zentrum' },
  inList: { uk: 'Усі товари відділу списком →', en: 'All the department’s goods as a list →', de: 'Alle Artikel der Abteilung als Liste →' },
  dragHint: { uk: 'Гортайте вітрину — пальцем, мишею чи колесом', en: 'Scroll along the display — with a finger, the mouse or the wheel', de: 'Blättern Sie durch die Vitrine – mit dem Finger, der Maus oder dem Rad' },
  spin: { uk: 'Покрутіть, щоб роздивитися', en: 'Turn it to have a look', de: 'Drehen Sie es, um es anzusehen' },
  available: { uk: 'Є в наявності', en: 'In stock', de: 'Vorrätig' },
  expected: { uk: 'Очікується', en: 'Expected', de: 'Erwartet' },
  description: { uk: 'Опис', en: 'Description', de: 'Beschreibung' },
  specs: { uk: 'Характеристики', en: 'Details', de: 'Eigenschaften' },
  moreFrom: { uk: 'Ще з відділу', en: 'More from', de: 'Mehr aus der Abteilung' },
  together: { uk: 'Часто беруть разом', en: 'Often bought together', de: 'Oft zusammen gekauft' },
  added: { uk: 'Додано в кошик', en: 'Added to the basket', de: 'In den Warenkorb gelegt' },
  empty: { uk: 'У цьому відділі поки нічого немає', en: 'Nothing in this department yet', de: 'In dieser Abteilung gibt es noch nichts' },
} as const

export type ShopWord = keyof typeof WORDS

export function shopWord (key: ShopWord, locale: string): string {
  const entry = WORDS[key] as Record<string, string>
  return entry[locale] || entry.uk!
}
