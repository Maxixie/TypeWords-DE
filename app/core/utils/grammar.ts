// 德语版：语法模块的数据加载、进度保存和错题复习（遗忘曲线）
import { createEmptyCard, FSRS, Rating, type Card } from 'ts-fsrs'
import { resourceWrap } from '@/core/utils'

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
    bookPromise = fetch(resourceWrap('/grammar/a1.json'))
      .then(r => r.json())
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
const KEY = 'de-grammar-v1'
export interface TopicProgress {
  done: boolean
  correct: number
  total: number
  at: number
}
interface GrammarStore {
  progress: Record<string, TopicProgress>
  cards: Record<string, Card>
}

function read(): GrammarStore {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}')
    const cards: Record<string, Card> = {}
    for (const [k, c] of Object.entries<any>(raw.cards ?? {})) {
      cards[k] = { ...c, due: new Date(c.due), last_review: c.last_review ? new Date(c.last_review) : undefined }
    }
    return { progress: raw.progress ?? {}, cards }
  } catch {
    return { progress: {}, cards: {} }
  }
}
function write(s: GrammarStore) {
  localStorage.setItem(KEY, JSON.stringify(s))
}

export function getProgress(): Record<string, TopicProgress> {
  return read().progress
}

export function saveTopicResult(topicId: string, correct: number, total: number) {
  const s = read()
  const old = s.progress[topicId]
  // 保留最好成绩
  if (!old || !old.done || correct / total >= old.correct / old.total) {
    s.progress[topicId] = { done: true, correct, total, at: Date.now() }
  } else {
    s.progress[topicId] = { ...old, at: Date.now() }
  }
  write(s)
}

const fsrs = new FSRS({})
/** 记录一道题的结果：一次做对 = Good，做错 = Again。只有做错过的题才进入复习。 */
export function gradeExercise(exId: string, firstTryCorrect: boolean) {
  const s = read()
  const card = s.cards[exId]
  if (!card && firstTryCorrect) return
  const next = fsrs.next(card ?? createEmptyCard(new Date()), new Date(), firstTryCorrect ? Rating.Good : Rating.Again).card
  s.cards[exId] = next
  write(s)
}

export function dueExerciseIds(now = Date.now()): string[] {
  const s = read()
  return Object.entries(s.cards)
    .filter(([, c]) => new Date(c.due).getTime() <= now)
    .sort((a, b) => new Date(a[1].due).getTime() - new Date(b[1].due).getTime())
    .map(([k]) => k)
}
export function allCardIds(): string[] {
  return Object.keys(read().cards)
}
export function reviewCount(): number {
  return Object.keys(read().cards).length
}

// ---------- 判题 ----------
/** 只统一空格、引号和末尾标点；大小写和变音严格区分 */
export function normalizeAnswer(s: string): string {
  return s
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
