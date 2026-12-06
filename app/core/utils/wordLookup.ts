import { queryWord } from '../apis/words.ts'
import type { Word } from '../types/types.ts'

const lookupCache = new Map<string, Word | null>()

export interface WordLookupResolution {
  query: string
  candidates: string[]
  data: Word | null
}

export function stripWordPunctuation(word: string): string {
  return word.replace(/^[^\p{L}\p{M}0-9]+|[^\p{L}\p{M}0-9]+$/gu, '')
}

export function normalizeWordForLookup(raw: string): string[] {
  const query = raw.trim()
  return query ? [query] : []
}

/** 平台无关的查词入口：严格按用户点击的原词查询一次，不做大小写或词形转换。 */
export async function resolveWordLookup(rawWord: string): Promise<WordLookupResolution> {
  const query = rawWord.trim()
  const candidates = normalizeWordForLookup(rawWord)
  if (!query) return { query: '', candidates, data: null }

  if (lookupCache.has(query)) {
    return { query, candidates, data: lookupCache.get(query) ?? null }
  }

  const res = await queryWord({ word: query })
  const data = res.success && res.data ? res.data : null
  lookupCache.set(query, data)
  return { query, candidates, data }
}

export function splitEnglishText(text: string): { text: string; isWord: boolean }[] {
  if (!text) return []
  const tokens: { text: string; isWord: boolean }[] = []
  // 德语：字母包含 ä ö ü ß 等 Unicode 字母
  const regex = /[\p{L}\p{M}]+(?:['’-][\p{L}\p{M}]+)*|[^\p{L}\p{M}]+/gu
  let match: RegExpExecArray | null
  while ((match = regex.exec(text)) !== null) {
    const token = match[0]
    tokens.push({ text: token, isWord: /\p{L}/u.test(token) })
  }
  return tokens
}

function escapeRegExp(string: string): string {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function getWordRegexes(word: string): RegExp[] {
  // 德语名词在词库中带冠词（der Hund），高亮时只匹配名词本身
  const normalized = word
    .trim()
    .replace(/^(der|die|das)\s+/i, '')
    .replace(/^sich\s+/i, '')
    .toLowerCase()
  if (!normalized) return []
  const stems = new Set([normalized])
  // 动词词干：gehen → geh（匹配 geht / gehst），wandern → wander
  if (normalized.length > 4 && normalized.endsWith('en')) stems.add(normalized.slice(0, -2))
  else if (normalized.length > 4 && /[lr]n$/.test(normalized)) stems.add(normalized.slice(0, -1))
  const escaped = Array.from(stems)
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
    .join('|')
  // 德语常见词尾变化：-e -en -er -es -s -n -em -ern -st -t -te -ten -est -et
  const pattern = `(?<![\\p{L}])(?:${escaped})(?:e|en|er|es|s|n|em|ern|st|t|te|ten|est|et)?(?![\\p{L}])`
  return [new RegExp(pattern, 'giu')]
}

/** 判断单个 token 是否为目标单词（含常见变形），逻辑与 SentenceHightLightWord 一致 */
export function isHighlightToken(token: string, highlightWord: string): boolean {
  if (!highlightWord.trim()) return false
  const regexes = getWordRegexes(highlightWord)
  return regexes.some(regex => {
    regex.lastIndex = 0
    return regex.test(token)
  })
}

/** 生成与 SentenceHightLightWord 相同的高亮 HTML */
export function buildHighlightedHtml(
  text: string,
  highlightWord: string,
  options: { highLight?: boolean; dictation?: boolean } = {}
): string {
  if (!text || !highlightWord) return text

  const classNames = [
    options.highLight !== false ? 'highlight-word' : '',
    options.dictation ? 'word-shadow' : '',
  ]
    .filter(Boolean)
    .join(' ')
  const wrap = (match: string) => `<span class="${classNames}">${match}</span>`

  return getWordRegexes(highlightWord).reduce((result, regex) => result.replace(regex, wrap), text)
}
