import catalog from './catalog.json'

// The businesses Pagewright builds - a shop, a hotel, tickets... - and
// what each keeps in the site's content: data only, read by every layer
// that stores or guards content (the browser databases, the content API,
// the manifest script, the editor's roles), none of which may pull in a
// business's interface.
//
// A business's editor part lives in src/businesses/<id>/, its site part in
// site/src/businesses/<id>/; modules/businesses.ts puts the businesses of
// a build (PW_BUSINESSES, all of them by default) into each app.
//
// Each section names the settings documents it writes
// (content/settings/<key>.json) and the roles that work in it besides the
// supervisor, who works everywhere.

export interface BusinessSectionData {
  key: string
  settings: string[]
  roles: string[]
}

export interface BusinessData {
  id: string
  sections: BusinessSectionData[]
}

export const BUSINESSES: BusinessData[] = catalog

export const BUSINESS_SETTINGS_KEYS: string[] = BUSINESSES.flatMap(business => business.sections.flatMap(section => section.settings))

export const BUSINESS_SECTIONS: BusinessSectionData[] = BUSINESSES.flatMap(business => business.sections)
