import type { RouteRecordRaw } from 'vue-router'
import type { VerfBusiness } from './types'
import type { EditorSection } from '@/configs/editor-roles'
import BUILD_BUSINESSES from '#pw-businesses'

// The businesses of this build (modules/businesses.ts) as the editor's core
// reads them: block menu and gallery, block templates, the components that
// show the blocks, the sections, routes and interface texts.
export const BUSINESSES: VerfBusiness[] = BUILD_BUSINESSES

// The block menu's groups (configs/nav-panel-menu.ts): one per business.
export const BUSINESS_BLOCK_GROUPS = BUSINESSES
  .filter(business => business.blocks.length > 0)
  .map(business => ({
    id: `business-${business.id}`,
    title: business.title,
    children: business.blocks.map(block => ({
      id: block.id,
      title: block.title,
      icon: block.icon,
      class: 'ml-12',
      iconClass: 'mr-2',
      image: null,
    })),
  }))

export const BUSINESS_BLOCK_TEMPLATES: Record<string, () => unknown> = Object.fromEntries(
  BUSINESSES.flatMap(business => business.blocks.map(block => [block.id, block.template])),
)

export const BUSINESS_BLOCK_DESCRIPTIONS: Record<string, string> = Object.fromEntries(
  BUSINESSES.flatMap(business => business.blocks.map(block => [block.id, block.about])),
)

export const BUSINESS_SECTIONS: EditorSection[] = BUSINESSES.flatMap(business => business.sections.map(({ route: _route, ...section }) => ({ ...section, group: `business-${business.id}` })))

// The home screen's groups: a business's sections sit under its name.
export const BUSINESS_SECTION_GROUPS = BUSINESSES
  .filter(business => business.sections.length > 0)
  .map(business => ({ key: `business-${business.id}`, title: business.title }))

export const BUSINESS_ROUTES: RouteRecordRaw[] = BUSINESSES.flatMap(business => business.sections.map(section => section.route))

export const BUSINESS_MESSAGES: Record<string, unknown> = Object.fromEntries(
  BUSINESSES.map(business => [business.id, business.messages]),
)

// The component showing a `type: 'component'` block: a business's own,
// else the editor's (home-page-components/).
export function loadBlockComponent (content: string) {
  for (const business of BUSINESSES) {
    const loader = business.components[content]
    if (loader) {
      return loader()
    }
  }
  return import(`../components/home-page-components/${content}.vue`)
}
