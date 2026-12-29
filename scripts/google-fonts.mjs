// The list of Google Fonts the Verf offers (src/configs/google-fonts.json):
// every family with its category, weights (or the weight axis), whether it
// has italics and Cyrillic, most popular first. Read from Google Fonts'
// public catalogue - no key. Run now and then: pnpm fonts:update
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const OUT = fileURLToPath(new URL('../src/configs/google-fonts.json', import.meta.url))
const CATEGORY = { 'Sans Serif': 'sans', 'Serif': 'serif', 'Display': 'display', 'Handwriting': 'hand', 'Monospace': 'mono' }

const response = await fetch('https://fonts.google.com/metadata/fonts')
if (!response.ok) {
  throw new Error(`Google Fonts answered ${response.status}`)
}
// the answer starts with an anti-JSON-hijacking prefix
const data = JSON.parse((await response.text()).replace(/^\)\]\}'\s*/, ''))

const fonts = data.familyMetadataList
  .filter(item => item.isOpenSource !== false && !item.isBrandFont)
  .toSorted((a, b) => (a.popularity ?? 1e9) - (b.popularity ?? 1e9))
  .map(item => {
    const styles = Object.keys(item.fonts)
    const weights = [...new Set(styles.map(style => Number.parseInt(style, 10)))].toSorted((a, b) => a - b)
    const axis = item.axes?.find(axis => axis.tag === 'wght')
    const entry = { f: item.family, c: CATEGORY[item.category] ?? 'sans', w: weights }
    if (axis) {
      entry.a = [axis.min, axis.max]
    }
    if (styles.some(style => style.endsWith('i'))) {
      entry.i = 1
    }
    if (item.subsets?.includes('cyrillic')) {
      entry.cy = 1
    }
    return entry
  })

await writeFile(OUT, `${JSON.stringify(fonts)}\n`)
process.stdout.write(`google-fonts.json: ${fonts.length} families, ${fonts.filter(font => font.cy).length} with Cyrillic\n`)
