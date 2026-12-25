import { test } from './coverage-fixture.mjs'

async function runResourceCase({name, geometry}) {
  const { mountSwapPanel } = await import('/dist/swap-panel.js')
  const sandbox = document.createElement('section'); document.body.append(sandbox)
  const bindings = []
  const own = binding => { bindings.push(binding); return binding }
  const eq = (actual, expected, message) => {
    if (!Object.is(actual, expected)) throw new Error(message + ': expected ' + expected + ', got ' + actual)
  }
  function near(actual, expected, message) {
    if (!Number.isFinite(actual) || !Number.isFinite(expected) || Math.abs(actual - expected) > 0.5) throw new Error(message + ': expected ' + expected + ', got ' + actual)
  }
  function fixture() {
    const root = document.createElement('div'); root.style.cssText = 'display:flex;gap:8px;width:340px;direction:ltr'
    const first = document.createElement('div'), action = document.createElement('div'), second = document.createElement('div')
    const parts = [first, action, second]
    for (const [part, width] of [[first, 64], [action, 48], [second, 160]]) part.style.cssText = 'flex:none;width:' + width + 'px;height:40px'
    const trigger = document.createElement('button'); trigger.textContent = 'Swap'
    action.append(trigger); root.append(...parts); sandbox.append(root)
    const elements = { root, first, action, second, trigger }
    function mount(options) { return own(mountSwapPanel(elements, options)) }
    return { ...elements, parts, elements, mount }
  }
  const owned = f => f.root.getAnimations({ subtree: true }).filter(animation => animation.id === 'palm-ui-swap-panel')
  const click = trigger => trigger.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
  function state(f, binding, swapped) {
    eq(binding.swapped, swapped, 'public swap state')
    eq(f.root.hasAttribute('data-swapped'), swapped, 'root state')
    eq(f.trigger.getAttribute('aria-pressed'), String(swapped), 'trigger state')
    const order = swapped ? [f.second, f.action, f.first] : f.parts
    eq(f.root.children.length, 3, 'three parts retained')
    for (const [index, node] of order.entries()) eq(f.root.children[index], node, 'DOM order ' + index)
  }
  function geometryFixture({axis, mode, outer, host: hostStyle, inner, root: rootStyle}) {
    const f = fixture()
    const wrapper = document.createElement('div'), host = document.createElement('div'), container = document.createElement('div')
    const tree = mode === 'document' ? host : host.attachShadow({mode})
    for (const [node, style] of [[wrapper, outer], [host, hostStyle], [container, inner]]) {
      node.style.cssText = 'display:block;width:340px;height:340px;transform-origin:left top;' + (style ?? '')
    }
    f.root.style.cssText = 'display:flex;align-items:flex-start;gap:8px;width:340px;height:340px;direction:ltr;transform-origin:left top;flex-direction:' + axis + ';' + (rootStyle ?? '')
    for (const [part, size] of [[f.first, 88], [f.action, 48], [f.second, 160]]) {
      part.style.cssText = 'flex:none;width:' + (axis === 'row' ? size : 40) + 'px;height:' + (axis === 'column' ? size : 40) + 'px'
    }
    sandbox.append(wrapper); wrapper.append(host); tree.append(container); container.append(f.root)
    return f
  }
  function observe(target, event) {
    const add = target.addEventListener, remove = target.removeEventListener, live = new Map()
    const capture = options => typeof options === 'boolean' ? options : Boolean(options?.capture)
    let failure
    target.addEventListener = function (type, listener, options) {
      if (type === event && failure) throw failure
      const result = add.call(this, type, listener, options)
      if (type === event) {
        if (!live.has(listener)) live.set(listener, new Set())
        live.get(listener).add(capture(options))
      }
      return result
    }
    target.removeEventListener = function (type, listener, options) {
      if (type === event && live.has(listener)) {
        const phases = live.get(listener); phases.delete(capture(options)); if (!phases.size) live.delete(listener)
      }
      return remove.call(this, type, listener, options)
    }
    return {
      fail(error) { failure = error },
      count() { return [...live.values()].reduce((sum, phases) => sum + phases.size, 0) },
      restore() { target.addEventListener = add; target.removeEventListener = remove },
    }
  }
  try {
    switch (name) {
      case 'unequal panels animate from their actual previous geometry to the new layout': {
        const f = fixture(), changes = [], binding = f.mount({ animate: true, onChange: value => changes.push(value) })
        const x = node => node.getBoundingClientRect().left
        const initial = new Map(f.parts.map(part => [part, x(part)]))
        f.root.style.setProperty('--palm-motion-duration-normal', '4s')
        binding.setSwapped(true); state(f, binding, true)
        const motion = owned(f)
        eq(motion.length, 3, 'all three unequal parts change position')
        for (const animation of motion) { animation.pause(); animation.currentTime = 0 }
        for (const part of f.parts) near(x(part), initial.get(part), 'first frame retains old geometry')
        for (const animation of motion) animation.finish()
        const left = f.root.getBoundingClientRect().left
        near(x(f.second), left, 'second part moves to physical start')
        near(x(f.action), left + 168, 'central action follows the wider panel')
        near(x(f.first), left + 224, 'first part moves to physical end')
        eq(changes.length, 0, 'programmatic swap is silent')
        break
      }
      case 'scaled geometry': {
        const f = geometryFixture(geometry), changes = [], binding = f.mount({ animate: true, onChange: value => changes.push(value) })
        f.root.style.setProperty('--palm-motion-duration-normal', '4s')
        f.root.style.setProperty('--palm-motion-easing-standard', 'linear')
        const rect = node => { const {left, top, width, height} = node.getBoundingClientRect(); return {left, top, width, height} }
        const checkRect = (actual, expected, message) => {
          for (const key of ['left', 'top', 'width', 'height']) near(actual[key], expected[key], message + ' ' + key)
        }
        const finalGeometry = swapped => {
          const order = swapped ? [f.second, f.action, f.first] : f.parts
          const rootRect = rect(f.root)
          const extents = new Map([[f.first, 88], [f.action, 48], [f.second, 160]])
          let start = 0
          for (const part of order) {
            const size = extents.get(part)
            const row = geometry.axis === 'row'
            checkRect(rect(part), {
              left: rootRect.left + (row ? start * geometry.sx : 0),
              top: rootRect.top + (row ? 0 : start * geometry.sy),
              width: (row ? size : 40) * geometry.sx,
              height: (row ? 40 : size) * geometry.sy,
            }, 'settled slot')
            start += size + 8
          }
        }
        finalGeometry(false)
        for (const swapped of [true, false]) {
          const previous = new Map(f.parts.map(part => [part, rect(part)]))
          binding.setSwapped(swapped); state(f, binding, swapped)
          const motion = owned(f)
          if (geometry.reduced || geometry.singular) {
            eq(motion.length, 0, 'unavailable motion does not animate')
          } else {
            eq(motion.length, 3, 'all three unequal parts animate')
            for (const animation of motion) { animation.pause(); animation.currentTime = 0 }
            for (const part of f.parts) checkRect(rect(part), previous.get(part), 'first frame retains old geometry')
            for (const animation of motion) animation.finish()
          }
          finalGeometry(swapped); eq(changes.length, 0, 'programmatic swap is silent')
        }
        break
      }
      case 'zero duration and unsupported easing do not prevent state or user changes': {
        const f = fixture(), changes = [], binding = f.mount({ animate: true, onChange: value => changes.push(value) })
        f.root.style.setProperty('--palm-motion-duration-normal', '0ms')
        click(f.trigger); state(f, binding, true); eq(owned(f).length, 0, 'zero duration does not animate')
        f.root.style.setProperty('--palm-motion-duration-normal', '4s')
        f.root.style.setProperty('--palm-motion-easing-standard', 'not-an-easing')
        click(f.trigger); state(f, binding, false); eq(owned(f).length, 0, 'unsupported easing does not animate')
        f.root.style.setProperty('--palm-motion-easing-standard', 'linear')
        click(f.trigger); state(f, binding, true); eq(owned(f).length, 3, 'valid motion works after unsupported easing')
        for (const animation of owned(f)) eq(animation.effect.getTiming().easing, 'linear', 'consumer easing applied')
        eq(JSON.stringify(changes), JSON.stringify([true, false, true]), 'all accepted user changes notify once')
        break
      }
      case 'failure at the native media boundary and destruction release only owned subscriptions': {
        const f = fixture(), originalMatchMedia = window.matchMedia
        const preference = originalMatchMedia.call(window, '(prefers-reduced-motion: reduce)')
        const media = observe(preference, 'change'), clicks = observe(f.trigger, 'click')
        const changes = []; let callerCalls = 0
        const caller = () => { callerCalls++ }, callerMedia = () => {}
        f.trigger.addEventListener('click', caller); preference.addEventListener('change', callerMedia)
        const clickBaseline = clicks.count(), mediaBaseline = media.count()
        window.matchMedia = query => query === preference.media ? preference : originalMatchMedia.call(window, query)
        try {
          const failure = new Error('native media listener registration failed')
          media.fail(failure)
          let error
          try { f.mount({ animate: false, onChange: value => changes.push(value) }) } catch (cause) { error = cause }
          eq(error, failure, 'original registration failure must propagate')
          eq(clicks.count(), clickBaseline, 'earlier click registration released after failure')
          eq(media.count(), mediaBaseline, 'failed media registration leaves caller listener')
          media.fail(undefined)
          let binding, retryError
          try { binding = f.mount({ swapped: false, animate: false, onChange: value => changes.push(value) }) } catch (cause) { retryError = cause }
          eq(retryError, undefined, 'failed mount must release ownership for retry')
          eq(clicks.count() > clickBaseline, true, 'binding acquired click resources')
          eq(media.count() > mediaBaseline, true, 'binding acquired media resources')
          click(f.trigger); state(f, binding, true)
          eq(JSON.stringify(changes), '[true]', 'successful retry has one notification')
          binding.destroy(); binding.destroy()
          eq(clicks.count(), clickBaseline, 'all owned click listeners released')
          eq(media.count(), mediaBaseline, 'all owned media listeners released')
          click(f.trigger); state(f, binding, true); eq(callerCalls, 2, 'caller click listener survives cleanup')
          const next = f.mount({ swapped: false, animate: false, onChange: value => changes.push(value) })
          const nextClickCount = clicks.count(), nextMediaCount = media.count()
          binding.destroy(); eq(clicks.count(), nextClickCount, 'retired binding cannot remove new click listener'); eq(media.count(), nextMediaCount, 'retired binding cannot remove new media listener')
          click(f.trigger); state(f, next, true); eq(JSON.stringify(changes), '[true,true]', 'new owner notifies once')
          next.destroy(); eq(clicks.count(), clickBaseline, 'new click resources released'); eq(media.count(), mediaBaseline, 'new media resources released')
        } finally {
          f.trigger.removeEventListener('click', caller); preference.removeEventListener('change', callerMedia)
          clicks.restore(); media.restore(); window.matchMedia = originalMatchMedia
        }
        break
      }
      default: throw new Error('Unknown resource scenario: ' + name)
    }
  } finally { for (const binding of bindings.reverse()) binding.destroy(); sandbox.remove() }
}

for (const name of [
  'unequal panels animate from their actual previous geometry to the new layout',
  'zero duration and unsupported easing do not prevent state or user changes',
  'failure at the native media boundary and destruction release only owned subscriptions',
]) {
  test(name, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto('/tests/browser/fixture.html')
    await page.evaluate(runResourceCase, {name})
  })
}

const geometryScenarios = [
  {label: 'scale .5', outer: 'transform:scale(.5)', sx: .5, sy: .5},
  {label: 'scale 1', outer: 'transform:scale(1)', sx: 1, sy: 1},
  {label: 'scale 1.5', outer: 'transform:scale(1.5)', sx: 1.5, sy: 1.5},
  {label: 'nested nonuniform transforms', outer: 'transform:scale(.5,1.5)', host: 'transform:scale(2,.5)', inner: 'transform:translate(12px,4px) scale(1.25,2)', root: 'transform:scale(.8,1.2)', sx: 1, sy: 1.8},
  {label: 'individual CSS scale', outer: 'scale:50% 150%', inner: 'transform:scale(1.25,.8)', sx: .625, sy: 1.2},
  {label: 'reduced motion in scaled ancestor', outer: 'transform:scale(.5,1.5)', sx: .5, sy: 1.5, reduced: true},
  {label: 'non-invertible scale', outer: 'transform:scale(0,1.5)', sx: 0, sy: 1.5, singular: true},
]
for (const mode of ['document', 'open', 'closed']) for (const axis of ['row', 'column']) for (const scenario of geometryScenarios) {
  test(`SwapPanel ${mode} ${axis} ${scenario.label}: visual geometry and real DOM order`, async ({page}) => {
    await page.emulateMedia({reducedMotion:scenario.reduced?'reduce':'no-preference'})
    await page.goto('/tests/browser/fixture.html')
    await page.evaluate(runResourceCase, {name:'scaled geometry',geometry:{...scenario, mode, axis}})
  })
}
