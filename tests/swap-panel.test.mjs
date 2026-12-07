import test from 'node:test';
import assert from 'node:assert/strict';
import {swapPanelOrder} from '../dist/index.js';
test('swap panel order keeps action between stable slots and is immutable',()=>{
  assert.deepEqual(swapPanelOrder(false),['first','action','second']);
  assert.deepEqual(swapPanelOrder(true),['second','action','first']);
  assert.ok(Object.isFrozen(swapPanelOrder(true)));
  assert.equal(swapPanelOrder(false),swapPanelOrder(false));
});
