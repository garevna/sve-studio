// The ship (project) the Верф is working on - the site this preview shows.
// The Верф keeps the choice in localStorage (src/utils/active-ship.ts);
// the content API's worker answers for that ship already, and this side
// needs it for the browser database's name only.
//
// NOTE: OWN_SHIP, SHIP_KEY and the database suffix are shared with
// src/utils/active-ship.ts - keep them so.

export const OWN_SHIP = 'pagewright'
export const SHIP_KEY = 'pw-ship'

export function activeShipId (): string {
  try {
    return localStorage.getItem(SHIP_KEY) || OWN_SHIP
  } catch {
    return OWN_SHIP
  }
}

export function shipDbSuffix (id = activeShipId()): string {
  return id === OWN_SHIP ? '' : `--${id}`
}

// The Верф switched ship (in this browser, any tab): what is shown here is
// another ship's now.
export function followShipChanges (onChange: () => void) {
  if (typeof addEventListener !== 'function') {
    return
  }
  const started = activeShipId()
  addEventListener('storage', (event: StorageEvent) => {
    if (event.key === SHIP_KEY && (event.newValue || OWN_SHIP) !== started) {
      onChange()
    }
  })
}
