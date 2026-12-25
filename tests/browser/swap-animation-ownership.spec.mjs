import { test, expect } from './coverage-fixture.mjs'

async function install({mode, axis}) {
  const { mountSwapPanel } = await import('/dist/index.js')
  const host = document.createElement('div')
  document.body.append(host)
  const tree = mode === 'document' ? host : host.attachShadow({mode})
  const root = document.createElement('div')
  root.style.cssText = `display:flex;flex-direction:${axis};align-items:flex-start;gap:8px;width:340px;height:340px;--palm-motion-duration-normal:4s;--palm-motion-easing-standard:linear`
  const first = document.createElement('div'), action = document.createElement('div'), second = document.createElement('div')
  const parts = [first, action, second]
  for (const [part, size] of [[first, 88], [action, 48], [second, 160]]) {
    part.style.cssText = `flex:none;width:${axis === 'row' ? size : 40}px;height:${axis === 'column' ? size : 40}px`
  }
  const input = document.createElement('input'), trigger = document.createElement('button')
  input.value = 'preserved'; input.style.width = '30px'; trigger.textContent = 'Swap'
  first.append(input); action.append(trigger); root.append(...parts); tree.append(root)
  const elements = {root, first, action, second, trigger}
  const changes = [], replacementChanges = []
  const binding = mountSwapPanel(elements, {animate:true, onChange:value => changes.push(value)})
  let current = binding, previous = [], replacement = [], cancellation, mediaChange
  const preference = matchMedia('(prefers-reduced-motion: reduce)')
  // Use native animation identities, not the component's private resource map.
  const owned = () => root.getAnimations({subtree:true}).filter(animation => animation.id === 'palm-ui-swap-panel')
  const caller = first.animate([{opacity:1}, {opacity:.8}], {duration:60000})
  caller.pause(); caller.currentTime = 1000
  input.focus({preventScroll:true})
  const geometry = () => parts.map(part => {
    const {left, top, width, height} = part.getBoundingClientRect()
    return [left, top, width, height]
  })
  const trustedClicks = []
  trigger.addEventListener('click', event => trustedClicks.push(event.isTrusted))
  const state = () => ({
    swapped:current.swapped, dataSwapped:root.hasAttribute('data-swapped'), pressed:trigger.getAttribute('aria-pressed'),
    order:[...root.children].map(node => parts.indexOf(node)), sameInput:first.firstElementChild === input,
    sameTrigger:action.firstElementChild === trigger, value:input.value,
    focus:root.getRootNode().activeElement === input ? 'input' : root.getRootNode().activeElement === trigger ? 'trigger' : 'other',
    changes:[...changes], replacementChanges:[...replacementChanges], trustedClicks:[...trustedClicks],
    owned:owned().length, callerActive:first.getAnimations().includes(caller), callerTime:caller.currentTime,
    previousStates:previous.map(animation => animation.playState), replacementStates:replacement.map(animation => animation.playState),
    newIdentities:replacement.every(animation => !previous.includes(animation)),
    replacementsStillActive:replacement.every(animation => owned().includes(animation)),
  })
  window.swapAnimationOwnership = {
    state,
    reverse() {
      binding.setSwapped(true)
      previous = owned()
      for (const animation of previous) { animation.pause(); animation.currentTime = 1300 }
      const intermediate = geometry(), forward = state()
      cancellation = Promise.all(previous.map(animation => new Promise(resolve => animation.addEventListener('cancel', resolve, {once:true}))))
      binding.setSwapped(false)
      replacement = owned()
      for (const animation of replacement) { animation.pause(); animation.currentTime = 0 }
      return {intermediate, reversed:geometry(), forward, reverse:state()}
    },
    async afterCancellation() { await cancellation; return state() },
    watchPreference() { mediaChange = new Promise(resolve => preference.addEventListener('change', resolve, {once:true})) },
    async afterPreference() { await mediaChange; return {matches:preference.matches, state:state()} },
    disable() { binding.update({animate:false}); return state() },
    remount() {
      binding.destroy()
      const retired = state()
      current = mountSwapPanel(elements, {swapped:false, animate:false, onChange:value => replacementChanges.push(value)})
      binding.setSwapped(true); binding.update({animate:true}); binding.destroy()
      return retired
    },
    focusTrigger() { trigger.focus({preventScroll:true}) },
    dispose() { current.destroy(); binding.destroy(); caller.cancel(); host.remove(); delete window.swapAnimationOwnership },
  }
}

const normal = {swapped:false, dataSwapped:false, pressed:'false', order:[0,1,2], sameInput:true, sameTrigger:true, value:'preserved', changes:[], replacementChanges:[], trustedClicks:[], callerActive:true, callerTime:1000}
const swapped = {swapped:true, dataSwapped:true, pressed:'true', order:[2,1,0]}
const paused = ['paused','paused','paused'], idle = ['idle','idle','idle']
for (const mode of ['document', 'open', 'closed']) for (const axis of ['row', 'column']) for (const retirement of ['reduced motion', 'disable animation', 'destroy and remount']) {
  test(`SwapPanel ${mode} ${axis}: reversing and ${retirement} cancels the replacement animations only`, async ({page}) => {
    await page.emulateMedia({reducedMotion:'no-preference'})
    await page.goto('/tests/browser/fixture.html')
    await page.evaluate(install, {mode, axis})
    const read = () => page.evaluate(() => swapAnimationOwnership.state())
    try {
      expect(await read()).toMatchObject({...normal, focus:'input', owned:0})
      const {intermediate, reversed, forward, reverse} = await page.evaluate(() => swapAnimationOwnership.reverse())
      expect(forward).toMatchObject({...normal, ...swapped, focus:'input', owned:3, previousStates:paused})
      expect(reverse).toMatchObject({...normal, focus:'input', owned:3, previousStates:idle, replacementStates:paused, newIdentities:true, replacementsStillActive:true})
      // Compare both dimensions and positions of the real DOM boxes, not just model order.
      for (const [index, rectangle] of intermediate.entries()) for (const [coordinate, value] of rectangle.entries()) {
        expect(Math.abs(reversed[index][coordinate] - value)).toBeLessThanOrEqual(.5)
      }
      // The old native cancel events must actually arrive before attempting retirement.
      expect(await page.evaluate(() => swapAnimationOwnership.afterCancellation())).toMatchObject({...normal, owned:3, previousStates:idle, replacementStates:paused, replacementsStillActive:true})
      let retired
      if (retirement === 'reduced motion') {
        await page.evaluate(() => swapAnimationOwnership.watchPreference())
        await page.emulateMedia({reducedMotion:'reduce'})
        const result = await page.evaluate(() => swapAnimationOwnership.afterPreference())
        expect(result.matches).toBe(true); retired = result.state
      } else if (retirement === 'disable animation') {
        retired = await page.evaluate(() => swapAnimationOwnership.disable())
      } else {
        retired = await page.evaluate(() => swapAnimationOwnership.remount())
      }
      expect(retired).toMatchObject({...normal, focus:'input', owned:0, previousStates:idle, replacementStates:idle})
      expect(await read()).toMatchObject({...normal, focus:'input', owned:0})
      await page.evaluate(() => swapAnimationOwnership.focusTrigger())
      await page.keyboard.press('Space')
      expect(await read()).toMatchObject({...normal, ...swapped, focus:'trigger', owned:0, callerActive:true, trustedClicks:[true],
        changes:retirement === 'destroy and remount' ? [] : [true],
        replacementChanges:retirement === 'destroy and remount' ? [true] : []})
    } finally { await page.evaluate(() => swapAnimationOwnership.dispose()) }
  })
}
