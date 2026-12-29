import type { ShopView } from '@sve/shop'
import type { Router } from 'vue-router'
import { arriveAtShopView, sameView, shopView, shopViews } from '@sve/shop'
import { effectScope, watch } from 'vue'

// The shop's stage in the site's address: ?department= is the room the
// visitor stands in, ?product= the product's page (&color= the colour
// picked). A room or a product can be linked; the browser's "back" leaves
// them. Opening is a new history entry; "back" on the stage is the
// browser's back when the entry is ours, otherwise the address is replaced.
//
// Both shop blocks call it; it is set up once, for the life of the site.

let installed = false
const OURS = 'pwShop'

function viewOf (query: Record<string, unknown>): ShopView {
  const department = typeof query.department === 'string' ? query.department : null
  const product = typeof query.product === 'string' ? query.product : null
  const color = typeof query.color === 'string' ? query.color : undefined
  return { department, product, ...(color ? { color } : {}) }
}

export function useShopAddress (router: Router) {
  if (installed || typeof window === 'undefined') {
    return
  }
  installed = true
  let depth = shopViews.value.length
  effectScope(true).run(() => {
    watch(() => router.currentRoute.value.query, query => {
      arriveAtShopView(viewOf(query))
      depth = shopViews.value.length
    }, { immediate: true })

    watch(shopViews, views => {
      const view = shopView.value
      const query = { ...router.currentRoute.value.query }
      if (sameView(view, viewOf(query))) {
        depth = views.length
        return
      }
      const going = views.length < depth
      depth = views.length
      if (going && (history.state as Record<string, unknown> | null)?.[OURS]) {
        router.back()
        return
      }
      delete query.department
      delete query.product
      delete query.color
      if (view.department) {
        query.department = view.department
      }
      if (view.product) {
        query.product = view.product
      }
      if (view.color) {
        query.color = view.color
      }
      void (going ? router.replace({ query }) : router.push({ query, state: { [OURS]: 1 } }))
    })
  })
}
