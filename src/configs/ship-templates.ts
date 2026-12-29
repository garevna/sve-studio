// The Стапель's ship types: each starts from its own template,
// content/templates/<id>/ (built by the Стапель's launch -
// service-worker/ships.ts). A type with no template folder cannot be
// launched, so a new type is a new folder here AND an entry below.
// Names, descriptions and the parts listed: src/i18n/messages/ships.json,
// types.<id>.
export interface ShipTemplate {
  id: string
  icon: string
  // the panel's light: a «Неон» palette key
  color: string
  // simple ships are pages made of blocks; the others have logic of their own
  kind: 'simple' | 'logic'
  // what is already built in it: [icon, text key under types.<id>.parts]
  parts: [icon: string, key: string][]
  // a few pages: listed as pages, not as blocks
  pages?: boolean
}

export const SHIP_TEMPLATES: ShipTemplate[] = [
  { id: 'landing', icon: 'mdi-rocket-launch-outline', color: 'blue', kind: 'simple', parts: [['mdi-image-area', 'banner'], ['mdi-view-grid-outline', 'whatWeDo'], ['mdi-stairs', 'steps'], ['mdi-frequently-asked-questions', 'faq'], ['mdi-email-outline', 'form']] },
  { id: 'company', icon: 'mdi-domain', color: 'primary', kind: 'simple', pages: true, parts: [['mdi-home-outline', 'home'], ['mdi-account-group-outline', 'about'], ['mdi-briefcase-outline', 'services'], ['mdi-map-marker-outline', 'contacts']] },
  { id: 'shop', icon: 'mdi-storefront-outline', color: 'light-green', kind: 'logic', parts: [['mdi-office-building-outline', 'mall'], ['mdi-door-open', 'rooms'], ['mdi-rotate-3d-variant', 'product'], ['mdi-basket-outline', 'basket']] },
  { id: 'hotel', icon: 'mdi-bed-outline', color: 'warning', kind: 'logic', parts: [['mdi-bed-king-outline', 'rooms'], ['mdi-calendar-range', 'dates'], ['mdi-check-decagram-outline', 'booking'], ['mdi-frequently-asked-questions', 'faq']] },
]

export function shipTemplate (id: string | null | undefined): ShipTemplate | undefined {
  return SHIP_TEMPLATES.find(item => item.id === id)
}
