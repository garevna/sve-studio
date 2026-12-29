<script setup lang="ts">
  import type { SphereColors, SpherePanel, SphereView } from './sphere-scene'
  import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
  import { t } from '@/i18n'
  import { drawSphere, panelTransform, wrapAngle } from './sphere-scene'

  // A section's parts as glass panels on the inner wall of a sphere, the
  // visitor at its centre (sphere-scene.ts): dragged (a finger, the mouse),
  // flung, turned by the wheel or the arrows, they go round and settle with
  // one panel facing the eye. The side ones come in and go out at an
  // angle; the sphere's lines turn with them. A side panel touched comes
  // to the front; the front one opens (`open`). Each panel shows its state
  // (the `preview` slot), so nothing needs opening just to be checked.

  const props = defineProps<{
    panels: SpherePanel[]
    label: string
    // palette key -> colour
    light: (key: string) => string
    colors: SphereColors
  }>()
  const emit = defineEmits<{ open: [id: string] }>()
  // the panel facing the eye (kept by the page: back from a panel, it faces it)
  const front = defineModel<string | null>('front', { default: null })

  const scene = ref<HTMLElement | null>(null)
  const canvas = ref<HTMLCanvasElement | null>(null)
  const items = ref<HTMLElement[]>([])
  const frontIndex = ref(0)
  const walked = ref(false)
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches

  const count = computed(() => props.panels.length)
  // all round the sphere when there are enough panels; a few stand in an arc
  const closed = computed(() => count.value >= 6)
  const step = computed(() => (closed.value ? 360 / count.value : 60))

  // the moving state lives outside Vue's reactivity: it changes every frame
  const view: SphereView = { width: 0, height: 0, eye: 600, yaw: 0, pitch: -7 }
  let target: number | null = null
  let context: CanvasRenderingContext2D | null = null

  function angleOf (index: number) {
    const a = index * step.value - view.yaw
    return closed.value ? wrapAngle(a) : a
  }
  function nearest () {
    const k = Math.round(view.yaw / step.value)
    return closed.value ? ((k % count.value) + count.value) % count.value : Math.max(0, Math.min(count.value - 1, k))
  }
  function settleOn (yaw: number) {
    const k = Math.round(yaw / step.value)
    return (closed.value ? k : Math.max(0, Math.min(count.value - 1, k))) * step.value
  }

  function size () {
    const box = scene.value
    if (!box) {
      return
    }
    view.width = box.clientWidth
    view.height = box.clientHeight
    const phone = view.width < 600
    view.eye = phone ? view.width * 0.92 : Math.min(view.width * 0.42, 620)
    box.style.setProperty('--sphere-eye', `${view.eye}px`)
    box.style.setProperty('--sphere-w', `${phone ? Math.min(view.width * 0.72, 300) : Math.min(350, view.width * 0.28)}px`)
    box.style.setProperty('--sphere-h', `${phone ? Math.min(view.height * 0.56, 400) : Math.min(430, view.height * 0.6)}px`)
    if (canvas.value) {
      const ratio = globalThis.devicePixelRatio || 1
      canvas.value.width = view.width * ratio
      canvas.value.height = view.height * ratio
      context = canvas.value.getContext('2d')
      context?.setTransform(ratio, 0, 0, ratio, 0, 0)
    }
  }

  function place () {
    const at = nearest()
    if (at !== frontIndex.value) {
      frontIndex.value = at
    }
    for (const [index, element] of items.value.entries()) {
      const a = angleOf(index)
      const shown = Math.abs(a) < 78
      element.style.visibility = shown ? 'visible' : 'hidden'
      if (!shown) {
        continue
      }
      element.style.opacity = String(Math.max(0, Math.min(1, (78 - Math.abs(a)) / 26)))
      element.style.transform = panelTransform(a, view)
    }
    if (context) {
      drawSphere(context, view, props.colors, step.value / 2)
    }
  }

  let frame = 0
  function kick () {
    if (!frame) {
      frame = requestAnimationFrame(tick)
    }
  }
  function tick () {
    frame = 0
    if (target !== null && !dragging) {
      const left = target - view.yaw
      if (reduced || Math.abs(left) < 0.05) {
        view.yaw = target
        target = null
      } else {
        view.yaw += left * 0.12
      }
    }
    place()
    if (target !== null && !dragging) {
      frame = requestAnimationFrame(tick)
    }
  }

  // ---- turning ----
  function goTo (index: number) {
    const now = target ?? view.yaw
    target = closed.value ? now + wrapAngle(index * step.value - now) : index * step.value
    walked.value = true
    kick()
  }
  function goStep (k: number) {
    walked.value = true
    target = settleOn((target ?? view.yaw) + k * step.value)
    kick()
  }

  let dragging = false
  let moved = false
  let startX = 0
  let startYaw = 0
  let samples: [number, number][] = []
  const degreesPerPixel = () => step.value / (view.width < 600 ? view.width * 0.62 : Math.min(view.width * 0.32, 420))

  function down (event: PointerEvent) {
    if (event.button !== 0) {
      return
    }
    dragging = true
    moved = false
    target = null
    startX = event.clientX
    startYaw = view.yaw
    samples = [[performance.now(), event.clientX]]
  }
  function move (event: PointerEvent) {
    if (!dragging) {
      return
    }
    const dx = event.clientX - startX
    if (!moved && Math.abs(dx) > 5) {
      moved = true
      scene.value?.setPointerCapture(event.pointerId)
      scene.value?.classList.add('verf-sphere--dragging')
    }
    if (!moved) {
      return
    }
    let yaw = startYaw - dx * degreesPerPixel()
    if (!closed.value) {
      // a little give past the ends
      const end = (count.value - 1) * step.value
      yaw = yaw < 0 ? yaw * 0.35 : (yaw > end ? end + (yaw - end) * 0.35 : yaw)
    }
    view.yaw = yaw
    samples.push([performance.now(), event.clientX])
    if (samples.length > 6) {
      samples.shift()
    }
    walked.value = true
    kick()
  }
  function up () {
    if (!dragging) {
      return
    }
    dragging = false
    scene.value?.classList.remove('verf-sphere--dragging')
    if (!moved) {
      return
    }
    const [t0, x0] = samples[0]!
    const [t1, x1] = samples.at(-1)!
    // where the fling would carry it, settled on a panel
    const speed = t1 > t0 ? -(x1 - x0) / (t1 - t0) * degreesPerPixel() * 16 : 0
    target = settleOn(view.yaw + (reduced ? 0 : speed * 9))
    kick()
    setTimeout(() => {
      moved = false
    })
  }
  let wheelLock = 0
  function wheel (event: WheelEvent) {
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY
    if (Math.abs(delta) < 4) {
      return
    }
    event.preventDefault()
    // one panel per turn of the wheel, not one per event
    const now = performance.now()
    if (now < wheelLock) {
      return
    }
    wheelLock = now + 260
    goStep(Math.sign(delta))
  }
  function key (event: KeyboardEvent) {
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      goStep(1)
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault()
      goStep(-1)
    }
  }
  function touchPanel (index: number) {
    if (moved) {
      return
    }
    if (index === frontIndex.value && Math.abs(angleOf(index)) < 4) {
      emit('open', props.panels[index]!.id)
    } else {
      goTo(index)
    }
  }

  watch(frontIndex, index => {
    front.value = props.panels[index]?.id ?? null
    void nextTick(() => {
      if (scene.value?.contains(document.activeElement) && document.activeElement !== scene.value) {
        items.value[index]?.focus({ preventScroll: true })
      }
    })
  })
  watch(() => props.panels.map(panel => panel.id).join(','), () => {
    void nextTick(() => {
      target = settleOn(target ?? view.yaw)
      kick()
    })
  })

  let observer: ResizeObserver | null = null
  onMounted(() => {
    const start = Math.max(0, props.panels.findIndex(panel => panel.id === front.value))
    view.yaw = start * step.value
    frontIndex.value = start
    size()
    // the first look: the sphere turns in from aside
    if (!reduced && !front.value) {
      view.yaw -= step.value * 1.4
      target = start * step.value
    }
    place()
    kick()
    observer = new ResizeObserver(() => {
      size()
      place()
    })
    if (scene.value) {
      observer.observe(scene.value)
      scene.value.addEventListener('wheel', wheel, { passive: false })
    }
  })
  onBeforeUnmount(() => {
    cancelAnimationFrame(frame)
    observer?.disconnect()
    scene.value?.removeEventListener('wheel', wheel)
  })
</script>

<template>
  <div
    ref="scene"
    :aria-label="label"
    aria-roledescription="carousel"
    class="verf-sphere"
    role="region"
    tabindex="0"
    @keydown="key"
    @pointercancel="up"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="up"
  >
    <canvas ref="canvas" aria-hidden="true" class="verf-sphere__lines" />
    <div class="verf-sphere__ring">
      <button
        v-for="(panel, index) in panels"
        :key="panel.id"
        ref="items"
        :aria-label="`${panel.title}. ${panel.about}`"
        :class="['verf-sphere__panel', { 'verf-sphere__panel--front': index === frontIndex }]"
        :style="{ '--edge': light(panel.color) }"
        :tabindex="index === frontIndex ? 0 : -1"
        type="button"
        @click="touchPanel(index)"
        @keydown.enter.prevent="emit('open', panel.id)"
      >
        <span class="verf-sphere__icon"><v-icon :icon="panel.icon" /></span>
        <span v-if="panel.badge" class="verf-sphere__badge">{{ panel.badge }}</span>
        <span class="verf-sphere__title">{{ panel.title }}</span>
        <span class="verf-sphere__about">{{ panel.about }}</span>
        <span class="verf-sphere__preview"><slot name="preview" :panel="panel" /></span>
        <span class="verf-sphere__state">
          <v-icon v-if="panel.stateIcon" :icon="panel.stateIcon" size="18" />
          <span class="verf-sphere__state-text">{{ panel.state }}</span>
          <span class="verf-sphere__open">{{ t('home.sphere.open') }}</span>
        </span>
      </button>
    </div>
    <div class="verf-sphere__caption">
      <div class="verf-sphere__dots">
        <button
          v-for="(panel, index) in panels"
          :key="panel.id"
          :aria-current="index === frontIndex"
          :aria-label="panel.title"
          :style="{ '--edge': light(panel.color) }"
          tabindex="-1"
          type="button"
          @click="goTo(index)"
        />
      </div>
      <p :class="['verf-sphere__hint', { 'verf-sphere__hint--gone': walked }]">{{ touch ? t('home.sphere.hintTouch') : t('home.sphere.hintMouse') }}</p>
    </div>
  </div>
</template>

<style scoped>
.verf-sphere {
  position: relative;
  overflow: hidden;
  outline: none;
  touch-action: pan-y;
  user-select: none;
  cursor: grab;
}
.verf-sphere--dragging { cursor: grabbing; }
.verf-sphere__lines { position: absolute; inset: 0; width: 100%; height: 100%; }
.verf-sphere__ring { position: absolute; inset: 0; perspective: var(--sphere-eye, 600px); }

/* a glass panel with a lit edge: the look of the start screen's doors */
.verf-sphere__panel {
  --edge: var(--entry-muted);
  position: absolute;
  top: 50%;
  left: 50%;
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: var(--sphere-w, 340px);
  height: var(--sphere-h, 420px);
  margin: calc(var(--sphere-h, 420px) / -2) 0 0 calc(var(--sphere-w, 340px) / -2);
  padding: 22px 22px 16px;
  border: solid 1px color-mix(in srgb, var(--edge) 75%, transparent);
  border-radius: 18px;
  background:
    linear-gradient(180deg, color-mix(in srgb, var(--edge) 14%, transparent), transparent 50%),
    color-mix(in srgb, var(--entry-glass) 26%, transparent);
  box-shadow:
    0 0 18px color-mix(in srgb, var(--edge) 32%, transparent),
    inset 0 0 22px color-mix(in srgb, var(--edge) 12%, transparent);
  backdrop-filter: blur(8px);
  color: var(--entry-ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
  backface-visibility: hidden;
  will-change: transform, opacity;
}
.verf-sphere__panel::before {
  content: '';
  position: absolute;
  top: -1px;
  right: 16px;
  left: 16px;
  height: 1px;
  background: linear-gradient(90deg, transparent, var(--edge), transparent);
}
.verf-sphere__panel--front {
  border-color: var(--edge);
  box-shadow:
    0 0 34px color-mix(in srgb, var(--edge) 55%, transparent),
    0 0 2px var(--edge),
    inset 0 0 30px color-mix(in srgb, var(--edge) 18%, transparent);
}
.verf-sphere__panel:focus-visible { outline: solid 2px var(--edge); outline-offset: 4px; }
.verf-sphere__icon {
  display: grid;
  place-items: center;
  width: 56px;
  height: 56px;
  border-radius: 16px;
  background: color-mix(in srgb, var(--edge) 12%, transparent);
  box-shadow: 0 0 16px color-mix(in srgb, var(--edge) 35%, transparent);
  color: var(--edge);
  font-size: 30px;
}
.verf-sphere__icon :deep(.v-icon) { filter: drop-shadow(0 0 6px var(--edge)); font-size: 30px; }
.verf-sphere__badge {
  position: absolute;
  top: 18px;
  right: 18px;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--edge);
  box-shadow: 0 0 12px var(--edge);
  color: var(--entry-deep);
  font-size: 12px;
  font-weight: 600;
}
.verf-sphere__title { margin-top: 4px; font-size: 24px; font-weight: 600; line-height: 1.15; }
.verf-sphere__about { color: var(--entry-muted); font-size: 14.5px; line-height: 1.4; }
.verf-sphere__preview {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 14px;
  min-height: 0;
  overflow: hidden;
}
.verf-sphere__state {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 40px;
  margin-top: auto;
  padding-top: 12px;
  border-top: solid 1px color-mix(in srgb, var(--edge) 30%, transparent);
  font-size: 14px;
}
.verf-sphere__state :deep(.v-icon) { color: var(--edge); }
.verf-sphere__state-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.verf-sphere__open { margin-left: auto; color: var(--edge); font-size: 13px; white-space: nowrap; opacity: 0; transition: opacity 0.3s; }
.verf-sphere__panel--front .verf-sphere__open { opacity: 1; }

.verf-sphere__caption {
  position: absolute;
  right: 0;
  bottom: 22px;
  left: 0;
  z-index: 3;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  pointer-events: none;
}
.verf-sphere__dots { display: flex; gap: 8px; pointer-events: auto; }
.verf-sphere__dots button {
  width: 9px;
  height: 9px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: color-mix(in srgb, var(--entry-line) 70%, transparent);
  cursor: pointer;
  transition: background 0.3s, box-shadow 0.3s, transform 0.3s;
}
.verf-sphere__dots button[aria-current='true'] { background: var(--edge); box-shadow: 0 0 10px var(--edge); transform: scale(1.35); }
.verf-sphere__hint {
  margin: 0;
  padding: 5px 14px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--entry-glass) 35%, transparent);
  color: var(--entry-muted);
  font-size: 13px;
  text-align: center;
  transition: opacity 0.5s;
}
.verf-sphere__hint--gone { opacity: 0; }

@media (max-width: 600px) {
  .verf-sphere__panel { padding: 18px 18px 14px; }
  .verf-sphere__title { font-size: 21px; }
  .verf-sphere__caption { bottom: 16px; }
}
@media (prefers-reduced-motion: reduce) {
  .verf-sphere__hint,
  .verf-sphere__dots button,
  .verf-sphere__open { transition: none; }
}
</style>
