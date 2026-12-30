import { NEON_PALETTE } from '@/configs/neon-palette'

// The menu's game is a night scene in «Неон»'s own lights (as the Верф's
// door and the Стапель are, views/ShipsView.vue): the scene and its popup
// (teleported out of the scene by v-dialog) both wear these.
const light = (key: string) => NEON_PALETTE[key] ?? NEON_PALETTE.blue!

export const menuGameStyle: Record<string, string> = {
  '--mg-deep': light('homefone'),
  '--mg-bg': light('main-background'),
  '--mg-ink': light('black'),
  '--mg-primary': light('primary'),
  '--mg-glow': light('blue'),
  '--mg-special': light('special'),
  '--mg-grey': light('grey'),
  '--mg-muted': light('dark-grey'),
  '--mg-line': light('bright-grey'),
  '--mg-panel': light('light-grey-1'),
  '--mg-green': light('light-green'),
}
