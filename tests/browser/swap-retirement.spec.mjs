import {test,expect} from './coverage-fixture.mjs'

async function install({mode,operation,action}){
  const {mountSwapPanel}=await import('/dist/index.js')
  class SwapReaction extends HTMLElement{
    static observedAttributes=['data-swapped','data-animate']
    attributeChangedCallback(name,before,after){if(before!==after)this.react?.(name)}
  }
  customElements.define('swap-retirement-reaction',SwapReaction)
  const host=document.createElement('div');host.style.cssText='position:fixed;top:24px;left:24px;z-index:1000'
  document.body.append(host)
  const tree=mode==='document'?host:host.attachShadow({mode})
  const root=document.createElement('swap-retirement-reaction');root.style.cssText='display:flex;gap:8px;width:300px;background:white'
  const first=document.createElement('div'),actionNode=document.createElement('div'),second=document.createElement('div')
  first.dataset.part='first';actionNode.dataset.part='action';second.dataset.part='second'
  const trigger=document.createElement('button'),input=document.createElement('input');trigger.textContent='Swap';input.value='preserved';input.style.width='65px';first.append(input);actionNode.append(trigger);second.textContent='Second';root.append(first,actionNode,second);tree.append(root)
  const parts={root,first,action:actionNode,second,trigger},oldChanges=[],newChanges=[]
  const binding=mountSwapPanel(parts,{swapped:false,animate:operation!=='click',onChange:v=>oldChanges.push(v)})
  let replacement,calls=0,afterDestroy=null,observer=null,attributeWrites=0,childWrites=0
  const snapshot=()=>({order:[...root.children].map(node=>node.dataset.part),swapped:root.hasAttribute('data-swapped'),animate:root.hasAttribute('data-animate'),pressed:trigger.getAttribute('aria-pressed'),disabled:trigger.disabled,value:input.value,sameNodes:first.firstElementChild===input&&actionNode.firstElementChild===trigger})
  function record(records){for(const r of records){if(r.type==='childList')childWrites++;else attributeWrites++}}
  if(action!=='control')root.react=name=>{
    if(name!==(operation==='click'?'data-swapped':'data-animate'))return
    root.react=undefined;calls++
    binding.destroy()
    if(action==='replace')replacement=mountSwapPanel(parts,{swapped:false,animate:true,disabled:false,onChange:v=>newChanges.push(v)})
    afterDestroy=snapshot()
    observer=new MutationObserver(record);observer.observe(root,{childList:true,attributes:true,subtree:true})
  }
  window.swapRetirement={
    point(){const r=trigger.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}},
    update(){binding.update(operation==='combined'?{swapped:true,animate:false}:{animate:false})},
    retiredCalls(){binding.setSwapped(false);binding.update({swapped:true,animate:true,disabled:true});binding.destroy()},
    read(){if(observer)record(observer.takeRecords());return {calls,afterDestroy,attributeWrites,childWrites,state:snapshot(),oldChanges:[...oldChanges],newChanges:[...newChanges],model:(replacement??binding).swapped,ownedAnimations:root.getAnimations({subtree:true}).filter(a=>a.id==='palm-ui-swap-panel').length}},
    dispose(){observer?.disconnect();binding.destroy();replacement?.destroy();host.remove()}
  }
}
const unswapped=['first','action','second'],swapped=['second','action','first']
for(const mode of ['document','open','closed'])for(const operation of ['click','combined','attribute-only'])for(const action of ['retire','replace','control']){
  // One normal control per operation suffices, while retirement is checked in every root.
  if(action==='control'&&mode!=='document')continue
  test(`${mode} ${operation} ${action}: latest SwapPanel owner controls DOM writes`,async({page})=>{
    await page.goto('/tests/browser/fixture.html');await expect(page.locator('body')).toHaveAttribute('data-ready','true')
    await page.evaluate(install,{mode,operation,action})
    const read=()=>page.evaluate(()=>swapRetirement.read())
    const click=async()=>{const p=await page.evaluate(()=>swapRetirement.point());await page.mouse.click(p.x,p.y)}
    try{
      const initial=await read();expect(initial.state.order).toEqual(unswapped);expect(initial.model).toBe(false)
      if(operation==='click')await click();else await page.evaluate(()=>swapRetirement.update())
      const result=await read();expect(result.state.sameNodes).toBe(true);expect(result.state.value).toBe('preserved')
      if(action==='control'){
        expect(result.calls).toBe(0);expect(result.model).toBe(operation!=='attribute-only');expect(result.state.order).toEqual(operation==='attribute-only'?unswapped:swapped);expect(result.oldChanges).toEqual(operation==='click'?[true]:[]);return
      }
      expect(result.calls).toBe(1);expect(result.oldChanges).toEqual([]);expect(result.newChanges).toEqual([])
      expect(result.state).toEqual(result.afterDestroy);expect(result.childWrites).toBe(0);expect(result.ownedAnimations).toBe(0)
      if(action==='retire'){
        // Observe from the instant destroy returns, not only after the click.
        expect(result.attributeWrites).toBe(0)
        await page.evaluate(()=>swapRetirement.retiredCalls());await click()
        const retired=await read();expect(retired.state).toEqual(result.afterDestroy);expect(retired.childWrites).toBe(0);expect(retired.attributeWrites).toBe(0);expect(retired.oldChanges).toEqual([])
      }else{
        expect(result.state).toMatchObject({order:unswapped,swapped:false,pressed:'false',animate:true,disabled:false});expect(result.model).toBe(false)
        await page.evaluate(()=>swapRetirement.retiredCalls());await click()
        const current=await read();expect(current.state.order).toEqual(swapped);expect(current.model).toBe(true);expect(current.oldChanges).toEqual([]);expect(current.newChanges).toEqual([true])
      }
    }finally{await page.evaluate(()=>swapRetirement.dispose())}
  })
}
