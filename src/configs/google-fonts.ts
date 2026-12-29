// The Google Fonts families the Verf offers (google-fonts.json, made by
// scripts/google-fonts.mjs - pnpm fonts:update): a font is chosen from the
// list, never typed, so a misspelt name can't silently fall back to
// something else on the site. Loaded only when the fonts' panel opens.

export type GoogleFontCategory = 'sans' | 'serif' | 'display' | 'hand' | 'mono'

export interface GoogleFont {
  // the family
  f: string
  c: GoogleFontCategory
  // the weights it has
  w: number[]
  // the weight axis (a variable font): any weight between
  a?: [number, number]
  // italics
  i?: 1
  // Cyrillic
  cy?: 1
}

export const GOOGLE_FONT_CATEGORIES: GoogleFontCategory[] = ['sans', 'serif', 'display', 'hand', 'mono']

let list: Promise<GoogleFont[]> | null = null

export function loadGoogleFonts (): Promise<GoogleFont[]> {
  list ??= import('./google-fonts.json').then(module => module.default as GoogleFont[])
  return list
}

// A family's sample in its own face: only the glyphs the picker draws
// (Google Fonts' text=), under a name of its own - a cut-down face named
// "Jost" would take the Verf's own Jost letters away. One request for a
// batch of families; a weight each has (a missing one fails the request),
// every weight for the chosen font.
const GLYPHS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ·–—.,'
const asked = new Set<string>()

export function sampleFamily (family: string): string {
  return `'pw-sample ${family.replaceAll('\'', '')}', sans-serif`
}

function axesOf (font: GoogleFont, every: boolean): string {
  if (every) {
    return font.a ? `wght@${font.a[0]}..${font.a[1]}` : `wght@${font.w.join(';')}`
  }
  const weight = font.w.includes(400) ? 400 : (font.a && font.a[0] <= 400 && font.a[1] >= 400 ? 400 : font.w[0] ?? 400)
  return `wght@${weight}`
}

export function loadFontSamples (fonts: GoogleFont[], text: string, every = false) {
  const wanted = fonts.filter(font => !asked.has(`${font.f}|${every}`))
  for (let start = 0; start < wanted.length; start += 24) {
    const batch = wanted.slice(start, start + 24)
    for (const font of batch) {
      asked.add(`${font.f}|${every}`)
    }
    const families = batch.map(font => `family=${encodeURIComponent(font.f).replaceAll('%20', '+')}:${axesOf(font, every)}`)
    const url = `https://fonts.googleapis.com/css2?${families.join('&')}&text=${encodeURIComponent([...new Set(text + GLYPHS)].join(''))}&display=swap`
    void fetch(url)
      .then(response => (response.ok ? response.text() : ''))
      .then(css => {
        if (!css) {
          return
        }
        const style = document.createElement('style')
        style.dataset.fontSamples = ''
        style.textContent = css.replaceAll(/font-family:\s*'([^']+)'/g, (_, family: string) => `font-family: 'pw-sample ${family}'`)
        document.head.append(style)
      })
      .catch(() => {
        // offline: the samples stay in the Verf's own font
        for (const font of batch) {
          asked.delete(`${font.f}|${every}`)
        }
      })
  }
}

// ---- a chosen font: its family, weights, italics <-> the spec string ----

export interface FontChoice {
  family: string
  // a variable font: [from, to]; a static one: the weights picked
  weights: number[]
  italic: boolean
}

// "Shantell Sans:ital,wght@0,300..800;1,300..800" -> 300..800, italic
export function choiceOf (name: string, axes: string, font: GoogleFont | undefined): FontChoice {
  const [tags = '', tuples = ''] = axes.split('@')
  const names = tags.split(',')
  const weightAt = names.indexOf('wght')
  const italAt = names.indexOf('ital')
  const weights = new Set<number>()
  let italic = false
  let range: [number, number] | null = null
  for (const tuple of tuples.split(';').filter(Boolean)) {
    const values = tuple.split(',')
    const weight = weightAt === -1 ? undefined : values[weightAt]
    if (weight?.includes('..')) {
      const [from, to] = weight.split('..').map(Number)
      range = [from!, to!]
    } else if (weight) {
      weights.add(Number(weight))
    }
    if (italAt !== -1 && values[italAt] === '1') {
      italic = true
    }
  }
  if (font?.a) {
    return { family: name, weights: range ?? (weights.size > 0 ? [Math.min(...weights), Math.max(...weights)] : [...font.a]), italic }
  }
  const picked = range ? (font?.w ?? []).filter(weight => weight >= range[0] && weight <= range[1]) : [...weights]
  return { family: name, weights: picked.length > 0 ? picked.toSorted((a, b) => a - b) : [font?.w.includes(400) ? 400 : font?.w[0] ?? 400], italic }
}

// the other way: what Google Fonts is asked for
export function specOf (choice: FontChoice, font: GoogleFont | undefined): string {
  const italic = choice.italic && !!font?.i
  const weights = font?.a ? [`${choice.weights[0]}..${choice.weights.at(-1)}`] : choice.weights.map(String)
  // one ordinary weight, no italics: the name alone
  if (!italic && !font?.a && weights.length === 1 && weights[0] === '400') {
    return choice.family
  }
  if (italic) {
    return `${choice.family}:ital,wght@${[...weights.map(weight => `0,${weight}`), ...weights.map(weight => `1,${weight}`)].join(';')}`
  }
  return `${choice.family}:wght@${weights.join(';')}`
}
