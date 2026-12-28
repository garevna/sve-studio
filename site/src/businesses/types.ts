import type { Component } from 'vue'

// A business's part of the site (site/src/businesses/<id>/index.ts): the
// components that show its blocks. The editor's part of the same business
// is in src/businesses/<id>/; what it keeps in the content is
// businesses/catalog.json.

type Loader = () => Promise<Component | { default: Component }>

export interface ShipBusiness {
  // as in businesses/catalog.json
  id: string
  // the components of its blocks, by the block's `content`
  components: Record<string, Loader>
}

export function defineShipBusiness (business: ShipBusiness): ShipBusiness {
  return business
}
