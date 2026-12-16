import test from 'node:test'
import assert from 'node:assert/strict'
import { parseCaptions as parse, checkDictation, echoSeconds } from '../app/core/utils/practice.ts'

test('SRT with a BOM, Windows line endings, formatting, entities and bilingual lines', () => {
  const data = '\uFEFF1\r\n00:00:01,500 --> 00:00:03,250\r\n{\\an8}<i>Gr&uuml;&#223;  dich!</i>\r\n你好！\r\n'
  assert.deepEqual(parse(data, 10), [{ start: 1.5, end: 3.25, de: 'Grüß dich!', zh: '你好！' }])
})

test('WebVTT cue identifiers, settings, header and comment blocks', () => {
  const data =
    'WEBVTT\nKind: captions\n\nSTYLE\n::cue {color:red}\n\nNOTE example\n00:00.000 --> 00:00.300\nignore\n\ncue-1\n00:00.300 --> 00:03.750 position:10% align:start\n<v Nico><c.red>你好</c></v>\n<00:01.100>Guten\u200b\nTag! &amp; Hallo\n'
  assert.deepEqual(parse(data, 10), [{ start: 0.3, end: 3.75, de: 'Guten Tag! & Hallo', zh: '你好' }])
})

test('hour-length VTT and SRT cues, inline break markers and clipping', () => {
  const data = '01:05:00.250 --> 01:05:03.000\nZwei.<br />二。\n\n01:05:01,000 --> 01:05:02,000\nDrei.\\N三。'
  assert.deepEqual(parse(data, 3901.5), [
    { start: 3900.25, end: 3901.5, de: 'Zwei.', zh: '二。' },
    { start: 3901, end: 3901.5, de: 'Drei.', zh: '三。' },
  ])
})

test('sort cues, support missing blank lines and merge bilingual time duplicates', () => {
  const data =
    '1\n00:00:02,000 --> 00:00:03,000\nTschüss!\n2\n00:00:00,000 --> 00:00:01,000\nHallo!\n\n3\n00:00:00,000 --> 00:00:01,000\n你好！'
  assert.deepEqual(parse(data, 5), [
    { start: 0, end: 1, de: 'Hallo!', zh: '你好！' },
    { start: 2, end: 3, de: 'Tschüss!', zh: '' },
  ])
})

test('discard reversed, empty, malformed and out-of-duration timestamps', () => {
  const data = [
    '00:01 --> 00:01',
    '00:03 --> 00:02',
    '00:01 --> 00:70',
    '00:00 --> 00:60:00',
    '-00:01 --> 00:02',
    'bad --> 00:02',
    '00:10 --> 00:11',
    '00:11 --> 00:12',
  ]
    .map(range => range + '\nignore')
    .join('\n\n')
  assert.deepEqual(parse(data, 10), [])
})

test('discard empty subtitles and out-of-range numeric entities', () => {
  assert.deepEqual(
    parse('00:00 --> 00:01\n \u2067<i>♪</i>&nbsp;&#1114112;&#xD800;\n\n00:01 --> 00:02\n&#x4F60;&#22909;'),
    [{ start: 1, end: 2, de: '', zh: '你好' }]
  )
})

test('LRC timestamps with optional repeats, translations, metadata and silent gaps', () => {
  const data = '[ar:Artist]\n[00:01.5][00:06.50]Hi!\n[00:01.50]嗨！\n[00:03.700]\n[00:09.2]Bis bald!'
  assert.deepEqual(parse(data, 10), [
    { start: 1.5, end: 3.7, de: 'Hi!', zh: '嗨！' },
    { start: 6.5, end: 9.2, de: 'Hi!', zh: '' },
    { start: 9.2, end: 10, de: 'Bis bald!', zh: '' },
  ])
})

test('LRC above 60 minutes and without known duration', () => {
  assert.deepEqual(parse('[62:21.12]Hallo!'), [{ start: 3741.12, end: 3744.12, de: 'Hallo!', zh: '' }])
})

test('invalid input or zero duration', () => {
  for (const data of ['', '\uFEFF', null, 0, false, {}, [], 'Hallo!', '[1:82]Hallo', 'WEBVTT\n\n']) {
    assert.deepEqual(parse(data, 5), [])
  }
  assert.deepEqual(parse('[00:00]Hallo', 0), [])
  assert.deepEqual(parse('[00:00]Hallo', -5), [])
})

test('reject excessive input, cue lists, repeated timestamps and non-numeric limits', () => {
  assert.deepEqual(parse('x'.repeat(4 * 1024 * 1024) + '[00:00]Hi!', 1), [])
  assert.deepEqual(parse('\n'.repeat(100_001) + '[00:00]Hi!', 1), [])
  assert.deepEqual(parse('00:00 --> 00:01\nHi!\n\n'.repeat(10001), 1), [])
  assert.deepEqual(parse('[00:00]'.repeat(2000) + 'x'.repeat(4096), 1), [])
  assert.deepEqual(parse('[00:00]Hi!', NaN), [])
  assert.deepEqual(parse('[00:00]Hi!', '1'), [])
})

test('dictation ignores punctuation, case, spacing and accent composition', () => {
  assert.deepEqual(checkDictation('  gru\u0308ẞ  dich, wie gehts? ', '„Grüß dich!“ Wie geht’s?'), {
    correct: true,
    words: ['Grüß', 'dich', 'Wie', 'geht’s'].map(word => ({ word, ok: true })),
  })
  assert.equal(checkDictation('s bahn', 'S-Bahn').correct, true)
})

test('dictation checks German umlauts, sharp s and numbers', () => {
  const result = checkDictation('Fur schon funf Strassen ab 18 Uhr', 'Für schön fünf Straßen ab 19 Uhr.')
  assert.equal(result.correct, false)
  assert.deepEqual(
    result.words.map(w => w.ok),
    [false, false, false, false, true, false, true]
  )
})

test('an omitted word or an extra word does not shift later feedback', () => {
  const missing = checkDictation('Ich heute nach Hause', 'Ich gehe heute nach Hause.')
  assert.equal(missing.correct, false)
  assert.deepEqual(
    missing.words.map(w => w.ok),
    [true, false, true, true, true]
  )
  const extra = checkDictation('Ich gehe heute nach Hause.', 'Ich gehe nach Hause.')
  assert.equal(extra.correct, false)
  assert.ok(extra.words.every(w => w.ok))
})

test('align middle words and never count one typed word twice', () => {
  const mixed = checkDictation('Morgen gehen wir zu ihm', 'Heute gehen auch wir nach Hause.')
  assert.equal(mixed.correct, false)
  assert.deepEqual(
    mixed.words.map(w => w.ok),
    [false, true, false, true, false, false]
  )
  const repeated = checkDictation('sehr gut', 'sehr sehr gut')
  assert.deepEqual(
    repeated.words.map(w => w.ok),
    [true, false, true]
  )
  const swapped = checkDictation('b a', 'a b')
  assert.equal(swapped.correct, false)
  assert.equal(swapped.words.filter(w => w.ok).length, 1)
})

test('empty input cannot pass and long pasted text has bounded alignment work', () => {
  assert.deepEqual(checkDictation('...', ''), { correct: false, words: [] })
  assert.deepEqual(checkDictation('', 'Hallo!'), { correct: false, words: [{ word: 'Hallo', ok: false }] })
  const text = 'lang '.repeat(3000)
  assert.ok(checkDictation(text, text).correct)
  assert.equal(checkDictation(text, 'kurz '.repeat(3000)).correct, false)
})

test('echo gaps include thinking time, adjust to speed and stay within bounds', () => {
  assert.equal(echoSeconds(4, 0.5), 9.4)
  assert.equal(echoSeconds(4, 2), 3.4)
  assert.equal(echoSeconds(0.08, 1), 2.5)
  assert.equal(echoSeconds(90, 1), 60)
  assert.equal(echoSeconds(3, 0), 4.4)
  assert.equal(echoSeconds(NaN, 1), 2.5)
})
