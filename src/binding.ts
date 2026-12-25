import { nextDisclosureIndex, openValues, updateAccordion } from './model.js'

export interface CollapsibleBinding {
  readonly open: boolean
  setOpen(open: boolean): void
  destroy(): void
}
export interface CollapsibleOptions {
  open?: boolean
  onChange?: (open: boolean) => void
}
interface DisclosureElements {
  readonly root: HTMLElement
  readonly trigger: HTMLButtonElement
  readonly panel: HTMLElement
}
const mounted = new WeakSet<HTMLElement>()
const triggers = new WeakSet<HTMLButtonElement>()
const panels = new WeakSet<HTMLElement>()
const groups = new WeakSet<HTMLElement>()
function disabled(trigger:HTMLButtonElement){return trigger.matches(':disabled')}
function validate({root,trigger,panel}:DisclosureElements) {
  if(root===trigger||root===panel||trigger===panel||trigger.tagName!=='BUTTON'||!root.contains(trigger)||!root.contains(panel)||
      !panel.id||/\s/.test(panel.id)||panel.contains(trigger)||trigger.contains(panel)||mounted.has(root)||groups.has(root)||triggers.has(trigger)||panels.has(panel)) {
    throw new TypeError('Expected unbound disclosure elements with a separate button and identified panel inside root')
  }
}
function own({root,trigger,panel}:DisclosureElements){
  mounted.add(root);triggers.add(trigger);panels.add(panel)
  trigger.type='button'
}
function release({root,trigger,panel}:DisclosureElements){
  mounted.delete(root);triggers.delete(trigger);panels.delete(panel)
}
function render({root,trigger,panel}:DisclosureElements,open:boolean,isCurrent:()=>boolean){
  // Attribute writes can synchronously invoke custom-element reactions. Stop
  // the retired render immediately if a newer transition or owner takes over.
  if(!isCurrent())return false
  root.toggleAttribute('data-open',open)
  if(!isCurrent())return false
  trigger.setAttribute('aria-expanded',String(open))
  if(!isCurrent())return false
  trigger.setAttribute('aria-controls',panel.id)
  if(!isCurrent())return false
  panel.inert=!open
  if(!isCurrent())return false
  if(open)panel.removeAttribute('aria-hidden')
  else panel.setAttribute('aria-hidden','true')
  return isCurrent()
}
/** Restore focus to a usable trigger; a programmatically focusable host is the fallback. */
export function focusDisclosureTrigger(trigger:HTMLButtonElement|null,root:HTMLElement){
  if(trigger&&!disabled(trigger)&&!trigger.closest('[hidden],[inert]')){
    const tree=trigger.getRootNode() as Document|ShadowRoot
    const before=tree.activeElement
    let focused=false
    const accepted=()=>{focused=true}
    trigger.addEventListener('focus',accepted,{capture:true,once:true})
    try{trigger.focus({preventScroll:true})}finally{trigger.removeEventListener('focus',accepted,true)}
    // CSS-hidden or otherwise unfocusable triggers need the host fallback.
    // Do not override a focus change made synchronously by the application.
    if(focused||tree.activeElement!==before||tree.activeElement===trigger)return
  }
  if(!root.hasAttribute('tabindex'))root.tabIndex=-1
  root.focus({preventScroll:true})
}
/** Bind pre-rendered Palm disclosure markup. Programmatic changes do not emit onChange. */
export function mountCollapsible(root: HTMLElement, trigger: HTMLButtonElement, panel: HTMLElement, options: CollapsibleOptions = {}): CollapsibleBinding {
  const elements={root,trigger,panel}
  validate(elements)
  let open=options.open??trigger.getAttribute('aria-expanded')==='true',destroyed=false,revision=0
  function apply(next:boolean){
    if(destroyed||next===open)return
    const focused=!next&&panel.contains((panel.getRootNode() as Document|ShadowRoot).activeElement)
    open=next
    const current=++revision
    if(render(elements,open,()=>!destroyed&&revision===current)&&focused)focusDisclosureTrigger(trigger,root)
    return current
  }
  function click(event:MouseEvent){
    if(destroyed||disabled(trigger)||event.defaultPrevented)return
    const ticket=apply(!open)
    if(!destroyed&&ticket===revision)options.onChange?.(open)
  }
  own(elements)
  try{
    const focused=!open&&panel.contains((panel.getRootNode() as Document|ShadowRoot).activeElement)
    if(render(elements,open,()=>!destroyed&&revision===0)&&focused)focusDisclosureTrigger(trigger,root)
    trigger.addEventListener('click',click)
  }catch(error){release(elements);throw error}
  return {get open(){return open},setOpen:apply,destroy(){if(destroyed)return;destroyed=true;trigger.removeEventListener('click',click);release(elements)}}
}

export interface AccordionSection extends DisclosureElements { readonly value:string }
export interface AccordionOptions {
  readonly open?:readonly string[]
  readonly multiple?:boolean
  readonly onChange?:(open:readonly string[])=>void
}
export interface AccordionBinding {
  readonly open:readonly string[]
  setOpen(open:readonly string[]):void
  destroy():void
}
/** Coordinate all sections before focus or change callbacks can observe the group. */
export function mountAccordion(root:HTMLElement,sections:readonly AccordionSection[],options:AccordionOptions={}):AccordionBinding{
  if(groups.has(root)||mounted.has(root))throw new Error('Accordion already mounted')
  const items=[...sections],ids=new Set<string>(),values=new Set<string>(),roots=new Set<HTMLElement>()
  for(const section of items){
    validate(section)
    if(section.root===root||!root.contains(section.root)||roots.has(section.root)||values.has(section.value)||ids.has(section.panel.id))throw new TypeError('Invalid or duplicate accordion section')
    roots.add(section.root);values.add(section.value);ids.add(section.panel.id)
  }
  // Reject overlapping sections before reserving any element.
  for(const section of items)for(let parent=section.root.parentElement;parent&&parent!==root;parent=parent.parentElement)if(roots.has(parent))throw new TypeError('Accordion sections must not contain each other')
  const multiple=options.multiple??false
  let open=[...openValues(items,options.open??items.filter(s=>s.trigger.getAttribute('aria-expanded')==='true').map(s=>s.value),multiple)]
  let destroyed=false,revision=0
  const cleanup:(()=>void)[]=[]
  function reconcile(ticket:number){
    const isCurrent=()=>!destroyed&&revision===ticket
    const active=(root.getRootNode() as Document|ShadowRoot).activeElement
    const closing=items.find(section=>!open.includes(section.value)&&section.panel.contains(active))
    const expanded=new Set(open)
    for(const section of items)if(!render(section,expanded.has(section.value),isCurrent))return
    if(closing&&isCurrent()){
      const fallback=disabled(closing.trigger)?items.find(s=>!disabled(s.trigger))?.trigger??null:closing.trigger
      focusDisclosureTrigger(fallback,root)
    }
  }
  function apply(next:readonly string[]){
    if(destroyed)return
    const normalized=[...openValues(items,next,multiple)]
    if(normalized.length===open.length&&normalized.every((value,index)=>value===open[index]))return
    open=normalized
    const ticket=++revision
    reconcile(ticket)
    return ticket
  }
  function keyboard(event:KeyboardEvent){
    if(event.defaultPrevented||event.isComposing||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return
    const enabled=items.filter(s=>!disabled(s.trigger))
    const index=enabled.findIndex(s=>s.trigger===event.target)
    const next=nextDisclosureIndex(enabled.length,index,event.key)
    if(next===undefined)return
    event.preventDefault();enabled[next]?.trigger.focus()
  }
  function destroy(){
    if(destroyed)return
    destroyed=true
    for(const dispose of cleanup)dispose()
    for(const section of items)release(section)
    groups.delete(root)
  }
  groups.add(root)
  try{
    for(const section of items){
      own(section)
      const click=(event:MouseEvent)=>{
        if(destroyed||event.defaultPrevented||disabled(section.trigger))return
        const state=items.map(s=>({value:s.value,disabled:disabled(s.trigger)}))
        const next=updateAccordion(state,open,section.value,!open.includes(section.value),multiple)
        const ticket=apply(next)
        if(!destroyed&&ticket!==undefined&&ticket===revision)options.onChange?.([...open])
      }
      section.trigger.addEventListener('click',click)
      cleanup.push(()=>section.trigger.removeEventListener('click',click))
    }
    root.addEventListener('keydown',keyboard);cleanup.push(()=>root.removeEventListener('keydown',keyboard))
    reconcile(revision)
  }catch(error){destroy();throw error}
  return {get open(){return [...open]},setOpen:apply,destroy}
}
