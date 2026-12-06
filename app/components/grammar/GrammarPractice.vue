<script setup lang="ts">
// 德语版：语法打字练习（跟打 / 填空 / 连词成句 / 中译德），大小写和变音严格区分
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { BaseButton } from '@/base'
import UmlautKeys from '@/components/german/UmlautKeys.vue'
import { usePlayCorrect, useTTsPlayAudio } from '@/core/hooks/sound.ts'
import { gradeExercise, isCorrect, isLooseMatch, type GrammarExercise } from '@/core/utils/grammar.ts'

const props = defineProps<{ exercises: GrammarExercise[] }>()
const emit = defineEmits<{ done: [result: { correct: number; total: number; wrong: GrammarExercise[] }] }>()

const TYPE_LABEL = { copy: '跟打', fill: '填空', order: '连词成句', trans: '中译德' } as const
const TYPE_TIP = {
  copy: '照着上面的句子打一遍',
  fill: '在空格里填入正确的形式',
  order: '把词块排成正确的句子，打出整句',
  trans: '只看中文，打出德语句子',
} as const

const tts = useTTsPlayAudio()
const playCorrect = usePlayCorrect()

const idx = ref(0)
const phase = ref<'answer' | 'wrong' | 'right'>('answer')
const text = ref('')
const blanks = ref<string[]>([])
const lastWrong = ref('')
const looseHint = ref(false)
const wrongList = ref<GrammarExercise[]>([])
let firstTry = true
let correctCount = 0
const lastFocused = ref<HTMLInputElement | null>(null)

const ex = computed(() => props.exercises[idx.value])
const answers = computed(() => {
  const e = ex.value
  if (!e) return []
  if (e.type === 'fill') return [(e.segs ?? []).filter(s => s.a).map(s => s.a!).join(' | ')]
  if (e.type === 'copy') return [e.de]
  return e.answers ?? [e.de]
})
const blankAnswers = computed(() => (ex.value?.segs ?? []).filter(s => s.a).map(s => s.a!))

// 连词成句：每道题固定打乱一次
const shuffled = computed(() => {
  const c = [...(ex.value?.chunks ?? [])]
  let seed = [...(ex.value?.id ?? '')].reduce((a, ch) => a + ch.charCodeAt(0), 0)
  for (let i = c.length - 1; i > 0; i--) {
    seed = (seed * 9301 + 49297) % 233280
    const j = Math.floor((seed / 233280) * (i + 1))
    ;[c[i], c[j]] = [c[j], c[i]]
  }
  return c
})

function reset() {
  phase.value = 'answer'
  text.value = ''
  blanks.value = blankAnswers.value.map(() => '')
  lastWrong.value = ''
  looseHint.value = false
  firstTry = true
  nextTick(focusFirst)
}

function focusFirst() {
  const el = document.querySelector('.gp-input') as HTMLInputElement | null
  el?.focus()
}

watch(() => ex.value?.id, reset)
onMounted(reset)

function userAnswer() {
  return ex.value?.type === 'fill' ? blanks.value.join(' | ') : text.value
}

function check(): boolean {
  if (ex.value?.type === 'fill') {
    return blankAnswers.value.every((a, i) => isCorrect(blanks.value[i] ?? '', [a]))
  }
  return isCorrect(text.value, answers.value)
}

function submit() {
  if (!ex.value) return
  if (phase.value === 'right') return next()
  const value = userAnswer()
  if (!value.replace(/[\s|]/g, '')) return
  if (check()) {
    if (firstTry) correctCount++
    gradeExercise(ex.value.id, firstTry)
    phase.value = 'right'
    playCorrect()
    tts.play(ex.value.de)
    return
  }
  if (firstTry) {
    gradeExercise(ex.value.id, false)
    wrongList.value.push(ex.value)
  }
  firstTry = false
  lastWrong.value = value
  looseHint.value =
    ex.value.type === 'fill'
      ? blankAnswers.value.every((a, i) => isLooseMatch(blanks.value[i] ?? '', [a]))
      : isLooseMatch(text.value, answers.value)
  phase.value = 'wrong'
  text.value = ''
  blanks.value = blankAnswers.value.map(() => '')
  tts.play(ex.value.de)
  nextTick(focusFirst)
}

function next() {
  if (idx.value >= props.exercises.length - 1) {
    emit('done', { correct: correctCount, total: props.exercises.length, wrong: wrongList.value })
    return
  }
  idx.value++
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter') {
    e.preventDefault()
    submit()
  }
}

function insertChar(c: string) {
  const el = lastFocused.value ?? (document.querySelector('.gp-input') as HTMLInputElement | null)
  if (!el) return
  const start = el.selectionStart ?? el.value.length
  const end = el.selectionEnd ?? el.value.length
  el.setRangeText(c, start, end, 'end')
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.focus()
}

function blankWidth(i: number) {
  return Math.max(4, (blankAnswers.value[i]?.length ?? 4) + 2) + 'ch'
}
</script>

<template>
  <div class="gp" v-if="ex" @keydown="onKeydown">
    <div class="flex items-center justify-between mb-4">
      <div class="flex items-center gap-2">
        <span class="gp-tag">{{ TYPE_LABEL[ex.type] }}</span>
        <span class="text-sm color-gray">{{ TYPE_TIP[ex.type] }}</span>
      </div>
      <div class="text-sm color-gray">{{ idx + 1 }} / {{ exercises.length }}</div>
    </div>
    <div class="gp-bar"><div class="gp-bar-inner" :style="{ width: (idx / exercises.length) * 100 + '%' }"></div></div>

    <div class="gp-body">
      <!-- 题干 -->
      <template v-if="ex.type === 'copy'">
        <div class="gp-de">
          {{ ex.de }}
          <span class="gp-sound" title="朗读" @click="tts.play(ex.de)">🔊</span>
        </div>
        <div class="gp-cn">{{ ex.cn }}</div>
      </template>
      <template v-else-if="ex.type === 'trans'">
        <div class="gp-de">{{ ex.cn }}</div>
      </template>
      <template v-else-if="ex.type === 'order'">
        <div class="gp-chunks">
          <span class="gp-chunk" v-for="(c, i) in shuffled" :key="i">{{ c }}</span>
        </div>
        <div class="gp-cn">{{ ex.cn }}</div>
      </template>

      <!-- 填空 -->
      <template v-if="ex.type === 'fill'">
        <div class="gp-fill">
          <template v-for="(s, i) in ex.segs" :key="i">
            <span v-if="s.s !== undefined">{{ s.s }}</span>
            <input
              v-else
              class="gp-input gp-blank"
              :class="phase"
              :style="{ width: blankWidth(ex.segs!.slice(0, i).filter(x => x.a).length) }"
              v-model="blanks[ex.segs!.slice(0, i).filter(x => x.a).length]"
              @focus="lastFocused = $event.target as HTMLInputElement"
              :readonly="phase === 'right'"
              autocomplete="off"
              autocapitalize="off"
              spellcheck="false"
            />
          </template>
        </div>
        <div class="gp-cn">{{ ex.cn }}</div>
        <div class="gp-hint" v-if="ex.hint">提示：{{ ex.hint }}</div>
      </template>
      <input
        v-else
        class="gp-input gp-line"
        :class="phase"
        v-model="text"
        :placeholder="phase === 'wrong' ? '照着正确答案再打一遍' : '在这里输入德语，按回车提交'"
        @focus="lastFocused = $event.target as HTMLInputElement"
        :readonly="phase === 'right'"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
      />

      <UmlautKeys class="mt-4" emit-only @input="insertChar" />

      <!-- 反馈 -->
      <div class="gp-feedback right" v-if="phase === 'right'">
        <div>✓ 正确！<span class="gp-sound" @click="tts.play(ex.de)">🔊</span> {{ ex.de }}</div>
        <div class="text-sm color-gray mt-1">{{ ex.cn }}</div>
      </div>
      <div class="gp-feedback wrong" v-if="phase === 'wrong'">
        <div>
          正确答案：<b>{{ ex.type === 'fill' ? blankAnswers.join(' … ') : answers[0] }}</b>
          <span class="gp-sound" @click="tts.play(ex.de)">🔊</span>
        </div>
        <div class="text-sm mt-1">你的答案：<s>{{ lastWrong }}</s></div>
        <div class="text-sm mt-1" v-if="looseHint">只差大小写或变音（ä ö ü ß），德语里这些都要写对哦。</div>
        <div class="text-sm color-gray mt-1">请照着正确答案再打一遍，记得更牢。</div>
      </div>

      <div class="flex justify-center mt-6">
        <BaseButton @click="submit">{{ phase === 'right' ? '下一题（回车）' : '提交（回车）' }}</BaseButton>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.gp-tag {
  padding: 0.1rem 0.6rem;
  border-radius: 1rem;
  background: var(--color-select-bg, #409eff);
  color: #fff;
  font-size: 0.85rem;
}
.gp-bar {
  height: 4px;
  border-radius: 2px;
  background: var(--color-line, #eee);
  margin-bottom: 2rem;
  .gp-bar-inner {
    height: 100%;
    border-radius: 2px;
    background: var(--color-select-bg, #409eff);
    transition: width 0.3s;
  }
}
.gp-body {
  text-align: center;
}
.gp-de {
  font-size: 1.8rem;
  font-weight: 600;
  margin-bottom: 0.5rem;
}
.gp-cn {
  color: var(--color-font-3, #888);
  margin: 0.5rem 0 1.2rem;
}
.gp-hint {
  font-size: 0.9rem;
  color: var(--color-font-3, #888);
  margin-bottom: 1rem;
}
.gp-sound {
  cursor: pointer;
  font-size: 1rem;
  margin-left: 0.3rem;
}
.gp-chunks {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.6rem;
  margin-bottom: 0.5rem;
}
.gp-chunk {
  padding: 0.4rem 0.9rem;
  border-radius: 0.5rem;
  border: 1px solid var(--color-input-border, #ccc);
  font-size: 1.3rem;
}
.gp-fill {
  font-size: 1.6rem;
  line-height: 2.6rem;
}
.gp-input {
  font-size: 1.4rem;
  padding: 0.3rem 0.6rem;
  border: none;
  border-bottom: 2px solid var(--color-input-border, #ccc);
  background: transparent;
  color: inherit;
  outline: none;
  text-align: center;
  &:focus {
    border-bottom-color: var(--color-select-bg, #409eff);
  }
  &.right {
    border-bottom-color: #22a06b;
    color: #22a06b;
  }
  &.wrong {
    border-bottom-color: #e5484d;
  }
}
.gp-blank {
  margin: 0 0.3rem;
  font-size: 1.5rem;
}
.gp-line {
  width: min(42rem, 100%);
}
.gp-feedback {
  margin: 1.5rem auto 0;
  max-width: 42rem;
  padding: 0.8rem 1rem;
  border-radius: 0.6rem;
  text-align: left;
  &.right {
    background: rgba(34, 160, 107, 0.1);
    color: #22a06b;
  }
  &.wrong {
    background: rgba(229, 72, 77, 0.08);
    color: #e5484d;
  }
}
</style>
