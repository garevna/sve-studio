import type { ShopChoice } from './catalog'
import { computed, ref, watch } from 'vue'

// The visitor's basket: what they picked, with the chosen options, kept for
// the tab (sessionStorage) - a basket filled on one page is still there on
// another. Ordering and paying come later (the order goes to the shop's own
// API); the basket only remembers.

export interface BasketLine extends ShopChoice {
  quantity: number
}

const KEY = 'pw-shop-basket'

function read (): BasketLine[] {
  try {
    const value = JSON.parse(sessionStorage.getItem(KEY) ?? '[]') as unknown
    return Array.isArray(value) ? value as BasketLine[] : []
  } catch {
    return []
  }
}

const lines = ref<BasketLine[]>(typeof sessionStorage === 'undefined' ? [] : read())
watch(lines, value => {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(value))
  } catch {
    // a private window without storage: the basket lives for the page
  }
}, { deep: true })

function sameChoice (line: ShopChoice, choice: ShopChoice) {
  return line.product === choice.product
    && JSON.stringify(line.options) === JSON.stringify(choice.options)
}

export function useBasket () {
  function add (choice: ShopChoice, quantity = 1) {
    const line = lines.value.find(item => sameChoice(item, choice))
    if (line) {
      line.quantity += quantity
    } else {
      lines.value.push({ ...choice, options: { ...choice.options }, quantity })
    }
  }
  function remove (choice: ShopChoice) {
    lines.value = lines.value.filter(item => !sameChoice(item, choice))
  }
  function has (product: string) {
    return lines.value.some(item => item.product === product)
  }
  const count = computed(() => lines.value.reduce((sum, line) => sum + line.quantity, 0))
  return { lines, add, remove, has, count }
}
