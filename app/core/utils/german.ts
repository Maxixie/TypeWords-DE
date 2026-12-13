/**
 * 德语输入相关工具
 *
 * - 变音字母宽松匹配：开启后，在没有德语键盘时可以用 a/o/u/s 代替 ä/ö/ü/ß
 * - 支持 Unicode 字母的分词正则（英文版只识别 a-z）
 */

const UMLAUT_BASE: Record<string, string> = {
  ä: 'a',
  ö: 'o',
  ü: 'u',
  Ä: 'A',
  Ö: 'O',
  Ü: 'U',
  ß: 's',
  ẞ: 'S',
}

/**
 * 外来词里的重音字母（如 das Café），德语键盘和中文键盘都没有这些键，
 * 也没有对应的按钮，所以无论是否开启宽松模式，都允许直接打基本字母。
 */
const FOREIGN_ACCENT_BASE: Record<string, string> = {
  é: 'e',
  è: 'e',
  ê: 'e',
  ë: 'e',
  à: 'a',
  á: 'a',
  â: 'a',
  ç: 'c',
  ñ: 'n',
  í: 'i',
  î: 'i',
  ó: 'o',
  ô: 'o',
  ú: 'u',
  û: 'u',
  É: 'E',
  È: 'E',
  À: 'A',
  Ç: 'C',
}

let looseUmlaut = false

export function setLooseUmlaut(val: boolean) {
  looseUmlaut = Boolean(val)
}

export function isLooseUmlaut() {
  return looseUmlaut
}

function sameChar(a: string, b: string, ignoreCase: boolean) {
  if (a === b) return true
  if (!ignoreCase) return false
  return a.toLocaleLowerCase('de-DE') === b.toLocaleLowerCase('de-DE')
}

/** 判断输入的单个字符是否与目标字符匹配（考虑大小写与变音宽松模式） */
export function isGermanCharMatch(input: string, target: string | undefined, ignoreCase: boolean): boolean {
  if (target === undefined || target === null) return false
  if (sameChar(input, target, ignoreCase)) return true
  const foreignBase = FOREIGN_ACCENT_BASE[target]
  if (foreignBase && sameChar(input, foreignBase, ignoreCase)) return true
  if (looseUmlaut) {
    const base = UMLAUT_BASE[target]
    if (base && sameChar(input, base, ignoreCase)) return true
  }
  return false
}

/** 如果输入匹配目标字符，则返回目标字符（例如输入 a 匹配 ä 时显示 ä），否则返回原输入 */
export function resolveTypedChar(input: string, target: string | undefined, ignoreCase: boolean): string {
  if (
    target &&
    input !== target &&
    (UMLAUT_BASE[target] || FOREIGN_ACCENT_BASE[target]) &&
    isGermanCharMatch(input, target, ignoreCase)
  ) {
    return target
  }
  return input
}

/** 字母（含 äöüß 及其他拉丁扩展字母） */
export const LETTER_RE = /\p{L}/u
export const LETTER_CLASS = '\\p{L}\\p{M}'

export function isLetter(ch: string) {
  return !!ch && LETTER_RE.test(ch)
}

/** 去掉名词前的冠词 / 反身动词的 sich，得到可查询的词形 */
export function getLookupForm(word: string) {
  return (word || '')
    .trim()
    .replace(/^(der|die|das)\s+/i, '')
    .replace(/^sich\s+/i, '')
}

/** 德汉词典（LEO 德汉） */
export function getGermanDictUrl(word: string) {
  return `https://dict.leo.org/chinesisch-deutsch/${encodeURIComponent(getLookupForm(word))}`
}

/** 有道词典（德汉，国内访问快） */
export function getYoudaoUrl(word: string) {
  return `https://www.youdao.com/result?word=${encodeURIComponent(getLookupForm(word))}&lang=de`
}

/** 德语助手（欧路，德汉） */
export function getDehelperUrl(word: string) {
  return `https://www.godic.net/dicts/de/${encodeURIComponent(getLookupForm(word))}`
}

/** 德德词典（DWDS） */
export function getDwdsUrl(word: string) {
  return `https://www.dwds.de/wb/${encodeURIComponent(getLookupForm(word))}`
}

/** 句子翻译（DeepL 德→中） */
export function getSentenceTranslateUrl(text: string) {
  return `https://www.deepl.com/translator#de/zh/${encodeURIComponent((text || '').trim())}`
}
