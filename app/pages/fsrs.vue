<script setup lang="ts">
/**
 * 学习记录：展示遗忘曲线（FSRS）中每个单词的记忆状态和下次复习时间。
 * 原版官网有此页面，但开源代码中缺失，德语版补全。
 */
import { BackIcon, BaseButton, BaseInput, BasePage, Pagination } from '@/base'
import { useBaseStore } from '@/core/stores/base.ts'
import { APP_NAME } from '@/core/config/env.ts'
import { DICT_LIST } from '@/core/config/env.ts'
import { resourceWrap } from '@/core/utils'
import { usePlayWordAudio } from '@/core/hooks/sound.ts'
import dayjs from 'dayjs'
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

useSeoMeta({ title: `学习记录 - ${APP_NAME}` })

const router = useRouter()
const store = useBaseStore()
const playWordAudio = usePlayWordAudio()

const STATE_LABEL = ['新词', '学习中', '复习中', '重新学习']
const transMap = ref<Record<string, string>>({})

function addTrans(words: any[] | undefined) {
  for (const w of words ?? []) {
    if (w?.word && !transMap.value[w.word]) {
      transMap.value[w.word] = (w.trans ?? []).map((t: any) => t.cn).join('；')
    }
  }
}

async function loadTranslations() {
  store.word.bookList.forEach(d => addTrans(d.words))
  try {
    const list = await fetch(resourceWrap(DICT_LIST.WORD.ALL)).then(r => r.json())
    const books = list.filter((d: any) => d.recommended)
    for (const d of books) {
      const words = await fetch(resourceWrap(`/dicts/${d.language}/word/${d.url}`)).then(r => r.json())
      addTrans(words)
    }
  } catch (e) {
    console.warn('加载释义失败', e)
  }
}
onMounted(loadTranslations)

type Filter = 'all' | 'due' | 'learning' | 'review'
const filter = ref<Filter>('all')
const keyword = ref('')
const page = ref(1)
const pageSize = ref(20)
const sortKey = ref<'due' | 'last' | 'lapses' | 'reps'>('due')

const rows = computed(() => {
  const now = Date.now()
  return Object.entries(store.fsrsData ?? {}).map(([word, card]: [string, any]) => {
    const due = new Date(card.due).getTime()
    return {
      word,
      trans: transMap.value[word] ?? '',
      state: Number(card.state ?? 0),
      due,
      isDue: due <= now,
      last: card.last_review ? new Date(card.last_review).getTime() : 0,
      reps: card.reps ?? 0,
      lapses: card.lapses ?? 0,
      stability: Number(card.stability ?? 0),
      difficulty: Number(card.difficulty ?? 0),
    }
  })
})

const stats = computed(() => {
  const r = rows.value
  const endOfToday = dayjs().endOf('day').valueOf()
  return {
    total: r.length,
    dueNow: r.filter(v => v.isDue).length,
    dueToday: r.filter(v => v.due <= endOfToday).length,
    learning: r.filter(v => v.state === 1 || v.state === 3).length,
    review: r.filter(v => v.state === 2).length,
  }
})

const filtered = computed(() => {
  const k = keyword.value.trim().toLowerCase()
  let list = rows.value.filter(v => {
    if (filter.value === 'due' && !v.isDue) return false
    if (filter.value === 'learning' && !(v.state === 1 || v.state === 3)) return false
    if (filter.value === 'review' && v.state !== 2) return false
    if (k && !v.word.toLowerCase().includes(k) && !v.trans.includes(k)) return false
    return true
  })
  const s = sortKey.value
  list = list.sort((a, b) =>
    s === 'due' ? a.due - b.due : s === 'last' ? b.last - a.last : s === 'lapses' ? b.lapses - a.lapses : b.reps - a.reps
  )
  return list
})

const pageList = computed(() => filtered.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))
watch([filter, keyword, sortKey], () => (page.value = 1))

function fmtDue(t: number) {
  const diff = t - Date.now()
  if (diff <= 0) return '现在'
  const m = Math.round(diff / 60000)
  if (m < 60) return `${m} 分钟后`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} 小时后`
  const d = Math.round(h / 24)
  return `${d} 天后（${dayjs(t).format('M月D日')}）`
}

function fmtTime(t: number) {
  return t ? dayjs(t).format('YYYY-MM-DD HH:mm') : '-'
}

function play(word: string) {
  playWordAudio(word, false)
}

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'due', label: '待复习' },
  { key: 'learning', label: '学习中' },
  { key: 'review', label: '复习中' },
]
</script>

<template>
  <BasePage>
    <div class="card min-h-200 fsrs-page">
      <div class="flex items-center gap-2 mb-4">
        <BackIcon @click="router.back" />
        <div class="text-2xl font-bold">学习记录</div>
      </div>
      <div class="text-sm color-gray mb-4">
        每个练习过的单词都会根据错误次数评级（Again / Hard / Good / Easy），遗忘曲线算法据此安排下次复习时间。记得越牢，复习间隔越长。
      </div>

      <div class="grid grid-cols-5 gap-3 mb-5">
        <div class="stat-box"><div class="num">{{ stats.total }}</div><div class="name">已学单词</div></div>
        <div class="stat-box"><div class="num color-red">{{ stats.dueNow }}</div><div class="name">现在待复习</div></div>
        <div class="stat-box"><div class="num">{{ stats.dueToday }}</div><div class="name">今天内到期</div></div>
        <div class="stat-box"><div class="num">{{ stats.learning }}</div><div class="name">学习中</div></div>
        <div class="stat-box"><div class="num">{{ stats.review }}</div><div class="name">复习中</div></div>
      </div>

      <div class="flex items-center gap-3 mb-3 flex-wrap">
        <div class="flex gap-2">
          <BaseButton
            v-for="f in FILTERS"
            :key="f.key"
            :type="filter === f.key ? 'primary' : 'info'"
            @click="filter = f.key"
          >
            {{ f.label }}
          </BaseButton>
        </div>
        <BaseInput v-model="keyword" clearable placeholder="搜索单词或中文" class="w-60" />
        <div class="flex items-center gap-2 text-sm">
          排序：
          <select v-model="sortKey" class="sort-select">
            <option value="due">下次复习时间</option>
            <option value="last">最近复习</option>
            <option value="lapses">遗忘次数</option>
            <option value="reps">复习次数</option>
          </select>
        </div>
      </div>

      <div v-if="!rows.length" class="center flex-col gap-2 py-20 color-gray">
        <div>还没有学习记录</div>
        <div class="text-sm">去「单词」里学完一组，这里就会出现记录</div>
      </div>

      <table v-else class="fsrs-table">
        <thead>
          <tr>
            <th>单词</th>
            <th>释义</th>
            <th>状态</th>
            <th>下次复习</th>
            <th>上次复习</th>
            <th>复习次数</th>
            <th>遗忘次数</th>
            <th>稳定性</th>
            <th>难度</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in pageList" :key="r.word">
            <td class="word cursor-pointer" @click="play(r.word)" title="点击发音">{{ r.word }}</td>
            <td class="trans">{{ r.trans }}</td>
            <td>
              <span class="tag" :class="`s${r.state}`">{{ STATE_LABEL[r.state] ?? '-' }}</span>
            </td>
            <td :class="r.isDue && 'color-red'">{{ fmtDue(r.due) }}</td>
            <td>{{ fmtTime(r.last) }}</td>
            <td>{{ r.reps }}</td>
            <td>{{ r.lapses }}</td>
            <td>{{ r.stability.toFixed(1) }} 天</td>
            <td>{{ r.difficulty.toFixed(1) }}</td>
          </tr>
        </tbody>
      </table>

      <div class="center mt-4" v-if="filtered.length > pageSize">
        <Pagination v-model:currentPage="page" v-model:pageSize="pageSize" :total="filtered.length" />
      </div>
    </div>
  </BasePage>
</template>

<style scoped lang="scss">
.stat-box {
  @apply rounded-lg p-3 text-center bg-second;
  .num {
    @apply text-2xl font-bold;
  }
  .name {
    @apply text-sm color-gray mt-1;
  }
}
.sort-select {
  @apply rounded px-2 py-1 bg-second;
  border: 1px solid var(--color-item-border);
  color: inherit;
}
.fsrs-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.95rem;
  th,
  td {
    padding: 0.55rem 0.6rem;
    text-align: left;
    border-bottom: 1px solid var(--color-item-border);
  }
  th {
    @apply color-gray font-normal text-sm;
  }
  .word {
    font-size: 1.1rem;
  }
  .trans {
    max-width: 16rem;
    @apply color-gray;
  }
  .tag {
    @apply rounded px-2 py-0.5 text-xs;
    &.s0 {
      background: rgba(150, 150, 150, 0.2);
    }
    &.s1,
    &.s3 {
      background: rgba(255, 170, 0, 0.2);
    }
    &.s2 {
      background: rgba(22, 163, 74, 0.2);
    }
  }
}
</style>
