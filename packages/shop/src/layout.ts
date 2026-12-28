import type { ShopDepartment, ShopDepartmentSize, ShopDocument, ShopText } from './types'

// The shopping centre's scheme, built from the list of departments: the
// client never draws it. Every floor is the same plan - W x D, the atrium
// with its escalator in the middle, a corridor across - with a back row and
// a front row of departments, each row split around the atrium. A bigger
// department takes more of its row.
//
// Floors: a department that names one goes there; the rest fill the floors
// in the list's order, about four to a floor.

export const PLAN = { width: 100, depth: 60 } as const
export const ATRIUM = { x: 40, y: 22, w: 20, d: 16 } as const
const ROW_DEPTH = 26
const SIDE_WIDTH = 38
const GAP = 1.6
const PER_FLOOR = 4
const MAX_PER_FLOOR = 6

const WEIGHT: Record<ShopDepartmentSize, number> = { small: 1, medium: 1.5, large: 2.2 }

export interface PlacedDepartment {
  department: ShopDepartment
  x: number
  y: number
  w: number
  d: number
}

export interface PlacedFloor {
  index: number
  name?: ShopText
  departments: PlacedDepartment[]
}

// A department's size when the client has not set it: by how much it sells.
export function departmentSize (department: ShopDepartment, shop: ShopDocument): ShopDepartmentSize {
  if (department.size !== undefined) {
    return department.size
  }
  if (department.service) {
    return 'small'
  }
  const count = shop.products.filter(product => product.department === department.id).length
  return count >= 8 ? 'large' : (count >= 4 ? 'medium' : 'small')
}

function floorsOf (shop: ShopDocument): ShopDepartment[][] {
  const departments = shop.departments
  const fixed = departments.filter(department => department.floor && department.floor > 0)
  const free = departments.filter(department => !(department.floor && department.floor > 0))
  const autoFloors = Math.max(1, Math.ceil(departments.length / PER_FLOOR))
  const count = Math.max(autoFloors, ...fixed.map(department => department.floor!), shop.floors?.length ?? 0)
  const floors: ShopDepartment[][] = Array.from({ length: count }, () => [])
  for (const department of fixed) {
    floors[department.floor! - 1]!.push(department)
  }
  // the rest, in order, onto the emptiest floor from the bottom up
  for (const department of free) {
    const target = floors.findIndex(floor => floor.length < PER_FLOOR)
    const index = target === -1
      ? floors.reduce((best, floor, i) => (floor.length < floors[best]!.length ? i : best), 0)
      : target
    floors[index]!.push(department)
  }
  // a floor over-full of departments that asked for it: the extra ones go up
  for (let i = 0; i < floors.length; i++) {
    while (floors[i]!.length > MAX_PER_FLOOR) {
      if (!floors[i + 1]) {
        floors.push([])
      }
      floors[i + 1]!.unshift(floors[i]!.pop()!)
    }
  }
  return floors
}

// One side of a row (left or right of the atrium): its departments share
// the side's width by their weight.
function placeSide (list: ShopDepartment[], shop: ShopDocument, x0: number, y0: number): PlacedDepartment[] {
  const weights = list.map(department => WEIGHT[departmentSize(department, shop)])
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  const free = SIDE_WIDTH - GAP * (list.length - 1)
  let x = x0
  return list.map((department, index) => {
    const w = free * weights[index]! / total
    const placed = { department, x, y: y0, w, d: ROW_DEPTH }
    x += w + GAP
    return placed
  })
}

function placeFloor (list: ShopDepartment[], shop: ShopDocument): PlacedDepartment[] {
  const back = list.slice(0, Math.ceil(list.length / 2))
  const front = list.slice(back.length)
  const row = (departments: ShopDepartment[], y: number) => {
    const left = departments.slice(0, Math.ceil(departments.length / 2))
    const right = departments.slice(left.length)
    return [
      ...placeSide(left, shop, 0, y),
      ...placeSide(right, shop, PLAN.width - SIDE_WIDTH, y),
    ]
  }
  return [...row(back, 0), ...row(front, PLAN.depth - ROW_DEPTH)]
}

export function layoutShop (shop: ShopDocument): PlacedFloor[] {
  return floorsOf(shop).map((list, index) => ({
    index,
    name: shop.floors?.[index]?.name,
    departments: placeFloor(list, shop),
  }))
}

// Which floor a department ended up on (0-based), -1 if none.
export function floorOfDepartment (floors: PlacedFloor[], id: string): number {
  return floors.findIndex(floor => floor.departments.some(placed => placed.department.id === id))
}
