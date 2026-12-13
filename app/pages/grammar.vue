<script setup lang="ts">
/**
 * 德语版新增：语法模块（A1）。原版 TypeWords 没有此模块。
 * 内容（规则说明、表格、例句、练习）全部原创，见 data/original/grammar/a1.txt。
 * 路由：/grammar（目录）、/grammar?t=a1-01（学 + 练）、/grammar?review=1（错题复习）
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { BackIcon, BaseButton, BasePage, Toast } from '@/base'
import GrammarPractice from '@/components/grammar/GrammarPractice.vue'
import { APP_NAME } from '@/core/config/env.ts'
import { useTTsPlayAudio } from '@/core/hooks/sound.ts'
import {
  allTopics,
  dueExerciseIds,
  nextStudyTopic,
  readGrammar,
  loadGrammarBook,
  saveTopicResult,
  type GrammarBook,
  type GrammarExercise,
  type TopicProgress,
} from '@/core/utils/grammar.ts'

useSeoMeta({ title: `语法 - ${APP_NAME}` })

const route = useRoute()
const router = useRouter()
const playTts = useTTsPlayAudio()

const book = ref<GrammarBook | null>(null)
const loadError = ref(false)
const progress = ref<Record<string, TopicProgress>>({})
const dueIds = ref<string[]>([])
const cardIds = ref<string[]>([])
const reviewTotal = computed(() => cardIds.value.length)

async function refreshStats() {
  const state = await readGrammar()
  progress.value = state.progress
  dueIds.value = dueExerciseIds(state.cards)
  cardIds.value = Object.keys(state.cards)
}

onMounted(async () => {
  try {
    await refreshStats()
    book.value = await loadGrammarBook()
  } catch {
    loadError.value = true
  }
})

const topicId = computed(() => (route.query.t as string) || '')
const isReview = computed(() => route.query.review === '1')
const fromArticle = computed(() => route.query.from === 'article')
const topics = computed(() => (book.value ? allTopics(book.value) : []))
const topic = computed(() => topics.value.find(t => t.id === topicId.value))
const nextTopic = computed(() => {
  const i = topics.value.findIndex(t => t.id === topicId.value)
  return i >= 0 ? topics.value[i + 1] : undefined
})

// 视图状态：learn → practice → result
const stage = ref<'learn' | 'practice' | 'result'>('learn')
const practiceList = ref<GrammarExercise[]>([])
const result = ref<{ correct: number; total: number; wrong: GrammarExercise[] } | null>(null)
const practiceKey = ref(0)

watch(
  () => [topicId.value, isReview.value, book.value] as const,
  () => {
    result.value = null
    if (isReview.value && book.value) {
      const map = new Map(topics.value.flatMap(t => t.exercises.map(e => [e.id, e] as const)))
      const ids = dueIds.value.length ? dueIds.value : cardIds.value
      practiceList.value = ids.map(id => map.get(id)).filter(Boolean) as GrammarExercise[]
      stage.value = 'practice'
    } else {
      stage.value = 'learn'
    }
    practiceKey.value++
    window.scrollTo?.(0, 0)
  },
  { immediate: true }
)

function startPractice(list?: GrammarExercise[]) {
  practiceList.value = list ?? topic.value?.exercises ?? []
  result.value = null
  stage.value = 'practice'
  practiceKey.value++
  window.scrollTo?.(0, 0)
}

async function onDone(r: { correct: number; total: number; wrong: GrammarExercise[] }) {
  if (stage.value !== 'practice') return
  result.value = r
  stage.value = 'result'
  try {
    if (topic.value && !isReview.value && practiceList.value === topic.value.exercises) {
      await saveTopicResult(topic.value.id, r.correct, r.total)
    }
    await refreshStats()
  } catch {
    Toast.error('成绩未能保存或读取，请检查浏览器存储空间')
  }
}

function open(id: string) {
  router.push({ path: '/grammar', query: { t: id } })
}
function goList() {
  router.push('/grammar')
}
function percent(p?: TopicProgress) {
  return p ? Math.round((p.correct / p.total) * 100) : 0
}

const resumeTopic = computed(() => nextStudyTopic(topics.value, progress.value))
const learnedCount = computed(() => topics.value.filter(t => progress.value[t.id]?.done).length)

function isHeader(rows: string[][], i: number) {
  return i === 0 && rows.length > 1
}
</script>

<template>
  <BasePage>
    <div class="card min-h-200 grammar-page">
      <!-- 目录 -->
      <template v-if="!topicId && !isReview">
        <div class="flex items-center justify-between flex-wrap gap-3 mb-2">
          <div class="text-2xl font-bold">语法 · A1</div>
          <div class="flex items-center flex-wrap gap-3">
            <span class="text-sm color-gray">已学 {{ learnedCount }} / {{ topics.length }}</span>
            <BaseButton v-if="resumeTopic" :title="resumeTopic.title" @click="open(resumeTopic.id)">
              {{ learnedCount ? '继续学习' : '开始学习' }} · 第 {{ resumeTopic.lesson }} 课
            </BaseButton>
            <BaseButton v-if="reviewTotal" @click="router.push({ path: '/grammar', query: { review: '1' } })">
              {{ dueIds.length ? `复习错题（${dueIds.length} 题到期）` : `错题本（${reviewTotal}）` }}
            </BaseButton>
          </div>
        </div>
        <div class="text-sm color-gray mb-6">
          每个语法点先看规则卡，再做打字练习：变位表 → 填空 → 连词成句 → 中译德。和单词一样，大小写和变音都要打对。做错的题会按遗忘曲线安排复习<span
            v-if="reviewTotal"
          >（当前错题本 {{ reviewTotal }} 题）</span
          >。每课文章学完后，也可以直接跳到这里练本课语法。
        </div>
        <div v-if="loadError" class="color-red">语法内容加载失败，请刷新重试。</div>
        <div v-for="u in book?.units ?? []" :key="u.lesson" class="unit">
          <div class="unit-title">
            第 {{ u.lesson }} 课 <span class="color-gray font-normal">· 对应文章：{{ u.articleTitle }}</span>
          </div>
          <div class="topic-grid">
            <div v-for="t in u.topics" :key="t.id" class="topic-card" @click="open(t.id)">
              <div class="font-bold">{{ t.title }}</div>
              <div class="text-sm color-gray mt-1">{{ t.subtitle }}</div>
              <div class="text-xs mt-2" :class="progress[t.id]?.done ? 'color-green' : 'color-gray'">
                {{ progress[t.id]?.done ? `✓ 已完成 · 正确率 ${percent(progress[t.id])}%` : `${t.exercises.length} 道练习` }}
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- 单个语法点 / 复习 -->
      <template v-else>
        <div class="flex items-center gap-2 mb-4">
          <BackIcon @click="fromArticle ? router.back() : goList()" />
          <div class="text-xl font-bold" v-if="isReview">错题复习</div>
          <div v-else-if="topic">
            <div class="text-xl font-bold">{{ topic.title }}</div>
            <div class="text-sm color-gray">第 {{ topic.lesson }} 课 · {{ topic.subtitle }}</div>
          </div>
        </div>

        <div v-if="!isReview && book && !topic" class="color-gray">没有找到这个语法点。<a @click="goList">返回目录</a></div>

        <!-- 学：规则卡 -->
        <div v-if="stage === 'learn' && topic" class="learn">
          <template v-for="(b, i) in topic.blocks" :key="i">
            <p v-if="b.t === 'p'" class="rule-p">{{ b.text }}</p>
            <div v-else-if="b.t === 'tip'" class="rule-tip">💡 {{ b.text }}</div>
            <div v-else class="table-wrap">
              <table class="rule-table">
                <tr v-for="(r, ri) in b.rows" :key="ri" :class="{ head: isHeader(b.rows!, ri) }">
                  <td v-for="(c, ci) in r" :key="ci">{{ c }}</td>
                </tr>
              </table>
            </div>
          </template>
          <div class="text-lg font-bold mt-6 mb-2">例句</div>
          <div v-for="(e, i) in topic.examples" :key="i" class="example" @click="playTts(e.de)">
            <div><span class="mr-2">🔊</span>{{ e.de }}</div>
            <div class="text-sm color-gray">{{ e.cn }}</div>
          </div>
          <div class="flex justify-center mt-8">
            <BaseButton size="large" @click="startPractice()">开始练习（{{ topic.exercises.length }} 题）</BaseButton>
          </div>
        </div>

        <!-- 练 -->
        <template v-if="stage === 'practice'">
          <div v-if="isReview && !practiceList.length" class="text-center color-gray py-10">
            现在没有需要复习的错题，真棒！<br />
            <BaseButton class="mt-4" @click="goList">返回目录</BaseButton>
          </div>
          <GrammarPractice v-else :key="practiceKey" :exercises="practiceList" @done="onDone" />
        </template>

        <!-- 结果 -->
        <div v-if="stage === 'result' && result" class="result">
          <div class="text-3xl font-bold mb-2">{{ Math.round((result.correct / result.total) * 100) }}%</div>
          <div class="color-gray mb-6">一次做对 {{ result.correct }} / {{ result.total }} 题</div>
          <div v-if="result.wrong.length" class="wrong-list">
            <div class="font-bold mb-2">做错的题（已加入错题复习）</div>
            <div v-for="w in result.wrong" :key="w.id" class="example" @click="playTts(w.de)">
              <div><span class="mr-2">🔊</span>{{ w.de }}</div>
              <div class="text-sm color-gray">{{ w.cn }}</div>
            </div>
          </div>
          <div class="flex justify-center gap-3 flex-wrap mt-6">
            <BaseButton v-if="result.wrong.length" @click="startPractice(result.wrong)">重做错题</BaseButton>
            <BaseButton v-if="topic && !isReview" type="info" @click="stage = 'learn'">再看一遍规则</BaseButton>
            <BaseButton v-if="nextTopic && !isReview" @click="open(nextTopic.id)">下一个：{{ nextTopic.title }}</BaseButton>
            <BaseButton v-if="fromArticle" type="info" @click="router.back()">返回文章</BaseButton>
            <BaseButton type="info" @click="goList">返回目录</BaseButton>
          </div>
        </div>
      </template>
    </div>
  </BasePage>
</template>

<style scoped lang="scss">
.unit {
  margin-bottom: 1.6rem;
}
.unit-title {
  font-weight: 700;
  font-size: 1.1rem;
  margin-bottom: 0.6rem;
}
.topic-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
  gap: 0.8rem;
}
.topic-card {
  padding: 0.9rem 1rem;
  border-radius: 0.6rem;
  border: 1px solid var(--color-line, #e5e5e5);
  cursor: pointer;
  transition: all 0.15s;
  &:hover {
    border-color: var(--color-select-bg, #409eff);
    transform: translateY(-1px);
  }
}
.color-green {
  color: #22a06b;
}
.learn {
  max-width: 48rem;
  margin: 0 auto;
}
.rule-p {
  line-height: 1.8;
  margin: 0.4rem 0;
}
.rule-tip {
  margin: 0.8rem 0;
  padding: 0.6rem 0.9rem;
  border-radius: 0.5rem;
  background: rgba(255, 196, 0, 0.12);
  line-height: 1.7;
}
.table-wrap {
  overflow-x: auto;
  margin: 1rem 0;
}
.rule-table {
  border-collapse: collapse;
  min-width: 60%;
  td {
    border: 1px solid var(--color-line, #e5e5e5);
    padding: 0.45rem 0.8rem;
    white-space: nowrap;
  }
  tr.head td {
    font-weight: 700;
    background: var(--color-second, rgba(0, 0, 0, 0.03));
  }
}
.example {
  padding: 0.5rem 0.8rem;
  border-radius: 0.5rem;
  cursor: pointer;
  &:hover {
    background: var(--color-second, rgba(0, 0, 0, 0.04));
  }
}
.result {
  text-align: center;
  .wrong-list {
    max-width: 40rem;
    margin: 0 auto;
    text-align: left;
  }
}
</style>
