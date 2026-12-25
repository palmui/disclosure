import { test, expect } from './coverage-fixture.mjs'

async function install({mode, initial, redirect, reaction}) {
  const { mountSwapPanel } = await import('/dist/index.js')
  class MovingPart extends HTMLElement {
    connectedCallback() {
      const callback = this.onMove
      delete this.onMove
      callback?.()
    }
  }
  customElements.define('palm-swap-focus-part', MovingPart)
  const sandbox = document.createElement('section')
  document.body.append(sandbox)
  const makeHost = (parent, mode) => {
    const host = document.createElement('div'); parent.append(host)
    return host.attachShadow({mode})
  }
  const parent = mode.startsWith('nested') ? makeHost(sandbox, mode === 'nested-open' ? 'closed' : 'open') : sandbox
  const tree = mode === 'document' ? parent : makeHost(parent, mode.endsWith('open') ? 'open' : 'closed')
  const button = (text, parent) => {
    const node = document.createElement('button'); node.textContent = text; parent.append(node); return node
  }
  const before = button('Before', tree)
  const root = document.createElement('div'); root.style.cssText = 'display:flex;gap:8px;width:288px'
  tree.append(root)
  const first = document.createElement('palm-swap-focus-part'), action = document.createElement('div'), second = document.createElement('palm-swap-focus-part')
  for (const part of [first, action, second]) part.style.cssText = 'display:block;width:90px;flex:none'
  const a = document.createElement('input'), b = document.createElement('input')
  a.value = 'first value'; b.value = 'second value'; a.style.width = b.style.width = '80px'
  first.append(a); second.append(b)
  const trigger = button('Swap', action)
  root.append(first, action, second)
  const pair = (container, name) => ({target:button(name, container), next:button(name + ' next', container)})
  const targets = {same:pair(tree,'Same root'), document:pair(sandbox,'Document')}
  if (parent !== sandbox) targets.parent = pair(parent,'Enclosing shadow root')
  const sibling = makeHost(sandbox, 'closed')
  targets.sibling = pair(sibling, 'Sibling shadow root')
  const moving = initial ? a : b, movedPart = initial ? first : second
  const changes = [], binding = mountSwapPanel({root,first,action,second,trigger},{swapped:initial,animate:false,onChange:value=>changes.push(value)})
  const focused = node => node.getRootNode().activeElement === node
  let calls = 0, redirectAccepted = false, focusAtReaction = null
  const callback = () => {
    calls++
    const destination = targets[redirect].target
    destination.focus({preventScroll:true})
    redirectAccepted = focused(destination)
    focusAtReaction = focused(moving)
  }
  const read = () => ({
    swapped:binding.swapped, dataSwapped:root.hasAttribute('data-swapped'), pressed:trigger.getAttribute('aria-pressed'),
    order:[...root.children].map(node => [first,action,second].indexOf(node)), sameNodes:first.firstElementChild === a && second.firstElementChild === b && action.firstElementChild === trigger,
    values:[a.value,b.value], selection:[moving.selectionStart,moving.selectionEnd,moving.selectionDirection], changes:[...changes],
    movingFocused:focused(moving), triggerFocused:focused(trigger), beforeFocused:focused(before),
    destinationFocused:redirect !== 'none' && focused(targets[redirect].target), nextFocused:redirect !== 'none' && focused(targets[redirect].next),
    calls, redirectAccepted, focusAtReaction,
  })
  window.swapFocusOwnership = {
    read, focusBefore:()=>before.focus(),
    swap() {
      if (redirect !== 'none') {
        if (reaction === 'connection') movedPart.onMove = callback
        else moving.addEventListener('blur', callback, {once:true})
      }
      binding.setSwapped(!initial)
      // Do not redirect from a later, unrelated Tab when the engine kept focus.
      moving.removeEventListener('blur', callback)
      return read()
    },
    dispose(){ moving.removeEventListener('blur', callback); binding.destroy(); sandbox.remove() },
  }
}

const scenarios = []
for (const mode of ['document','open','closed','nested-open','nested-closed']) for (const initial of [false,true]) {
  for (const redirect of ['none','same','document','sibling', ...(mode.startsWith('nested') ? ['parent'] : [])]) {
    scenarios.push({mode, initial, redirect, reaction:'connection'})
  }
  if (!mode.startsWith('nested')) scenarios.push({mode, initial, redirect:'document', reaction:'blur'})
}
for (const config of scenarios) {
  const {mode,initial,redirect,reaction} = config
  test(`SwapPanel ${mode} ${initial?'swapped':'normal'}: ${reaction} ${redirect} focus ownership`, async ({page}) => {
    await page.goto('/tests/browser/fixture.html')
    await page.evaluate(install, config)
    const read = () => page.evaluate(() => swapFocusOwnership.read())
    try {
      // Real sequential navigation to the last input, the panel that will move to the front.
      await page.evaluate(() => swapFocusOwnership.focusBefore())
      expect((await read()).beforeFocused).toBe(true)
      for (let i=0;i<3;i++) await page.keyboard.press('Tab')
      expect((await read()).movingFocused).toBe(true)
      await page.keyboard.press('Home')
      for (let i=0;i<3;i++) await page.keyboard.press('Shift+ArrowRight')
      expect((await read()).selection).toEqual([0,3,'forward'])
      const result = await page.evaluate(() => swapFocusOwnership.swap())
      expect(result).toMatchObject({swapped:!initial,dataSwapped:!initial,pressed:String(!initial),order:initial?[0,1,2]:[2,1,0],sameNodes:true,values:['first value','second value'],selection:[0,3,'forward'],changes:[]})
      if (redirect !== 'none' && reaction === 'connection') expect(result.calls).toBe(1)
      // Native engines may preserve focus during a move and never emit blur.
      // If the actual caller ran, its accepted new focus must win; connection
      // reactions exercise this branch unconditionally in all engines.
      if (result.calls > 0) {
        expect(result).toMatchObject({calls:1,redirectAccepted:true,focusAtReaction:false,destinationFocused:true,movingFocused:false})
        await page.keyboard.press('Tab'); expect((await read()).nextFocused).toBe(true)
      } else {
        expect(result).toMatchObject({calls:0,movingFocused:true,destinationFocused:false})
        await page.keyboard.press('Tab'); expect((await read()).triggerFocused).toBe(true)
      }
      expect((await read()).changes).toEqual([])
    } finally { await page.evaluate(() => swapFocusOwnership.dispose()) }
  })
}
