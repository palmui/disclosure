import { test } from './coverage-fixture.mjs'

async function runFocusCase(name) {
  const { focusDisclosureTrigger, mountCollapsible, mountAccordion } = await import('/dist/binding.js')
  const sandbox = document.createElement('section')
  document.body.append(sandbox)
  const bindings = []
  const own = binding => { bindings.push(binding); return binding }
  const eq = (actual, expected, message) => {
    if (!Object.is(actual, expected)) throw new Error(message)
  }
  function section(parent, value) {
    const root = document.createElement('div'), trigger = document.createElement('button')
    const panel = document.createElement('div'), input = document.createElement('input')
    trigger.textContent = value; panel.id = 'focus-contract-' + value
    panel.append(input); root.append(trigger, panel); parent.append(root)
    return { root, trigger, panel, input, value }
  }
  function tree(mode) {
    if (mode === 'document') return sandbox
    const host = document.createElement('div'); sandbox.append(host)
    return host.attachShadow({ mode })
  }
  const active = element => element.getRootNode().activeElement
  const hidden = (element, kind) => {
    if (kind === 'visibility') element.style.visibility = 'hidden'
    else if (kind === 'display') element.style.display = 'none'
    else if (kind === 'inert') element.inert = true
    else element.disabled = true
  }
  try {
    switch (name) {
      case 'closing a panel restores focus to its host when the trigger cannot receive focus': {
        for (const mode of ['document', 'open', 'closed']) for (const kind of ['visibility', 'display', 'inert', 'disabled']) {
          const parent = tree(mode), s = section(parent, mode + '-' + kind)
          const notifications = []
          const binding = own(mountCollapsible(s.root, s.trigger, s.panel, { open: true, onChange: value => notifications.push(value) }))
          hidden(s.trigger, kind)
          s.input.focus(); eq(active(s.input), s.input, 'panel input initially focused')
          binding.setOpen(false)
          eq(binding.open, false, 'closed state committed'); eq(s.panel.inert, true, 'closed panel inert')
          eq(active(s.root), s.root, 'focus must move to host: ' + mode + '/' + kind)
          eq(s.root.getAttribute('tabindex'), '-1', 'host is programmatically focusable')
          eq(notifications.length, 0, 'programmatic close is silent')
          binding.destroy(); s.root.remove()
        }
        break
      }
      case 'initial reconciliation of a closed panel restores focus even when the trigger is hidden': {
        const s = section(sandbox, 'initial'); s.root.tabIndex = 0
        s.trigger.style.display = 'none'; s.input.focus()
        eq(active(s.input), s.input, 'initial input focused')
        const binding = own(mountCollapsible(s.root, s.trigger, s.panel, { open: false }))
        eq(binding.open, false, 'initial state closed'); eq(s.panel.inert, true, 'initial panel inert')
        eq(active(s.root), s.root, 'initial mount restores focus'); eq(s.root.tabIndex, 0, 'consumer tabindex preserved')
        break
      }
      case 'accordion restores focus to a usable trigger or group host and commits all panels first': {
        const group = document.createElement('div'); sandbox.append(group)
        const a = section(group, 'a'), b = section(group, 'b')
        const notifications = []
        const binding = own(mountAccordion(group, [a, b], { open: ['a'], onChange: value => notifications.push(value) }))
        a.trigger.disabled = true; b.trigger.style.visibility = 'hidden'
        a.input.focus(); eq(active(a.input), a.input, 'closing editor focused')
        binding.setOpen(['b'])
        eq(active(group), group, 'unfocusable fallback trigger must lead to group host')
        eq(a.panel.inert, true, 'old panel closed'); eq(b.panel.inert, false, 'new panel open')
        eq(b.trigger.getAttribute('aria-expanded'), 'true', 'new trigger expanded')
        a.trigger.disabled = false; b.trigger.style.visibility = ''
        b.input.focus(); binding.setOpen(['a']); eq(active(group), b.trigger, 'usable closing trigger wins')
        eq(notifications.length, 0, 'programmatic changes silent')
        break
      }
      case 'focus helper respects application callbacks that return focus to the previous control': {
        for (const mode of ['document', 'open', 'closed']) {
          const parent = tree(mode), s = section(parent, 'callback-' + mode), outside = document.createElement('button')
          parent.append(outside); outside.focus(); eq(active(outside), outside, 'outside control initially focused')
          let callbacks = 0
          s.trigger.addEventListener('focus', () => { callbacks++; outside.focus() }, { once: true })
          focusDisclosureTrigger(s.trigger, s.root)
          eq(callbacks, 1, 'trigger focus callback actually ran')
          eq(active(outside), outside, 'application-selected focus wins')
          eq(s.root.hasAttribute('tabindex'), false, 'unnecessary host fallback not installed')
          const other = document.createElement('button'); parent.append(other)
          s.trigger.addEventListener('focus', event => {
            event.stopImmediatePropagation(); other.focus()
          }, { capture: true, once: true })
          focusDisclosureTrigger(s.trigger, s.root)
          eq(active(other), other, 'focus redirected by an earlier listener must be preserved')
          eq(s.root.hasAttribute('tabindex'), false, 'redirected focus needs no host fallback')
        }
        break
      }
      case 'ordinary focus restoration and explicit fallback retain the public helper contract': {
        const s = section(sandbox, 'helper')
        focusDisclosureTrigger(s.trigger, s.root)
        eq(active(s.trigger), s.trigger, 'usable trigger receives focus')
        eq(s.root.hasAttribute('tabindex'), false, 'host not altered when trigger works')
        focusDisclosureTrigger(s.trigger, s.root)
        eq(active(s.trigger), s.trigger, 'already focused trigger remains focused')
        focusDisclosureTrigger(null, s.root)
        eq(active(s.root), s.root, 'null trigger falls back to host')
        break
      }
      default: throw new Error('Unknown focus contract: ' + name)
    }
  } finally {
    for (const binding of bindings.reverse()) binding.destroy()
    sandbox.remove()
  }
}

for (const name of [
  'closing a panel restores focus to its host when the trigger cannot receive focus',
  'initial reconciliation of a closed panel restores focus even when the trigger is hidden',
  'accordion restores focus to a usable trigger or group host and commits all panels first',
  'focus helper respects application callbacks that return focus to the previous control',
  'ordinary focus restoration and explicit fallback retain the public helper contract',
]) {
  test(name, async ({ page }) => {
    await page.goto('/tests/browser/fixture.html')
    await page.evaluate(runFocusCase, name)
  })
}
