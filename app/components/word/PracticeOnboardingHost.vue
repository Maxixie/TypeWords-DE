<script setup lang="ts">
/**
 * PracticeOnboardingHost — 引导 + 通知宿主组件
 *
 * 从 [id].vue 模板提取，负责：
 * - ConflictNotice（首次输入法冲突提示）
 * - CollectNotice（收藏引导弹窗）
 * - ConflictNotice2（无法输入？弹窗）
 * - Shepherd Tour 初始化
 */
import { watchOnce } from '@vueuse/core'
import CollectNotice from '@/components/dialog/CollectNotice.vue'
import ConflictNotice2 from '@/components/dialog/ConflictNotice2.vue'
import { useRoute } from 'vue-router'
import { _nextTick } from '@/core/utils'
import { isTourDone, runTour, TOUR_KEYS, type TourStepDef } from '@/core/utils/tour.ts'

interface IProps {
  /** 是否已加载完数据，有了 words 之后再初始化 Tour */
  ready: boolean
  /** 词典 ID，保留给后续引导扩展 */
  dictId: string
}

const props = defineProps<IProps>()

void props.dictId

const route = useRoute()

let showCollectNotice = $ref(false)
let showConflictNotice2 = $ref(false)

function openConflictNotice2() {
  showConflictNotice2 = true
}

defineExpose({
  openConflictNotice2,
})

// 德语版：新手教程（第一次进入单词练习时显示，可在「帮助」里重新打开）
const WORD_TOUR: TourStepDef[] = [
  {
    title: '欢迎来到单词练习',
    text: '这里用打字的方式背单词。每组 7 个词，按固定顺序练：<b>认读 → 跟打 ×2 → 听打 → 默打</b>。全部组学完后，再把今天的词打乱默打一次。下面带你认识一下页面。',
  },
  {
    el: '#word-wrap',
    title: '打字区',
    text: '直接用键盘打出单词，不需要点输入框。打对是绿色，打错是红色，打完按<b>空格</b>进入下一个。<br>注意：<b>大小写要打对</b>（名词首字母大写），<b>变音也必须打出来</b>（ä ö ü ß）。',
  },
  {
    el: '#word-sound',
    title: '发音',
    text: '点喇叭听读音。练习时会自动朗读，也可以随时再听一遍。',
  },
  {
    el: '#word-actions',
    title: '单词操作',
    text: '从左到右：<br>✓ 标记为已掌握（以后不再出现）<br>📝 写笔记<br>☆ 收藏<br>☆+ 收藏到指定单词本<br>↷ 跳过这个词',
  },
  {
    el: '#umlaut-keys',
    title: '变音字母按钮',
    text: '没有德语键盘时，点这里输入 ä ö ü ß 和大写的 Ä Ö Ü，点完可以继续用键盘打字。Mac 也可以用 Option+U 再按字母输入变音。',
  },
  {
    el: '#word-meta',
    title: '释义和词形',
    text: '这里是中文意思。名词会显示复数，动词会显示完成时。听打、默打阶段这里会按需要隐藏或显示。',
  },
  {
    el: '#word-stat',
    title: '进度',
    text: '当前第几个 / 错了几个 / 本轮共几个，还有学习时间和今天的总词数。上面的进度条显示现在在哪个阶段。',
  },
  {
    el: '#toolbar-icons',
    title: '工具栏',
    text: '从左到右：设置、音量和口音、跳到下一阶段、隐藏/显示单词、隐藏/显示释义、单词列表。鼠标停在图标上可以看到快捷键。',
  },
]

watchOnce(
  () => props.ready,
  ready => {
    if (!ready) return
    _nextTick(() => {
      runTour(TOUR_KEYS.word, WORD_TOUR, {
        onDone: () => {
          setTimeout(() => (showCollectNotice = true), 10000)
        },
      })
    }, 800)
  }
)

// 教程看过之后，才在稍后弹出收藏提示
if (!route.query.guide && isTourDone(TOUR_KEYS.word)) {
  setTimeout(() => {
    showCollectNotice = true
  }, 10000)
}
</script>

<template>
  <CollectNotice v-model="showCollectNotice" />
  <ConflictNotice2 v-model="showConflictNotice2" />
</template>
