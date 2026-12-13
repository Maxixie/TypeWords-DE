import type { BackupData } from '../types/types'
import type { GrammarStore } from './grammar'

const MB = 1024 * 1024
const MAX_JSON = 32 * MB
const MAX_AUDIO = 64 * MB
const MAX_TOTAL = 256 * MB
const MAX_ENTRIES = 2048

export type AudioRecord = { id: string; file: Blob }
export type RestoreExtras = { audio?: AudioRecord[]; grammar?: GrammarStore }

interface ZipEntry {
  name: string
  dir: boolean
  unsafeOriginalName?: string
  internalStream(type: 'uint8array'): {
    on(event: 'data', cb: (chunk: Uint8Array<ArrayBuffer>) => void): void
    on(event: 'end', cb: () => void): void
    on(event: 'error', cb: (error: Error) => void): void
    pause(): void
    resume(): void
  }
}

export interface ZipReader {
  loadAsync(file: File): Promise<{ files: Record<string, ZipEntry> }>
}

function isRecord(value: unknown): value is Record<string, any> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function validateSection(section: unknown, key: 'words' | 'articles') {
  if (!isRecord(section) || !Array.isArray(section.bookList) || !section.bookList.length) {
    throw new Error('备份缺少词库或文章目录')
  }
  if (section.studyIndex != null && (!Number.isInteger(section.studyIndex) ||
      section.studyIndex < -1 || section.studyIndex >= section.bookList.length)) {
    throw new Error('备份中的学习位置无效')
  }
  for (const book of section.bookList) {
    if (!isRecord(book) || !Array.isArray(book[key]) ||
        ['words', 'articles', 'statistics'].some(k => book[k] != null && !Array.isArray(book[k]))) {
      throw new Error('备份中的词库或文章格式无效')
    }
    for (const item of book[key]) {
      if (!isRecord(item) || typeof item[key === 'words' ? 'word' : 'text'] !== 'string') {
        throw new Error('备份含有无效的单词或文章')
      }
      if (key === 'words' && (!Array.isArray(item.trans) ||
          item.trans.some((t: unknown) => !isRecord(t) || typeof t.cn !== 'string'))) {
        throw new Error('备份中的释义格式无效')
      }
    }
  }
}

export function validateGrammar(value: unknown): asserts value is GrammarStore {
  if (!isRecord(value) || !isRecord(value.progress) || !isRecord(value.cards)) {
    throw new Error('语法备份格式无效')
  }
  for (const result of Object.values(value.progress)) {
    if (!isRecord(result) || !Number.isInteger(result.total) || result.total < 1 ||
        !Number.isInteger(result.correct) || result.correct < 0 || result.correct > result.total) {
      throw new Error('语法成绩无效')
    }
  }
  for (const card of Object.values(value.cards)) {
    if (!isRecord(card) || !Number.isFinite(Date.parse(card.due)) ||
        (card.last_review && !Number.isFinite(Date.parse(card.last_review))) ||
        !Number.isFinite(card.stability) || !Number.isFinite(card.difficulty)) {
      throw new Error('语法复习记录无效')
    }
  }
}

export function validateStoredData(type: 'dict' | 'setting' | 'practice_word' | 'practice_article', value: unknown) {
  if (type === 'dict') {
    if (!isRecord(value)) throw new Error('备份缺少词典数据')
    validateSection(value.word, 'words')
    validateSection(value.article, 'articles')
  } else if (type === 'setting') {
    if (!isRecord(value) || !isRecord(value.shortcutKeyMap)) throw new Error('备份中的快捷键设置无效')
  } else if (value != null) {
    if (!isRecord(value) || (value.practiceData != null && !isRecord(value.practiceData))) {
      throw new Error('练习进度格式无效')
    }
    const task = value.taskWordsStr
    if (type === 'practice_word' && task != null &&
        (!isRecord(task) || !Array.isArray(task.new) || !Array.isArray(task.review))) {
      throw new Error('单词练习进度格式无效')
    }
  }
}

export function validateBackupData(data: BackupData['val']) {
  for (const record of [data?.dict, data?.setting]) {
    if (!isRecord(record) || !Number.isInteger(Number(record.version)) || Number(record.version) <= 0 ||
        !isRecord(record.val)) throw new Error('备份缺少版本号或有效的学习数据')
  }
  validateStoredData('dict', data.dict.val)
  validateStoredData('setting', data.setting.val)
  for (const [type, record] of [['practice_word', data.PracticeSaveWord], ['practice_article', data.PracticeSaveArticle]] as const) {
    if (record == null) continue
    if (!isRecord(record) || !('val' in record) ||
        (record.version != null && (!Number.isInteger(Number(record.version)) || Number(record.version) < 1))) {
      throw new Error('备份中的练习进度无效')
    }
    validateStoredData(type, record.val)
  }
}

function parseBackup(json: string): BackupData {
  const parsed = JSON.parse(json, (key, value) => {
    if (key === '__proto__') throw new Error('备份包含非法字段')
    return value
  })
  if (!Number.isInteger(parsed?.version) || parsed.version < 1) throw new Error('备份版本号无效')
  validateBackupData(parsed.val)
  if (parsed.grammar !== undefined) validateGrammar(parsed.grammar)
  return parsed
}

// Limit actual inflated bytes, even when the archive reports incorrect sizes.
function readEntry(entry: ZipEntry, limit: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const stream = entry.internalStream('uint8array')
    const chunks: BlobPart[] = []
    let size = 0
    stream.on('data', chunk => {
      size += chunk.byteLength
      if (size > limit) {
        stream.pause()
        reject(new Error('备份解压后超出容量限制'))
        return
      }
      chunks.push(chunk)
    })
    stream.on('error', reject)
    stream.on('end', () => resolve(new Blob(chunks)))
    stream.resume()
  })
}

export function checkBackupSize(jsonSize: number, files: AudioRecord[]) {
  if (jsonSize > MAX_JSON) throw new Error('备份数据超过 32 MB')
  if (files.length + 2 > MAX_ENTRIES) throw new Error('备份音频数量超过限制')
  let size = jsonSize
  for (const { file } of files) {
    if (file.size > MAX_AUDIO) throw new Error('单段录音超过 64 MB')
    size += file.size
  }
  if (size > MAX_TOTAL) throw new Error('备份内容超过 256 MB')
}

export async function readBackup(file: File, zipReader?: ZipReader) {
  if (/\.json$/i.test(file.name)) {
    checkBackupSize(file.size, [])
    return { backup: parseBackup(await file.text()), audio: undefined }
  }
  if (!/\.zip$/i.test(file.name) || !zipReader) throw new Error('请选择 JSON 或 ZIP 备份')
  if (file.size > MAX_TOTAL + 2 * MB) throw new Error('备份压缩包过大')
  const { files } = await zipReader.loadAsync(file)
  const entries = Object.values(files)
  if (entries.length > MAX_ENTRIES) throw new Error('备份文件数量超过限制')
  if (!files['data.json'] || files['data.json'].dir) throw new Error('备份中缺少 data.json')
  const json = await readEntry(files['data.json'], MAX_JSON)
  const backup = parseBackup(await json.text())
  const audio: AudioRecord[] = []
  let remaining = MAX_TOTAL - json.size
  for (const entry of entries) {
    if (entry.dir || entry.name === 'data.json') continue
    const match = /^mp3\/([^/\\]+)\.mp3$/i.exec(entry.name)
    if (!match) continue
    if (entry.unsafeOriginalName && entry.unsafeOriginalName !== entry.name) throw new Error('录音路径无效')
    const blob = await readEntry(entry, Math.min(remaining, MAX_AUDIO))
    remaining -= blob.size
    audio.push({ id: match[1], file: blob })
  }
  validateAudio(backup, audio)
  return { backup, audio }
}

export function validateAudio(backup: BackupData, audio: AudioRecord[]) {
  const ids = new Set(audio.map(record => record.id))
  if (ids.size !== audio.length || audio.some(({ id, file }) => !id || /[\\/]/.test(id) || !file.size)) {
    throw new Error('备份录音为空、重复或文件名无效')
  }
  for (const book of backup.val.dict.val.article.bookList) {
    for (const article of book.articles) {
      if (article.audioFileId && !article.audioSrc && !ids.has(article.audioFileId)) {
        throw new Error('备份中缺少文章引用的录音')
      }
    }
  }
}
