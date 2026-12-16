<script setup lang="ts">
import { computed, onBeforeUnmount, onDeactivated, onMounted, ref, watch } from 'vue'

const props = defineProps<{ label: string; sourceKey: string; en: boolean }>()
const emit = defineEmits<{ stopPlayback: []; example: [] }>()

const limit = 60
const phase = ref<'idle' | 'pending' | 'recording' | 'finishing'>('idle')
const elapsed = ref(0)
const player = ref<HTMLAudioElement>()
const take = ref<{ label: string; url: string }>()
const errors = {
  unsupported: [
    '请用支持录音的浏览器通过 HTTPS 打开页面。',
    'Open this page over HTTPS in a browser that supports recording.',
  ],
  denied: ['请在浏览器的网站设置中允许使用麦克风。', 'Allow microphone access in your browser’s site settings.'],
  missing: ['未找到麦克风，请接入后重试。', 'No microphone found. Connect one and try again.'],
  busy: ['无法使用麦克风，请检查设备是否被占用。', 'The microphone is unavailable. Check if another app is using it.'],
  failed: ['未能完成录音，请重试。', 'Could not finish recording. Try again.'],
}
const error = ref<keyof typeof errors>()
const action = computed(() => {
  if (phase.value === 'pending') return props.en ? 'Cancel' : '取消'
  if (phase.value === 'recording') return props.en ? 'Stop' : '停止录音'
  if (phase.value === 'finishing') return props.en ? 'Finishing…' : '处理中…'
  if (take.value) return props.en ? 'Record again' : '重录'
  return props.en ? 'Record' : '开始录音'
})

let generation = 0
let recorder: MediaRecorder | undefined
let timer: number | undefined
let deadline: number | undefined

function clearTake() {
  player.value?.pause()
  if (take.value) URL.revokeObjectURL(take.value.url)
  take.value = undefined
}

function release() {
  window.clearInterval(timer)
  window.clearTimeout(deadline)
  recorder?.stream.getTracks().forEach(track => track.stop())
  recorder = undefined
}

function cancel() {
  // 旧的授权请求和异步录音事件都不能覆盖新素材。
  generation++
  release()
  phase.value = 'idle'
}

function stop() {
  if (phase.value === 'pending') return cancel()
  if (phase.value !== 'recording' || !recorder) return
  phase.value = 'finishing'
  try {
    if (recorder.state !== 'inactive') recorder.stop()
  } catch {
    generation++
    phase.value = 'idle'
    error.value = 'failed'
  } finally {
    // 不等最后一个 dataavailable 事件就释放麦克风。
    release()
  }
}

async function start() {
  error.value = undefined
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    error.value = 'unsupported'
    return
  }
  player.value?.pause()
  phase.value = 'pending'
  const id = ++generation
  let stream: MediaStream | undefined
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    if (id !== generation || document.hidden) {
      stream.getTracks().forEach(track => track.stop())
      if (id === generation) cancel()
      return
    }

    const current = new MediaRecorder(stream)
    recorder = current
    const label = props.label
    const chunks: Blob[] = []
    current.ondataavailable = event => {
      if (id === generation && event.data.size) chunks.push(event.data)
    }
    current.onerror = () => {
      if (id !== generation) return
      cancel()
      error.value = 'failed'
    }
    current.onstop = () => {
      if (id !== generation) return
      release()
      phase.value = 'idle'
      if (!chunks.length) {
        error.value = 'failed'
        return
      }
      const blob = new Blob(chunks, { type: chunks[0]?.type || current.mimeType })
      clearTake()
      take.value = { label, url: URL.createObjectURL(blob) }
    }
    current.start()
    phase.value = 'recording'
    elapsed.value = 0
    const started = performance.now()
    deadline = window.setTimeout(stop, limit * 1000)
    timer = window.setInterval(() => {
      elapsed.value = Math.min(limit, Math.floor((performance.now() - started) / 1000))
    }, 250)
  } catch (reason) {
    if (id !== generation) return
    if (!recorder) stream?.getTracks().forEach(track => track.stop())
    cancel()
    const name = reason instanceof Error ? reason.name : ''
    if (name === 'NotAllowedError' || name === 'SecurityError') error.value = 'denied'
    else if (name === 'NotFoundError') error.value = 'missing'
    else if (name === 'NotReadableError') error.value = 'busy'
    else error.value = 'failed'
  }
}

defineExpose({ pauseTake: () => player.value?.pause() })

function playExample() {
  player.value?.pause()
  emit('example')
}

function reset() {
  cancel()
  clearTake()
  error.value = undefined
}

function suspend() {
  player.value?.pause()
  stop()
}

function onVisibilityChange() {
  if (document.hidden) suspend()
}

watch(() => props.sourceKey, reset, { flush: 'sync' })
onMounted(() => {
  document.addEventListener('visibilitychange', onVisibilityChange)
  window.addEventListener('pagehide', suspend)
})
onDeactivated(suspend)
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onVisibilityChange)
  window.removeEventListener('pagehide', suspend)
  reset()
})
</script>

<template>
  <section class="voice-recorder" @keydown.stop>
    <div class="voice-row">
      <strong>{{ en ? 'My recording' : '我的跟读' }}</strong>
      <span v-if="phase === 'recording'" class="voice-time">{{ elapsed }} / {{ limit }} s</span>
      <span v-else class="voice-note">{{ en ? 'Only on this device · 60 s max' : '仅本机暂存 · 最长 60 秒' }}</span>
    </div>
    <div class="voice-row">
      <button
        type="button"
        class="voice-action"
        :class="{ active: phase === 'recording' }"
        :disabled="phase === 'finishing'"
        @click="phase === 'idle' ? start() : stop()"
      >
        {{ action }}
      </button>
      <button type="button" @click="playExample">{{ en ? 'Play example' : '听原句' }}</button>
      <button v-if="take && phase === 'idle'" type="button" class="voice-delete" @click="reset">
        {{ en ? 'Delete' : '删除录音' }}
      </button>
    </div>
    <div role="status" class="voice-note">
      <span v-if="error" class="voice-error">{{ errors[error][en ? 1 : 0] }}</span>
      <span v-else-if="phase === 'pending'">{{ en ? 'Waiting for microphone access…' : '等待麦克风授权…' }}</span>
      <span v-else-if="phase === 'recording'">
        {{
          en ? 'Recording. Use headphones to keep the example out of your take.' : '录音中，戴耳机跟读可避免录入原声。'
        }}
      </span>
    </div>
    <template v-if="take && phase === 'idle'">
      <span v-if="take.label" class="voice-label">{{ take.label }}</span>
      <audio
        ref="player"
        controls
        :src="take.url"
        :aria-label="en ? 'Play my recording' : '回听我的跟读'"
        @play="emit('stopPlayback')"
      />
    </template>
  </section>
</template>

<style scoped lang="scss">
.voice-recorder {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.75rem;
  padding: 1rem;
  background: var(--color-card-bg);
  border: 1px solid var(--color-line);
  border-radius: 0.85rem;
  color: var(--color-main-text);
  text-align: left;
}
.voice-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
  strong {
    margin-right: auto;
  }
}
.voice-note,
.voice-label,
.voice-time {
  font-size: 0.85rem;
  overflow-wrap: anywhere;
}
.voice-note {
  color: var(--color-sub-text);
  &:empty {
    display: none;
  }
}
.voice-time,
.voice-error {
  color: #ce3844;
  font-variant-numeric: tabular-nums;
}
button {
  background: var(--color-second);
  border: 1px solid var(--color-line);
  border-radius: 0.55rem;
  color: inherit;
  font: inherit;
  font-size: 0.9rem;
  padding: 0.6rem 0.9rem;
  cursor: pointer;
  &:hover {
    border-color: var(--color-select-bg);
  }
  &:disabled {
    opacity: 0.6;
    cursor: wait;
  }
}
.voice-action {
  background: var(--color-select-bg);
  border-color: transparent;
  color: var(--color-reverse-white);
  font-weight: 600;
  &.active {
    background: #c53040;
    color: white;
  }
}
.voice-delete {
  margin-left: auto;
  background: transparent;
  border-color: transparent;
}
audio {
  width: 100%;
  height: 2.7rem;
}
html.dark .voice-recorder {
  color-scheme: dark;
  .voice-time,
  .voice-error {
    color: #ff9097;
  }
}
</style>
