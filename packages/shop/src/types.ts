// The shop (content/settings/shop.json): what is sold and where it lies.
//
// A shop is a shopping centre: departments on floors. The client lists the
// departments - a name, a colour of the palette, how big - and the scheme is
// built from that list (layout.ts); nothing is drawn by hand. A department
// may be put on a floor of its own choosing; otherwise the layout fills the
// floors in the list's order.
//
// Colours are palette keys (palette.json), never hex: the scheme and the
// catalogue follow the site's scheme, light or «Неон».

// { uk, en, de } - the site's languages
export type ShopText = Record<string, string>

export type ShopDepartmentSize = 'small' | 'medium' | 'large'

export interface ShopCategory {
  id: string
  name: ShopText
}

export interface ShopDepartment {
  id: string
  name: ShopText
  // a palette key
  color: string
  // how much of a floor it takes; by default from its number of goods
  size?: ShopDepartmentSize
  // 1-based; empty - the layout decides
  floor?: number
  // its rubrics (the catalogue's chips)
  categories: ShopCategory[]
  // a service rather than goods (pick-up point, gift wrapping)
  service?: boolean
}

// One choice of a product: a colour, a size, a volume...
export interface ShopOptionValue {
  id: string
  name: ShopText
  // colour options: a palette key for the swatch
  swatch?: string
  // the price with this value, when it differs from the product's own
  price?: number
  // the pictures of the product in this value (a colour)
  images?: string[]
}

export interface ShopOption {
  // 'color' and 'size' are the catalogue's filters; any other is only chosen
  key: string
  name: ShopText
  values: ShopOptionValue[]
}

export type ShopBadge = 'new' | 'sale' | 'hit'

export interface ShopProduct {
  id: string
  department: string
  category: string
  name: ShopText
  description: ShopText
  // the shop's currency, whole units
  price: number
  // before the sale
  oldPrice?: number
  images: string[]
  options?: ShopOption[]
  // how many are left; 0 - out of stock, empty - plenty
  stock?: number
  badges?: ShopBadge[]
  // for "popular" order: higher first
  rank?: number
  // out of stock: when it is expected back (ISO date, 2027-01-15)
  expected?: string
  // the product's details, a table on its page
  specs?: ShopSpec[]
  // "often bought together": other products' ids
  related?: string[]
}

// One line of a product's details: "Матеріал" - "порцеляна"
export interface ShopSpec {
  name: ShopText
  value: ShopText
}

export interface ShopFloor {
  // "Кухня", "Текстиль і світло" - after the floor's number
  name?: ShopText
}

export interface ShopDocument {
  name: ShopText
  tagline?: ShopText
  // ISO 4217
  currency: string
  floors?: ShopFloor[]
  departments: ShopDepartment[]
  products: ShopProduct[]
}

export const EMPTY_SHOP: ShopDocument = { name: {}, currency: 'UAH', departments: [], products: [] }

export function shopText (text: ShopText | undefined, locale: string, fallback = 'uk'): string {
  if (!text) {
    return ''
  }
  return text[locale] || text[fallback] || Object.values(text).find(Boolean) || ''
}
