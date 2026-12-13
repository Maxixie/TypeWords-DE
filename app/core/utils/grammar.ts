// 德语版：语法模块的数据加载、进度保存和错题复习（遗忘曲线）
import { createEmptyCard, FSRS, Rating, type Card } from 'ts-fsrs'
import { get, update } from 'idb-keyval'
import { withAppBaseURL } from './base-url.ts'

export interface GrammarBlock {
  t: 'p' | 'tip' | 'table'
  text?: string
  rows?: string[][]
}
export interface GrammarExercise {
  id: string
  type: 'conj' | 'copy' | 'fill' | 'order' | 'trans'
  de: string
  cn: string
  segs?: { s?: string; a?: string }[]
  chunks?: string[]
  answers?: string[]
  hint?: string
  verb?: string
  rows?: { p: string; a: string }[]
}
export interface GrammarTopic {
  id: string
  title: string
  subtitle: string
  lesson: number
  blocks: GrammarBlock[]
  examples: { de: string; cn: string }[]
  exercises: GrammarExercise[]
}
export interface GrammarUnit {
  lesson: number
  articleId: number
  articleTitle: string
  topics: GrammarTopic[]
}
export interface GrammarBook {
  level: string
  name: string
  units: GrammarUnit[]
}

let bookPromise: Promise<GrammarBook> | null = null
export function loadGrammarBook(): Promise<GrammarBook> {
  if (!bookPromise) {
    bookPromise = fetch(withAppBaseURL('/grammar/a1.json'))
      .then(r => {
        if (!r.ok) throw new Error('语法课程加载失败')
        return r.json()
      })
      .catch(e => {
        bookPromise = null
        throw e
      })
  }
  return bookPromise
}

export function allTopics(book: GrammarBook): GrammarTopic[] {
  return book.units.flatMap(u => u.topics)
}

/** 根据文章标题里的 “Lektion N” 找到对应的语法点 */
export function topicsForLesson(book: GrammarBook, lesson: number): GrammarTopic[] {
  return book.units.find(u => u.lesson === lesson)?.topics ?? []
}
export function lessonFromTitle(title?: string): number | null {
  const m = /Lektion\s+(\d+)/i.exec(title ?? '')
  return m ? Number(m[1]) : null
}

// ---------- 进度 ----------
export const GRAMMAR_KEY = 'de-grammar-v1'
export interface TopicProgress {
  done: boolean
  correct: number
  total: number
  at: number
}
export interface GrammarStore {
  progress: Record<string, TopicProgress>
  cards: Record<string, Card>
}

// Older versions wrote grammar only to localStorage. Read it until the first IndexedDB save.
function readLegacyGrammar(): GrammarStore {
  const raw = JSON.parse(localStorage.getItem(GRAMMAR_KEY) ?? '{}')
  return { progress: raw.progress ?? {}, cards: raw.cards ?? {} }
}

export async function readGrammar(): Promise<GrammarStore> {
  return (await get<GrammarStore>(GRAMMAR_KEY)) ?? readLegacyGrammar()
}

export function nextStudyTopic(topics: GrammarTopic[], progress: GrammarStore['progress']) {
  let latest = -1
  for (const [i, topic] of topics.entries()) {
    const record = progress[topic.id]
    if (record?.done && (latest < 0 || record.at > progress[topics[latest].id].at)) latest = i
  }
  for (let offset = 1; offset <= topics.length; offset++) {
    const candidate = topics[(latest + offset) % topics.length]
    if (!progress[candidate.id]?.done) return candidate
  }
}

export function saveTopicResult(topicId: string, correct: number, total: number) {
  return update<GrammarStore>(GRAMMAR_KEY, (state = readLegacyGrammar()) => {
    const old = state.progress[topicId]
    const best = !old?.done || correct / total >= old.correct / old.total ? { done: true, correct, total } : old
    state.progress[topicId] = { ...best, at: Date.now() }
    return state
  })
}

const fsrs = new FSRS({})

export function gradeExercise(exId: string, firstTryCorrect: boolean) {
  return update<GrammarStore>(GRAMMAR_KEY, (state = readLegacyGrammar()) => {
    const card = state.cards[exId]
    if (!card && firstTryCorrect) return state
    const now = new Date()
    const previous = card
      ? { ...card, due: new Date(card.due), last_review: card.last_review ? new Date(card.last_review) : undefined }
      : createEmptyCard(now)
    state.cards[exId] = fsrs.next(previous, now, firstTryCorrect ? Rating.Good : Rating.Again).card
    return state
  })
}

export function dueExerciseIds(cards: GrammarStore['cards'], now = Date.now()): string[] {
  return Object.entries(cards)
    .filter(([, c]) => new Date(c.due).getTime() <= now)
    .sort((a, b) => new Date(a[1].due).getTime() - new Date(b[1].due).getTime())
    .map(([k]) => k)
}

// ---------- 判题 ----------
/** 只统一空格、引号和末尾标点；大小写和变音严格区分 */
export function normalizeAnswer(s: string): string {
  return s
    .normalize('NFC')
    .replace(/[‘’‚]/g, "'")
    .replace(/[“”„]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/\s*([,.!?;:])/g, '$1')
    .trim()
    .replace(/[.!?]+$/, '')
}
export function isCorrect(input: string, answers: string[]): boolean {
  const n = normalizeAnswer(input)
  return answers.some(a => normalizeAnswer(a) === n)
}
/** 宽松比较（忽略大小写和变音），用来提示“只差大小写/变音” */
export function isLooseMatch(input: string, answers: string[]): boolean {
  const loose = (x: string) =>
    normalizeAnswer(x)
      .toLowerCase()
      .replace(/ä/g, 'a')
      .replace(/ö/g, 'o')
      .replace(/ü/g, 'u')
      .replace(/ß/g, 'ss')
      .replace(/ae/g, 'a')
      .replace(/oe/g, 'o')
      .replace(/ue/g, 'u')
  return answers.some(a => loose(a) === loose(input))
}
