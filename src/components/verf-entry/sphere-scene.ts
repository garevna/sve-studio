// The sphere of panels (VerfSphere.vue): the visitor stands at its centre,
// the panels hang on its inner wall, one every `step` degrees round the
// equator. CSS places each panel (panelTransform); the sphere's own lines
// - meridians, parallels, the lit belts - are drawn on a canvas with the
// same geometry (drawSphere), so the grid turns together with the panels.

export interface SphereView {
  width: number
  height: number
  // the eye's distance (CSS perspective), px; the sphere's radius equals it
  eye: number
  // where the eye looks, degrees: a panel at `step * i` faces it at yaw = step * i
  yaw: number
  // the eye a little below the panels: the ring curves
  pitch: number
}

// one panel on the sphere
export interface SpherePanel {
  id: string
  icon: string
  // a palette key («Неон»): its edge and light
  color: string
  title: string
  about: string
  state?: string
  stateIcon?: string
  badge?: string
}

export interface SphereColors {
  line: string
  belt: string
}

const RAD = Math.PI / 180

// -180..180
export function wrapAngle (a: number): number {
  return ((a % 360) + 540) % 360 - 180
}

// a panel `a` degrees from where the eye looks
export function panelTransform (a: number, view: SphereView): string {
  return `translateZ(${view.eye}px) rotateX(${view.pitch}deg) rotateY(${-a}deg) translateZ(${-view.eye}px)`
}

// a point of the sphere on the screen, as CSS puts the panels:
// translateZ(eye) rotateX(pitch) rotateY(a) translateZ(-R)
function project (lat: number, lon: number, view: SphereView): [number, number] | null {
  const r = view.eye
  const a = (lon - view.yaw) * RAD
  const l = lat * RAD
  const p = view.pitch * RAD
  const x = r * Math.cos(l) * Math.sin(a)
  const y = -r * Math.sin(l)
  const z = -r * Math.cos(l) * Math.cos(a)
  const y2 = y * Math.cos(p) - z * Math.sin(p)
  const depth = -(y * Math.sin(p) + z * Math.cos(p))
  if (depth < 30) {
    return null
  }
  return [view.width / 2 + x * view.eye / depth, view.height / 2 + y2 * view.eye / depth]
}

function line (context: CanvasRenderingContext2D, points: ([number, number] | null)[]) {
  context.beginPath()
  let pen = false
  for (const point of points) {
    if (!point) {
      pen = false
      continue
    }
    if (pen) {
      context.lineTo(point[0], point[1])
    } else {
      context.moveTo(point[0], point[1])
    }
    pen = true
  }
  context.stroke()
}

// "#7C6CFF" + 0.2 -> "rgba(124,108,255,0.2)"
function withAlpha (hex: string, alpha: number): string {
  const value = Number.parseInt(hex.replace('#', '').slice(0, 6), 16)
  return `rgba(${(value >> 16) & 255},${(value >> 8) & 255},${value & 255},${alpha})`
}

export function drawSphere (context: CanvasRenderingContext2D, view: SphereView, colors: SphereColors, offset: number) {
  context.clearRect(0, 0, view.width, view.height)
  context.shadowBlur = 0
  context.lineWidth = 1
  context.strokeStyle = withAlpha(colors.line, 0.16)
  for (let lon = 0; lon < 360; lon += 15) {
    const points = []
    for (let lat = -80; lat <= 80; lat += 4) {
      points.push(project(lat, lon + offset, view))
    }
    line(context, points)
  }
  for (let lat = -75; lat <= 75; lat += 15) {
    if (lat === 0) {
      continue
    }
    context.strokeStyle = withAlpha(colors.line, 0.2 - Math.abs(lat) / 600)
    const points = []
    for (let lon = 0; lon <= 360; lon += 3) {
      points.push(project(lat, lon, view))
    }
    line(context, points)
  }
  // the panels' belt and the floor's, lit
  context.shadowColor = colors.belt
  context.shadowBlur = 12
  context.lineWidth = 1.5
  for (const [lat, alpha] of [[0, 0.5], [-38, 0.35]] as const) {
    context.strokeStyle = withAlpha(colors.belt, alpha)
    const points = []
    for (let lon = 0; lon <= 360; lon += 2) {
      points.push(project(lat, lon, view))
    }
    line(context, points)
  }
  context.shadowBlur = 0
}
