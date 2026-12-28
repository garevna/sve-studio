import type { PlacedFloor } from './layout'
import { ATRIUM, PLAN } from './layout'

// The shopping centre as an SVG scene: from the flat plan of one floor to
// the whole building in isometry, floor by floor. `t` is how far it has
// grown (0 - the plan seen from above, 1 - the building); every floor has
// its own lift (pushed up out of the way) and opacity, eased by the caller.
//
// Two looks: 'holo' - a hologram over a projector's grid, for «Неон»;
// 'model' - a white architect's model, for a light site. Colours are the
// palette's variables, so the scene follows the site's scheme by itself.

export type MallLook = 'holo' | 'model'

export interface MallFloorState { lift: number, op: number }

export interface MallSceneState {
  t: number
  floor: number
  department: string | null
  floors: MallFloorState[]
  // the label size, in the scene's units
  fontSize: number
}

interface LookStyle {
  top: number
  side: number
  shade: [number, number]
  stroke: string | null
  strokeOp: number
  slab: string
  slabOp: number
  line: string
  ink: string
  halo: string
  accent: string
  glow: boolean
}

const LOOKS: Record<MallLook, LookStyle> = {
  holo: { top: 0.26, side: 0.12, shade: [0, 0], stroke: null, strokeOp: 0.95, slab: 'var(--primary)', slabOp: 0.1, line: 'var(--neon-glow, var(--blue))', ink: 'var(--black)', halo: 'var(--homefone)', accent: 'var(--neon-glow, var(--blue))', glow: true },
  model: { top: 0.5, side: 0.9, shade: [0.12, 0.28], stroke: 'var(--dark-grey)', strokeOp: 0.35, slab: 'var(--white)', slabOp: 0.92, line: 'var(--grey)', ink: 'var(--black)', halo: 'var(--white)', accent: 'var(--primary)', glow: false },
}

export const MALL_DIM = { stride: 30, wall: 9, slab: 1.6, lift: 34 } as const
const COS = Math.cos(Math.PI / 6)
const SIN = 0.5

const clamp = (value: number) => Math.max(0, Math.min(1, value))
export const mallEase = (value: number) => (value < 0.5 ? 2 * value * value : 1 - (-2 * value + 2) ** 2 / 2)
// how far floor k has risen out of the plate
export const mallRise = (t: number, k: number) => clamp((t - k * 0.14) / 0.72)

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export interface MallScene {
  markup: string
  // minX, minY, width, height of everything drawn
  box: [number, number, number, number]
}

export function renderMall (floors: PlacedFloor[], state: MallSceneState, look: MallLook, label: (id: string) => string): MallScene {
  const L = LOOKS[look]
  const { t } = state
  const W = PLAN.width
  const D = PLAN.depth
  const bounds = [Infinity, Infinity, -Infinity, -Infinity]
  const proj = (x: number, y: number, z: number): [number, number] => {
    const tx = x - W / 2
    const ty = y - D / 2
    const ix = (tx - ty) * COS
    const iy = (tx + ty) * SIN - z
    const p: [number, number] = [tx + (ix - tx) * t, ty + (iy - ty) * t]
    bounds[0] = Math.min(bounds[0]!, p[0])
    bounds[1] = Math.min(bounds[1]!, p[1])
    bounds[2] = Math.max(bounds[2]!, p[0])
    bounds[3] = Math.max(bounds[3]!, p[1])
    return p
  }
  const pts = (list: [number, number][]) => list.map(p => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(' ')
  const box = (x: number, y: number, w: number, d: number, z0: number, h: number) => ({
    top: [proj(x, y, z0 + h), proj(x + w, y, z0 + h), proj(x + w, y + d, z0 + h), proj(x, y + d, z0 + h)],
    left: [proj(x, y + d, z0), proj(x + w, y + d, z0), proj(x + w, y + d, z0 + h), proj(x, y + d, z0 + h)],
    right: [proj(x + w, y, z0), proj(x + w, y + d, z0), proj(x + w, y + d, z0 + h), proj(x + w, y, z0 + h)],
  })

  let out = ''
  let labels = ''
  // the projector's plate (hologram) / the model's shadow on the table
  if (L.glow) {
    let grid = ''
    for (let i = -10; i <= W + 10; i += 10) {
      grid += `<polyline points="${pts([proj(i, -10, -0.5), proj(i, D + 10, -0.5)])}" />`
    }
    for (let j = -10; j <= D + 10; j += 10) {
      grid += `<polyline points="${pts([proj(-10, j, -0.5), proj(W + 10, j, -0.5)])}" />`
    }
    out += `<g fill="none" style="stroke:${L.line}" stroke-width=".18" stroke-opacity="${(0.12 + 0.18 * t).toFixed(3)}">${grid}</g>`
  } else {
    out += `<polygon points="${pts([proj(-4, -4, -0.5), proj(W + 4, -4, -0.5), proj(W + 4, D + 4, -0.5), proj(-4, D + 4, -0.5)])}" style="fill:var(--primary)" fill-opacity="${(0.1 * t).toFixed(3)}" filter="url(#pw-mall-shadow)" />`
  }

  const wall = MALL_DIM.wall * clamp((t - 0.3) / 0.6)
  // the chosen floor last: on top of the others, which fade
  const order = floors.map((_, k) => k).filter(k => k !== state.floor).concat(state.floor)
  for (const k of order) {
    const floor = floors[k]
    const f = state.floors[k]
    if (!floor || !f || f.op < 0.01) {
      continue
    }
    const z0 = k * MALL_DIM.stride * mallRise(t, k) + f.lift
    const chosen = k === state.floor
    let g = ''
    const s = box(0, 0, W, D, z0 - MALL_DIM.slab * t, MALL_DIM.slab * t)
    g += `<polygon data-floor="${k}" points="${pts(s.top)}" style="fill:${L.slab};stroke:${L.line}" fill-opacity="${L.slabOp}" stroke-width=".35" />`
    g += `<polygon data-floor="${k}" points="${pts(s.left)}" style="fill:${L.line}" fill-opacity="${L.glow ? 0.25 : 0.35}" />`
    g += `<polygon data-floor="${k}" points="${pts(s.right)}" style="fill:${L.line}" fill-opacity="${L.glow ? 0.15 : 0.55}" />`
    // the atrium and its escalator
    g += `<polygon data-floor="${k}" points="${pts(box(ATRIUM.x, ATRIUM.y, ATRIUM.w, ATRIUM.d, z0, 0).top)}" fill="none" style="stroke:${L.line}" stroke-width=".35" stroke-dasharray="1.2 1" />`
    for (let i = 1; i < 6; i++) {
      const y = ATRIUM.y + 3 + i * 1.8
      g += `<polyline points="${pts([proj(ATRIUM.x + 6, y, z0), proj(ATRIUM.x + 14, y, z0)])}" style="stroke:${L.line}" stroke-width=".3" />`
    }
    const placed = floor.departments.toSorted((p, q) => (p.x + p.y + (p.w + p.d) / 2) - (q.x + q.y + (q.w + q.d) / 2))
    for (const item of placed) {
      const id = item.department.id
      const color = `var(--${item.department.color})`
      const on = state.department === id
      const height = wall * (on ? 1.35 : 1)
      const b = box(item.x + 0.8, item.y + 0.8, item.w - 1.6, item.d - 1.6, z0, height)
      const stroke = L.stroke ?? color
      const sw = on ? 0.7 : 0.35
      g += `<g data-department="${escape(id)}" data-floor="${k}" class="pw-mall__dept">`
      g += `<polygon points="${pts(b.left)}" style="fill:${color};stroke:${stroke}" fill-opacity="${L.side}" stroke-opacity="${L.strokeOp}" stroke-width="${sw}" />`
      if (L.shade[0]) {
        g += `<polygon points="${pts(b.left)}" style="fill:var(--primary)" fill-opacity="${L.shade[0]}" />`
      }
      g += `<polygon points="${pts(b.right)}" style="fill:${color};stroke:${stroke}" fill-opacity="${L.side}" stroke-opacity="${L.strokeOp}" stroke-width="${sw}" />`
      if (L.shade[1]) {
        g += `<polygon points="${pts(b.right)}" style="fill:var(--primary)" fill-opacity="${L.shade[1]}" />`
      }
      const topStroke = on && !L.glow ? L.accent : stroke
      g += `<polygon${on ? ' class="pw-mall__pulse"' : ''} points="${pts(b.top)}" style="fill:${color};stroke:${topStroke}" fill-opacity="${on ? Math.min(1, L.top + 0.3) : L.top}" stroke-opacity="${on ? 1 : L.strokeOp}" stroke-width="${on ? 0.9 : sw}" />`
      g += '</g>'
      if (chosen) {
        const c = proj(item.x + item.w / 2, item.y + item.d / 2, z0 + height)
        const size = state.fontSize * (on ? 1.08 : 1)
        labels += `<text x="${c[0].toFixed(2)}" y="${(c[1] + size / 3).toFixed(2)}" text-anchor="middle" font-size="${size.toFixed(2)}" font-weight="${on ? 700 : 500}" style="fill:${L.ink};stroke:${L.halo}" stroke-width="${(size * 0.27).toFixed(2)}" paint-order="stroke" stroke-linejoin="round" opacity="${f.op.toFixed(2)}" data-department="${escape(id)}">${escape(label(id))}</text>`
      }
    }
    // the floor's number, at its front corner
    if (t > 0.05) {
      const n = proj(-4, D + 2, z0)
      labels += `<text x="${n[0].toFixed(2)}" y="${n[1].toFixed(2)}" text-anchor="middle" font-size="${(state.fontSize * 1.35).toFixed(2)}" font-weight="700" style="fill:${chosen ? L.accent : L.ink}" opacity="${(f.op * clamp(t * 2)).toFixed(2)}" data-floor="${k}">${k + 1}</text>`
    }
    out += `<g opacity="${f.op.toFixed(3)}"${L.glow ? ' filter="url(#pw-mall-glow)"' : ''}>${g}</g>`
  }
  return {
    markup: out + labels,
    box: [bounds[0]!, bounds[1]!, bounds[2]! - bounds[0]!, bounds[3]! - bounds[1]!],
  }
}
