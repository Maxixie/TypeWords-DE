import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import JSZip from '../public/libs/jszip.min.js'
import { checkBackupSize, readBackup, validateAudio } from '../app/core/utils/backup.ts'
import { resolveWordLookup, splitHighlights } from '../app/core/utils/wordLookup.ts'
import { lookupWord, closeWordLookup, wordLookupState } from '../app/core/hooks/useWordLookup.ts'

const fixture = () => ({
  version: 5,
  val: {
    dict: { version: 4, val: {
      word: { studyIndex: -1, bookList: [{ words: [{ word: 'rot', trans: [{ cn: '红色' }] }] }] },
      article: { studyIndex: 0, bookList: [{ articles: [{ text: 'Hallo!', audioFileId: 'a1' }] }] },
    } },
    setting: { version: 24, val: { shortcutKeyMap: {} } },
    PracticeSaveWord: { version: 2, val: { taskWordsStr: { new: ['rot'], review: [] } } },
  },
  grammar: { progress: { lesson1: { total: 4, correct: 3, at: 1, done: true } }, cards: {} },
})

function jsonFile(data) {
  return new File([JSON.stringify(data)], 'data.json')
}

async function zipFile(data, includeAudio = true) {
  const zip = new JSZip()
  if (data) zip.file('data.json', JSON.stringify(data))
  if (includeAudio) zip.file('mp3/a1.mp3', new Uint8Array([5, 6, 7]))
  return new File([await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })], 'backup.zip')
}

// The Node build of JSZip reads ArrayBuffer instead of browser File objects.
const zipReader = { loadAsync: async file => JSZip.loadAsync(await file.arrayBuffer()) }

test('a ZIP round trip keeps grammar, practice records and audio bytes together', async () => {
  const saved = fixture()
  const { backup, audio } = await readBackup(await zipFile(saved), zipReader)
  assert.deepEqual(backup, saved)
  assert.equal(audio[0].id, 'a1')
  assert.deepEqual([...new Uint8Array(await audio[0].file.arrayBuffer())], [5, 6, 7])
})

test('old JSON does not request replacement of existing grammar or audio', async () => {
  const saved = fixture()
  delete saved.grammar
  saved.version = 4
  const { backup, audio } = await readBackup(jsonFile(saved))
  assert.equal(audio, undefined)
  assert.equal(backup.grammar, undefined)
})

test('reject incomplete archives and incomplete audio exports', async () => {
  await assert.rejects(readBackup(await zipFile(null), zipReader), /data\.json/)
  await assert.rejects(readBackup(await zipFile(fixture(), false), zipReader), /缺少文章引用/)
  assert.throws(() => validateAudio(fixture(), []), /缺少文章引用/)
})

test('reject damaged sections, study positions and inconsistent scores', async () => {
  for (const change of [
    d => delete d.val.setting,
    d => delete d.val.dict.version,
    d => d.val.dict.val.word.studyIndex = 99,
    d => d.val.dict.val.article.bookList = [],
    d => d.val.PracticeSaveWord.val.taskWordsStr.review = false,
    d => d.grammar.progress.lesson1.correct = 5,
  ]) {
    const saved = fixture()
    change(saved)
    await assert.rejects(readBackup(jsonFile(saved)))
  }
})

test('check both per-file and total size limits before exporting', () => {
  const mb = 1024 * 1024
  const audio = { file: { size: 64 * mb } }
  assert.throws(() => checkBackupSize(33 * mb, []), /32 MB/)
  assert.throws(() => checkBackupSize(1, [{ file: { size: 65 * mb } }]), /64 MB/)
  assert.throws(() => checkBackupSize(1, Array(4).fill(audio)), /256 MB/)
  assert.throws(() => checkBackupSize(1, Array(2047).fill(audio)), /数量/)
})

test('enforce the limit on the bytes delivered by the ZIP reader', async () => {
  let paused = false
  const events = {}
  const stream = {
    on: (key, fn) => { events[key] = fn },
    pause: () => { paused = true },
    resume: () => {
      const chunk = new Uint8Array(1024)
      for (let i = 0; i < 33000 && !paused; i++) events.data(chunk)
    },
  }
  const reader = { loadAsync: async () => ({ files: { 'data.json': { internalStream: () => stream } } }) }
  await assert.rejects(readBackup(new File([], 'test.zip'), reader), /容量/)
  assert.equal(paused, true)
})

test('highlighting preserves every character and matches complete German forms', () => {
  const sentence = 'Ich gehe <heute> und du gehst. Ausgehen?'
  const parts = splitHighlights(sentence, 'gehen')
  assert.equal(parts.map(p => p.text).join(''), sentence)
  assert.deepEqual(parts.filter(p => p.match).map(p => p.text), ['gehe', 'gehst'])
  assert.equal(splitHighlights('Haus', 'das Haus')[0].match, true)
})

test('use both packaged books, retry a failed load and preserve German case', async t => {
  const original = globalThis.__NUXT__
  globalThis.__NUXT__ = { config: { app: { baseURL: '/TypeWords-DE/' } } }
  t.after(() => { globalThis.__NUXT__ = original })
  let offline = true
  const paths = []
  t.mock.method(globalThis, 'fetch', async path => {
    if (offline) throw new Error('offline')
    assert.match(path, /^\/TypeWords-DE\/dicts\/de\/word\/spn-a1[12]\.json$/)
    paths.push(path)
    return new Response(await readFile(new URL('../public' + path.slice('/TypeWords-DE'.length), import.meta.url)))
  })
  assert.equal((await resolveWordLookup('Haus')).data, null)
  offline = false
  const first = await resolveWordLookup('„Haus“')
  assert.equal(first.data.word, 'das Haus')
  first.data.word = 'changed'
  assert.equal((await resolveWordLookup('Haus')).data.word, 'das Haus')
  assert.equal((await resolveWordLookup('Geschichte')).data.word, 'die Geschichte')
  assert.equal((await resolveWordLookup('Sie')).data.trans[0].cn, '您')
  assert.match((await resolveWordLookup('sie')).data.trans[0].cn, /^她/)
  assert.equal((await resolveWordLookup('SIE')).data, null)
  assert.equal((await resolveWordLookup('...')).data, null)
  assert.equal(paths.length, 2)

  const event = { stopPropagation() {}, currentTarget: {
    getBoundingClientRect: () => ({ left: 2, width: 10, bottom: 20 }), isConnected: true,
  } }
  await Promise.all([lookupWord(event, 'Haus'), lookupWord(event, 'Geschichte')])
  assert.equal(wordLookupState.data.word, 'die Geschichte')
  const last = lookupWord(event, 'Haus')
  closeWordLookup()
  await last
  assert.equal(wordLookupState.visible, false)
  assert.equal(wordLookupState.data, null)
})
