import { test, expect } from './coverage-fixture.mjs'

async function install({component, variant, direction, fontSize, title}) {
  const { mountAccordion, mountCollapsible } = await import('/dist/index.js')
  document.documentElement.dir = direction
  document.documentElement.style.fontSize = `${fontSize}px`
  document.body.style.margin = '16px'
  const before = document.createElement('button'), after = document.createElement('button')
  before.textContent = 'Before'; after.textContent = 'After'
  const group = document.createElement('div')
  if (component === 'accordion') { group.className = 'palm-ui-accordion'; group.dataset.variant = variant }
  document.body.append(before, group, after)
  const indicator = variant === 'plus' ? 'plus' : 'chevron'
  function section(value, label) {
    const root = document.createElement('div')
    root.className = 'palm-ui-collapsible'
    const heading = document.createElement('h3')
    heading.className = 'palm-ui-disclosure__heading'
    const trigger = document.createElement('button')
    trigger.className = 'palm-ui-disclosure__trigger'
    const text = document.createElement('span'); text.textContent = label
    const frame = document.createElement('span'); frame.className = 'palm-ui-disclosure__indicator-frame'; frame.setAttribute('aria-hidden', 'true')
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    icon.setAttribute('class', `palm-ui-disclosure__indicator palm-ui-disclosure__${indicator}`)
    icon.setAttribute('viewBox', '0 0 16 16'); icon.setAttribute('width', '16'); icon.setAttribute('height', '16')
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    path.setAttribute('d', indicator === 'plus' ? 'M8 3v10M3 8h10' : 'm3 6 5 5 5-5')
    path.setAttribute('stroke', 'currentColor'); path.setAttribute('fill', 'none'); path.setAttribute('stroke-width', '2')
    icon.append(path); frame.append(icon); trigger.append(text, frame); heading.append(trigger)
    const panel = document.createElement('div'), clip = document.createElement('div'), content = document.createElement('div'), input = document.createElement('input')
    panel.className = 'palm-ui-disclosure__panel'; panel.id = `layout-${value}`
    clip.className = 'palm-ui-disclosure__clip'; content.className = 'palm-ui-disclosure__content'; input.style.maxWidth = '100%'
    input.setAttribute('aria-label', 'Setting'); input.value = 'preserved'
    content.append(input); clip.append(content); panel.append(clip); root.append(heading, panel); group.append(root)
    return {value, root, trigger, panel, input, text, frame, icon}
  }
  const first = section('first', title), second = component === 'accordion' ? section('second', 'Weiter') : null
  const changes = []
  const binding = second ? mountAccordion(group, [first, second], {open:[], onChange:value => changes.push(value)}) : mountCollapsible(first.root, first.trigger, first.panel, {open:false, onChange:value => changes.push(value)})
  const rectangle = node => { const {left, right, top, bottom, width, height} = node.getBoundingClientRect(); return {left, right, top, bottom, width, height} }
  const labelRange = document.createRange(); labelRange.selectNodeContents(first.text)
  function snapshot() {
    const icon = rectangle(first.icon)
    const y = (icon.top + icon.bottom) / 2
    return {
      viewport:document.documentElement.clientWidth, documentWidth:document.documentElement.scrollWidth,
      trigger:rectangle(first.trigger), label:rectangle(first.text), frame:rectangle(first.frame), icon,
      fragments:[...labelRange.getClientRects()].map(({left,right,top,bottom,width,height}) => ({left,right,top,bottom,width,height})),
      indicatorHits:[.25,.5,.75].map(fraction => first.trigger.contains(document.elementFromPoint(icon.left + icon.width*fraction, y))),
      visible:getComputedStyle(first.icon).visibility === 'visible' && getComputedStyle(first.icon).display !== 'none',
      focus:document.activeElement === first.trigger ? 'first' : document.activeElement === first.input ? 'input' : document.activeElement === second?.trigger ? 'second' : document.activeElement === after ? 'after' : 'other',
      focused:first.trigger.matches(':focus-visible'), model:second ? binding.open.includes('first') : binding.open,
      expanded:first.trigger.getAttribute('aria-expanded'), controls:first.trigger.getAttribute('aria-controls'), panelId:first.panel.id,
      inert:first.panel.inert, hidden:first.panel.getAttribute('aria-hidden'), open:first.root.hasAttribute('data-open'), value:first.input.value,
      changes:[...changes],
    }
  }
  window.disclosureLayout = {
    snapshot, focusBefore:() => before.focus(),
    close:() => binding.setOpen(second ? [] : false),
    dispose:() => binding.destroy(),
  }
}

const variants = [
  ['accordion','default'], ['accordion','divided'], ['accordion','plus'], ['accordion','circular'],
  ['collapsible','chevron'], ['collapsible','plus'],
]
const longTitle = 'Rechtsschutzversicherungsbedingungen'
const configurations = []
for (const [component, variant] of variants) for (const direction of ['ltr','rtl']) {
  for (const width of [320,390]) for (const fontSize of [16,32]) configurations.push({component, variant, direction, width, fontSize, title:longTitle})
  configurations.push({component, variant, direction, width:320, fontSize:32, title:'Versicherung'})
}
function inside(actual, outer) {
  expect(actual.left).toBeGreaterThanOrEqual(outer.left - .5)
  expect(actual.right).toBeLessThanOrEqual(outer.right + .5)
  expect(actual.top).toBeGreaterThanOrEqual(outer.top - .5)
  expect(actual.bottom).toBeLessThanOrEqual(outer.bottom + .5)
}
function layout(snapshot, direction) {
  expect(snapshot.documentWidth).toBeLessThanOrEqual(snapshot.viewport)
  expect(snapshot.trigger.left).toBeGreaterThanOrEqual(-.5)
  expect(snapshot.trigger.right).toBeLessThanOrEqual(snapshot.viewport + .5)
  expect(snapshot.fragments.length).toBeGreaterThan(0)
  inside(snapshot.label, snapshot.trigger)
  inside(snapshot.frame, snapshot.trigger); inside(snapshot.icon, snapshot.trigger)
  expect(snapshot.icon.width).toBeGreaterThan(0); expect(snapshot.icon.height).toBeGreaterThan(0)
  expect(snapshot.visible).toBe(true); expect(snapshot.indicatorHits).toEqual([true,true,true])
  for (const fragment of snapshot.fragments) {
    inside(fragment, snapshot.trigger)
    if (direction === 'ltr') expect(fragment.right).toBeLessThanOrEqual(snapshot.frame.left + .5)
    else expect(fragment.left).toBeGreaterThanOrEqual(snapshot.frame.right - .5)
  }
}
function openState(snapshot, open) {
  expect(snapshot).toMatchObject({model:open, expanded:String(open), inert:!open, hidden:open ? null : 'true', open, value:'preserved'})
  expect(snapshot.controls).toBe(snapshot.panelId)
}
for (const config of configurations) {
  const {component, variant, direction, width, fontSize, title} = config
  test(`${component} ${variant}: ${direction}, ${width}px, ${fontSize}px text, ${title === longTitle ? 'compound' : 'short'} heading stays visible`, async ({page}) => {
    await page.setViewportSize({width, height:800})
    await page.goto('/tests/browser/disclosure-layout.html')
    await expect(page.locator('body')).toHaveAttribute('data-ready','true')
    await page.evaluate(install, config)
    const read = () => page.evaluate(() => disclosureLayout.snapshot())
    try {
      let snapshot = await read(); layout(snapshot,direction); openState(snapshot,false); expect(snapshot.changes).toEqual([])
      await page.evaluate(() => disclosureLayout.focusBefore()); await page.keyboard.press('Tab')
      snapshot = await read(); expect(snapshot.focus).toBe('first'); expect(snapshot.focused).toBe(true); layout(snapshot,direction); openState(snapshot,false)
      await page.keyboard.press('Space')
      snapshot = await read(); expect(snapshot.focus).toBe('first'); layout(snapshot,direction); openState(snapshot,true)
      const changes = component === 'accordion' ? [['first']] : [true]
      expect(snapshot.changes).toEqual(changes)
      await page.keyboard.press('Tab'); expect((await read()).focus).toBe('input')
      await page.evaluate(() => disclosureLayout.close())
      snapshot = await read(); expect(snapshot.focus).toBe('first'); layout(snapshot,direction); openState(snapshot,false); expect(snapshot.changes).toEqual(changes)
      if (component === 'accordion') { await page.keyboard.press('ArrowDown'); expect((await read()).focus).toBe('second') }
      else { await page.keyboard.press('Tab'); expect((await read()).focus).toBe('after') }
    } finally { await page.evaluate(() => disclosureLayout.dispose()) }
  })
}
