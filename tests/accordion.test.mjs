import test from 'node:test'
import assert from 'node:assert/strict'
import { mountAccordion } from '../dist/index.js'
class Element extends EventTarget {
  getRootNode(){return this.ownerDocument}
  tagName='BUTTON'
  matches(){return this.disabled}
  closest(){return null}
  hasAttribute(name){return this.attributes.has(name)}
  attributes = new Map()
  children = []
  disabled = false
  setAttribute(name,value) { this.attributes.set(name,value) }
  getAttribute(name) { return this.attributes.get(name) ?? null }
  removeAttribute(name) { this.attributes.delete(name) }
  toggleAttribute(name,value) { if(value) this.setAttribute(name,''); else this.removeAttribute(name) }
  contains(el) { return el === this || this.children.some(c=>c.contains(el)) }
  focus() { this.ownerDocument.activeElement=this }
}
function fixture(){
  const root=new Element(), doc=Object.assign(new EventTarget(), {activeElement:null})
  root.ownerDocument=doc
  const sections=['a','b','c'].map(value=>{
    const host=new Element(), trigger=new Element(), panel=new Element()
    trigger.ownerDocument=panel.ownerDocument=doc
    panel.id=value; host.children=[trigger,panel]; root.children.push(host)
    host.parentElement=root;trigger.parentElement=panel.parentElement=host;host.ownerDocument=doc
    return {value,root:host,trigger,panel}
  })
  return {root,sections,doc}
}
test('single accordion reconciles all panels, skips disabled triggers, copies state and cleans up',()=>{
  const {root,sections,doc}=fixture()
  const [a,b,c]=sections
  c.trigger.disabled=true
  const changes=[]
  const group=mountAccordion(root,sections,{open:['a'],onChange:open=>changes.push(open)})
  assert.deepEqual(group.open,['a'])
  assert.equal(a.panel.inert,false);assert.equal(b.panel.inert,true)
  b.trigger.dispatchEvent(new Event('click'))
  assert.deepEqual(group.open,['b']);assert.equal(a.panel.inert,true)
  c.trigger.dispatchEvent(new Event('click'))
  assert.deepEqual(group.open,['b'])
  group.setOpen(['a','b'])
  assert.deepEqual(group.open,['a']); assert.deepEqual(changes,[['b']])
  group.open.push('c');assert.deepEqual(group.open,['a'])
  const key=new Event('keydown',{cancelable:true})
  Object.defineProperties(key,{target:{value:a.trigger},key:{value:'ArrowUp'}})
  root.dispatchEvent(key)
  assert.equal(doc.activeElement,b.trigger); assert.equal(key.defaultPrevented,true)
  group.destroy();group.destroy()
  b.trigger.dispatchEvent(new Event('click'));group.setOpen(['b'])
  assert.deepEqual(group.open,['a'])
})
test('multiple accordion preserves independent state and rejects duplicate sections before binding',()=>{
  const {root,sections}=fixture()
  assert.throws(()=>mountAccordion(root,[sections[0],sections[0]]),TypeError)
  assert.equal(sections[0].trigger.getAttribute('aria-expanded'),null)
  const group=mountAccordion(root,sections,{multiple:true})
  sections[0].trigger.dispatchEvent(new Event('click'))
  sections[1].trigger.dispatchEvent(new Event('click'))
  assert.deepEqual(group.open,['a','b'])
  sections[0].trigger.dispatchEvent(new Event('click'))
  assert.deepEqual(group.open,['b'])
  group.destroy()
})
