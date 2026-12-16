import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveObjectURL } from 'node:buffer'
import { usePracticePlayer } from '../app/core/hooks/usePracticePlayer.ts'

const dialogue = ['Guten Morgen!', 'Wie geht’s dir?', 'Gut, danke.']
const builtIn = () => ({
  clips: dialogue.map((de, i) => ({ de, zh: '', url: 'line-' + i + '.mp3', start: 0, end: Infinity })),
})
const local = () => ({
  file: new File([], 'movie.mp4', { type: 'video/mp4' }),
  duration: 16,
  video: true,
  clips: dialogue.map((de, i) => ({ de, zh: '', start: 1 + 5 * i, end: 4 + 5 * i })),
})

// Advance countdowns independently of media playback, which can be paused or seeking.
function player(t, mode, source = builtIn()) {
  let now = 0,
    id = 0
  const frames = new Map(),
    timers = new Map()
  const originals = new Map()
  function replace(key, value) {
    originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key))
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value })
  }
  replace('requestAnimationFrame', fn => {
    frames.set(++id, fn)
    return id
  })
  replace('cancelAnimationFrame', key => frames.delete(key))
  replace('setTimeout', (fn, delay) => {
    timers.set(++id, { fn, at: now + delay })
    return id
  })
  replace('clearTimeout', key => timers.delete(key))
  replace('performance', { now: () => now })
  const p = usePracticePlayer(mode)
  t.after(() => {
    p.release()
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else delete globalThis[key]
    }
  })
  const media = {
    paused: true,
    src: '',
    plays: 0,
    playbackRate: 1,
    seeking: false,
    error: null,
    removeAttribute(key) {
      if (key === 'src') this.src = ''
    },
    load() {
      this.currentTime = 0
      this.ended = false
      this.duration = NaN
      this.error = null
      this.paused = true
    },
    play() {
      this.paused = false
      this.ended = false
      this.plays++
      return Promise.resolve()
    },
    pause() {
      this.paused = true
    },
  }
  p.media.value = media
  p.load(source)
  function tick(ms) {
    const until = now + ms
    for (;;) {
      const first = [...timers].sort((a, b) => a[1].at - b[1].at)[0]
      if (!first || first[1].at > until) break
      timers.delete(first[0])
      now = first[1].at
      first[1].fn()
    }
    now = until
  }
  function frame(time) {
    media.currentTime = time
    const pending = Array.from(frames.values())
    frames.clear()
    pending.forEach(fn => fn(now))
  }
  function metadata(seconds) {
    media.duration = seconds
    p.metadata()
  }
  function end() {
    media.currentTime = media.duration
    media.ended = true
    media.paused = true
    p.ended()
  }
  function state(phase, index) {
    assert.equal(p.phase.value, phase)
    assert.equal(p.index.value, index)
    assert.equal(p.active.value, phase === 'playing' || phase === 'gap')
    assert.equal(media.paused, phase !== 'playing')
  }
  return { p, media, tick, frame, metadata, end, state, timers, frames }
}

test('focus pauses, resumes in place and stops after the current MP3', async t => {
  const { p, media, metadata, end, state, frame } = player(t, 'focus')
  state('idle', 0)
  p.rate.value = 0.75
  p.toggle()
  metadata(3)
  assert.equal(media.playbackRate, 0.75)
  await Promise.resolve()
  frame(1.25)
  assert.equal(p.time.value, 1.25)
  p.toggle()
  state('idle', 0)
  p.toggle()
  assert.equal(media.currentTime, 1.25)
  end()
  state('idle', 0)
  p.toggle()
  assert.equal(media.currentTime, 0)
  p.jump(1)
  assert.equal(media.src, 'line-1.mp3')
  state('playing', 1)
})

test('dictation repeat replays one line, hearing the original overrides repeat once', t => {
  const { p, media, metadata, end, state } = player(t, 'dictation')
  p.repeat.value = true
  p.jump(1)
  metadata(4)
  end()
  state('playing', 1)
  assert.equal(media.plays, 2)
  assert.equal(media.currentTime, 0)
  p.jump(1, true, true)
  end()
  state('idle', 1)
  assert.equal(media.plays, 3)
})

test('continuous playback advances through built-in MP3s then restarts on demand', t => {
  const { p, media, metadata, end, state } = player(t, 'continuous')
  p.toggle()
  for (let i = 0; i < 3; i++) {
    state('playing', i)
    assert.equal(media.src, 'line-' + i + '.mp3')
    metadata(2)
    end()
  }
  state('done', 2)
  p.toggle()
  state('playing', 0)
})

test('echo uses actual duration and playback rate, then advances or repeats', t => {
  const { p, metadata, end, state, tick } = player(t, 'echo')
  p.rate.value = 0.75
  p.toggle()
  metadata(3)
  end()
  state('gap', 0)
  assert.equal(p.remaining.value, 6)
  tick(5300)
  state('gap', 0)
  tick(100)
  state('playing', 1)
  p.repeat.value = true
  metadata(0.1)
  end()
  tick(2400)
  state('gap', 1)
  tick(100)
  state('playing', 1)
})

test('changing mode or pausing during a gap cancels the pending advance', t => {
  const { p, media, state, timers, tick } = player(t, 'echo', local())
  p.toggle()
  media.currentTime = 4
  p.sync()
  state('gap', 0)
  p.toggle()
  tick(5000)
  state('idle', 0)
  p.repeat.value = true
  p.toggle()
  media.currentTime = 4
  p.sync()
  p.setMode('shadow')
  assert.equal(p.repeat.value, false)
  assert.equal(p.remaining.value, 0)
  assert.equal(timers.size, 0)
  assert.equal(media.currentTime, 1)
  tick(6000)
  state('idle', 0)
})

test('role skips selected turns, leaves time to reply, and allows one-shot original audio', t => {
  const { p, media, state, tick } = player(t, 'role', local())
  p.toggle()
  media.currentTime = 4
  p.sync()
  state('gap', 1)
  assert.equal(media.plays, 1)
  tick(4300)
  state('gap', 1)
  tick(100)
  state('playing', 2)
  assert.equal(media.currentTime, 11)
  p.myLines.value = new Set([0, 2])
  p.jump(0)
  state('gap', 0)
  p.jump(0, true, true)
  state('playing', 0)
  media.currentTime = 4
  p.sync()
  tick(5000)
  state('idle', 0)
})

test('local seek resolves gaps, respects seeking and stops at cue boundaries', async t => {
  const { p, media, state, frame } = player(t, 'focus', local())
  assert.equal(p.duration.value, 16)
  p.seek(5)
  state('idle', 1)
  assert.equal(media.currentTime, 6)
  p.seek(7.5)
  p.toggle()
  assert.equal(media.currentTime, 7.5)
  await Promise.resolve()
  media.seeking = true
  frame(9)
  state('playing', 1)
  media.seeking = false
  frame(9)
  state('idle', 1)
  p.toggle()
  p.seek(12)
  state('playing', 2)
  assert.equal(p.time.value, 12)
})

test('shadow follows the shared timeline without restarting at cue boundaries', async t => {
  const { p, media, state, frame } = player(t, 'shadow', local())
  p.toggle()
  await Promise.resolve()
  frame(5)
  state('playing', 0)
  frame(6)
  state('playing', 1)
  frame(12)
  state('playing', 2)
  assert.equal(media.plays, 1)
  p.seek(5)
  state('playing', 0)
  assert.equal(media.currentTime, 5)
  await Promise.resolve()
  frame(14)
  state('done', 2)
})

test('manual selection permits scrubbing outside A/B, but loop returns to A', t => {
  const source = local()
  source.clips = [source.clips[1]]
  source.manual = true
  const { p, media, state } = player(t, 'focus', source)
  p.seek(12)
  assert.equal(media.currentTime, 12)
  p.repeat.value = true
  p.toggle()
  assert.equal(media.currentTime, 6)
  media.currentTime = 9
  p.sync()
  state('playing', 0)
  assert.equal(media.currentTime, 6)
})

test('replacing a file or releasing a player revokes URLs and cancels all callbacks', async t => {
  const { p, media, frames, timers, state, tick } = player(t, 'echo', local())
  const firstUrl = media.src
  assert.ok(resolveObjectURL(firstUrl))
  p.toggle()
  media.currentTime = 4
  p.sync()
  assert.equal(timers.size, 1)
  p.load(local(), 2)
  assert.equal(resolveObjectURL(firstUrl), undefined)
  const nextUrl = media.src
  assert.ok(resolveObjectURL(nextUrl))
  tick(6000)
  state('idle', 2)
  p.toggle()
  await Promise.resolve()
  assert.equal(frames.size, 1)
  p.release()
  assert.equal(resolveObjectURL(nextUrl), undefined)
  assert.equal(media.src, '')
  assert.equal(p.clip.value, undefined)
  assert.equal(p.active.value, false)
  assert.equal(frames.size, 0)
  assert.equal(timers.size, 0)
  p.fail()
  assert.equal(p.phase.value, 'idle')
})

test('late play rejection cannot interrupt another line, a current failure allows retry', async t => {
  const { p, media, state } = player(t, 'focus')
  const play = media.play
  let reject
  media.play = () =>
    new Promise((resolve, fail) => {
      reject = fail
    })
  p.toggle()
  media.play = play
  p.jump(1)
  reject(Error('old load aborted'))
  await new Promise(resolve => setImmediate(resolve))
  state('playing', 1)
  media.play = () => Promise.reject(Error('unsupported media'))
  p.jump(2)
  await new Promise(resolve => setImmediate(resolve))
  state('error', 2)
  media.play = play
  media.error = { code: 4 }
  p.toggle()
  state('playing', 2)
  assert.equal(media.error, null)
})

test('role countdown on a built-in reply uses MP3 duration when metadata arrives', t => {
  const { p, metadata, end, state, tick } = player(t, 'role')
  p.toggle()
  metadata(2)
  end()
  tick(3000) // Loading the next MP3 must not consume the learner's reply time.
  state('gap', 1)
  metadata(5)
  state('gap', 1)
  tick(6300)
  state('gap', 1)
  tick(100)
  state('playing', 2)

  p.jump(1)
  p.stop()
  metadata(5)
  tick(6500)
  state('idle', 1)
})
