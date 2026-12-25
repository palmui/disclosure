import { test } from './coverage-fixture.mjs'

async function runSwapCase(name) {
  const { mountSwapPanel } = await import('/dist/swap-panel.js')
  const sandbox = document.createElement('section'); document.body.append(sandbox)
  const bindings = []
  const eq = (actual, expected, message) => {
    if (!Object.is(actual, expected)) throw new Error(message + ': expected ' + expected + ', got ' + actual)
  }
  const list = (actual, expected, message) => eq(JSON.stringify(actual), JSON.stringify(expected), message)
  const partTag = 'palm-test-swap-part'
  if (!customElements.get(partTag)) customElements.define(partTag, class extends HTMLElement {
    connectedCallback() {
      const reconnect = this.onReconnect
      delete this.onReconnect
      reconnect?.()
    }
  })
  function fixture(mode = 'document', rootTag = 'div', reactiveParts = false) {
    const host = document.createElement('div'); sandbox.append(host)
    const tree = mode === 'document' ? host : host.attachShadow({ mode })
    const root = document.createElement(rootTag); root.style.cssText = 'display:flex;gap:8px;width:340px'
    root.style.setProperty('--palm-motion-duration-normal', '5s')
    const part = () => document.createElement(reactiveParts ? partTag : 'div')
    const first = part(), action = part(), second = part()
    for (const part of [first, action, second]) part.style.cssText = 'width:100px;flex:none'
    const a = document.createElement('input'), b = document.createElement('input'), trigger = document.createElement('button')
    a.value = 'first value'; b.value = 'second value'; trigger.textContent = 'Swap'
    first.append(a); second.append(b); action.append(trigger); root.append(first, action, second); tree.append(root)
    const outside = document.createElement('button'); tree.append(outside)
    const elements = { root, first, action, second, trigger }
    function mount(options) { const binding = mountSwapPanel(elements, options); bindings.push(binding); return binding }
    return { ...elements, a, b, host, outside, mount, elements }
  }
  function state(f, binding, swapped) {
    eq(binding.swapped, swapped, 'public swap state')
    eq(f.root.hasAttribute('data-swapped'), swapped, 'root state')
    eq(f.trigger.getAttribute('aria-pressed'), String(swapped), 'trigger state')
    const expected = swapped ? [f.second, f.action, f.first] : [f.first, f.action, f.second]
    eq(f.root.children.length, 3, 'three parts retained')
    expected.forEach((node, i) => eq(f.root.children[i], node, 'actual DOM order at ' + i))
    eq(f.first.firstElementChild, f.a, 'first control retained'); eq(f.second.firstElementChild, f.b, 'second control retained')
    eq(f.a.value, 'first value', 'first value retained'); eq(f.b.value, 'second value', 'second value retained')
  }
  const click = trigger => trigger.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
  const active = f => f.root.getRootNode().activeElement
  const animations = f => f.root.getAnimations({ subtree: true }).filter(animation => animation.id === 'palm-ui-swap-panel')
  const frames = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  try {
    switch (name) {
      case 'reentrant DOM connection reverses a swap without leaving stale order or notifications': {
        for (const mode of ['document', 'open', 'closed']) for (const target of ['b', 'trigger']) {
          const f = fixture(mode, 'div', true), changes = [], binding = f.mount({ animate: false, onChange: value => changes.push(value) })
          let reaction
          f[target].focus(); eq(active(f), f[target], 'moving control initially focused')
          const part = target === 'b' ? f.second : f.action
          // Moving a connected custom element invokes its connection reaction
          // during insertBefore, independently of native focus-event delivery.
          part.onReconnect = () => {
            reaction = { index: Array.from(f.root.children).indexOf(part), swapped: binding.swapped }
            binding.setSwapped(false)
          }
          click(f.trigger)
          eq(reaction?.index, target === 'b' ? 0 : 1, 'reaction ran at the intended DOM move')
          eq(reaction?.swapped, true, 'reaction interrupted an active swap')
          state(f, binding, false); list(changes, [], 'superseded user notification suppressed')
          eq(active(f), f[target], 'focus restored after latest order')
          click(f.trigger); state(f, binding, true); list(changes, [true], 'next user action notifies once')
          binding.destroy(); f.host.remove()
        }
        break
      }
      case 'replacement mounted during a DOM connection owns the final DOM and later actions': {
        for (const mode of ['document', 'open', 'closed']) for (const target of ['b', 'trigger']) {
          const f = fixture(mode, 'div', true), oldChanges = [], newChanges = [], binding = f.mount({ animate: false, onChange: value => oldChanges.push(value) })
          let replacement, reaction
          f[target].focus(); eq(active(f), f[target], 'moving control initially focused')
          const part = target === 'b' ? f.second : f.action
          part.onReconnect = () => {
            reaction = { index: Array.from(f.root.children).indexOf(part), swapped: binding.swapped }
            binding.destroy(); replacement = f.mount({ swapped: false, animate: false, onChange: value => newChanges.push(value) })
          }
          click(f.trigger)
          eq(reaction?.index, target === 'b' ? 0 : 1, 'replacement interrupted the intended DOM move')
          eq(reaction?.swapped, true, 'retired owner was swapping')
          eq(Boolean(replacement), true, 'replacement mounted')
          state(f, replacement, false); list(oldChanges, [], 'retired owner does not notify'); list(newChanges, [], 'replacement mount is silent')
          binding.setSwapped(false); binding.destroy(); state(f, replacement, false)
          click(f.trigger); state(f, replacement, true); list(newChanges, [true], 'only new owner handles click')
          replacement.destroy(); f.host.remove()
        }
        break
      }
      case 'disabling and reordering a focused trigger cannot overwrite a newer revision': {
        for (const mode of ['document', 'open', 'closed']) {
          const f = fixture(mode, 'div', true), changes = [], binding = f.mount({ animate: false, onChange: value => changes.push(value) })
          let reaction
          f.trigger.focus(); eq(active(f), f.trigger, 'trigger initially focused')
          f.action.onReconnect = () => {
            reaction = { disabled: f.trigger.disabled, swapped: binding.swapped, index: Array.from(f.root.children).indexOf(f.action) }
            binding.update({ swapped: false, disabled: false }); f.outside.focus()
          }
          binding.update({ swapped: true, disabled: true })
          await frames()
          eq(reaction?.disabled, true, 'reaction saw the disabled trigger')
          eq(reaction?.swapped, true, 'reaction interrupted an active swap')
          eq(reaction?.index, 1, 'reaction ran at the action move')
          state(f, binding, false); eq(f.trigger.disabled, false, 'latest disabled value wins')
          eq(active(f), f.outside, 'application focus retained'); list(changes, [], 'programmatic changes silent')
          binding.destroy(); f.host.remove()
        }
        break
      }
      case 'disabling without a reorder allows native focus loss and replacement ownership': {
        const f = fixture(), oldChanges = [], newChanges = [], old = f.mount({ swapped: true, animate: false, onChange: value => oldChanges.push(value) })
        let replacement
        f.trigger.focus(); eq(active(f), f.trigger, 'trigger initially focused')
        f.trigger.addEventListener('blur', () => {
          old.destroy(); replacement = f.mount({ swapped: false, disabled: false, animate: false, onChange: value => newChanges.push(value) })
          f.outside.focus()
        }, { once: true })
        old.update({ disabled: true })
        // A disabled-only update can reconcile native focus asynchronously.
        // Wait for the resulting ownership, not a synchronous event count.
        for (let i = 0; i < 30 && !replacement; i++) await frames()
        eq(Boolean(replacement), true, 'new owner mounted after focus loss')
        state(f, replacement, false); eq(f.trigger.disabled, false, 'new owner disabled value wins')
        eq(active(f), f.outside, 'application focus retained')
        old.setSwapped(true); old.destroy(); state(f, replacement, false)
        list(oldChanges, [], 'retired owner is silent'); list(newChanges, [], 'replacement mount is silent')
        click(f.trigger); state(f, replacement, true); list(newChanges, [true], 'replacement handles the next action')
        break
      }
      case 'native reparenting preserves focus and order without requiring a blur event': {
        for (const mode of ['document', 'open', 'closed']) for (const target of ['b', 'trigger']) {
          const f = fixture(mode), changes = [], binding = f.mount({ animate: false, onChange: value => changes.push(value) })
          f[target].focus(); eq(active(f), f[target], 'moving control initially focused')
          click(f.trigger); await frames()
          state(f, binding, true); eq(active(f), f[target], 'focus retained on moved control')
          list(changes, [true], 'accepted user swap notified once')
          click(f.trigger); await frames()
          state(f, binding, false); eq(active(f), f[target], 'focus retained on reverse swap')
          list(changes, [true, false], 'reverse swap notified once')
          binding.destroy(); f.host.remove()
        }
        break
      }
      case 'synchronous attribute reaction supersedes the transition before any panel moves': {
        // A custom element reaction provides a deterministic native DOM boundary
        // before reordering, unlike browser-specific disabled-focus timing.
        const tag = 'palm-test-swap-reaction'
        if (!customElements.get(tag)) customElements.define(tag, class extends HTMLElement {
          static get observedAttributes() { return ['data-swapped'] }
          attributeChangedCallback(name, before, after) {
            if (before === null && after !== null) this.onSwapRequested?.()
          }
        })
        const f = fixture('document', tag), changes = [], binding = f.mount({ animate: false, onChange: value => changes.push(value) })
        f.b.focus(); eq(active(f), f.b, 'moving input initially focused')
        let calls = 0
        f.root.onSwapRequested = () => { calls++; binding.setSwapped(false) }
        const observer = new MutationObserver(() => {})
        observer.observe(f.root, { childList: true })
        try {
          click(f.trigger)
          eq(calls, 1, 'native synchronous reaction ran')
          state(f, binding, false)
          eq(observer.takeRecords().length, 0, 'transition superseded before reorder must not move panels')
          eq(active(f), f.b, 'unnecessary focus disruption avoided')
          list(changes, [], 'superseded user notification suppressed')
        } finally { observer.disconnect(); delete f.root.onSwapRequested }
        click(f.trigger); state(f, binding, true); list(changes, [true], 'next accepted transition notifies once')
        break
      }
      case 'initial options and input gates preserve state without duplicate notification': {
        const f = fixture(); f.root.setAttribute('data-swapped', ''); f.trigger.disabled = true
        const initial = { animate: false, onChange: () => { throw new Error('initial notification') } }
        const binding = f.mount(initial); state(f, binding, true); eq(f.trigger.disabled, true, 'markup disabled retained')
        initial.animate = true; eq(f.root.hasAttribute('data-animate'), false, 'option snapshot independent')
        const changes = []; binding.update({ swapped: false, disabled: false, onChange: value => changes.push(value) }); state(f, binding, false)
        f.trigger.addEventListener('click', event => event.preventDefault(), { once: true, capture: true })
        eq(click(f.trigger), false, 'canceled click'); state(f, binding, false)
        const fieldset = document.createElement('fieldset'); f.root.before(fieldset); fieldset.append(f.root); fieldset.disabled = true
        eq(click(f.trigger), true, 'inherited disabled synthetic click'); state(f, binding, false)
        fieldset.disabled = false; click(f.trigger); state(f, binding, true); list(changes, [true], 'one user notification')
        binding.destroy(); binding.destroy(); binding.update({ swapped: false, disabled: true }); binding.update({ disabled: true, animate: true }); click(f.trigger)
        state(f, binding, true); eq(f.trigger.disabled, false, 'destroyed update ignored'); eq(f.root.hasAttribute('data-animate'), false, 'destroyed update cannot enable motion'); list(changes, [true], 'retired owner silent')
        break
      }
      case 'owned animations are replaced and canceled without canceling application animations': {
        const f = fixture(), binding = f.mount({ animate: true })
        eq(animations(f).length, 0, 'mount has no animation')
        const external = f.first.animate([{ opacity: 1 }, { opacity: 0.8 }], { duration: 60000 })
        binding.setSwapped(true); state(f, binding, true)
        const retired = animations(f); eq(retired.length, 2, 'only moving panels animate')
        retired.forEach(animation => eq(animation.effect.getTiming().duration, 5000, 'seconds token'))
        binding.setSwapped(true); eq(animations(f).length, retired.length, 'same value retains animation count'); eq(animations(f).every(animation => retired.includes(animation)), true, 'same value does not restart motion')
        // Finish/cancel events from a prior animation may arrive after a new swap.
        for (const animation of retired) { animation.pause(); animation.currentTime = 2500 }
        retired[0].cancel(); binding.setSwapped(false); state(f, binding, false)
        await frames(); eq(animations(f).length, 2, 'replacement animations remain owned')
        binding.update({ animate: false }); eq(animations(f).length, 0, 'disabling motion cancels owned animations')
        eq(f.first.getAnimations().includes(external), true, 'external animation survives')
        f.root.style.setProperty('--palm-motion-duration-normal', '1250ms')
        binding.update({ animate: true }); binding.setSwapped(true)
        eq(animations(f).length, 2, 'motion resumed'); animations(f).forEach(animation => eq(animation.effect.getTiming().duration, 1250, 'milliseconds token'))
        binding.destroy(); eq(animations(f).length, 0, 'destroy cancels replacement animations')
        eq(f.first.getAnimations().includes(external), true, 'destroy preserves application animation')
        break
      }
      default: throw new Error('Unknown swap scenario: ' + name)
    }
  } finally { for (const binding of bindings.reverse()) binding.destroy(); sandbox.remove() }
}

for (const name of [
  'reentrant DOM connection reverses a swap without leaving stale order or notifications',
  'replacement mounted during a DOM connection owns the final DOM and later actions',
  'disabling and reordering a focused trigger cannot overwrite a newer revision',
  'disabling without a reorder allows native focus loss and replacement ownership',
  'native reparenting preserves focus and order without requiring a blur event',
  'synchronous attribute reaction supersedes the transition before any panel moves',
  'initial options and input gates preserve state without duplicate notification',
  'owned animations are replaced and canceled without canceling application animations',
]) {
  test(name, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto('/tests/browser/fixture.html')
    await page.evaluate(runSwapCase, name)
  })
}
