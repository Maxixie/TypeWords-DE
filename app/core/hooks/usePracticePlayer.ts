import { computed, ref, shallowRef } from 'vue'
import { echoSeconds, type PracticeCue } from '../utils/practice.ts'

export type PracticeMode = 'focus' | 'continuous' | 'dictation' | 'echo' | 'shadow' | 'role'
export type Clip = PracticeCue & { url?: string }
export interface PracticeSource {
  clips: Clip[]
  // Only local media use a shared timeline. Built-in lines have individual MP3s.
  file?: File
  duration?: number
  video?: boolean
  manual?: boolean
}

export function usePracticePlayer(initial: PracticeMode) {
  const media = shallowRef<HTMLVideoElement | null>(null)
  const source = shallowRef<PracticeSource>({ clips: [] })
  const index = ref(0)
  const clip = computed(() => source.value.clips[index.value])
  const mode = ref(initial)
  const phase = ref<'idle' | 'playing' | 'gap' | 'done' | 'error'>('idle')
  const active = computed(() => phase.value === 'playing' || phase.value === 'gap')
  const repeat = ref(false)
  const rate = ref(1)
  const time = ref(0)
  const duration = ref(0)
  const remaining = ref(0)
  const myLines = ref(new Set<number>())
  const continuous = computed(() => mode.value === 'shadow' || mode.value === 'continuous')
  let currentUrl = ''
  let fileUrl = ''
  let sequence = 0
  let frame = 0
  let timeout: ReturnType<typeof setTimeout>
  let resume = false
  let example = false
  let waitingForDuration = false

  function stop(pause = false) {
    waitingForDuration = false
    resume = pause && phase.value === 'playing' && !example
    sequence++
    clearTimeout(timeout)
    cancelAnimationFrame(frame)
    media.value?.pause()
    phase.value = 'idle'
    remaining.value = 0
    example = false
  }

  function release() {
    stop()
    const m = media.value
    if (m) {
      m.removeAttribute('src')
      m.load()
    }
    if (fileUrl) URL.revokeObjectURL(fileUrl)
    currentUrl = fileUrl = ''
    source.value = { clips: [] }
  }

  function load(next: PracticeSource, start = 0) {
    release()
    source.value = next
    if (next.file) fileUrl = URL.createObjectURL(next.file)
    repeat.value = false
    myLines.value = new Set(next.clips.map((_, i) => i).filter(i => i % 2 === 1))
    jump(start, false)
  }

  function position(t: number) {
    time.value = t
    if (media.value) media.value.currentTime = t
  }

  function jump(i: number, play = true, original = false) {
    const m = media.value
    if (!m || i < 0 || i >= source.value.clips.length) return
    stop()
    index.value = i
    const url = fileUrl || clip.value.url
    if (!url) return
    if (url !== currentUrl || m.error) {
      m.src = currentUrl = url
      duration.value = source.value.duration || 0
      m.load()
    }
    position(clip.value.start)
    if (play) begin(original)
  }

  function metadata() {
    const d = media.value?.duration
    if (d && Number.isFinite(d)) {
      duration.value = d
      if (waitingForDuration) gap()
    }
  }

  function fail() {
    if (!currentUrl) return
    stop()
    phase.value = 'error'
  }

  function toggle() {
    if (active.value) return stop(true)
    if (!clip.value) return
    if (phase.value === 'done') return jump(0)
    if (resume) begin()
    else jump(index.value)
  }

  function seek(t: number) {
    if (!clip.value || !duration.value) return
    const playing = phase.value === 'playing'
    stop()
    const clips = source.value.clips
    if (fileUrl && !source.value.manual) {
      let i = 0
      while (i + 1 < clips.length && clips[i + 1].start <= t) i++
      if (!continuous.value && t >= clips[i].end && i + 1 < clips.length) i++
      index.value = i
    }
    const c = clip.value
    if (!playing && source.value.manual) {
      // Allow selecting a new A or B anywhere, even outside the current loop.
      position(t)
    } else {
      position(continuous.value && !source.value.manual ? t : t < c.start || t >= c.end ? c.start : t)
    }
    resume = (time.value < c.end && time.value >= c.start) || (continuous.value && !source.value.manual)
    if (playing) begin()
  }

  function setMode(next: PracticeMode) {
    if (mode.value === next) return
    mode.value = next
    repeat.value = false
    jump(index.value, false)
  }

  function gap() {
    const m = media.value
    if (!m) return
    if (!fileUrl && !duration.value) {
      phase.value = 'gap'
      waitingForDuration = true
      return
    }
    waitingForDuration = false
    const seconds = fileUrl ? clip.value.end - clip.value.start : duration.value
    const until = performance.now() + echoSeconds(seconds, rate.value) * 1000
    const id = ++sequence
    phase.value = 'gap'
    function tick() {
      if (sequence !== id) return
      remaining.value = Math.max(0, Math.ceil((until - performance.now()) / 1000))
      if (remaining.value) timeout = setTimeout(tick, 100)
      else advance()
    }
    tick()
  }

  function advance() {
    if (repeat.value) return jump(index.value)
    if (index.value + 1 < source.value.clips.length) return jump(index.value + 1)
    stop()
    phase.value = 'done'
  }

  function finish() {
    const single = example
    stop()
    if (single) return
    if (mode.value === 'echo') return gap()
    if (continuous.value || mode.value === 'role' || repeat.value) advance()
  }

  function sync() {
    const m = media.value
    if (!m || phase.value !== 'playing' || m.seeking) return
    time.value = m.currentTime
    if (!fileUrl) return
    const clips = source.value.clips
    const uninterrupted = continuous.value && !example
    if (uninterrupted) {
      let i = index.value
      while (i + 1 < clips.length && time.value >= clips[i + 1].start) i++
      index.value = i
    }
    const end = uninterrupted ? clips[clips.length - 1].end : clip.value.end
    if (time.value >= end - 0.005) finish()
  }

  function ended() {
    if (media.value?.ended && phase.value === 'playing') {
      sync()
      if (media.value?.ended && phase.value === 'playing') finish()
    }
  }

  function begin(original = false) {
    const m = media.value
    if (!m || !clip.value) return
    resume = false
    example = original
    if (!original && mode.value === 'role' && myLines.value.has(index.value)) return gap()
    phase.value = 'playing'
    m.playbackRate = rate.value
    const id = ++sequence
    function update() {
      if (sequence !== id) return
      sync()
      if (sequence === id) frame = requestAnimationFrame(update)
    }
    m.play()
      .then(update)
      .catch(() => {
        if (sequence === id) fail()
      })
  }

  return {
    media,
    source,
    index,
    clip,
    mode,
    phase,
    active,
    repeat,
    rate,
    time,
    duration,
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
  }
}
