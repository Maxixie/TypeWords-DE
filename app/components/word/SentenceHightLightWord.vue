<script setup lang="ts">
import { computed } from 'vue'
import { splitHighlights } from '@/core/utils/wordLookup.ts'

interface IProps {
  text: string
  dictation: boolean
  highLight?: boolean
  word: string
}

const props = withDefaults(defineProps<IProps>(), {
  text: '',
  dictation: false,
  highLight: true,
  word: '',
})

const parts = computed(() => splitHighlights(props.text, props.word))
</script>

<template>
  <span><span
    v-for="(part, index) in parts"
    :key="index"
    :class="{ 'highlight-word': part.match && highLight, 'word-shadow': part.match && dictation }"
  >{{ part.text }}</span></span>
</template>

<style scoped lang="scss">
:deep(.highlight-word) {
  color: var(--color-select-bg);
}
</style>
