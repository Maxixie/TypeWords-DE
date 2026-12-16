export interface PracticeCue {
  de: string
  zh: string
  start: number
  end: number
}

const MAX_CHARS = 4 * 1024 * 1024
const MAX_CUES = 10_000
const MAX_CUE_CHARS = 4096

function seconds(time: string, lrc = false): number {
  const match = /^(?:(\d{1,5}):)?(\d{1,5}):(\d{2})(?:[.,](\d{1,3}))?$/.exec(time)
  if (!match) return NaN
  const [, hours, minutes, secs, fraction] = match
  if (Number(secs) >= 60 || ((!lrc || hours) && Number(minutes) >= 60)) return NaN
  return Number(hours || 0) * 3600 + Number(minutes) * 60 + Number(secs) + Number('0.' + (fraction || '0'))
}

const entities: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  apos: "'",
  quot: '"',
  nbsp: ' ',
  lrm: '',
  rlm: '',
  auml: 'ä',
  ouml: 'ö',
  uuml: 'ü',
  Auml: 'Ä',
  Ouml: 'Ö',
  Uuml: 'Ü',
  szlig: 'ß',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  rsquo: '’',
  bdquo: '„',
  ldquo: '“',
  rdquo: '”',
}

function decode(entity: string, name: string) {
  if (name[0] !== '#') return Object.hasOwn(entities, name) ? entities[name]! : entity
  const code = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : Number(name.slice(1))
  if (code < 1 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return ''
  return String.fromCodePoint(code)
}

// Subtitle text is untrusted. Render the result as text, never with v-html.
function splitLanguages(text: string) {
  const de: string[] = [],
    zh: string[] = []
  const plain = text
    .replace(/&(#(?:[xX][0-9a-fA-F]+|\d+)|[a-zA-Z]+);/g, decode)
    .replace(/<br\s*\/?>|\\[nN]/gi, '\n')
    .replace(/<[^<>\n]*>|\{\\[^{}\n]*\}/g, '')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
  for (const part of plain.split('\n')) {
    const line = part.replace(/\s+/g, ' ').trim()
    if (!/[\p{L}\p{N}]/u.test(line)) continue
    if (/\p{Script=Han}/u.test(line)) zh.push(line)
    else de.push(line)
  }
  return { de: de.join(' '), zh: zh.join(' ') }
}

/** Parse UTF-8 SRT, WebVTT or LRC text. Times and the optional media limit are in seconds. */
export function parseCaptions(raw: string, duration: number = Infinity): PracticeCue[] {
  if (typeof raw !== 'string' || raw.length > MAX_CHARS || !(duration > 0) || typeof duration !== 'number') return []
  const normalized = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  // Bound even files made of empty lines before allocating an array of lines.
  let lineCount = 1
  for (let i = 0; i < normalized.length; i++) {
    if (normalized[i] === '\n' && ++lineCount > 100_000) return []
  }
  const lines = normalized.split('\n')
  const cues: PracticeCue[] = []

  function add(start: number, end: number, text: string) {
    end = Math.min(end, duration)
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || text.length > MAX_CUE_CHARS)
      return
    const { de, zh } = splitLanguages(text)
    if (de || zh) cues.push({ start, end, de, zh })
  }

  if (raw.includes('-->')) {
    let active: { start: number; end: number; parts: string[] } | null = null
    let skip = false
    function finish() {
      if (active) add(active.start, active.end, active.parts.join('\n'))
      active = null
    }
    for (let i = 0; i < lines.length; i++) {
      if (cues.length > MAX_CUES) return []
      const line = lines[i]!.trim()
      if (!line) {
        finish()
        skip = false
        continue
      }
      if (skip) continue
      if (!active && /^(?:NOTE|STYLE|REGION)(?:\s|$)/.test(line)) {
        skip = true
        continue
      }
      if (line.includes('-->')) {
        finish()
        const m = /^([\d:.,]+)\s*-->\s*([\d:.,]+)(?:\s+.*)?$/.exec(line)
        if (m) active = { start: seconds(m[1]!), end: seconds(m[2]!), parts: [] }
      } else if (active) {
        // Some SRT files omit the blank line before the next cue number.
        if (/^\d+$/.test(line) && active.parts.length && lines[i + 1]?.includes('-->')) continue
        active.parts.push(line)
      }
    }
    finish()
    if (cues.length > MAX_CUES) return []
  } else {
    const stamps = new Map<number, string[]>()
    let expanded = 0
    for (const row of lines) {
      const match = /^((?:\[[\d:.,]+\])+)(.*)$/.exec(row.trim())
      if (!match) continue
      const text = match[2]!
      if (text.length > MAX_CUE_CHARS) continue
      for (const tag of match[1]!.matchAll(/\[([\d:.,]+)\]/g)) {
        const start = seconds(tag[1]!, true)
        if (!Number.isFinite(start) || start >= duration) continue
        // LRC can assign one long line of lyrics to many timestamps.
        expanded += text.length + 1
        if (expanded > MAX_CHARS) return []
        const parts = stamps.get(start) ?? []
        parts.push(text)
        stamps.set(start, parts)
        if (stamps.size > MAX_CUES) return []
      }
    }
    const times = Array.from(stamps.keys()).sort((a, b) => a - b)
    times.forEach((start, i) => {
      const end = times[i + 1] ?? (Number.isFinite(duration) ? duration : start + 3)
      add(start, end, stamps.get(start)!.join('\n'))
    })
  }
  // German and Chinese may be two separate cues with identical timestamps.
  cues.sort((a, b) => a.start - b.start || a.end - b.end)
  const result: PracticeCue[] = []
  for (const cue of cues) {
    const last = result.at(-1)
    if (last && last.start === cue.start && last.end === cue.end) {
      for (const key of ['de', 'zh'] as const) {
        if (cue[key] && cue[key] !== last[key]) last[key] = (last[key] + ' ' + cue[key]).trim()
      }
      if (last.de.length + last.zh.length > MAX_CUE_CHARS) return []
    } else result.push(cue)
  }
  return result
}

function tokenize(text: string): string[] {
  return text.normalize('NFC').match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:['’][\p{L}\p{M}\p{N}]+)*/gu) ?? []
}

function wordKey(word: string) {
  return word.replace(/['’]/g, '').toLowerCase()
}

/** Align words in order so an insertion or omission does not mark the entire suffix wrong. */
export function checkDictation(
  answer: string,
  expected: string
): {
  correct: boolean
  words: { word: string; ok: boolean }[]
} {
  const words = tokenize(expected).map(word => ({ word, ok: false }))
  const target = words.map(({ word }) => wordKey(word))
  const typed = tokenize(answer).map(wordKey)
  let prefix = 0
  while (prefix < target.length && target[prefix] === typed[prefix]) {
    words[prefix++]!.ok = true
  }
  const correct = prefix > 0 && prefix === target.length && prefix === typed.length
  let i = target.length,
    j = typed.length
  while (i > prefix && j > prefix && target[i - 1] === typed[j - 1]) {
    words[--i]!.ok = true
    j--
  }

  // Longest common subsequence of the remaining words. Bound the work on a pasted transcript.
  i -= prefix
  j -= prefix
  if (i && j && i * j <= 1_000_000) {
    const stride = j + 1
    const lengths = new Uint16Array((i + 1) * stride)
    for (let a = 1; a <= i; a++) {
      for (let b = 1; b <= j; b++) {
        const k = a * stride + b
        lengths[k] =
          target[prefix + a - 1] === typed[prefix + b - 1]
            ? lengths[k - stride - 1]! + 1
            : Math.max(lengths[k - stride]!, lengths[k - 1]!)
      }
    }
    while (i && j) {
      const k = i * stride + j
      if (target[prefix + i - 1] === typed[prefix + j - 1]) {
        words[prefix + i - 1]!.ok = true
        i--
        j--
      } else if (lengths[k - stride]! >= lengths[k - 1]!) i--
      else j--
    }
  }
  return { correct, words }
}

export function echoSeconds(seconds: number, rate: number): number {
  const speed = Number.isFinite(rate) && rate > 0 ? rate : 1
  return Math.min(60, Math.max(2.5, (seconds || 0) / speed + 1.4))
}
