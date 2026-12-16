<script lang="ts">
// A local File is kept in memory only for a direct switch between the two practice routes.
let transfer: { source: PracticeSource; index: number; stars: number[]; rate: number } | undefined
</script>

<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, shallowRef, watch, nextTick } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { withAppBaseURL } from '@/core/utils/base-url.ts'
import { ttsTextHash } from '@/core/hooks/sound.ts'
import { usePracticePlayer, type PracticeMode, type PracticeSource } from '@/core/hooks/usePracticePlayer.ts'
import { checkDictation } from '@/core/utils/practice.ts'
import { lessonClips, readPracticeMedia, type Lesson } from '@/core/utils/practice-media.ts'
import VoiceRecorder from './VoiceRecorder.vue'

const props = defineProps<{ speaking?: boolean }>()
const { locale } = useI18n()
const en = computed(() => !['zh', 'tw'].includes(locale.value))
const tr = (cn: string, english: string) => (en.value ? english : cn)
const initial = props.speaking ? 'echo' : 'focus'
const {
  media,
  source,
  index,
  clip,
  mode,
  phase,
  active,
  repeat,
  rate,
  duration,
  time,
  remaining,
  myLines,
  continuous,
  stop,
  release,
  load,
  jump,
  toggle,
  seek,
  setMode,
  sync,
  ended,
  metadata,
  fail,
} = usePracticePlayer(initial)
const lessons = shallowRef<Lesson[]>([])
const lessonId = ref(11052)
const lesson = computed(() => lessons.value.find(row => row.id === lessonId.value))
const filePicker = ref<HTMLInputElement>()
const queue = ref<HTMLElement>()
const recorder = ref<InstanceType<typeof VoiceRecorder>>()
const loading = ref(true)
const importing = ref(false)
const warning = ref('')
const display = ref<'both' | 'de' | 'blind'>(en.value ? 'de' : 'both')
const reveal = ref(false)
const onlyStars = ref(false)
const stars = ref(new Set<number>())
const answer = ref('')
const result = ref<ReturnType<typeof checkDictation>>()
const page = ref(0)
const batch = 60
const storageKey = 'typewords-de-listen-v1'
const manual = computed(() => !!source.value.manual)
const role = computed(() => mode.value === 'role')
const dictation = computed(() => mode.value === 'dictation')
const isMine = (i: number) => role.value && myLines.value.has(i)
const hidden = (i: number) => display.value === 'blind' || dictation.value || isMine(i)
const showLine = computed(() => !hidden(index.value) || reveal.value)
const lineLabel = computed(() => tr('第 ' + (index.value + 1) + ' 句', 'Line ' + (index.value + 1)))
const modes = computed<{ key: PracticeMode; name: string; tip: string }[]>(() =>
  props.speaking
    ? [
        {
          key: 'echo',
          name: tr('听后复述', 'Repeat'),
          tip: tr('听完一句，利用倒计时复述。时间到后自动继续。', 'Listen, then repeat during the countdown.'),
        },
        {
          key: 'shadow',
          name: tr('影子跟读', 'Shadow'),
          tip: tr(
            '原声连续播放。慢半拍开口，模仿重音和节奏。',
            'Stay half a beat behind the speaker and follow the rhythm.'
          ),
        },
        {
          key: 'role',
          name: tr('角色对话', 'Role play'),
          tip: tr(
            '勾选你想扮演的台词。轮到你时原声静音，用德语接话。',
            'Tick your lines. The player pauses for you to reply.'
          ),
        },
      ]
    : [
        {
          key: 'focus',
          name: tr('逐句精听', 'Listen'),
          tip: tr('每句结束后暂停。点循环可反复听同一句。', 'Pause after each line, or loop it to listen again.'),
        },
        {
          key: 'continuous',
          name: tr('连续播放', 'Continuous'),
          tip: tr('从当前句连续听到最后。试试关掉字幕，只听声音。', 'Listen through to the end. Try hiding the text.'),
        },
        {
          key: 'dictation',
          name: tr('听写', 'Dictation'),
          tip: tr(
            '听一句，写下德语。忽略标点和大小写，保留变音字母。',
            'Type what you hear. Punctuation and case are optional, umlauts matter.'
          ),
        },
      ]
)
const tip = computed(() => modes.value.find(m => m.key === mode.value)?.tip)
const status = computed(() => {
  if (phase.value === 'gap')
    return remaining.value ? tr('你来说 · ', 'Your turn · ') + remaining.value + ' s' : tr('正在准备…', 'Preparing…')
  if (phase.value === 'done') return tr('本轮完成 · 可重播', 'Finished · Replay')
  if (phase.value === 'playing') return tr('正在播放', 'Playing')
  if (phase.value === 'error') return tr('播放失败', 'Unavailable')
  return tr('点播放开始', 'Press play')
})
const indices = computed(() => source.value.clips.map((_, i) => i).filter(i => !onlyStars.value || stars.value.has(i)))
const visible = computed(() => indices.value.slice(page.value * batch, (page.value + 1) * batch))
let generation = 0
let alive = true
const revision = ref(0)

function stamp(t: number, precision = false) {
  const whole = [Math.floor(t / 60), Math.floor(t % 60)].map(n => String(n).padStart(2, '0')).join(':')
  return whole + (precision ? '.' + (Math.floor(t * 10) % 10) : '')
}
function readProgress(key: string) {
  try {
    return JSON.parse(localStorage.getItem(storageKey + key) || 'null')
  } catch {
    return null
  }
}
function saveProgress() {
  if (!clip.value || source.value.file) return
  try {
    localStorage.setItem(storageKey, String(lessonId.value))
    localStorage.setItem(
      storageKey + '-' + lessonId.value,
      JSON.stringify({ index: index.value, stars: [...stars.value] })
    )
  } catch {
    /* Playback is independent of persistent storage. */
  }
}
function resetAnswer() {
  answer.value = ''
  result.value = undefined
  reveal.value = false
}
function showCurrent() {
  const n = indices.value.indexOf(index.value)
  if (n < 0) return
  page.value = Math.floor(n / batch)
  nextTick(() => {
    const box = queue.value
    const selected = box?.querySelector<HTMLElement>('[aria-current=true]')
    if (!box || !selected) return
    const a = selected.getBoundingClientRect(),
      b = box.getBoundingClientRect()
    if (a.top < b.top || a.bottom > b.bottom) box.scrollTop += a.top - b.top - box.clientHeight * 0.3
  })
}
function present(next: PracticeSource, start: number, savedStars: number[]) {
  revision.value++
  page.value = 0
  onlyStars.value = false
  stars.value = new Set(savedStars.filter(i => Number.isInteger(i) && i >= 0 && i < next.clips.length))
  resetAnswer()
  warning.value = ''
  load(next, Number.isInteger(start) && start >= 0 && start < next.clips.length ? start : 0)
  if (next.manual && (role.value || dictation.value)) setMode(initial)
  showCurrent()
}
function chooseLesson(id: number) {
  const row = lessons.value.find(x => x.id === id) || lessons.value[0]
  if (!row) return
  generation++
  importing.value = false
  lessonId.value = row.id
  const previous = readProgress('-' + row.id)
  const clips = lessonClips(row, text => withAppBaseURL('/sound/de/tts/' + ttsTextHash(text) + '.mp3'))
  present({ clips }, previous?.index, Array.isArray(previous?.stars) ? previous.stars : [])
  saveProgress()
}
async function loadBooks() {
  loading.value = true
  try {
    const books = await Promise.all(
      ['1', '2'].map(async part => {
        const response = await fetch(withAppBaseURL('/dicts/de/article/de-text-a1' + part + '.json'))
        if (!response.ok) throw new Error()
        const rows: Lesson[] = await response.json()
        return rows.map(row => ({ ...row, level: 'A1.' + part }))
      })
    )
    if (!alive) return
    lessons.value = books.flat()
    if (!clip.value && !importing.value) chooseLesson(Number(readProgress('')) || 11052)
  } catch {
    if (alive)
      warning.value = tr(
        '内置课文加载失败，可重试或导入本地素材。',
        'Could not load lessons. Retry or open a local file.'
      )
  } finally {
    loading.value = false
  }
}
function chooseFiles() {
  stop(true)
  filePicker.value?.click()
}
function resetRole() {
  stop()
  reveal.value = false
}
function turnPage(offset: number) {
  page.value += offset
  queue.value?.scrollTo(0, 0)
}
async function openFiles(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files || [])
  input.value = ''
  if (!files.length) return
  const id = ++generation
  stop()
  importing.value = true
  warning.value = ''
  try {
    const next = await readPracticeMedia(files, source.value.file)
    if (alive && id === generation) present(next, 0, [])
  } catch (e) {
    if (!alive || id !== generation) return
    const reason = (e as Error).message
    warning.value =
      reason === 'selection'
        ? tr('请选择一个音视频文件，可同时选一份字幕。', 'Choose one media file with up to one subtitle file.')
        : reason === 'subtitle'
          ? tr(
              '找不到有效时间轴，请检查字幕格式、时长和 UTF-8 编码。',
              'No usable captions. Check timestamps and UTF-8 encoding.'
            )
          : reason === 'size'
            ? tr('字幕文件不能超过 4 MB。', 'Subtitle files must be 4 MB or smaller.')
            : tr('浏览器无法读取该媒体，请尝试 MP3 或 MP4。', 'Cannot read the media. Try MP3 or MP4.')
  } finally {
    if (id === generation) importing.value = false
  }
}
function mark(side: 'start' | 'end' | 'reset') {
  const point = time.value,
    c = clip.value
  if ((side === 'start' && point >= c.end - 0.1) || (side === 'end' && point <= c.start + 0.1)) {
    warning.value = tr('终点须晚于起点。', 'The end must come after the start.')
    return
  }
  stop()
  warning.value = ''
  const range = side === 'reset' ? { start: 0, end: source.value.duration } : { [side]: point }
  source.value = { ...source.value, clips: [{ ...c, ...range }] }
  jump(0, false)
}
function star() {
  if (stars.value.has(index.value)) stars.value.delete(index.value)
  else stars.value.add(index.value)
  if (!stars.value.size) onlyStars.value = false
  saveProgress()
}
function submit() {
  if (answer.value.trim() && clip.value.de) result.value = checkDictation(answer.value, clip.value.de)
}
function onKey(e: KeyboardEvent) {
  if (e.target instanceof HTMLElement && e.target.closest('button,input,textarea,select,audio,[contenteditable]'))
    return
  if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return
  if (e.code === 'Space') {
    e.preventDefault()
    toggle()
  }
  if (e.key === 'ArrowRight') jump(index.value + 1)
  if (e.key === 'ArrowLeft') jump(index.value - 1)
}
function whenHidden() {
  if (document.hidden && active.value) stop(true)
}
watch(index, () => {
  resetAnswer()
  saveProgress()
  showCurrent()
})
watch(mode, resetAnswer)
watch(display, () => {
  reveal.value = false
})
watch(rate, n => {
  if (media.value) media.value.playbackRate = n
})
watch(onlyStars, () => {
  page.value = 0
  showCurrent()
})
watch(phase, n => {
  if (n === 'playing') recorder.value?.pauseTake()
})
onMounted(() => {
  if (transfer) {
    rate.value = transfer.rate
    present(transfer.source, transfer.index, transfer.stars)
    transfer = undefined
  }
  loadBooks()
  document.addEventListener('keydown', onKey)
  document.addEventListener('visibilitychange', whenHidden)
})
onBeforeRouteLeave(to => {
  if (source.value.file && ['/listening', '/speaking'].includes(to.path.replace(/\/$/, ''))) {
    transfer = { source: source.value, index: index.value, stars: [...stars.value], rate: rate.value }
  } else transfer = undefined
})
onBeforeUnmount(() => {
  alive = false
  generation++
  document.removeEventListener('keydown', onKey)
  document.removeEventListener('visibilitychange', whenHidden)
  release()
})
</script>
<template>
  <main class="room rr-block">
    <div class="room-heading">
      <h1>
        <IconPhMicrophone v-if="speaking" /><IconPhHeadphones v-else />{{
          speaking ? tr('口语', 'Speaking') : tr('听力', 'Listening')
        }}
      </h1>
      <NuxtLink :to="speaking ? '/listening' : '/speaking'">
        {{ speaking ? tr('切换到听力', 'Listening') : tr('切换到口语', 'Speaking') }} <IconPhArrowRight />
      </NuxtLink>
    </div>
    <div class="sources">
      <select
        :value="source.file ? 'local' : lessonId"
        :aria-label="tr('选择练习素材', 'Lesson')"
        @change="chooseLesson(Number(($event.target as HTMLSelectElement).value))"
      >
        <option v-if="source.file" value="local">{{ source.file.name }}</option>
        <option v-else-if="!lessons.length" :value="lessonId">{{ tr('内置课文', 'Built-in lessons') }}</option>
        <optgroup v-for="level in ['A1.1', 'A1.2']" :key="level" :label="level">
          <option v-for="row in lessons.filter(l => l.level === level)" :key="row.id" :value="row.id">
            {{ level }} · {{ row.title }}{{ en ? '' : '  ' + row.titleTranslate }}
          </option>
        </optgroup>
      </select>
      <button class="open-file" :disabled="importing" @click="chooseFiles">
        <IconPhFolderOpen />{{ importing ? tr('读取中…', 'Opening…') : tr('导入本地素材', 'Open files') }}
      </button>
      <input
        ref="filePicker"
        type="file"
        multiple
        hidden
        accept="audio/*,video/*,.srt,.vtt,.lrc,.mp3,.mp4,.m4a,.webm,.mov,.wav"
        @change="openFiles"
      />
    </div>
    <div class="source-help">
      <span>{{
        tr(
          '可同时选择音视频和 SRT / VTT / LRC 字幕，或单独补选字幕。文件和录音只在本机处理。',
          'Choose media with SRT, VTT or LRC, or add subtitles later. Files and recordings stay on this device.'
        )
      }}</span>
      <button v-if="source.file && lessons.length" @click="chooseLesson(lessonId)">
        {{ tr('关闭本地素材', 'Close file') }}
      </button>
    </div>
    <div v-if="warning || phase === 'error'" role="alert" class="notice">
      {{ warning || tr('未能播放，请重试或检查文件格式。', 'Playback failed. Try again or check the format.') }}
      <button v-if="!lessons.length && !loading" @click="loadBooks">{{ tr('重试', 'Retry') }}</button>
      <button v-else-if="warning" @click="warning = ''">{{ tr('知道了', 'Dismiss') }}</button>
    </div>
    <div v-if="loading && !clip" class="load">{{ tr('正在载入课文…', 'Loading lessons…') }}</div>
    <div class="columns" v-show="clip">
      <div class="practice">
        <section class="pane">
          <div class="tabs" role="group" :aria-label="tr('练习模式', 'Mode')">
            <button
              v-for="item in modes"
              :key="item.key"
              :aria-pressed="item.key === mode"
              :disabled="manual && (item.key === 'role' || item.key === 'dictation')"
              @click="setMode(item.key)"
            >
              {{ item.name }}
            </button>
          </div>
          <div class="stage">
            <div class="stage-head">
              <strong>{{
                manual
                  ? 'A – B'
                  : String(index + 1).padStart(2, '0') + ' / ' + String(source.clips.length).padStart(2, '0')
              }}</strong>
              <div class="flex-tools">
                <button v-if="!manual" :aria-pressed="stars.has(index)" @click="star">
                  <IconPhStarFill v-if="stars.has(index)" /><IconPhStar v-else />{{ tr('难句', 'Save') }}
                </button>
                <select v-if="!manual && !dictation" v-model="display" :aria-label="tr('字幕显示', 'Captions')">
                  <option value="both">{{ tr('德中对照', 'DE + 中文') }}</option>
                  <option value="de">{{ tr('只看德语', 'German') }}</option>
                  <option value="blind">{{ tr('盲听', 'Hidden') }}</option>
                </select>
              </div>
            </div>
            <video
              ref="media"
              v-show="source.video && display !== 'blind' && !dictation"
              preload="auto"
              playsinline
              @timeupdate="sync"
              @ended="ended"
              @loadedmetadata="metadata"
              @error="fail"
            />
            <div v-if="clip" class="sentence" :class="{ compact: source.video && display !== 'blind' && !dictation }">
              <template v-if="manual">
                <h2>{{ tr('听一段，练一段', 'Choose a passage') }}</h2>
                <p>
                  {{
                    tr(
                      '拖动进度条设定起止点，或补选字幕逐句练习。',
                      'Set A and B on the timeline, or add captions for line-by-line practice.'
                    )
                  }}
                </p>
              </template>
              <template v-else-if="showLine">
                <h2 lang="de">
                  {{ clip.de || (display === 'both' ? clip.zh : tr('没有德语字幕', 'No German text')) }}
                </h2>
                <p v-if="clip.de && clip.zh && display === 'both'">{{ clip.zh }}</p>
              </template>
              <template v-else-if="dictation">
                <form @submit.prevent="submit">
                  <div class="answer">
                    <input
                      v-model="answer"
                      lang="de"
                      autocapitalize="off"
                      autocomplete="off"
                      :spellcheck="false"
                      :aria-label="tr('听写答案', 'Your answer')"
                      :placeholder="tr('播放原句，写下听到的德语…', 'Type what you hear…')"
                      maxlength="4096"
                      @input="result = undefined"
                    />
                    <button :disabled="!clip.de || !answer.trim()">{{ tr('检查', 'Check') }}</button>
                  </div>
                  <div v-if="!clip.de">
                    {{ tr('此句没有德语字幕，试试下一句。', 'No German text here. Try the next line.') }}
                  </div>
                  <div v-else-if="result" class="dictation-result" role="status">
                    <span v-if="result.correct">{{ tr('完全正确！', 'Correct!') }}</span>
                    <template v-else>
                      <small>{{
                        result.words.every(w => w.ok)
                          ? tr('多写了词，请再听一遍。', 'Extra words. Listen again.')
                          : tr('下划线标出了需要检查的词。', 'Check the underlined words.')
                      }}</small>
                      <span v-for="(w, i) in result.words" :key="i" :class="{ miss: !w.ok }">{{ w.word }} </span>
                    </template>
                  </div>
                </form>
              </template>
              <template v-else>
                <h2>
                  {{
                    isMine(index) ? tr('轮到你接话', 'Your turn') : tr('先听，再试着说出来', 'Listen first, then speak')
                  }}
                </h2>
                <p v-if="isMine(index) && display === 'both'">{{ clip.zh }}</p>
              </template>
              <button v-if="!manual && hidden(index)" class="reveal" @click="reveal = !reveal">
                {{ reveal ? tr('收起原句', 'Hide text') : tr('查看原句', 'Show text') }}
              </button>
            </div>
            <div class="timeline">
              <input
                :value="time"
                type="range"
                min="0"
                :max="duration || 1"
                :disabled="!duration"
                step="0.01"
                :aria-label="tr('播放位置', 'Seek')"
                @input="seek(Number(($event.target as HTMLInputElement).value))"
              />
              <div class="clock">
                <span>{{ stamp(time) }}</span
                ><span class="phase">{{ status }}</span
                ><span>{{ stamp(duration) }}</span>
              </div>
            </div>
          </div>
          <div v-if="manual && clip" class="ab-controls">
            <button @click="mark('start')">A · {{ stamp(clip.start, true) }}</button>
            <button @click="mark('end')">B · {{ stamp(clip.end, true) }}</button>
            <button @click="mark('reset')">{{ tr('重置', 'Reset') }}</button>
          </div>
          <div class="transport">
            <button
              v-if="!continuous && !role"
              :aria-label="tr('单句循环', 'Loop')"
              :aria-pressed="repeat"
              @click="repeat = !repeat"
            >
              <IconPhRepeatOnce /><span>{{ tr('循环', 'Loop') }}</span>
            </button>
            <div v-else />
            <div class="primary-controls">
              <button :disabled="index === 0" :aria-label="tr('上一句', 'Previous')" @click="jump(index - 1)">
                <IconPhSkipBackFill />
              </button>
              <button class="play" :aria-label="active ? tr('暂停', 'Pause') : tr('播放', 'Play')" @click="toggle">
                <IconPhPauseFill v-if="active" /><IconPhPlayFill v-else />
              </button>
              <button
                :disabled="index + 1 >= source.clips.length"
                :aria-label="tr('下一句', 'Next')"
                @click="jump(index + 1)"
              >
                <IconPhSkipForwardFill />
              </button>
            </div>
            <select v-model.number="rate" :aria-label="tr('语速', 'Speed')">
              <option v-for="n in [0.6, 0.75, 0.85, 1, 1.15, 1.25, 1.5]" :key="n" :value="n">{{ n }}×</option>
            </select>
          </div>
          <div class="tip">{{ tip }}</div>
        </section>
        <VoiceRecorder
          v-if="speaking"
          ref="recorder"
          :en="en"
          :label="manual ? tr('选段', 'Clip') : lineLabel"
          :source-key="String(revision)"
          @stop-playback="stop()"
          @example="jump(index, true, true)"
        />
        <div v-else class="follow-up">
          <span>{{ tr('听懂了？试试不看原文说一遍。', 'Ready to say it yourself?') }}</span>
          <NuxtLink to="/speaking">{{ tr('跟读这句', 'Practise speaking') }} <IconPhArrowRight /></NuxtLink>
        </div>
      </div>
      <aside class="pane">
        <div class="queue-head">
          <strong>{{ tr('句子列表', 'Transcript') }}</strong>
          <button v-if="!manual" :aria-pressed="onlyStars" @click="onlyStars = !onlyStars">
            {{ onlyStars ? tr('查看全部', 'Show all') : tr('难句 ', 'Saved ') + stars.size }}
          </button>
        </div>
        <div class="byline">
          {{
            source.file
              ? tr('本地素材 · 刷新后清空', 'Local file · Clears on refresh')
              : (lesson?.level || '') + tr(' · 合成语音 · 本机保存进度', ' · AI voice · Progress on device')
          }}
        </div>
        <div ref="queue" class="queue">
          <div v-if="!visible.length" class="empty">
            {{ tr('点播放器上的星标，收集想再练的句子。', 'Star a line to practise it again.') }}
          </div>
          <div v-for="i in visible" :key="i" class="cue" :aria-current="index === i">
            <input
              v-if="role"
              v-model="myLines"
              type="checkbox"
              :value="i"
              :aria-label="tr('我来读第 ' + (i + 1) + ' 句', 'My line ' + (i + 1))"
              @change="resetRole"
            />
            <button @click="jump(i)">
              <small>{{ source.file ? stamp(source.clips[i].start) : String(i + 1).padStart(2, '0') }}</small>
              <span class="cue-words">
                <span v-if="manual">{{ tr('手动选段', 'Manual range') }}</span>
                <span v-else-if="hidden(i)">{{
                  isMine(i) ? tr('你来接话', 'Your line') : tr('第 ' + (i + 1) + ' 句', 'Line ' + (i + 1))
                }}</span>
                <template v-else>
                  <span lang="de">{{ source.clips[i].de || (display === 'both' ? source.clips[i].zh : '—') }}</span>
                  <small v-if="display === 'both' && source.clips[i].de && source.clips[i].zh">{{
                    source.clips[i].zh
                  }}</small>
                </template>
              </span>
              <IconPhStarFill v-if="stars.has(i)" class="star" />
            </button>
          </div>
        </div>
        <div class="paging" v-if="indices.length > batch">
          <button :disabled="page === 0" @click="turnPage(-1)">
            {{ tr('上一页', 'Previous') }}
          </button>
          <span>{{ page + 1 }} / {{ Math.ceil(indices.length / batch) }}</span>
          <button :disabled="(page + 1) * batch >= indices.length" @click="turnPage(1)">
            {{ tr('下一页', 'Next') }}
          </button>
        </div>
      </aside>
    </div>
  </main>
</template>

<style scoped lang="scss">
.room {
  --accent: var(--color-link);
  --active: color-mix(in srgb, var(--accent) 10%, var(--color-card-bg));
  width: 100%;
  max-width: 1180px;
  margin: 0 auto;
  padding: 1.15rem clamp(1rem, 3vw, 2.25rem) 2rem;
  color: var(--color-main-text);
  font-size: 0.94rem;
  line-height: 1.5;
}
html.dark .room {
  --accent: #94c7ff;
  color-scheme: dark;
}
.room,
.room * {
  box-sizing: border-box;
}
h1,
h2,
p {
  margin: 0;
}
button,
select,
input {
  font: inherit;
  color: inherit;
  min-width: 0;
}
button,
select {
  padding: 0.48rem 0.7rem;
  border: 1px solid transparent;
  border-radius: 0.55rem;
  min-height: 2.4rem;
  cursor: pointer;
  background: transparent;
}
button,
a,
h1,
.flex-tools,
.primary-controls,
.ab-controls {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
}
a {
  color: var(--accent);
  font-weight: 550;
}
a:hover {
  text-decoration: underline;
}
svg {
  flex: none;
  font-size: 1.2em;
}
button:not(:disabled):hover {
  background: var(--color-third);
}
button[aria-pressed='true'] {
  background: var(--active);
  color: var(--accent);
  font-weight: 650;
}
button:disabled,
input:disabled {
  opacity: 0.42;
  cursor: default;
}
button:focus-visible,
select:focus-visible,
input:focus-visible,
a:focus-visible {
  outline: 3px solid #61b9ff;
  outline-offset: 2px;
}
.room-heading,
.sources,
.source-help,
.notice,
.stage-head,
.clock,
.follow-up,
.queue-head,
.paging {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem;
}
.room-heading {
  min-height: 2.55rem;
  flex-wrap: wrap;
  padding-right: 105px;
  margin-bottom: 1.15rem;
}
h1 {
  font-size: clamp(1.35rem, 2.1vw, 1.8rem);
  letter-spacing: -0.03em;
  color: var(--color-reverse-black);
}
h1 svg {
  color: var(--accent);
}
select,
.pane,
.follow-up {
  background: var(--color-card-bg);
  border: 1px solid var(--color-line);
}
.sources select {
  flex: 1;
  min-height: 2.8rem;
  font-weight: 550;
  color: var(--color-reverse-black);
  text-overflow: ellipsis;
}
.sources .open-file,
.answer button,
.primary-controls .play {
  background: #2563eb;
  color: #fff;
  font-weight: 600;
  flex: none;
  &:not(:disabled):hover {
    background: #164ccc;
  }
}
.sources .open-file {
  min-height: 2.8rem;
  padding-inline: 1rem;
}
.source-help,
.tip,
.byline,
.empty {
  font-size: 0.84rem;
  line-height: 1.55;
}
.source-help {
  margin: 0.5rem 0 1.05rem;
  flex-wrap: wrap;
}
.source-help button,
.notice button {
  min-height: 2rem;
  color: var(--accent);
  padding: 0.15rem 0.4rem;
  flex: none;
}
.notice,
.load {
  padding: 0.8rem 1rem;
  margin-bottom: 1rem;
  border-radius: 0.75rem;
  background: var(--color-card-bg);
}
.notice {
  border-left: 4px solid #e09526;
  overflow-wrap: anywhere;
}
.columns {
  display: grid;
  grid-template-columns: minmax(0, 1.8fr) minmax(17rem, 1fr);
  align-items: start;
  gap: 1.2rem;
}
.practice {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1rem;
}
.pane,
.follow-up {
  border-radius: 1rem;
  overflow: hidden;
  box-shadow: 0 3px 12px #0f172a06;
}
.tabs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.3rem;
  padding: 0.55rem;
}
.tabs button {
  padding-inline: 0.25rem;
  font-weight: 600;
}
.stage {
  background: #152e4c;
  color: #fff;
  padding: 1.05rem clamp(1rem, 2.5vw, 1.8rem);
  color-scheme: dark;
}
.stage-head strong,
.phase {
  color: #8ed6ff;
  font-variant-numeric: tabular-nums;
}
.stage-head strong {
  font-size: 0.91rem;
  letter-spacing: 0.025em;
  white-space: nowrap;
}
.flex-tools {
  gap: 0.15rem;
  flex-wrap: wrap;
  justify-content: flex-end;
}
.flex-tools button,
.flex-tools select,
.reveal {
  font-size: 0.88rem;
  color: #deefff;
  min-height: 2.25rem;
  padding: 0.35rem 0.58rem;
}
.flex-tools select,
.reveal {
  background: #ffffff08;
  border: 1px solid #ffffff47;
}
.flex-tools option {
  color: #fff;
  background: #152e4c;
}
.flex-tools button[aria-pressed='true'] {
  color: #ffdc76;
  background: #ffffff0f;
}
.flex-tools button:not(:disabled):hover,
.reveal:not(:disabled):hover {
  background: #ffffff1a;
}
video {
  display: block;
  width: 100%;
  max-height: min(42vh, 24rem);
  margin: 0.9rem auto 0;
  border-radius: 0.7rem;
  background: #081729;
}
.sentence {
  min-height: clamp(12.5rem, 28vh, 17rem);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.85rem;
  padding: 1.25rem 0;
  text-align: center;
  overflow-wrap: anywhere;
}
.sentence.compact {
  min-height: 0;
}
.sentence h2 {
  font-size: clamp(1.5rem, 2.5vw, 2.1rem);
  line-height: 1.32;
  letter-spacing: -0.015em;
  font-weight: 650;
  text-wrap: balance;
  color: white;
}
.sentence p {
  font-size: 1.02rem;
  line-height: 1.65;
  color: #bad7f4;
  text-wrap: balance;
}
.sentence form {
  width: 100%;
}
.answer {
  display: flex;
  gap: 0.45rem;
  margin-bottom: 0.75rem;
}
.answer input {
  flex: 1;
  min-height: 2.9rem;
  padding: 0.6rem 0.8rem;
  border: 1px solid #779fc2;
  border-radius: 0.6rem;
  font-size: 1rem;
  background: #0f2239;
  color: #fff;
}
.answer input::placeholder {
  color: #b4cde5;
}
.dictation-result {
  color: #b6f2e3;
  font-size: 1.15rem;
}
.dictation-result small {
  display: block;
  color: #dbedff;
  margin-bottom: 0.6rem;
  font-size: 0.86rem;
}
.miss {
  color: #ffd39d;
  text-decoration: underline;
  text-underline-offset: 0.25rem;
}
.timeline input {
  display: block;
  width: 100%;
  height: 1.65rem;
  accent-color: #83d3ff;
  margin: 0;
  cursor: pointer;
}
.clock {
  font-size: 0.81rem;
  font-variant-numeric: tabular-nums;
  color: #c3d6e8;
}
.phase {
  font-size: 0.9rem;
  font-weight: 550;
  text-align: center;
}
.ab-controls {
  display: flex;
  flex-wrap: wrap;
  margin-top: 0.85rem;
  font-size: 0.86rem;
  font-variant-numeric: tabular-nums;
}
.ab-controls button {
  border-color: var(--color-line);
}
.transport {
  display: grid;
  align-items: center;
  grid-template-columns: 1fr auto 1fr;
  padding: 1.2rem 1.25rem 0.7rem;
}
.transport > button {
  justify-self: start;
}
.transport select {
  justify-self: end;
}
.primary-controls {
  gap: 0.6rem;
}
.primary-controls button {
  border-radius: 50%;
  width: 2.75rem;
  height: 2.75rem;
  padding: 0;
  color: var(--color-reverse-black);
  font-size: 1.12rem;
}
.primary-controls .play {
  width: 3.65rem;
  height: 3.65rem;
  font-size: 1.45rem;
  box-shadow: 0 4px 14px #2563eb36;
}
.tip {
  text-align: center;
  padding: 0 1rem 1.2rem;
}
.follow-up {
  flex-wrap: wrap;
  padding: 1rem 1.2rem;
  font-size: 0.9rem;
}
.queue-head {
  padding: 0.85rem 1.1rem 0;
  color: var(--color-reverse-black);
  font-size: 1.05rem;
}
.queue-head button {
  font-size: 0.84rem;
  color: var(--accent);
}
.byline {
  padding: 0.25rem 1.1rem 0.85rem;
  border-bottom: 1px solid var(--color-line);
}
.queue {
  max-height: clamp(23rem, 62vh, 40rem);
  overflow-y: auto;
  padding: 0.45rem;
  scrollbar-width: thin;
}
.empty {
  padding: 1.5rem 0.75rem;
}
.cue {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  border-radius: 0.7rem;
  &:hover {
    background: var(--color-second);
  }
  &[aria-current='true'] {
    background: var(--active);
    color: var(--accent);
  }
  &[aria-current='true'] button {
    font-weight: 600;
  }
}
.cue input {
  flex: none;
  cursor: pointer;
  width: 1.15rem;
  height: 1.15rem;
  margin-left: 0.55rem;
  accent-color: #2563eb;
}
.cue button {
  flex: 1;
  text-align: left;
  align-items: baseline;
  justify-content: flex-start;
  gap: 0.75rem;
  padding: 0.82rem 0.7rem;
  &:not(:disabled):hover {
    background: transparent;
  }
}
.cue small {
  font-size: 0.82rem;
  font-weight: 400;
  color: var(--color-main-text);
  font-variant-numeric: tabular-nums;
}
.cue-words {
  display: grid;
  gap: 0.27rem;
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.star {
  font-size: 0.9rem;
  color: #dd9813;
}
.paging {
  padding: 0.5rem 0.7rem;
  font-size: 0.85rem;
  border-top: 1px solid var(--color-line);
}
@media (max-width: 940px) {
  .columns {
    gap: 0.9rem;
    grid-template-columns: minmax(0, 1.55fr) minmax(15rem, 1fr);
  }
  .transport {
    padding-inline: 0.7rem;
  }
  .primary-controls {
    gap: 0.18rem;
  }
}
@media (max-width: 820px) {
  .room {
    padding: 0.7rem 0.8rem 2rem;
  }
  .columns {
    grid-template-columns: minmax(0, 1fr);
  }
  .room-heading {
    margin-bottom: 0.8rem;
  }
  .sentence {
    min-height: 11rem;
  }
  .queue {
    max-height: 23rem;
  }
  .source-help {
    margin-bottom: 0.7rem;
  }
}
@media (max-width: 520px) {
  .room {
    padding-inline: 0.55rem;
  }
  .room-heading {
    font-size: 0.82rem;
    gap: 0.4rem;
  }
  .room-heading h1 {
    font-size: 1.22rem;
  }
  .sources {
    gap: 0.4rem;
  }
  .sources select {
    padding-inline: 0.45rem;
    font-size: 1rem;
  }
  .sources .open-file {
    padding-inline: 0.6rem;
    font-size: 0.85rem;
  }
  .source-help,
  .tip,
  .byline {
    font-size: 0.8rem;
  }
  .tabs {
    padding: 0.42rem;
    gap: 0.15rem;
    font-size: 0.86rem;
  }
  .stage {
    padding: 0.8rem;
  }
  .flex-tools button,
  .flex-tools select {
    font-size: 0.82rem;
    padding: 0.28rem 0.4rem;
  }
  .stage-head {
    gap: 0.2rem;
  }
  .stage-head strong {
    font-size: 0.79rem;
  }
  .sentence {
    min-height: 10rem;
    padding: 1rem 0;
  }
  .sentence h2 {
    font-size: 1.42rem;
  }
  .sentence p {
    font-size: 0.94rem;
  }
  .transport {
    padding: 0.95rem 0.6rem 0.6rem;
  }
  .transport > button,
  .transport select {
    padding: 0.36rem;
    font-size: 0.86rem;
  }
  .transport > button span {
    display: none;
  }
  .primary-controls button {
    width: 2.5rem;
    height: 2.5rem;
  }
  .primary-controls .play {
    width: 3rem;
    height: 3rem;
  }
  .tip {
    padding-bottom: 0.9rem;
  }
  .ab-controls {
    font-size: 0.81rem;
    gap: 0.2rem;
  }
  .ab-controls button {
    padding: 0.38rem;
  }
  .follow-up {
    padding: 0.8rem;
  }
}
</style>
