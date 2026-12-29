// The ship (project) this tab works on.
//
// Every ship is a site of its own: its pages, settings and pictures live
// apart in the browser (service-worker/content-api-sw.ts keeps one content
// store per ship, src/db/worker.ts one draft database per ship). Pagewright -
// the owner's own site - is the one ship whose saves also go into the repo's
// content/ folder in dev; a client's ship never touches it.
//
// The content API's service worker knows which ship is current (it answers
// every tab of this browser). A tab learns it once, at start
// (app/plugins/01.content-api.client.ts), and keeps it for its whole life:
// a tab that switched ship in the middle of things would save into the
// wrong one. The choice is mirrored in localStorage, so that the other tabs
// hear of a switch (followShipChanges) and the site's preview, which has no
// worker of its own to ask, can read it (site/src/utils/active-ship.ts).
//
// NOTE: OWN_SHIP, SHIP_KEY and the database suffix are shared with
// site/src/utils/active-ship.ts and service-worker/ships.ts - keep them so.

export const OWN_SHIP = 'pagewright'
export const SHIP_KEY = 'pw-ship'
// Said after the reload that followed another tab's switch.
export const SHIP_FOLLOWED = 'pw-ship-followed'

export interface ActiveShip {
  id: string
  // the template it was built from (content/templates/<template>/); none for Pagewright
  template?: string
  name?: string
}

let active: ActiveShip = { id: OWN_SHIP }
// Only the in-browser content API keeps ships; with a real server, or none,
// there is Pagewright alone.
let shipsHere = false

export function setShipsAvailable (value: boolean) {
  shipsHere = value
}

export function shipsAvailable (): boolean {
  return shipsHere
}

export function setActiveShip (ship: ActiveShip) {
  active = ship
}

export function activeShip (): ActiveShip {
  return active
}

export function onOwnShip (): boolean {
  return active.id === OWN_SHIP
}

// Dev saves that also write a file into content/ (the starting content, the
// repo's): only Pagewright's - a client's ship lives in the browser alone.
export function writesContentFolder (): boolean {
  return import.meta.env.DEV && onOwnShip()
}

// The draft database's name for this ship: Pagewright's keeps the name it
// always had.
export function shipDbSuffix (id = active.id): string {
  return id === OWN_SHIP ? '' : `--${id}`
}

export function mirrorShip (id: string) {
  try {
    if (localStorage.getItem(SHIP_KEY) !== id) {
      localStorage.setItem(SHIP_KEY, id)
    }
  } catch {
    // Storage blocked: the other tabs will not hear of it - each still
    // keeps the ship it started with.
  }
}

// Another tab switched ship: this one may not go on saving into the old one.
export function followShipChanges (onChange: (id: string) => void) {
  addEventListener('storage', (event: StorageEvent) => {
    if (event.key === SHIP_KEY && event.newValue && event.newValue !== active.id) {
      onChange(event.newValue)
    }
  })
}
