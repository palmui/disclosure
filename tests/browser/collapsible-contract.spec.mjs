import { test } from './coverage-fixture.mjs'

async function runCollapsibleCase(name) {
  const { mountCollapsible, mountAccordion } = await import('/dist/binding.js')
  const sandbox = document.createElement('section')
  document.body.append(sandbox)
  const bindings = []
  const own = binding => { bindings.push(binding); return binding }
  const eq = (actual, expected, message) => {
    if (!Object.is(actual, expected)) throw new Error(message + ': expected ' + expected + ', got ' + actual)
  }
  const list = (actual, expected, message) => eq(JSON.stringify(actual), JSON.stringify(expected), message)
  let serial = 0
  function section(parent = sandbox) {
    const root = document.createElement('div'), trigger = document.createElement('button')
    const panel = document.createElement('div'), input = document.createElement('input')
    panel.id = 'collapsible-contract-' + ++serial; trigger.textContent = 'Toggle'
    panel.append(input); root.append(trigger, panel); parent.append(root)
    return { root, trigger, panel, input, value: panel.id }
  }
  function bind(s, options) {
    let binding, failure
    try { binding = own(mountCollapsible(s.root, s.trigger, s.panel, options)) }
    catch (error) { failure = error }
    eq(failure, undefined, 'valid mount must succeed')
    return binding
  }
  function state(binding, s, open) {
    eq(binding.open, open, 'public open state')
    eq(s.root.hasAttribute('data-open'), open, 'root open marker')
    eq(s.trigger.getAttribute('aria-expanded'), String(open), 'expanded state')
    eq(s.trigger.getAttribute('aria-controls'), s.panel.id, 'panel association')
    eq(s.trigger.type, 'button', 'not a submit control')
    eq(s.panel.inert, !open, 'inert state')
    eq(s.panel.getAttribute('aria-hidden'), open ? null : 'true', 'panel accessibility')
  }
  function click(trigger) {
    return trigger.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
  }
  function reject(fn, kind) {
    let failure
    try { own(fn()) } catch (error) { failure = error }
    eq(failure instanceof kind, true, 'invalid mount must reject with expected error class')
  }
  try {
    switch (name) {
      case 'initial ARIA state and authoritative options reconcile without notifications': {
        for (const [aria, explicit, expected] of [[null, undefined, false], ['true', undefined, true], ['false', undefined, false], ['true', false, false], ['false', true, true]]) {
          const s = section(), changes = []
          if (aria !== null) s.trigger.setAttribute('aria-expanded', aria)
          // Start with contradictory markup, so render omissions cannot pass.
          s.root.toggleAttribute('data-open', !expected); s.panel.inert = expected
          s.panel.setAttribute('aria-hidden', expected ? 'true' : 'false')
          s.trigger.setAttribute('aria-controls', 'stale-id')
          const binding = bind(s, { open: explicit, onChange: value => changes.push(value) })
          state(binding, s, expected); list(changes, [], 'initial state is silent')
          binding.setOpen(!expected); state(binding, s, !expected)
          binding.setOpen(!expected); state(binding, s, !expected)
          list(changes, [], 'programmatic changes are silent')
          click(s.trigger); state(binding, s, expected)
          click(s.trigger); state(binding, s, !expected)
          list(changes, [expected, !expected], 'user changes notify once')
          binding.destroy(); s.root.remove()
        }
        break
      }
      case 'canceled and inherited disabled clicks do not block authoritative updates': {
        const fieldset = document.createElement('fieldset'); sandbox.append(fieldset)
        const s = section(fieldset), changes = []
        const binding = bind(s, { open: false, onChange: value => changes.push(value) })
        s.trigger.addEventListener('click', event => event.preventDefault(), { capture: true, once: true })
        eq(click(s.trigger), false, 'caller canceled event'); state(binding, s, false)
        s.trigger.disabled = true; eq(click(s.trigger), true, 'synthetic disabled event reaches boundary'); state(binding, s, false)
        s.trigger.disabled = false; fieldset.disabled = true
        eq(s.trigger.disabled, false, 'disabled state is inherited'); eq(s.trigger.matches(':disabled'), true, 'native inherited gate active')
        eq(click(s.trigger), true, 'synthetic inherited disabled event'); state(binding, s, false)
        binding.setOpen(true); state(binding, s, true); list(changes, [], 'owner can update disabled panel silently')
        fieldset.disabled = false; click(s.trigger); state(binding, s, false); list(changes, [false], 'enabled click notifies')
        break
      }
      case 'invalid and overlapping mounts never take ownership of caller nodes': {
        const s = section(), other = section()
        const span = document.createElement('span'); s.root.append(span)
        for (const [root, trigger, panel] of [
          [s.root, span, s.panel], [s.root, other.trigger, s.panel], [s.root, s.trigger, other.panel],
          [s.trigger, s.trigger, s.panel], [s.panel, s.trigger, s.panel], [s.root, s.trigger, s.trigger],
        ]) {
          reject(() => mountCollapsible(root, trigger, panel), TypeError)
          eq(s.trigger.getAttribute('aria-expanded'), null, 'invalid mount leaves earlier markup')
        }
        const id = s.panel.id
        for (const invalid of ['', 'two words']) {
          s.panel.id = invalid; reject(() => mountCollapsible(s.root, s.trigger, s.panel), TypeError)
        }
        s.panel.id = id
        s.panel.append(s.trigger); reject(() => mountCollapsible(s.root, s.trigger, s.panel), TypeError)
        s.root.prepend(s.trigger); s.trigger.append(s.panel); reject(() => mountCollapsible(s.root, s.trigger, s.panel), TypeError)
        s.root.append(s.panel)
        const first = bind(s, { open: true })
        const extra = section(s.root)
        reject(() => mountCollapsible(s.root, extra.trigger, extra.panel), TypeError)
        reject(() => mountCollapsible(sandbox, s.trigger, extra.panel), TypeError)
        reject(() => mountCollapsible(sandbox, extra.trigger, s.panel), TypeError)
        reject(() => mountAccordion(s.root, []), Error)
        state(first, s, true); eq(extra.trigger.getAttribute('aria-expanded'), null, 'rejected mount does not render unused trigger')
        first.destroy(); const second = bind(s, { open: false }); state(second, s, false)
        const accordion = own(mountAccordion(extra.root, []))
        reject(() => mountCollapsible(extra.root, extra.trigger, extra.panel), TypeError)
        accordion.destroy(); const next = bind(extra, { open: true }); state(next, extra, true)
        break
      }
      case 'nested collapsibles keep separate state and notification ownership': {
        const outer = section(), inner = section(outer.panel), outerChanges = [], innerChanges = []
        const a = bind(outer, { open: true, onChange: value => outerChanges.push(value) })
        const b = bind(inner, { open: false, onChange: value => innerChanges.push(value) })
        click(inner.trigger); state(b, inner, true); state(a, outer, true)
        list(outerChanges, [], 'inner click must not notify outer'); list(innerChanges, [true], 'inner owns its click')
        a.setOpen(false); state(a, outer, false); state(b, inner, true)
        a.setOpen(true); state(b, inner, true)
        b.destroy(); b.setOpen(false); click(inner.trigger); state(b, inner, true)
        click(outer.trigger); state(a, outer, false); list(outerChanges, [false], 'outer remains active')
        list(innerChanges, [true], 'destroyed inner is silent')
        break
      }
      case 'reentrant focus supersedes a close notification or replaces the old binding': {
        for (const replace of [false, true]) {
          const s = section(), changes = []; let replacement, calls = 0
          const binding = bind(s, { open: true, onChange: value => changes.push(value) })
          s.input.focus(); eq(document.activeElement, s.input, 'input initially focused')
          s.trigger.addEventListener('focus', () => {
            calls++; state(binding, s, false)
            if (replace) {
              binding.destroy(); replacement = bind(s, { open: true, onChange: value => changes.push(value) })
            } else binding.setOpen(true)
          }, { once: true })
          click(s.trigger); eq(calls, 1, 'focus callback actually ran')
          const current = replacement ?? binding
          state(current, s, true); list(changes, [], 'superseded close notification suppressed')
          click(s.trigger); state(current, s, false); list(changes, [false], 'next accepted close notifies once')
          current.destroy(); s.root.remove()
        }
        break
      }
      case 'failed registration and destroy release ownership without touching caller listeners': {
        const s = section(), changes = [], live = new Map()
        const add = s.trigger.addEventListener, remove = s.trigger.removeEventListener
        const capture = options => typeof options === 'boolean' ? options : Boolean(options?.capture)
        let fail = false, callerCalls = 0
        const failure = new Error('registration failed'), caller = () => { callerCalls++ }
        s.trigger.addEventListener = function (type, listener, options) {
          if (type === 'click') {
            if (fail) throw failure
            if (!live.has(listener)) live.set(listener, new Set())
            live.get(listener).add(capture(options))
          }
          return add.call(this, type, listener, options)
        }
        s.trigger.removeEventListener = function (type, listener, options) {
          if (type === 'click' && live.has(listener)) {
            const phases = live.get(listener); phases.delete(capture(options)); if (!phases.size) live.delete(listener)
          }
          return remove.call(this, type, listener, options)
        }
        const count = () => [...live.values()].reduce((sum, phases) => sum + phases.size, 0)
        s.trigger.addEventListener('click', caller)
        const baseline = count()
        try {
          fail = true; let error
          try { own(mountCollapsible(s.root, s.trigger, s.panel, { onChange: value => changes.push(value) })) }
          catch (cause) { error = cause }
          eq(error, failure, 'original registration failure returned'); eq(count(), baseline, 'failed mount leaves no owned click registration')
          fail = false
          const binding = bind(s, { open: false, onChange: value => changes.push(value) })
          eq(count() > baseline, true, 'binding acquires event resources')
          click(s.trigger); state(binding, s, true); list(changes, [true], 'retry notifies once')
          binding.destroy(); binding.destroy(); eq(count(), baseline, 'all owned click listeners released')
          eq(live.get(caller)?.has(false), true, 'caller registration retained')
          binding.setOpen(false); click(s.trigger); state(binding, s, true); list(changes, [true], 'destroyed binding is inert')
          const next = bind(s, { open: false, onChange: value => changes.push(value) })
          const registered = count(); binding.destroy(); eq(count(), registered, 'retired owner cannot remove new registration')
          click(s.trigger); state(next, s, true); list(changes, [true, true], 'replacement notifies once')
          eq(callerCalls, 3, 'caller still receives every click')
          next.destroy(); eq(count(), baseline, 'replacement releases its registrations')
        } finally {
          s.trigger.removeEventListener('click', caller)
          s.trigger.addEventListener = add; s.trigger.removeEventListener = remove
        }
        break
      }
      default: throw new Error('Unknown collapsible scenario: ' + name)
    }
  } finally {
    for (const binding of bindings.reverse()) binding.destroy()
    sandbox.remove()
  }
}

for (const name of [
  'initial ARIA state and authoritative options reconcile without notifications',
  'canceled and inherited disabled clicks do not block authoritative updates',
  'invalid and overlapping mounts never take ownership of caller nodes',
  'nested collapsibles keep separate state and notification ownership',
  'reentrant focus supersedes a close notification or replaces the old binding',
  'failed registration and destroy release ownership without touching caller listeners',
]) {
  test(name, async ({ page }) => {
    await page.goto('/tests/browser/fixture.html')
    await page.evaluate(runCollapsibleCase, name)
  })
}
