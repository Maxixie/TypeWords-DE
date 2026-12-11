import { withAppBaseURL } from "@/core/utils/base-url"
import { onMounted, watchEffect } from 'vue'
import { useSettingStore } from '../stores/setting'
import { ref } from 'vue'

import { ENV, SoundFileOptions } from '../config/env'
import { Toast } from '@/base'

/**
 * 获取当前浏览器的 OS+浏览器 组合 key，用于 ttsVoiceMap 的索引
 * 返回如 "mac+chrome" / "windows+edge" / "ios+safari" 等固定组合
 */
export function getBrowserKey(): string {
  if (typeof navigator === 'undefined') return 'unknown+unknown'
  const ua = navigator.userAgent

  let os = 'unknown'
  if (/iPad|iPhone|iPod/.test(ua)) {
    os = 'ios'
  } else if (/Android/.test(ua)) {
    os = 'android'
  } else if (/Macintosh|Mac OS X/.test(ua)) {
    os = 'mac'
  } else if (/Windows/.test(ua)) {
    os = 'windows'
  } else if (/Linux/.test(ua)) {
    os = 'linux'
  }

  let browser = 'unknown'
  if (/Edg\//.test(ua)) {
    browser = 'edge'
  } else if (/OPR\/|Opera/.test(ua)) {
    browser = 'opera'
  } else if (/Chrome\//.test(ua)) {
    browser = 'chrome'
  } else if (/Firefox\//.test(ua)) {
    browser = 'firefox'
  } else if (/Safari\//.test(ua)) {
    browser = 'safari'
  }

  return `${os}+${browser}`
}

export function useSound(audioSrcList?: string[], audioFileLength?: number) {
  let audioList = ref<HTMLAudioElement[]>([])
  let audioLength = ref(1)
  let index = ref(0)

  onMounted(() => {
    if (audioSrcList) setAudio(audioSrcList, audioFileLength)
  })

  //这里同一个音频弄好几份是为了快速打字是，可同时发音
  function setAudio(audioSrcList2: string[], audioFileLength2?: number) {
    //@ts-ignore
    if (import.meta.server) return
    if (audioFileLength2) audioLength.value = audioFileLength2
    audioList.value = []
    for (let i = 0; i < audioLength.value; i++) {
      audioSrcList2.map(src => audioList.value.push(new Audio(withAppBaseURL(ENV.RESOURCE_URL + src))))
    }
    index.value = 0
  }

  function play(volume: number = 100) {
    index.value++
    if (audioList.value.length > 1 && audioList.value.length !== audioLength.value) {
      let htmlAudioElement = audioList.value[index.value % audioList.value.length]
      if (htmlAudioElement) {
        htmlAudioElement.volume = volume / 100
        void htmlAudioElement.play().catch(() => {})
      }
    } else {
      let htmlAudioElement1 = audioList.value[index.value % audioLength.value]
      if (htmlAudioElement1) {
        htmlAudioElement1.volume = volume / 100
        void htmlAudioElement1.play().catch(() => {})
      }
    }
  }

  return { play, setAudio }
}

let keyboardPlayFn: ((volume: number) => void) | null = null
export function usePlayKeyboardAudio() {
  const settingStore = useSettingStore()

  if (!keyboardPlayFn) {
    const { play, setAudio } = useSound()

    watchEffect(() => {
      if (!settingStore.keyboardSound) return
      if (!SoundFileOptions.find(v => v.label === settingStore.keyboardSoundFile)) {
        settingStore.keyboardSoundFile = '机械键盘2'
      }
      let urlList = getAudioFileUrl(settingStore.keyboardSoundFile)
      setAudio(urlList, urlList.length === 1 ? 4 : 1)
    })

    keyboardPlayFn = play
  }

  function playAudio() {
    if (settingStore.keyboardSound) {
      keyboardPlayFn!(settingStore.keyboardSoundVolume)
    }
  }

  return playAudio
}

let playBeep = null
export function usePlayBeep() {
  const settingStore = useSettingStore()
  if (!playBeep) {
    const { play } = useSound([`/sound/beep.wav`], 1)
    playBeep = play
  }

  function playAudio() {
    if (settingStore.effectSound) {
      playBeep(settingStore.effectSoundVolume)
    }
  }

  return playAudio
}

export function usePlayCorrect() {
  const settingStore = useSettingStore()
  const { play } = useSound([`/sound/correct.wav`], 1)

  function playAudio() {
    if (settingStore.effectSound) {
      play(settingStore.effectSoundVolume)
    }
  }

  return playAudio
}

const activeWordPlayCountMap = new Map<string, number>()
let resetWordPlayCountTimer = -1

export function resetActiveWordPlayCount(word: string) {
  if (!word) return
  activeWordPlayCountMap.delete(word.trim().toLowerCase())
}

let cachedWordAudio: HTMLAudioElement | null = null
let wordPlaybackGeneration = 0
let ttsPlaybackGeneration = 0

function getCachedWordAudio(): HTMLAudioElement | null {
  if (!cachedWordAudio && typeof Audio !== 'undefined') {
    cachedWordAudio = new Audio()
  }
  return cachedWordAudio
}

export function cancelWordPracticeAudio() {
  wordPlaybackGeneration++
  ttsPlaybackGeneration++
  stopAiAudio()
  if (typeof speechSynthesis !== 'undefined') {
    speechSynthesis.pause()
    speechSynthesis.cancel()
  }
  const wordAudio = getCachedWordAudio()
  if (wordAudio) {
    wordAudio.onended = null
    wordAudio.onerror = null
    wordAudio.pause()
    wordAudio.currentTime = 0
  }
}

export function usePlayWordAudio() {
  const settingStore = useSettingStore()

  onMounted(() => {
    // @ts-ignore SSR guard
    if (import.meta.server) return
    getCachedWordAudio()
  })

  function playAudio(word: string, handle: boolean = true, onEnd?: () => void, onPlay?: () => void) {
    const wordAudio = getCachedWordAudio()
    if (!word || !wordAudio) return
    cancelWordPracticeAudio()
    const generation = ++wordPlaybackGeneration
    let playbackRate = settingStore.wordSoundSpeed
    if (handle) {
      const key = word.trim().toLowerCase()
      const count = activeWordPlayCountMap.get(key) ?? 0
      if (count % 3 !== 0) {
        playbackRate = playbackRate * 0.75
        Toast.success('0.75倍速播放')
      } else {
        Toast.closeAll()
      }
      activeWordPlayCountMap.set(key, count + 1)

      //5秒后重置，以免隔了很久播放，还是0.75倍
      clearTimeout(resetWordPlayCountTimer)
      resetWordPlayCountTimer = setTimeout(() => {
        activeWordPlayCountMap.set(key, 0)
      }, 5000)
    }
    // console.log('playAudio-handle', handle, playbackRate)
    let onended = () => {
      if (generation !== wordPlaybackGeneration) return
      onEnd?.()
    }
    // 德语版：没有免费稳定的德语真人发音接口，统一使用浏览器自带的德语 TTS（de-DE / de-AT / de-CH）
    const ttsPlay = useTTsPlayAudio()
    onPlay?.()
    ttsPlay(word, { rate: playbackRate, onEnd: onended })
  }

  return playAudio
}

function getVoicesAsync() {
  return new Promise(resolve => {
    const voices = speechSynthesis.getVoices()
    if (voices.length) return resolve(voices)

    speechSynthesis.onvoiceschanged = () => {
      resolve(speechSynthesis.getVoices())
    }
  })
}

export interface TTsPlayOptions {
  rate?: number
  volume?: number
  pitch?: number
  lang?: string
  onEnd?: () => void
}

// ============ 德语版：预先生成的 AI 语音文件（Piper / Thorsten） ============
// 文件放在 /sound/de/tts/<hash>.mp3，index.json 是所有已生成文本的 hash 列表。
// hash 规则需与 scripts/gen_audio.py 保持一致：去掉首尾空白、合并连续空白后做 FNV-1a 32 位。
export function normalizeTtsText(text: string) {
  return text.replace(/\s+/g, ' ').trim()
}

export function ttsTextHash(text: string) {
  let h = 0x811c9dc5
  const bytes = new TextEncoder().encode(normalizeTtsText(text))
  for (const b of bytes) {
    h ^= b
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, '0')
}

let aiAudioIndex: Set<string> | null = null
let aiAudioIndexLoading: Promise<void> | null = null
let aiAudio: HTMLAudioElement | null = null

export function loadAiAudioIndex() {
  if (aiAudioIndex || aiAudioIndexLoading || typeof fetch === 'undefined') return aiAudioIndexLoading
  aiAudioIndexLoading = fetch(withAppBaseURL('/sound/de/tts/index.json'))
    .then(r => (r.ok ? r.json() : []))
    .then((list: string[]) => {
      aiAudioIndex = new Set(list)
    })
    .catch(() => {
      aiAudioIndex = new Set()
    })
  return aiAudioIndexLoading
}

export function hasAiAudio(text: string) {
  return !!aiAudioIndex?.has(ttsTextHash(text))
}

/** 这段文字会不会用预先生成的 AI 语音播放（会的话就不需要提示用户去选浏览器声色） */
export async function willUseAiVoice(text: string, aiVoiceSetting: boolean | undefined) {
  if (aiVoiceSetting === false) return false
  await loadAiAudioIndex()
  return hasAiAudio(text)
}

export function stopAiAudio() {
  if (!aiAudio) return
  aiAudio.onended = null
  aiAudio.onerror = null
  aiAudio.pause()
}

export function useTTsPlayAudio() {
  const settingStore = useSettingStore()
  loadAiAudioIndex()

  function play(text: string, options: TTsPlayOptions = {}) {
    if (!text) return
    stopAiAudio()
    // AI 语音索引还没加载完时先等一下，避免第一句话退回到浏览器 TTS
    if (!aiAudioIndex && aiAudioIndexLoading && settingStore.aiVoice !== false) {
      const generation = ++ttsPlaybackGeneration
      void aiAudioIndexLoading.then(() => {
        if (generation === ttsPlaybackGeneration) play(text, options)
      })
      return
    }
    if (settingStore.aiVoice !== false && hasAiAudio(text) && typeof Audio !== 'undefined') {
      const generation = ++ttsPlaybackGeneration
      if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel()
      aiAudio = aiAudio ?? new Audio()
      aiAudio.src = withAppBaseURL(`/sound/de/tts/${ttsTextHash(text)}.mp3`)
      aiAudio.playbackRate = options.rate ?? settingStore.wordSoundSpeed
      aiAudio.volume = Math.min(1, Math.max(0, options.volume ?? settingStore.wordSoundVolume / 100))
      const done = () => {
        if (generation === ttsPlaybackGeneration) options.onEnd?.()
      }
      aiAudio.onended = done
      aiAudio.onerror = done
      void aiAudio.play().catch(done)
      return
    }
    if (typeof speechSynthesis === 'undefined') return
    const generation = ++ttsPlaybackGeneration
    speechSynthesis.cancel() // 防止 Chrome 队列卡死
    let msg = new SpeechSynthesisUtterance(text)
    msg.rate = options.rate ?? settingStore.wordSoundSpeed
    msg.volume = options.volume ?? settingStore.wordSoundVolume / 100
    msg.pitch = options.pitch ?? 1
    msg.lang = options.lang ?? getGermanTtsLang(settingStore.soundType)
    msg.onend = () => options.onEnd?.()
    msg.onerror = () => options.onEnd?.()
    getVoicesAsync().then((voices: any[]) => {
      if (generation !== ttsPlaybackGeneration) return
      // 优先使用用户在当前浏览器配置的声色
      const browserKey = getBrowserKey()
      const savedVoiceName = settingStore?.ttsVoiceMap?.find(v => v.key === browserKey)?.voice
      if (savedVoiceName) {
        const savedVoice = voices.find(v => v.name === savedVoiceName)
        if (savedVoice) {
          msg.voice = savedVoice
          speechSynthesis.speak(msg)
          return
        }
      }
      // 回退：优先匹配所选地区（de-DE / de-AT / de-CH），否则取任意德语声色，优先本地声色
      const norm = (l: string) => (l || '').replace('_', '-').toLowerCase()
      const wanted = norm(msg.lang)
      let voiceList = voices.filter(v => norm(v.lang) === wanted)
      if (!voiceList.length) voiceList = voices.filter(v => norm(v.lang).startsWith('de'))
      if (voiceList && voiceList.length) {
        msg.voice = pickBestGermanVoice(voiceList) ?? voiceList[0]
      }
      speechSynthesis.speak(msg)
    })
  }

  return play
}

/**
 * 德语版：给浏览器的德语声音打分，越像真人分越高。
 * Edge 的 “Online (Natural)” 神经网络声音最好，其次是 macOS 的 Premium / Enhanced（增强）声音和 Google 网络声音。
 * macOS 自带的趣味声音（Grandma、Rocko 等）听起来很机械，排在最后。
 */
export function scoreGermanVoice(v: Pick<SpeechSynthesisVoice, 'name' | 'localService'>) {
  const n = v.name
  let score = 0
  if (/Natural/i.test(n)) score += 100
  if (/Premium/i.test(n)) score += 80
  if (/Enhanced|Verbessert|增强|優化/i.test(n)) score += 60
  if (/Google/i.test(n)) score += 50
  if (/Online/i.test(n)) score += 30
  if (/Katja|Conrad|Amala|Florian|Seraphina|Killian|Anna|Petra|Markus|Helena|Yannick/i.test(n)) score += 10
  if (/Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Albert|Fred|Junior|Kathy|Ralph/i.test(n))
    score -= 100
  return score
}

export function pickBestGermanVoice<T extends Pick<SpeechSynthesisVoice, 'name' | 'localService'>>(voices: T[]) {
  return [...voices].sort((a, b) => scoreGermanVoice(b) - scoreGermanVoice(a))[0]
}

export function getGermanTtsLang(soundType?: string) {
  if (soundType === 'at') return 'de-AT'
  if (soundType === 'ch') return 'de-CH'
  return 'de-DE'
}

export function usePlayAudio(url: string) {
  void new Audio(withAppBaseURL(url)).play().catch(() => {})
}

export function getAudioFileUrl(name: string) {
  if (name === '机械键盘') {
    return [
      `/sound/key-sounds/jixie/机械0.mp3`,
      `/sound/key-sounds/jixie/机械1.mp3`,
      `/sound/key-sounds/jixie/机械2.mp3`,
      `/sound/key-sounds/jixie/机械3.mp3`,
    ]
  } else {
    return [`/sound/key-sounds/${name}.mp3`]
  }
}
