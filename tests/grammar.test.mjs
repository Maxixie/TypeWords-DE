import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { allTopics, dueExerciseIds, isCorrect, isLooseMatch, nextStudyTopic } from '../app/core/utils/grammar.ts'

const topics = allTopics(JSON.parse(await readFile(new URL('../public/grammar/a1.json', import.meta.url))))

test('continue after the most recent completed topic, filling earlier gaps last', () => {
  const list = topics.slice(0, 4)
  const progress = {}
  assert.equal(nextStudyTopic(list, progress), list[0])
  progress[list[1].id] = { done: true, at: 2 }
  assert.equal(nextStudyTopic(list, progress), list[2])
  progress[list[3].id] = { done: true, at: 3 }
  assert.equal(nextStudyTopic(list, progress), list[0])
  progress[list[0].id] = { done: true, at: 4 }
  progress[list[2].id] = { done: true, at: 5 }
  assert.equal(nextStudyTopic(list, progress), undefined)
})

test('all lesson and exercise IDs are unique so reviews belong to the correct question', () => {
  const ids = topics.flatMap(t => t.exercises.map(e => e.id))
  assert.ok(ids.length > 0)
  assert.equal(new Set(ids).size, ids.length)
  assert.equal(new Set(topics.map(t => t.id)).size, topics.length)
})

test('strict German spelling accepts composed accents and preserves case', () => {
  assert.ok(isCorrect('Fu\u0308r mich!', ['Für mich.']))
  assert.ok(!isCorrect('für mich', ['Für mich']))
  assert.ok(!isCorrect('Fur mich', ['Für mich']))
  assert.ok(isLooseMatch('fuer mich', ['Für mich']))
})

test('old ISO date strings and new Date objects sort by review time', () => {
  assert.deepEqual(dueExerciseIds({
    a: { due: new Date(5000).toISOString() },
    b: { due: new Date(1000) },
    c: { due: new Date(5001) },
  }, 5000), ['b', 'a'])
})
