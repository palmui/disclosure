import test from 'node:test'
import assert from 'node:assert/strict'
import { mountCollapsible } from '../dist/index.js'
class Element extends EventTarget {
  getRootNode(){return this.ownerDocument}
  tagName='BUTTON'
  matches(){return !!this.disabled}
  closest(){return null}
  hasAttribute(name){return this.attributes.has(name)}
  attributes = new Map()
  setAttribute(name,value) { this.attributes.set(name,value) }
  getAttribute(name) { return this.attributes.get(name) ?? null }
  removeAttribute(name) { this.attributes.delete(name) }
  toggleAttribute(name,value) { if(value) this.setAttribute(name,''); else this.removeAttribute(name) }
}
test('native binding updates accessibility state, restores focus and cleans up', () => {
  const root = new Element(), trigger = new Element(), panel = new Element(), child = {}
  root.contains = el => el === trigger || el === panel
  panel.id = 'panel'; root.ownerDocument = trigger.ownerDocument = panel.ownerDocument = Object.assign(new EventTarget(), {activeElement:child}); panel.contains = el => el === child
  trigger.contains = () => false
  trigger.focus = () => { panel.ownerDocument.activeElement = trigger }
  const changes = []
  const binding = mountCollapsible(root,trigger,panel,{open:true,onChange:open=>changes.push(open)})
  assert.equal(trigger.getAttribute('aria-controls'),'panel')
  trigger.dispatchEvent(new Event('click'))
  assert.equal(binding.open,false)
  assert.equal(panel.inert,true)
  assert.equal(panel.ownerDocument.activeElement,trigger)
  assert.equal(panel.getAttribute('aria-hidden'),'true')
  binding.setOpen(true)
  assert.equal(panel.inert,false)
  assert.deepEqual(changes,[false])
  trigger.disabled = true
  trigger.dispatchEvent(new Event('click'))
  assert.equal(binding.open,true)
  trigger.disabled = false
  binding.destroy(); binding.destroy()
  trigger.dispatchEvent(new Event('click'))
  binding.setOpen(false)
  assert.equal(binding.open,true)
})
