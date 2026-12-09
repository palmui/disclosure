import test from 'node:test'
import assert from 'node:assert/strict'
import { openValues, updateAccordion, nextDisclosureIndex, swapPanelOrder } from '../dist/index.js'

const items = Object.freeze([
  Object.freeze({ value: 'a' }), Object.freeze({ value: 'b' }), Object.freeze({ value: 'c', disabled: true }),
])

test('authoritative accordion values retain caller order, including disabled sections', () => {
  const supplied = Object.freeze(['unknown', 'c', 'b', 'c', 'a'])
  assert.deepEqual([...openValues(items, supplied)], ['c'])
  assert.deepEqual([...openValues(items, supplied, true)], ['c', 'b', 'a'])
  assert.deepEqual([...openValues([], supplied, true)], [])
  const result = openValues(items, supplied, true)
  result.clear()
  assert.deepEqual([...openValues(items, supplied, true)], ['c', 'b', 'a'])
  assert.deepEqual(supplied, ['unknown', 'c', 'b', 'c', 'a'])
})

test('disabled and unknown user requests preserve normalized state and repeated opens are idempotent', () => {
  const supplied = Object.freeze(['b', 'unknown', 'c', 'b'])
  for (const value of ['unknown', 'c']) for (const open of [false, true]) {
    assert.deepEqual(updateAccordion(items, supplied, value, open, true), ['b', 'c'])
    assert.deepEqual(updateAccordion(items, supplied, value, open), ['b'])
  }
  assert.deepEqual(updateAccordion(items, supplied, 'b', true, true), ['b', 'c'])
  assert.deepEqual(updateAccordion(items, supplied, 'b', false, true), ['c'])
  assert.deepEqual(updateAccordion(items, supplied, 'a', false, true), ['b', 'c'])
  assert.deepEqual(updateAccordion(items, supplied, 'a', true), ['a'])
  assert.deepEqual(updateAccordion(items, [], 'b', false), [])
})

test('accordion navigation covers ordinary steps, wrap, singleton and invalid geometry', () => {
  for (const [key, expected] of [['ArrowDown', [1, 2, 3, 0]], ['ArrowUp', [3, 0, 1, 2]], ['Home', [0, 0, 0, 0]], ['End', [3, 3, 3, 3]]]) {
    assert.deepEqual([0, 1, 2, 3].map(index => nextDisclosureIndex(4, index, key)), expected, key)
    assert.equal(nextDisclosureIndex(1, 0, key), 0)
    for (const count of [0, -1, 2.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) assert.equal(nextDisclosureIndex(count, 0, key), undefined)
    for (const index of [-1, 4, 0.5, NaN, Infinity]) assert.equal(nextDisclosureIndex(4, index, key), undefined)
  }
  for (const key of ['Enter', ' ', 'ArrowLeft', 'ArrowRight', 'PageUp']) assert.equal(nextDisclosureIndex(4, 1, key), undefined)
})

test('both stable swap orders are immutable and failed edits cannot corrupt later consumers', () => {
  for (const [value, expected] of [[false, ['first', 'action', 'second']], [true, ['second', 'action', 'first']]]) {
    const order = swapPanelOrder(value)
    assert.ok(Object.isFrozen(order))
    assert.throws(() => { order[0] = 'action' }, TypeError)
    assert.throws(() => order.reverse(), TypeError)
    assert.equal(swapPanelOrder(value), order)
    assert.deepEqual(swapPanelOrder(value), expected)
  }
})
