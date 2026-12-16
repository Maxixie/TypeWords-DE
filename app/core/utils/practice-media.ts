import { parseCaptions } from './practice.ts'
import type { PracticeSource } from '../hooks/usePracticePlayer.ts'

export type Lesson = {
  id: number
  level: string
  title: string
  titleTranslate: string
  text: string
  textTranslate: string
}

export function lessonClips(lesson: Lesson, voiceUrl: (text: string) => string) {
  const clean = (s: string) =>
    s
      .split(/\r?\n/)
      .map(x => x.trim())
      .filter(Boolean)
  const translations = clean(lesson.textTranslate)
  return clean(lesson.text).map((de, i) => ({
    de,
    zh: translations[i] || '',
    url: voiceUrl(de),
    start: 0,
    end: Infinity,
  }))
}

function inspectMedia(file: File) {
  return new Promise<{ duration: number; video: boolean }>((resolve, reject) => {
    const m = document.createElement('video')
    const url = URL.createObjectURL(file)
    const timeout = setTimeout(() => finish(false), 18000)
    function finish(ok: boolean) {
      const duration = m.duration
      const video = m.videoWidth > 0
      clearTimeout(timeout)
      m.onloadedmetadata = m.onerror = null
      m.removeAttribute('src')
      m.load()
      URL.revokeObjectURL(url)
      if (ok && Number.isFinite(duration) && duration > 0) resolve({ duration, video })
      else reject(new Error('media'))
    }
    m.onloadedmetadata = () => finish(true)
    m.onerror = () => finish(false)
    m.preload = 'metadata'
    m.src = url
  })
}

// Keep large audio and video in object URLs. Only the small text track is read into memory.
export async function readPracticeMedia(files: File[], current?: File): Promise<PracticeSource> {
  const subtitles = files.filter(f => /\.(srt|vtt|lrc)$/i.test(f.name))
  const sources = files.filter(f => !subtitles.includes(f))
  const file = sources[0] || current
  if (sources.length > 1 || subtitles.length > 1 || !file) throw new Error('selection')
  const track = subtitles[0]
  if (track?.size > 4 * 1024 * 1024) throw new Error('size')
  const [{ duration, video }, raw] = await Promise.all([inspectMedia(file), track ? track.text() : ''])
  const clips = parseCaptions(raw, duration)
  if (track && !clips.length) throw new Error('subtitle')
  if (!track) clips.push({ start: 0, end: duration, de: '', zh: '' })
  return { file, duration, video, clips, manual: !track }
}
