import type { Component } from 'vue'
import type { RouteRecordRaw } from 'vue-router'
import type { EditorSection } from '@/configs/editor-roles'

// A business's part of the editor (src/businesses/<id>/index.ts): its
// blocks, its sections, its interface texts. The core of the editor never
// names a business; it reads them all through ./index.ts.
//
// What the business keeps in the content and who may write it is data
// every layer reads, so it lives apart: businesses/catalog.json.

type Loader = () => Promise<Component | { default: Component }>

export interface BusinessBlock {
  // the block's id in the block menu and the gallery
  id: string
  // text keys: its name, and one line about it in the gallery
  title: string
  about: string
  icon: string
  // the block as it lands on a page
  template: () => unknown
}

// group: none of its own - a business's sections sit under the business's
// name on the home screen
export interface BusinessSection extends Omit<EditorSection, 'group'> {
  route: RouteRecordRaw
}

export interface VerfBusiness {
  // as in businesses/catalog.json
  id: string
  // text key: the business's name - its group of blocks and of sections
  title: string
  // its interface texts, { "uk": ..., "en": ..., "de": ... } like
  // src/i18n/messages/*.json, read as `<id>.<key>`
  messages: Record<string, unknown>
  blocks: BusinessBlock[]
  // the editor's versions of its blocks, by the block's `content`
  components: Record<string, Loader>
  sections: BusinessSection[]
}

export function defineVerfBusiness (business: VerfBusiness): VerfBusiness {
  return business
}
