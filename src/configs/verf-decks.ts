import type { EditorSection, EditorSectionKey } from '@/configs/editor-roles'

// The start screen as a ship in section (VerfShip.vue): the Верф's
// sections on five decks, the daily work on top, the deeper the more
// technical. A deck is open to a role that has at least one of its
// sections (configs/editor-roles.ts) - the roles stay the one table of
// who may do what; the decks only place the sections.
//
// The texts are in messages/home.json, entry.deck.<id>.

export type VerfDeckId = 'engine' | 'chart' | 'drawing' | 'projects' | 'bridge'

export interface VerfDeck {
  id: VerfDeckId
  icon: string
  // its light: a key of the «Неон» palette (configs/neon-palette.ts)
  color: string
  // where it runs along the ship, stern 0 - bow 100 (ship-scene.ts)
  x: [number, number]
  // the wheelhouse on top: shorter, taller, with windows and a mast
  bridge?: boolean
  // its sections, in the order its doors stand
  sections: EditorSectionKey[]
}

// bottom up
export const VERF_DECKS: VerfDeck[] = [
  { id: 'engine', icon: 'mdi-cog-transfer-outline', color: 'special', x: [16, 80], sections: ['styles', 'client-api', 'architecture', 'log', 'users'] },
  { id: 'chart', icon: 'mdi-compass-outline', color: 'light-green', x: [9, 88], sections: ['general-settings', 'seo', 'header', 'footer', 'popups', 'account'] },
  { id: 'drawing', icon: 'mdi-pencil-ruler', color: 'blue', x: [4, 94], sections: ['palette', 'ui-kit', 'dock-forms'] },
  { id: 'projects', icon: 'mdi-ferry', color: 'primary', x: [1, 99], sections: ['ready-palettes'] },
  { id: 'bridge', icon: 'mdi-ship-wheel', color: 'yellow', x: [20, 58], bridge: true, sections: ['messages', 'pages', 'menu'] },
]

// A business's sections (src/businesses/) are daily work: on the bridge,
// right after the messages. A section no deck names lands in the chart
// room rather than nowhere.
const BUSINESS_DECK: VerfDeckId = 'bridge'
const FALLBACK_DECK: VerfDeckId = 'chart'

function isBusiness (section: EditorSection): boolean {
  return String(section.group).startsWith('business-')
}

export function deckOf (section: EditorSection): VerfDeckId {
  const named = VERF_DECKS.find(deck => deck.sections.includes(section.key))
  if (named) {
    return named.id
  }
  return isBusiness(section) ? BUSINESS_DECK : FALLBACK_DECK
}

// Each deck with the given sections on it, in the order of its doors.
export function decksOf (sections: EditorSection[]): { deck: VerfDeck, sections: EditorSection[] }[] {
  return VERF_DECKS.map(deck => {
    const rank = (section: EditorSection) => {
      const index = deck.sections.indexOf(section.key)
      if (index !== -1) {
        return index
      }
      // business sections after the first (the messages), the rest last
      return isBusiness(section) ? 0.5 : deck.sections.length
    }
    return {
      deck,
      sections: sections.filter(section => deckOf(section) === deck.id).toSorted((a, b) => rank(a) - rank(b)),
    }
  })
}
