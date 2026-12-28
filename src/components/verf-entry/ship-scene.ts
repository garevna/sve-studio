// The Верф's ship in section as an SVG scene (VerfShip.vue): its decks are
// the floors of the work. `t` is how far it has grown - 0 the flat side
// elevation, a blueprint; 1 the ship, the hull first, then the decks one
// by one from the bottom. A chosen deck slides out towards the viewer like
// a drawer, its rooms (the deck's sections) marked on it.
//
// x along the ship (stern 0 - bow 100), y across (0 the near side, B the
// far one), z up. The view is oblique: the far side goes up and to the
// right, so the decks' tops and bow ends show.

export interface ShipDeck {
  x: [number, number]
  // a colour value (not a palette key: the scene has its own lights)
  color: string
  bridge?: boolean
  label: string
  rooms: string[]
  allowed: boolean
}

export interface ShipState {
  t: number
  selected: number | null
  // per deck, 0..1: how far it is pulled out, how bright it is
  pull: number[]
  op: number[]
  // seconds, for the sea
  time: number
  // a narrow stage: bigger letters, no room names
  compact: boolean
}

export interface ShipColors {
  hull: string
  fill: string
  sea: string
  ink: string
  halo: string
  line: string
}

const B = 22
const DECK_H = 9
const GAP = 1.3
const DX = Math.cos(Math.PI / 5.4) * 0.6
const DY = Math.sin(Math.PI / 5.4) * 0.6
const WATER = 8
// the hull's side profile (x, z), stern to bow along the bottom
const HULL: [number, number][] = [[-1, 41], [0, 24], [4, 10], [12, 1], [22, -3.5], [76, -3.5], [90, 4], [99, 18], [107, 42.5]]

// minX, minY, width, height: everything the ship may cover, a deck pulled
// out included, so the view never jumps
export const SHIP_VIEW: [number, number, number, number] = [-16, -71, 144, 80]
// the growing time, seconds
export const SHIP_GROW_SECONDS = 1.8

const zOf = (k: number) => k * (DECK_H + GAP)
type Point = [number, number]
const P = (x: number, y: number, z: number, g: number): Point => [x + y * DX * g, -z - y * DY * g]
const pts = (list: Point[]) => list.map(([a, b]) => `${a.toFixed(2)},${b.toFixed(2)}`).join(' ')
export const shipEase = (v: number) => (v < 0.5 ? 2 * v * v : 1 - (-2 * v + 2) ** 2 / 2)
const clamp = (v: number) => Math.max(0, Math.min(1, v))
const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function face (points: Point[], color: string, fillOp: number, strokeOp: number, width = 0.32, glow = false): string {
  return `<polygon points="${pts(points)}" style="fill:${color};stroke:${color}" fill-opacity="${fillOp.toFixed(3)}" stroke-opacity="${strokeOp.toFixed(3)}" stroke-width="${width}" stroke-linejoin="round"${glow ? ' filter="url(#pw-ship-glow)"' : ''}/>`
}

// A deck as a glass box: the far side and the stern end seen through it.
function box ([x0, x1]: [number, number], [y0, y1]: [number, number], [z0, z1]: [number, number], g: number, color: string, op: number, lit: boolean): string {
  const c = (x: number, y: number, z: number) => P(x, y, z, g)
  return [
    face([c(x0, y1, z0), c(x1, y1, z0), c(x1, y1, z1), c(x0, y1, z1)], color, 0.05 * op, 0.35 * op),
    face([c(x0, y0, z0), c(x0, y1, z0), c(x0, y1, z1), c(x0, y0, z1)], color, 0.05 * op, 0.3 * op),
    face([c(x0, y0, z0), c(x1, y0, z0), c(x1, y1, z0), c(x0, y1, z0)], color, (lit ? 0.2 : 0.1) * op, 0.5 * op),
    face([c(x0, y0, z1), c(x1, y0, z1), c(x1, y1, z1), c(x0, y1, z1)], color, (lit ? 0.16 : 0.07) * op, 0.75 * op, 0.32, lit),
    face([c(x1, y0, z0), c(x1, y1, z0), c(x1, y1, z1), c(x1, y0, z1)], color, 0.1 * op, 0.7 * op, 0.32, lit),
    face([c(x0, y0, z0), c(x1, y0, z0), c(x1, y0, z1), c(x0, y0, z1)], color, (lit ? 0.18 : 0.09) * op, 0.95 * op, lit ? 0.45 : 0.34, lit),
  ].join('')
}

function label (x: number, y: number, text: string, size: number, op: number, colors: ShipColors, anchor: 'start' | 'middle' = 'start', weight = 600): string {
  return `<text x="${x.toFixed(2)}" y="${y.toFixed(2)}" font-size="${size.toFixed(2)}" font-weight="${weight}" text-anchor="${anchor}" style="fill:${colors.ink};stroke:${colors.halo}" stroke-width="${(size * 0.28).toFixed(2)}" stroke-opacity=".85" paint-order="stroke" opacity="${op.toFixed(3)}">${escape(text)}</text>`
}

export function renderShip (decks: ShipDeck[], state: ShipState, colors: ShipColors): string {
  const g = shipEase(clamp(state.t / 0.7))
  const fs = state.compact ? 3.6 : 2.9
  const parts: string[] = []

  // the sea: lines at the waterline, moving a little
  for (let i = 0; i < 4; i++) {
    const z = WATER - i * 2.2
    const shift = (state.time * (0.6 + i * 0.25)) % 12
    const line: Point[] = []
    for (let x = -14; x <= 128; x += 3) {
      line.push(P(x, 0, z + Math.sin((x + shift * 3) / 6) * 0.45 * g, g))
    }
    parts.push(`<polyline points="${pts(line)}" fill="none" style="stroke:${colors.sea}" stroke-width=".25" stroke-opacity="${(0.42 - i * 0.08).toFixed(2)}"${i ? ' stroke-dasharray="2 2.5"' : ''}/>`)
  }

  // the hull: the far wall whole, the near one cut away to a rim
  parts.push(`<polygon points="${pts(HULL.map(([x, z]) => P(x, B, z, g)))}" style="fill:${colors.fill};stroke:${colors.hull}" fill-opacity="${(0.08 * g).toFixed(3)}" stroke-opacity="${(0.45 * g).toFixed(3)}" stroke-width=".3"/>`)
  for (let i = 0; i < HULL.length; i += 2) {
    const [x, z] = HULL[i]!
    const [ax, ay] = P(x, 0, z, g)
    const [bx, by] = P(x, B, z, g)
    parts.push(`<line x1="${ax.toFixed(2)}" y1="${ay.toFixed(2)}" x2="${bx.toFixed(2)}" y2="${by.toFixed(2)}" style="stroke:${colors.hull}" stroke-width=".22" stroke-opacity="${(0.4 * g).toFixed(3)}"/>`)
  }

  // the decks, bottom up; the pulled-out one last, over the rest
  const order = decks.map((_, k) => k).toSorted((a, b) => (state.pull[a]! - state.pull[b]!) || (a - b))
  for (const k of order) {
    const deck = decks[k]!
    const gk = shipEase(clamp((state.t - 0.1 - k * 0.08) / 0.5))
    const op = state.op[k]! * (0.25 + 0.75 * gk) * (deck.allowed ? 1 : 0.4)
    const pull = state.pull[k]! * 13
    const z0 = zOf(k)
    const z1 = z0 + (deck.bridge ? DECK_H + 3 : DECK_H)
    const y0 = (deck.bridge ? 3 : 0.6) - pull
    const y1 = (deck.bridge ? B - 3 : B - 0.6) - pull
    const lit = state.selected === k
    let d = `<g data-deck="${k}" style="cursor:${deck.allowed ? 'pointer' : 'not-allowed'}">`
    // the blueprint: outlines only; then the glass box
    d += gk < 0.02
      ? `<polygon points="${pts([P(deck.x[0], 0, z0, 0), P(deck.x[1], 0, z0, 0), P(deck.x[1], 0, z1, 0), P(deck.x[0], 0, z1, 0)])}" fill="transparent" style="stroke:${deck.color}" stroke-width=".3" stroke-dasharray="1.2 .8" stroke-opacity=".8"/>`
      : box(deck.x, [y0, y1], [z0, z1], gk, deck.color, op, lit)
    if (deck.bridge && gk > 0.02) {
      // the wheelhouse's windows, a mast with a light
      for (let w = 0; w < 6; w++) {
        const wx = deck.x[0] + 3 + w * 5.8
        d += face([P(wx, y0, z0 + 6.5, gk), P(wx + 4, y0, z0 + 6.5, gk), P(wx + 4, y0, z0 + 9.6, gk), P(wx, y0, z0 + 9.6, gk)], deck.color, 0.28 * op, 0.8 * op, 0.2)
      }
      const [m0x, m0y] = P(44, 11 - pull, z1, gk)
      const [m1x, m1y] = P(44, 11 - pull, z1 + 12 * gk, gk)
      d += `<line x1="${m0x.toFixed(2)}" y1="${m0y.toFixed(2)}" x2="${m1x.toFixed(2)}" y2="${m1y.toFixed(2)}" style="stroke:${deck.color}" stroke-width=".35" stroke-opacity="${op.toFixed(3)}"/>`
      d += `<circle cx="${m1x.toFixed(2)}" cy="${m1y.toFixed(2)}" r=".9" style="fill:${deck.color}" opacity="${op.toFixed(3)}" class="pw-ship__light"/>`
    }
    // the rooms of the pulled-out deck: walls on its floor, names on its side
    const open = lit && state.pull[k]! > 0.6 && deck.allowed && deck.rooms.length > 0
    if (open) {
      const n = deck.rooms.length
      const span = deck.x[1] - deck.x[0]
      for (let r = 1; r < n; r++) {
        const rx = deck.x[0] + (span * r) / n
        d += face([P(rx, y0, z0, gk), P(rx, y1, z0, gk), P(rx, y1, z0 + DECK_H * 0.55, gk), P(rx, y0, z0 + DECK_H * 0.55, gk)], deck.color, 0.08, 0.7, 0.22)
      }
      if (!state.compact) {
        const size = fs * 0.6
        const fits = Math.max(3, Math.floor((span / n) / (size * 0.58)))
        for (let r = 0; r < n; r++) {
          const [lx, ly] = P(deck.x[0] + (span * (r + 0.5)) / n, y0, z0 + 2, gk)
          const word = deck.rooms[r]!
          d += label(lx, ly, word.length > fits ? `${word.slice(0, fits - 1)}…` : word, size, clamp((state.pull[k]! - 0.6) / 0.4), colors, 'middle', 500)
        }
      }
    }
    // the deck's name on its near side
    if (!(open && !state.compact)) {
      const [nx, ny] = P(deck.x[0] + 2, y0, z0 + (deck.bridge ? 3.3 : DECK_H * 0.42), gk)
      d += label(nx, ny, deck.label, fs, Math.max(0.35, op), colors)
    }
    d += '</g>'
    parts.push(d)
  }

  // the near rim of the hull, over the decks
  const blueprint = g < 0.02
  parts.push(`<polyline points="${pts(HULL.map(([x, z]) => P(x, 0, z, g)))}" fill="none" style="stroke:${colors.hull}" stroke-width="${blueprint ? 0.4 : 0.5}" stroke-opacity=".95"${blueprint ? ' stroke-dasharray="1.6 .9"' : ' filter="url(#pw-ship-glow)"'}/>`)
  // the blueprint's dimension line, fading as the ship grows
  if (g < 0.98) {
    const [ax, ay] = P(0, 0, -9, g)
    const [bx] = P(100, 0, -9, g)
    parts.push(`<line x1="${ax.toFixed(2)}" y1="${ay.toFixed(2)}" x2="${bx.toFixed(2)}" y2="${ay.toFixed(2)}" style="stroke:${colors.line}" stroke-width=".2" opacity="${(1 - g).toFixed(3)}"/>`)
  }
  return parts.join('')
}

export const SHIP_DEFS = `<defs><filter id="pw-ship-glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation=".55" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`
