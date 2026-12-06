<script setup lang="ts">
// 德语版：可点击输入的变音字母，点一下等于在键盘上打出这个字母
// emitOnly：只发出 input 事件，由页面自己插入到输入框（语法练习用）
const props = withDefaults(defineProps<{ upper?: boolean; emitOnly?: boolean }>(), { upper: true, emitOnly: false })
const emit = defineEmits<{ input: [char: string] }>()

const lower = ['ä', 'ö', 'ü', 'ß']
const upperKeys = ['Ä', 'Ö', 'Ü']

function type(char: string) {
  if (props.emitOnly) return emit('input', char)
  window.dispatchEvent(new KeyboardEvent('keydown', { key: char, bubbles: true, cancelable: true }))
  window.dispatchEvent(new KeyboardEvent('keyup', { key: char, bubbles: true, cancelable: true }))
  ;(document.querySelector('#typing-listener') as HTMLInputElement | null)?.focus()
}
</script>

<template>
  <div class="umlaut-keys" id="umlaut-keys" @click.stop>
    <button
      v-for="c in props.upper ? [...lower, ...upperKeys] : lower"
      :key="c"
      type="button"
      tabindex="-1"
      class="umlaut-key"
      :title="`输入 ${c}`"
      @mousedown.prevent
      @click="type(c)"
    >
      {{ c }}
    </button>
  </div>
</template>

<style scoped lang="scss">
.umlaut-keys {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.5rem;
}
.umlaut-key {
  min-width: 2.4rem;
  height: 2.4rem;
  padding: 0 0.5rem;
  font-size: 1.2rem;
  border-radius: 0.5rem;
  border: 1px solid var(--color-input-border, #ccc);
  background: var(--color-second, transparent);
  color: var(--color-font-1, inherit);
  cursor: pointer;
  transition: all 0.15s;
  &:hover {
    border-color: var(--color-select-bg, #409eff);
    color: var(--color-select-bg, #409eff);
  }
  &:active {
    transform: scale(0.92);
  }
}
</style>
