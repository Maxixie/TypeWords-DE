import type { Word } from '../types'
import { withAppBaseURL } from '../utils/base-url.ts'
import { getLookupForm } from '../utils/german.ts'

type Index = Map<string, Word | null>

function indexWords(books: Word[][]) {
  const exact: Index = new Map()
  const folded: Index = new Map()
  for (const words of books) {
    for (const entry of words) {
      const term = entry.word.normalize('NFC').trim()
      // Preserve case distinctions such as sie / Sie. Ambiguous forms fall back to the dictionary.
      for (const form of new Set([term, getLookupForm(term)])) {
        for (const [index, key] of [[exact, form], [folded, form.toLowerCase()]] as const) {
          if (!index.has(key)) index.set(key, entry)
          else if (index.get(key)?.word !== entry.word) index.set(key, null)
        }
      }
    }
  }
  // The A1 course lists the polite Sie only. Lowercase sie has a different meaning.
  if (!exact.has('sie')) {
    exact.set('sie', {
      word: 'sie', phonetic0: '', phonetic1: '',
      trans: [{ pos: 'Pron.', cn: '她；它（阴性）；他们／她们／它们' }],
      sentences: [{ c: 'Heute kommt sie später.', cn: '今天她会晚一点来。' }],
      phrases: [], synos: [], relWords: { root: '', rels: [] }, etymology: [],
    })
    folded.set('sie', null)
  }
  return { exact, folded }
}

let indexPromise: Promise<ReturnType<typeof indexWords>> | undefined

async function loadBook(volume: string): Promise<Word[]> {
  const path = withAppBaseURL('/dicts/de/word/spn-' + volume + '.json')
  const response = await fetch(path)
  if (!response.ok) throw new Error('词库暂时不可用')
  return response.json()
}

export async function queryWord(params?: { word: string }) {
  const query = params?.word?.normalize('NFC').trim()
  if (!query) return { success: false, data: null }
  indexPromise ??= Promise.all(['a11', 'a12'].map(loadBook)).then(indexWords)
  try {
    const { exact, folded } = await indexPromise
    const entry = exact.has(query) ? exact.get(query) : folded.get(query.toLowerCase())
    return { success: !!entry, data: entry ? structuredClone(entry) : null }
  } catch {
    // A failed download should not disable local lookups for the rest of the session.
    indexPromise = undefined
    return { success: false, data: null }
  }
}
