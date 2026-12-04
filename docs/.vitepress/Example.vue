<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { showSelection } from '../../examples/selection'
import { showWorkflow } from '../../examples/workflow'

const props = defineProps<{ workflow?: boolean }>()
const host = ref<HTMLElement>()
const output = ref<HTMLOutputElement>()
onMounted(() => {
  if (props.workflow) showWorkflow(host.value!)
  else showSelection(host.value!, output.value!)
})
</script>

<template>
  <div ref="host" lang="de"></div>
  <p v-if="!workflow">Selected node: <output ref="output">—</output></p>
</template>
