// The page last opened in the page editor, remembered in this browser - the
// start screen offers to go straight back to it. One per ship: another
// ship's page is not this ship's to go back to.
import { activeShip, shipDbSuffix } from '@/utils/active-ship'

const key = () => `sve-last-edited-page${shipDbSuffix(activeShip().id)}`

export function rememberEditedPage (pageId: string) {
  try {
    localStorage.setItem(key(), pageId)
  } catch {
    // not remembered - nothing else depends on it
  }
}

export function lastEditedPage (): string | null {
  try {
    return localStorage.getItem(key())
  } catch {
    return null
  }
}
