// Rules that decide every roll and hit, free of Foundry: `node --test test/`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cardDice, dieFace, isDesperate, readPool } from '../system/dice.js'
import WildseaTrack, { parseGroups } from '../system/applications/tracks/track.js'

test('a typed track never asks for millions of boxes', () => {
  assert.deepEqual(parseGroups('3,2'), [3, 2])
  assert.deepEqual(parseGroups('3|2'), [3, 2])
  assert.deepEqual(parseGroups('100000000'), [30])
  assert.deepEqual(parseGroups('x,-4,5'), [0, 0, 5])
  assert.equal(parseGroups('9,'.repeat(1000)).length, 12)
  const boxes = new WildseaTrack({ groups: '999999999,999999999' }).render()
  assert.equal((boxes.match(/class="slot/g) || []).length, 60)
})

test('cardDice: the die that counts first, cut dice last, doubles marked', () => {
  const rolled = [2, 6, 5, 5]
  const { cutIndexes, topIndex } = readPool(rolled, 1)
  const dice = cardDice(rolled, cutIndexes, topIndex)
  assert.deepEqual(
    dice.map((d) => [d.value, d.top, d.cut, d.twin]),
    [
      [5, true, false, true],
      [5, false, false, true],
      [2, false, false, false],
      [6, false, true, false],
    ],
  )
})

test('dieFace draws one pip per point, none for a bad value', () => {
  const pips = (html) => (html.match(/class="pip /g) || []).length
  assert.equal(pips(dieFace(1)), 1)
  assert.equal(pips(dieFace(6)), 6)
  assert.equal(pips(dieFace(9)), 0)
})
import { markTrack, moveNextTo } from '../system/helpers.js'

test('moveNextTo reorders within a list shown in parts (milestones)', () => {
  const ids = (list) => list.map((i) => i.id).join(',')
  const list = ['M1', 'm1', 'M2', 'm2'].map((id) => ({ id }))
  // m1 dragged below m2 in the minor column: before, it snapped back
  assert.equal(ids(moveNextTo(list, 'm1', { afterId: 'm2' })), 'M1,M2,m2,m1')
  assert.equal(ids(moveNextTo(list, 'm2', { beforeId: 'm1' })), 'M1,m2,m1,M2')
  // alone in its column: nothing to move
  assert.equal(moveNextTo(list, 'M1', {}), null)
  assert.equal(moveNextTo(list, 'x', { beforeId: 'M1' }), null)
})
import {
  detectDamageType,
  effectiveImpact,
  marksFor,
  ratingMarks,
} from '../system/naval_rules.js'

test('a base track roll marks a box on a conflict or a disaster only', () => {
  assert.equal(ratingMarks('triumph'), 0)
  assert.equal(ratingMarks('conflict'), 1)
  assert.equal(ratingMarks('disaster'), 1)
})

test('readPool cuts the highest dice and reads the best one left', () => {
  const { cutIndexes, highest, outcome } = readPool([6, 5, 2], 1)
  assert.deepEqual([...cutIndexes], [0])
  assert.equal(highest, 5)
  assert.equal(outcome, 'conflict')
  // a negative cut (typed in a form) cuts nothing
  assert.equal(readPool([6, 5, 2], -1).highest, 6)
})

test('readPool: doubles among kept dice are a twist, cut dice do not count', () => {
  assert.equal(readPool([3, 3, 1], 0).twist, true)
  assert.equal(readPool([6, 6, 1], 1).twist, false)
  assert.equal(readPool([1, 2, 3], 0).outcome, 'disaster')
})

test('a desperate roll turns a triumph into a conflict and nothing else', () => {
  assert.equal(isDesperate(2, 2), true)
  assert.equal(isDesperate(0, 0), true)
  assert.equal(isDesperate(3, 2), false)
  assert.equal(readPool([6], 0, { desperate: true }).outcome, 'conflict')
  assert.equal(readPool([5], 0, { desperate: true }).outcome, 'conflict')
  assert.equal(readPool([3], 0, { desperate: true }).outcome, 'disaster')
  assert.equal(readPool([6], 0).outcome, 'triumph')
  assert.throws(() => readPool([6], 1), /desperate die/)
  assert.throws(() => readPool([], 0), /empty dice pool/)
})

test('markTrack marks, burns and clears within the track', () => {
  const track = { value: 2, burn: 1, max: 4 }
  assert.deepEqual(markTrack(track, 5, false), { value: 4, burn: 1 })
  assert.deepEqual(markTrack(track, -5, false), { value: 1, burn: 1 })
  assert.deepEqual(markTrack(track, 1, true), { value: 2, burn: 2 })
  // burning more boxes than are marked marks them too
  assert.deepEqual(markTrack(track, 3, true), { value: 4, burn: 4 })
  // un-burning a box that was only burned clears its mark as well
  assert.deepEqual(markTrack({ value: 2, burn: 2, max: 5 }, -1, true), {
    value: 1,
    burn: 1,
  })
})

test('effectiveImpact: total becomes normal, weaker hits depend on the raider', () => {
  assert.equal(effectiveImpact('total'), 'normal')
  assert.equal(effectiveImpact('increased', { mode: 'equal' }), 'none')
  assert.equal(effectiveImpact('normal', { mode: 'parts', shipScale: true }), 'normal')
  assert.equal(effectiveImpact('normal', { mode: 'parts', shipScale: false }), 'limited')
})

test('marksFor applies immunities, weaknesses and resistances by one box', () => {
  const part = { immunities: ['volt'], weaknesses: ['flame'], resistances: ['keen'] }
  assert.equal(marksFor('normal'), 1)
  assert.equal(marksFor('increased'), 2)
  assert.equal(marksFor('none'), 0)
  assert.equal(marksFor('normal', 'volt', part), 0)
  assert.equal(marksFor('normal', 'flame', part), 2)
  assert.equal(marksFor('normal', 'keen', part), 0)
})

test('detectDamageType reads English and Italian ship texts', () => {
  assert.equal(
    detectDamageType('<p>Resists Blunt. Deals massive LR Keen damage.</p>'),
    'keen',
  )
  assert.equal(
    detectDamageType('<p>Infligge danni Taglienti a impatto totale.</p>'),
    'keen',
  )
  assert.equal(detectDamageType(''), '')
})
