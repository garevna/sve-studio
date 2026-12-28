import type { ShopBadge, ShopDocument, ShopProduct, ShopText } from './types'
import { shopText } from './types'

// The catalogue: which goods a visitor sees for what they picked, and what
// is left to pick. Pure - the site's and the Verf's catalogue blocks share it.

export type ShopSort = 'popular' | 'cheap' | 'dear' | 'new'

export interface ShopFilter {
  department?: string
  category?: string
  search?: string
  // whole currency units; empty - no bound
  priceMin?: number
  priceMax?: number
  colors?: string[]
  sizes?: string[]
  inStock?: boolean
  badges?: ShopBadge[]
  sort?: ShopSort
}

// The lowest a product costs (an option may make it dearer or cheaper).
export function priceFrom (product: ShopProduct): number {
  const prices = (product.options ?? []).flatMap(option => option.values.map(value => value.price ?? product.price))
  return Math.min(product.price, ...prices)
}

export function priceRange (products: ShopProduct[]): [number, number] {
  if (products.length === 0) {
    return [0, 0]
  }
  const prices = products.map(product => priceFrom(product))
  return [Math.min(...prices), Math.max(...prices)]
}

function optionIds (product: ShopProduct, key: string): string[] {
  return product.options?.find(option => option.key === key)?.values.map(value => value.id) ?? []
}

export function inStock (product: ShopProduct): boolean {
  return product.stock === undefined || product.stock > 0
}

export function filterProducts (shop: ShopDocument, filter: ShopFilter, locale: string): ShopProduct[] {
  const search = filter.search?.trim().toLowerCase() ?? ''
  const list = shop.products.filter(product => {
    if (filter.department && product.department !== filter.department) {
      return false
    }
    if (filter.category && product.category !== filter.category) {
      return false
    }
    const price = priceFrom(product)
    if (filter.priceMin !== undefined && price < filter.priceMin) {
      return false
    }
    if (filter.priceMax !== undefined && price > filter.priceMax) {
      return false
    }
    if (filter.colors?.length && !optionIds(product, 'color').some(id => filter.colors!.includes(id))) {
      return false
    }
    if (filter.sizes?.length && !optionIds(product, 'size').some(id => filter.sizes!.includes(id))) {
      return false
    }
    if (filter.inStock && !inStock(product)) {
      return false
    }
    if (filter.badges?.length && !filter.badges.every(badge => product.badges?.includes(badge))) {
      return false
    }
    if (search) {
      const haystack = `${shopText(product.name, locale)} ${shopText(product.description, locale)}`.toLowerCase()
      if (!haystack.includes(search)) {
        return false
      }
    }
    return true
  })
  return sortProducts(list, filter.sort ?? 'popular')
}

export function sortProducts (list: ShopProduct[], sort: ShopSort): ShopProduct[] {
  switch (sort) {
    case 'cheap': {
      return list.toSorted((a, b) => priceFrom(a) - priceFrom(b))
    }
    case 'dear': {
      return list.toSorted((a, b) => priceFrom(b) - priceFrom(a))
    }
    case 'new': {
      return list.toSorted((a, b) => Number(!!b.badges?.includes('new')) - Number(!!a.badges?.includes('new')) || (b.rank ?? 0) - (a.rank ?? 0))
    }
    default: {
      return list.toSorted((a, b) => (b.rank ?? 0) - (a.rank ?? 0))
    }
  }
}

export interface ShopFacetValue {
  id: string
  name: ShopText
  swatch?: string
  count: number
}

// The values of an option ('color', 'size') among these goods, with how
// many goods have each - the filter's chips.
export function facet (products: ShopProduct[], key: string): ShopFacetValue[] {
  const found = new Map<string, ShopFacetValue>()
  for (const product of products) {
    for (const value of product.options?.find(option => option.key === key)?.values ?? []) {
      const entry = found.get(value.id) ?? { id: value.id, name: value.name, swatch: value.swatch, count: 0 }
      entry.count++
      found.set(value.id, entry)
    }
  }
  return [...found.values()]
}

export function formatPrice (value: number, currency: string, locale: string): string {
  const tag = locale === 'uk' ? 'uk-UA' : (locale === 'de' ? 'de-DE' : 'en-GB')
  try {
    return new Intl.NumberFormat(tag, { style: 'currency', currency, maximumFractionDigits: 0 }).format(value)
  } catch {
    return `${value} ${currency}`
  }
}

// A product as it is put into the basket: with what was chosen.
export interface ShopChoice {
  product: string
  // option key -> value id
  options: Record<string, string>
}

export function choicePrice (product: ShopProduct, options: Record<string, string>): number {
  let price = product.price
  for (const option of product.options ?? []) {
    const value = option.values.find(item => item.id === options[option.key])
    if (value?.price !== undefined) {
      price = value.price
    }
  }
  return price
}

// The pictures for what is chosen: a colour's own, else the product's.
export function choiceImages (product: ShopProduct, options: Record<string, string>): string[] {
  for (const option of product.options ?? []) {
    const value = option.values.find(item => item.id === options[option.key])
    if (value?.images?.length) {
      return value.images
    }
  }
  return product.images
}

export function defaultChoice (product: ShopProduct): Record<string, string> {
  return Object.fromEntries((product.options ?? []).map(option => [option.key, option.values[0]?.id ?? '']))
}
