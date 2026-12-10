import { test } from './coverage-fixture.mjs'

async function runAccordionCase(name) {
  const { mountAccordion, mountCollapsible } = await import('/dist/binding.js')
  const sandbox = document.createElement('section')
  document.body.append(sandbox)
  const bindings = []
  const own = binding => { bindings.push(binding); return binding }
  const eq = (actual, expected, message) => {
    if (!Object.is(actual, expected)) throw new Error(message)
  }
  const list = (actual, expected, message) => {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(message + ': ' + JSON.stringify(actual))
  }
  let serial = 0
  function section(parent, value) {
    const root = document.createElement('div'), trigger = document.createElement('button')
    const panel = document.createElement('div'), input = document.createElement('input')
    trigger.textContent = value; panel.id = 'accordion-contract-' + ++serial
    panel.append(input); root.append(trigger, panel); parent.append(root)
    return { root, trigger, panel, input, value }
  }
  function group(parent = sandbox) {
    const root = document.createElement('div'); parent.append(root)
    return { root, items: ['a', 'b', 'c'].map(value => section(root, value)) }
  }
  function click(trigger) {
    return trigger.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
  }
  function press(trigger, key, options = {}) {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true, ...options })
    trigger.dispatchEvent(event); return event.defaultPrevented
  }
  function state(binding, items, expected) {
    list(binding.open, expected, 'public open state')
    for (const { value, root, trigger, panel } of items) {
      const open = expected.includes(value)
      eq(root.hasAttribute('data-open'), open, 'root state ' + value)
      eq(trigger.getAttribute('aria-expanded'), String(open), 'expanded state ' + value)
      eq(trigger.getAttribute('aria-controls'), panel.id, 'panel association ' + value)
      eq(trigger.type, 'button', 'not a submit control ' + value)
      eq(panel.inert, !open, 'inert state ' + value)
      eq(panel.getAttribute('aria-hidden'), open ? null : 'true', 'panel accessibility ' + value)
    }
  }
  function mount(fn) {
    let binding, error
    try { binding = own(fn()) } catch (cause) { error = cause }
    eq(error, undefined, 'valid mount must succeed: ' + String(error))
    return binding
  }
  function reject(fn, kind) {
    let error
    try { own(fn()) } catch (cause) { error = cause }
    eq(error instanceof kind, true, 'invalid mount must reject with expected error class')
  }
  try {
    switch (name) {
      case 'initial and controlled values preserve order and disabled authoritative sections': {
        const { root, items } = group(), [a, b, c] = items
        a.trigger.setAttribute('aria-expanded', 'true'); c.trigger.setAttribute('aria-expanded', 'true')
        c.trigger.disabled = true
        const notifications = []
        const single = own(mountAccordion(root, items, { onChange: value => notifications.push(value) }))
        state(single, items, ['a']); single.destroy()
        const supplied = ['c', 'unknown', 'b', 'b']
        const multi = mount(() => mountAccordion(root, items, { open: supplied, multiple: true, onChange(value) {
          notifications.push([...value]); value.push('corrupted')
        } }))
        supplied.push('a'); multi.open.push('a')
        state(multi, items, ['c', 'b'])
        click(c.trigger); state(multi, items, ['c', 'b'])
        a.trigger.addEventListener('click', event => event.preventDefault(), { once: true, capture: true })
        eq(click(a.trigger), false, 'caller canceled click'); state(multi, items, ['c', 'b'])
        click(a.trigger); state(multi, items, ['c', 'b', 'a'])
        click(b.trigger); state(multi, items, ['c', 'a'])
        const replacement = ['b', 'missing', 'b', 'c']; multi.setOpen(replacement); replacement.push('a')
        state(multi, items, ['b', 'c']); multi.setOpen(['b', 'c']); state(multi, items, ['b', 'c'])
        list(notifications, [['c', 'b', 'a'], ['c', 'a']], 'only accepted user changes notify')
        multi.destroy(); multi.destroy(); multi.setOpen([]); click(a.trigger)
        state(multi, items, ['b', 'c'])
        list(notifications, [['c', 'b', 'a'], ['c', 'a']], 'destroyed binding is inert')
        const empty = own(mountAccordion(root, items, { open: [] }))
        state(empty, items, [])
        break
      }
      case 'keyboard navigation skips disabled sections and leaves unrelated events untouched': {
        const { root, items } = group(), [a, b, c] = items
        const fieldset = document.createElement('fieldset'); b.root.before(fieldset); fieldset.append(b.root); fieldset.disabled = true
        const changes = []
        const binding = own(mountAccordion(root, items, { open: ['a'], onChange: value => changes.push(value) }))
        a.trigger.focus()
        for (const options of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { isComposing: true }]) {
          eq(press(a.trigger, 'ArrowDown', options), false, 'modified key is not consumed')
          eq(document.activeElement, a.trigger, 'modified key does not move focus')
        }
        a.trigger.addEventListener('keydown', event => event.preventDefault(), { once: true, capture: true })
        eq(press(a.trigger, 'ArrowDown'), true, 'caller canceled event'); eq(document.activeElement, a.trigger, 'canceled key does not move focus')
        for (const key of ['ArrowLeft', 'ArrowRight', 'Enter', 'Escape', ' ']) eq(press(a.trigger, key), false, 'unhandled key remains available')
        a.input.focus(); eq(press(a.input, 'Home'), false, 'panel input keyboard belongs to caller'); eq(document.activeElement, a.input, 'panel focus unchanged')
        a.trigger.focus(); eq(press(a.trigger, 'ArrowDown'), true, 'down consumed'); eq(document.activeElement, c.trigger, 'inherited disabled section skipped')
        eq(press(c.trigger, 'ArrowDown'), true, 'wrap consumed'); eq(document.activeElement, a.trigger, 'down wraps')
        eq(press(a.trigger, 'ArrowUp'), true, 'up consumed'); eq(document.activeElement, c.trigger, 'up wraps')
        eq(press(c.trigger, 'Home'), true, 'home consumed'); eq(document.activeElement, a.trigger, 'home targets first enabled trigger')
        eq(press(a.trigger, 'End'), true, 'end consumed'); eq(document.activeElement, c.trigger, 'end targets last enabled trigger')
        fieldset.disabled = false; eq(press(a.trigger, 'ArrowDown'), true, 'reenabled section reachable'); eq(document.activeElement, b.trigger, 'navigation sees current disabled state')
        state(binding, items, ['a']); list(changes, [], 'navigation alone does not select')
        binding.destroy(); a.trigger.focus(); eq(press(a.trigger, 'End'), false, 'destroyed group does not consume keys'); eq(document.activeElement, a.trigger, 'destroyed group cannot move focus')
        break
      }
      case 'invalid membership does not reserve nodes and independent nested groups remain independent': {
        const { root, items } = group(), [a, b, c] = items
        const outside = section(sandbox, 'outside')
        const invalid = [
          [a, a], [a, { ...b, value: 'a' }], [a, outside],
          [a, { ...b, trigger: outside.trigger }], [a, { ...b, panel: outside.panel }],
          [a, { ...b, root }],
        ]
        for (const entries of invalid) {
          reject(() => mountAccordion(root, entries), TypeError)
          eq(a.trigger.getAttribute('aria-expanded'), null, 'invalid group must not render earlier section')
        }
        const id = b.panel.id
        for (const invalidId of ['', 'two words', a.panel.id]) {
          b.panel.id = invalidId; reject(() => mountAccordion(root, items), TypeError)
          eq(a.trigger.getAttribute('aria-expanded'), null, 'invalid ID must not render earlier section')
        }
        b.panel.id = id
        const child = section(a.panel, 'nested')
        reject(() => mountAccordion(root, [a, child]), TypeError)
        const outerChanges = [], innerChanges = []
        const outer = own(mountAccordion(root, items, { open: ['a'], onChange: value => outerChanges.push(value) }))
        const nestedRoot = document.createElement('div'); a.panel.append(nestedRoot); nestedRoot.append(child.root)
        const child2 = section(nestedRoot, 'nested-2')
        const inner = own(mountAccordion(nestedRoot, [child, child2], { onChange: value => innerChanges.push(value) }))
        // Independent root ownership is tested with no shared sections.
        reject(() => mountAccordion(root, []), Error)
        reject(() => mountCollapsible(a.root, a.trigger, a.panel), TypeError)
        click(child.trigger); state(inner, [child, child2], ['nested']); state(outer, items, ['a'])
        child.trigger.focus(); eq(press(child.trigger, 'ArrowDown'), true, 'nested group handles navigation'); eq(document.activeElement, child2.trigger, 'outer group must not steal focus')
        click(child2.trigger); state(inner, [child, child2], ['nested-2']); state(outer, items, ['a'])
        list(innerChanges, [['nested'], ['nested-2']], 'nested changes'); list(outerChanges, [], 'no outer notification')
        outer.destroy(); outer.destroy(); inner.destroy()
        const next = mount(() => mountCollapsible(a.root, a.trigger, a.panel, { open: false }))
        click(a.trigger); eq(next.open, true, 'destroyed accordion released section ownership')
        const standalone = own(mountCollapsible(b.root, b.trigger, b.panel))
        reject(() => mountAccordion(root, [b, c]), TypeError)
        standalone.destroy(); const remount = own(mountAccordion(root, [b, c], { open: ['c'] }))
        state(remount, [b, c], ['c'])
        break
      }
      case 'reentrant close can supersede a user notification or replace the binding': {
        for (const replace of [false, true]) {
          const { root, items } = group(), [a, b] = items
          const changes = []; let replacement, calls = 0
          const binding = own(mountAccordion(root, items, { open: ['a'], onChange: value => changes.push(value) }))
          a.input.focus(); eq(document.activeElement, a.input, 'closing editor initially focused')
          a.trigger.addEventListener('focus', () => {
            calls++; state(binding, items, ['b'])
            if (replace) {
              binding.destroy(); replacement = own(mountAccordion(root, items, { open: ['a'], onChange: value => changes.push(value) }))
            } else binding.setOpen(['a'])
          }, { once: true })
          click(b.trigger); eq(calls, 1, 'reentrant callback actually executed')
          const current = replacement ?? binding
          state(current, items, ['a']); list(changes, [], 'superseded user notification suppressed')
          click(b.trigger); state(current, items, ['b']); list(changes, [['b']], 'new accepted user change notifies once')
          current.destroy(); root.remove()
        }
        break
      }
      case 'mount failure releases group and section ownership before a retry': {
        const { root, items } = group(), [a, b] = items
        const original = b.trigger.addEventListener, failure = new Error('registration failed')
        b.trigger.addEventListener = function (type, listener, options) {
          if (type === 'click') throw failure
          return original.call(this, type, listener, options)
        }
        const changes = []; let error
        try { own(mountAccordion(root, items, { open: ['a'], onChange: value => changes.push(value) })) }
        catch (cause) { error = cause }
        finally { b.trigger.addEventListener = original }
        eq(error, failure, 'mount returns original boundary failure')
        click(a.trigger); list(changes, [], 'failed mount must not leave callbacks')
        const next = mount(() => mountAccordion(root, items, { open: ['a'], onChange: value => changes.push(value) }))
        click(b.trigger); state(next, items, ['b']); list(changes, [['b']], 'retry has one live listener')
        break
      }
      case 'destroy releases native click and keyboard registrations without touching caller listeners': {
        const { root, items } = group(), [a, b, c] = items
        const observed = [[root, 'keydown'], ...items.map(item => [item.trigger, 'click'])].map(([target, type]) => {
          const add = target.addEventListener, remove = target.removeEventListener
          const live = new Map()
          const capture = options => typeof options === 'boolean' ? options : Boolean(options?.capture)
          target.addEventListener = function (event, listener, options) {
            if (event === type) {
              if (!live.has(listener)) live.set(listener, new Set())
              live.get(listener).add(capture(options))
            }
            return add.call(this, event, listener, options)
          }
          target.removeEventListener = function (event, listener, options) {
            if (event === type && live.has(listener)) {
              const phases = live.get(listener); phases.delete(capture(options))
              if (!phases.size) live.delete(listener)
            }
            return remove.call(this, event, listener, options)
          }
          return { live, restore() { target.addEventListener = add; target.removeEventListener = remove } }
        })
        let callerCalls = 0
        const caller = () => { callerCalls++ }
        a.trigger.addEventListener('click', caller)
        const counts = () => observed.map(item => [...item.live.values()].reduce((sum, phases) => sum + phases.size, 0))
        const baseline = counts()
        try {
          const binding = own(mountAccordion(root, items, { open: ['a'] }))
          eq(counts().some((count, i) => count > baseline[i]), true, 'binding acquires event resources')
          binding.destroy(); binding.destroy()
          list(counts(), baseline, 'all owned listeners removed')
          eq(observed[1].live.get(caller)?.has(false), true, 'caller listener survives cleanup')
          click(a.trigger); eq(callerCalls, 1, 'caller listener still receives events')
          const next = mount(() => mountAccordion(root, items, { open: ['b'] }))
          const registered = counts()
          binding.destroy(); list(counts(), registered, 'retired owner cannot remove new registrations')
          click(c.trigger); state(next, items, ['c'])
          next.destroy(); list(counts(), baseline, 'new owner releases its registrations')
        } finally {
          a.trigger.removeEventListener('click', caller)
          for (const item of observed) item.restore()
        }
        break
      }
      default: throw new Error('Unknown accordion scenario: ' + name)
    }
  } finally {
    for (const binding of bindings.reverse()) binding.destroy()
    sandbox.remove()
  }
}

for (const name of [
  'initial and controlled values preserve order and disabled authoritative sections',
  'keyboard navigation skips disabled sections and leaves unrelated events untouched',
  'invalid membership does not reserve nodes and independent nested groups remain independent',
  'reentrant close can supersede a user notification or replace the binding',
  'mount failure releases group and section ownership before a retry',
  'destroy releases native click and keyboard registrations without touching caller listeners',
]) {
  test(name, async ({ page }) => {
    await page.goto('/tests/browser/fixture.html')
    await page.evaluate(runAccordionCase, name)
  })
}
