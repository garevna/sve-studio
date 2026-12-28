<script setup lang="ts">
  import type { ShipColors, ShipDeck } from './ship-scene'
  import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
  import { renderShip, SHIP_DEFS, SHIP_GROW_SECONDS, SHIP_VIEW } from './ship-scene'

  // The start screen's ship in section (ship-scene.ts): grows from its
  // blueprint, then a touch on a deck pulls it out (`select`). Drawn
  // frame by frame outside Vue's reactivity - only the decks, the chosen
  // one and the colours come in as props.
  const props = defineProps<{
    decks: ShipDeck[]
    selected: number | null
    colors: ShipColors
    // already seen this session: no growing again
    built?: boolean
    label: string
  }>()
  const emit = defineEmits<{ select: [deck: number | null] }>()

  const stage = ref<HTMLElement | null>(null)
  const scene = ref<SVGGElement | null>(null)
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

  const state: { t: number, pull: number[], op: number[], time: number, compact: boolean } = {
    t: props.built || reduced ? 1 : 0,
    pull: props.decks.map((_, k) => (k === props.selected ? 1 : 0)),
    op: props.decks.map((_, k) => (props.selected === null || k === props.selected ? 1 : 0.32)),
    time: 0,
    compact: false,
  }

  function targets (): { pull: number[], op: number[] } {
    return {
      pull: props.decks.map((_, k) => (k === props.selected ? 1 : 0)),
      op: props.decks.map((_, k) => (props.selected === null || k === props.selected ? 1 : 0.32)),
    }
  }
  watch(() => props.decks.length, () => {
    const { pull, op } = targets()
    state.pull = pull
    state.op = op
  })

  let frame = 0
  let last = 0
  function draw (now: number) {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0
    last = now
    if (!reduced) {
      state.time += dt
    }
    state.t = Math.min(1, state.t + dt / SHIP_GROW_SECONDS)
    const { pull, op } = targets()
    const step = reduced ? 1 : Math.min(1, dt * 7)
    for (let k = 0; k < props.decks.length; k++) {
      state.pull[k] = (state.pull[k] ?? 0) + (pull[k]! - (state.pull[k] ?? 0)) * step
      state.op[k] = (state.op[k] ?? 1) + (op[k]! - (state.op[k] ?? 1)) * step
    }
    if (scene.value) {
      scene.value.innerHTML = renderShip(props.decks, { ...state, selected: props.selected }, props.colors)
    }
    frame = requestAnimationFrame(draw)
  }

  let observer: ResizeObserver | null = null
  onMounted(() => {
    observer = new ResizeObserver(() => {
      state.compact = (stage.value?.clientWidth ?? 0) < 600
    })
    if (stage.value) {
      observer.observe(stage.value)
    }
    frame = requestAnimationFrame(draw)
  })
  onBeforeUnmount(() => {
    cancelAnimationFrame(frame)
    observer?.disconnect()
  })

  function onClick (event: MouseEvent) {
    // still growing: a touch finishes it
    if (state.t < 1) {
      state.t = 1
      return
    }
    const deck = (event.target as Element).closest<SVGElement>('[data-deck]')?.dataset.deck
    if (deck === undefined) {
      emit('select', null)
      return
    }
    const k = Number(deck)
    emit('select', props.selected === k ? null : k)
  }
</script>

<template>
  <div ref="stage" class="verf-ship">
    <svg
      :aria-label="label"
      role="img"
      :viewBox="SHIP_VIEW.join(' ')"
      xmlns="http://www.w3.org/2000/svg"
      @click="onClick"
    >
      <!-- eslint-disable-next-line vue/no-v-html -- the scene's own filter, no outside text -->
      <g v-html="SHIP_DEFS" />
      <g ref="scene" />
    </svg>
  </div>
</template>

<style scoped>
.verf-ship svg {
  display: block;
  width: 100%;
  height: auto;
  cursor: pointer;
  font-family: inherit;
  user-select: none;
}
.verf-ship :deep(.pw-ship__light) { animation: pw-ship-light 2.2s ease-in-out infinite; }
@keyframes pw-ship-light {
  0%, 100% { opacity: 0.35; }
  50% { opacity: 1; }
}
@media (prefers-reduced-motion: reduce) {
  .verf-ship :deep(.pw-ship__light) { animation: none; }
}
</style>
