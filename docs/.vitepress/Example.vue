<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { showSelection } from '../../examples/selection'
import { showWorkflow } from '../../examples/workflow'
import { showPorts } from '../../examples/ports'

const props = defineProps<{ workflow?: boolean, ports?: boolean }>()
const host = ref<HTMLElement>()
const output = ref<HTMLOutputElement>()
const menuButton = ref<HTMLButtonElement>()
let view: { dispose(): void } | undefined
onBeforeUnmount(() => view?.dispose())
onMounted(() => {
  if (props.ports) view = showPorts(host.value!)
  else if (props.workflow) view = showWorkflow(host.value!)
  else view = showSelection(host.value!, output.value!, menuButton.value!)
})
</script>

<template>
  <div v-if="!workflow && !ports" class="controls" lang="en">
    <button ref="menuButton" type="button">Layout menu</button>
    <label>Selected: <output ref="output">None</output></label>
  </div>
  <div ref="host" lang="en" :class="{ 'request-hierarchy': !workflow && !ports, 'photo-flow': ports }"></div>
</template>

<style scoped>
.request-hierarchy :deep(svg.av-diagram) { width: 100%; height: clamp(20rem, 38vw, 28rem); }
.controls { display: flex; flex-wrap: wrap; align-items: center; gap: .75rem; margin-block: 1rem; }
.controls button { border: 1px solid var(--vp-c-divider); padding: .3rem .8rem; border-radius: 6px; background: var(--vp-c-default-soft); }
.controls button:focus-visible { outline: 2px solid var(--vp-c-brand-1); outline-offset: 3px; }
.controls label { overflow-wrap: anywhere; }
</style>
