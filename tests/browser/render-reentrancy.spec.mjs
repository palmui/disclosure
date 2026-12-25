import { test, expect } from './coverage-fixture.mjs'

async function install({kind, attribute, action, keepCallerFocus = false}) {
  const { mountAccordion, mountCollapsible } = await import('/dist/index.js')
  class DisclosureReaction extends HTMLElement {
    static observedAttributes = ['data-open','inert','aria-hidden']
    attributeChangedCallback(name, before, after) {
      if (before !== after) this.react?.(name)
    }
  }
  customElements.define('disclosure-reaction', DisclosureReaction)
  const host = document.createElement('section'), outside = document.createElement('button')
  host.id = 'reaction-host'; outside.textContent = 'Caller focus'
  document.body.append(outside, host)
  const items = (kind === 'collapsible' ? ['a'] : ['a','b','c']).map(value => {
    const root = document.createElement('disclosure-reaction'), panel = document.createElement('disclosure-reaction')
    root.style.display = panel.style.display = 'block'
    const trigger = document.createElement('button'), input = document.createElement('input')
    trigger.textContent = value; panel.id = 'reaction-panel-' + value
    panel.append(input); root.append(trigger, panel); host.append(root)
    return {root, trigger, panel, input, value}
  })
  const a = items[0], multi = kind === 'multiple'
  const original = multi ? ['a','c'] : ['a'], next = kind === 'single' ? ['b'] : multi ? ['c'] : []
  const changes = [], normalized = value => kind === 'collapsible' ? value ? ['a'] : [] : [...value]
  const mount = values => kind === 'collapsible'
    ? mountCollapsible(a.root,a.trigger,a.panel,{open:values.includes('a'),onChange:value=>changes.push(normalized(value))})
    : mountAccordion(host,items,{open:values,multiple:multi,onChange:value=>changes.push(normalized(value))})
  const snapshot = () => items.map(({value,root,trigger,panel})=>({value,marker:root.hasAttribute('data-open'),expanded:trigger.getAttribute('aria-expanded'),controls:trigger.getAttribute('aria-controls'),panelId:panel.id,inert:panel.inert,hidden:panel.getAttribute('aria-hidden')}))
  const binding=mount(original);let current=binding,calls=0,atRetirement=null,observer=null,retiredWrites=0
  const armed = attribute==='data-open'?a.root:a.panel
  if(action!=='control') armed.react = name => {
    if(name!==attribute)return
    armed.react=undefined;calls++
    if(action==='reverse'){
      binding.setOpen(kind==='collapsible'?true:original)
      if(keepCallerFocus)outside.focus()
    }else{
      binding.destroy()
      if(action==='replace') current=mount(original)
      atRetirement=snapshot()
      observer=new MutationObserver(records=>{retiredWrites+=records.length})
      observer.observe(host,{subtree:true,attributes:true})
    }
  }
  const target=kind==='single'?items[1].trigger:a.trigger
  window.reentry={
    original,next,read:()=>({open:normalized(current.open),surfaces:snapshot(),changes:[...changes],calls,atRetirement,retiredWrites:retiredWrites+(observer?.takeRecords().length??0),callerFocused:document.activeElement===outside}),
    activateWithPanelFocus(){a.input.focus();target.click()},
    dispose(){observer?.disconnect();current.destroy();binding.destroy();host.remove();outside.remove()}
  }
  target.id='reaction-trigger'
}
function assertState(result, expected) {
  expect(result.open).toEqual(expected)
  for(const item of result.surfaces){
    const expanded=expected.includes(item.value)
    expect(item.marker).toBe(expanded)
    expect(item.expanded).toBe(String(expanded))
    expect(item.controls).toBe(item.panelId)
    expect(item.inert).toBe(!expanded)
    expect(item.hidden).toBe(expanded?null:'true')
  }
}
for(const kind of ['single','multiple','collapsible']){
  for(const attribute of ['data-open','inert','aria-hidden']){
    for(const action of ['reverse','retire','replace']){
      test(`${kind} ${attribute} ${action}: synchronous attribute reaction owns the final state`,async({page})=>{
        await page.goto('/tests/browser/fixture.html');await expect(page.locator('body')).toHaveAttribute('data-ready','true')
        await page.evaluate(install,{kind,attribute,action})
        const read=()=>page.evaluate(()=>reentry.read()),{original,next}=await page.evaluate(()=>({original:reentry.original,next:reentry.next}))
        try{
          assertState(await read(),original)
          await page.locator('#reaction-trigger').click()
          const result=await read();expect(result.calls).toBe(1);expect(result.changes).toEqual([])
          if(action==='retire'){
            expect(result.surfaces).toEqual(result.atRetirement);expect(result.retiredWrites).toBe(0)
            await page.locator('#reaction-trigger').click()
            const retired=await read();expect(retired.surfaces).toEqual(result.atRetirement);expect(retired.changes).toEqual([]);expect(retired.retiredWrites).toBe(0)
          }else{
            assertState(result,original)
            if(action==='replace'){expect(result.surfaces).toEqual(result.atRetirement);expect(result.retiredWrites).toBe(0)}
            await page.locator('#reaction-trigger').click()
            const accepted=await read();assertState(accepted,next);expect(accepted.changes).toEqual([next]);expect(accepted.calls).toBe(1)
          }
        }finally{await page.evaluate(()=>reentry.dispose())}
      })
    }
  }
  test(`${kind}: control without synchronous reaction commits once`,async({page})=>{
    await page.goto('/tests/browser/fixture.html');await expect(page.locator('body')).toHaveAttribute('data-ready','true')
    await page.evaluate(install,{kind,attribute:'data-open',action:'control'})
    try{
      const {original,next}=await page.evaluate(()=>({original:reentry.original,next:reentry.next}))
      assertState(await page.evaluate(()=>reentry.read()),original)
      await page.locator('#reaction-trigger').click()
      const result=await page.evaluate(()=>reentry.read());assertState(result,next);expect(result.changes).toEqual([next]);expect(result.calls).toBe(0)
    }finally{await page.evaluate(()=>reentry.dispose())}
  })
}
for(const kind of ['single','collapsible'])test(`${kind}: superseded close does not restore over application focus`,async({page})=>{
  await page.goto('/tests/browser/fixture.html');await expect(page.locator('body')).toHaveAttribute('data-ready','true')
  await page.evaluate(install,{kind,attribute:'data-open',action:'reverse',keepCallerFocus:true})
  try{
    await page.evaluate(()=>reentry.activateWithPanelFocus())
    const result=await page.evaluate(()=>reentry.read());assertState(result,['a']);expect(result.calls).toBe(1);expect(result.changes).toEqual([]);expect(result.callerFocused).toBe(true)
  }finally{await page.evaluate(()=>reentry.dispose())}
})
