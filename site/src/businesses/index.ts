import type { ShipBusiness } from './types'
import BUILD_BUSINESSES from '#pw-businesses'

// The businesses of this build (modules/businesses.ts): a site built
// without the shop carries none of its code.
export const BUSINESSES: ShipBusiness[] = BUILD_BUSINESSES

// The component showing a `type: 'component'` block: a business's own,
// else the site's (components/template-components/).
export function loadBlockComponent (content: string) {
  for (const business of BUSINESSES) {
    const loader = business.components[content]
    if (loader) {
      return loader()
    }
  }
  return import(`../components/template-components/${content}.vue`)
}
