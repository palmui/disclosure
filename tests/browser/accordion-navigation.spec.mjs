import { test, expect } from './coverage-fixture.mjs'

async function setup(page, mode) {
  await page.goto('/tests/browser/fixture.html')
  await page.evaluate(async mode => {
    const { mountAccordion } = await import('/dist/binding.js')
    const host = document.createElement('div')
    const outsideDocument = document.createElement('button')
    outsideDocument.textContent = 'Outside document'
    document.body.append(host, outsideDocument)
    const tree = mode === 'document' ? document : host.attachShadow({ mode })
    const container = mode === 'document' ? host : tree
    const root = document.createElement('div'), outsideLocal = document.createElement('button')
    outsideLocal.textContent = 'Outside group'
    container.append(root, outsideLocal)
    const items = ['a', 'b', 'c'].map(value => {
      const wrapper = document.createElement('fieldset')
      const section = document.createElement('div'), trigger = document.createElement('button')
      const panel = document.createElement('div'), input = document.createElement('input')
      panel.id = 'navigation-' + value
      trigger.textContent = value; panel.append(input)
      section.append(trigger, panel); wrapper.append(section); root.append(wrapper)
      return { value, root: section, trigger, panel, wrapper, input }
    })
    const changes = [], keys = [], redirects = []
    const binding = mountAccordion(root, items, { open: ['b'], onChange: value => changes.push([...value]) })
    root.addEventListener('keydown', event => {
      keys.push({ key: event.key, trusted: event.isTrusted, consumed: event.defaultPrevented })
    })
    const byValue = value => items.find(item => item.value === value)
    const target = value => value === 'local' ? outsideLocal : value === 'document' ? outsideDocument : byValue(value).trigger
    function availability(value, kind) {
      const { wrapper, trigger } = byValue(value)
      wrapper.hidden = kind === 'hidden'
      wrapper.inert = kind === 'inert'
      wrapper.disabled = kind === 'fieldset'
      wrapper.style.display = kind === 'display' ? 'none' : ''
      trigger.style.visibility = kind === 'visibility' ? 'hidden' : ''
      trigger.disabled = kind === 'disabled'
      if (kind === 'programmatic') trigger.tabIndex = -1
      else trigger.removeAttribute('tabindex')
    }
    function snapshot() {
      const active = tree.activeElement
      const focus = document.activeElement === outsideDocument ? 'document'
        : active === outsideLocal ? 'local'
        : items.find(item => item.trigger === active)?.value ?? null
      return {
        focus, open: binding.open,
        sections: items.map(({ value, root, trigger, panel }) => ({
          value, open: root.hasAttribute('data-open'), expanded: trigger.getAttribute('aria-expanded'),
          controls: trigger.getAttribute('aria-controls'), inert: panel.inert, hidden: panel.getAttribute('aria-hidden')
        })),
        changes, keys, redirects
      }
    }
    window.accordionNavigation = {
      availability, focus: value => target(value).focus(), snapshot,
      redirect(from, to, destroy = false) {
        target(from).addEventListener('focus', event => {
          redirects.push({ from, to })
          // Application capture listeners may redirect back to the original
          // control and suppress later listeners on the candidate.
          event.stopImmediatePropagation()
          if (destroy) binding.destroy()
          target(to).focus()
        }, { capture: true, once: true })
      }
    }
  }, mode)
}

const view = page => page.evaluate(() => window.accordionNavigation.snapshot())
const availability = (page, value, kind) => page.evaluate(({ value, kind }) => window.accordionNavigation.availability(value, kind), { value, kind })
async function focus(page, value) {
  await page.evaluate(value => window.accordionNavigation.focus(value), value)
  expect((await view(page)).focus).toBe(value)
}
function assertState(snapshot) {
  expect(snapshot.open).toEqual(['b'])
  expect(snapshot.sections).toEqual(['a', 'b', 'c'].map(value => ({
    value, open: value === 'b', expanded: String(value === 'b'),
    controls: 'navigation-' + value, inert: value !== 'b', hidden: value === 'b' ? null : 'true'
  })))
  expect(snapshot.changes).toEqual([])
}
async function press(page, key, expected, consumed = true) {
  const count = (await view(page)).keys.length
  await page.keyboard.press(key)
  const snapshot = await view(page)
  expect(snapshot.focus, 'settled focus after ' + key).toBe(expected)
  expect(snapshot.keys.length).toBe(count + 1)
  expect(snapshot.keys.at(-1)).toEqual({ key, trusted: true, consumed })
  assertState(snapshot)
}

for (const mode of ['document', 'open', 'closed']) {
  for (const kind of ['hidden', 'inert', 'visibility', 'display', 'disabled', 'fieldset']) {
    test(`Accordion ${mode}: navigation bypasses dynamically unavailable ${kind} targets`, async ({ page }) => {
      await setup(page, mode)
      await availability(page, 'b', kind)
      await focus(page, 'a')
      await press(page, 'ArrowDown', 'c')
      await press(page, 'ArrowDown', 'a')
      await press(page, 'ArrowUp', 'c')
      await press(page, 'ArrowUp', 'a')
      await availability(page, 'b', 'available')
      await press(page, 'ArrowDown', 'b')
      await availability(page, 'a', kind)
      await focus(page, 'c')
      await press(page, 'Home', 'b')
      await availability(page, 'a', 'available')
      await availability(page, 'c', kind)
      await focus(page, 'a')
      await press(page, 'End', 'b')
      await availability(page, 'a', kind)
      for (const key of ['ArrowDown', 'ArrowUp', 'Home', 'End']) await press(page, key, 'b')
      await availability(page, 'a', 'available')
      await availability(page, 'c', 'available')
      await press(page, 'Home', 'a')
      await press(page, 'End', 'c')
      await press(page, 'ArrowDown', 'a')
      await press(page, 'ArrowDown', 'b')
    })
  }
  test(`Accordion ${mode}: programmatically focusable triggers remain keyboard destinations`, async ({ page }) => {
    await setup(page, mode)
    await availability(page, 'b', 'programmatic')
    await focus(page, 'a')
    await press(page, 'ArrowDown', 'b')
    await press(page, 'ArrowDown', 'c')
    await press(page, 'ArrowUp', 'b')
    await press(page, 'Home', 'a')
    await press(page, 'End', 'c')
  })
  for (const to of ['a', 'local', 'document']) {
    test(`Accordion ${mode}: skipping hidden target preserves synchronous redirect to ${to}`, async ({ page }) => {
      await setup(page, mode)
      await availability(page, 'b', 'hidden')
      await focus(page, 'a')
      await page.evaluate(to => window.accordionNavigation.redirect('c', to), to)
      await press(page, 'ArrowDown', to)
      expect((await view(page)).redirects).toEqual([{ from: 'c', to }])
      await focus(page, 'a')
      await press(page, 'ArrowDown', 'c')
    })
  }
  test(`Accordion ${mode}: a redirected attempt does not advance to the next usable trigger`, async ({ page }) => {
    await setup(page, mode)
    await focus(page, 'a')
    await page.evaluate(() => window.accordionNavigation.redirect('b', 'a'))
    await press(page, 'ArrowDown', 'a')
    expect((await view(page)).redirects).toEqual([{ from: 'b', to: 'a' }])
    await press(page, 'ArrowDown', 'b')
  })
  test(`Accordion ${mode}: retirement in destination focus handler stops navigation`, async ({ page }) => {
    await setup(page, mode)
    await availability(page, 'b', 'inert')
    await focus(page, 'a')
    await page.evaluate(() => window.accordionNavigation.redirect('c', 'a', true))
    await press(page, 'ArrowDown', 'a')
    expect((await view(page)).redirects).toEqual([{ from: 'c', to: 'a' }])
    await press(page, 'ArrowDown', 'a', false)
  })
}
