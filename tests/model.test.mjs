import test from 'node:test'
import assert from 'node:assert/strict'
import { openValues, updateAccordion, nextDisclosureIndex } from '../dist/index.js'
const items = [{value:'a'},{value:'b'},{value:'c',disabled:true}]
test('accordion filters stale and duplicate values; single and multiple modes', () => {
  assert.deepEqual([...openValues(items,['unknown','a','a','b'],true)],['a','b'])
  assert.deepEqual(updateAccordion(items,['a'],'b',true),['b'])
  assert.deepEqual(updateAccordion(items,['a'],'b',true,true),['a','b'])
  assert.deepEqual(updateAccordion(items,['a','b'],'a',false,true),['b'])
  assert.deepEqual(updateAccordion(items,['a'],'c',true),['a'])
  assert.deepEqual(updateAccordion(items,['a'],'missing',true),['a'])
  assert.deepEqual(updateAccordion(items,['a'],'a',false),[])
})
test('keyboard navigation wraps, rejects invalid indices and unknown keys', () => {
  assert.equal(nextDisclosureIndex(3,0,'ArrowUp'),2)
  assert.equal(nextDisclosureIndex(3,2,'ArrowDown'),0)
  assert.equal(nextDisclosureIndex(3,1,'Home'),0)
  assert.equal(nextDisclosureIndex(3,1,'End'),2)
  assert.equal(nextDisclosureIndex(0,0,'Home'),undefined)
  assert.equal(nextDisclosureIndex(3,-1,'ArrowDown'),undefined)
  assert.equal(nextDisclosureIndex(3,1,'Escape'),undefined)
})
