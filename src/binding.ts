import { nextDisclosureIndex, openValues, updateAccordion } from './model.js'

export interface CollapsibleBinding {
  readonly open: boolean
  setOpen(open: boolean): void
  destroy(): void
}
export interface CollapsibleOptions {
  open?: boolean
  onChange?: (open: boolean) => void
}
/** Bind pre-rendered Palm disclosure markup. Programmatic changes do not emit onChange. */
export function mountCollapsible(root: HTMLElement, trigger: HTMLButtonElement, panel: HTMLElement, options: CollapsibleOptions = {}): CollapsibleBinding {
  if (!root.contains(trigger) || !root.contains(panel) || !panel.id) throw new TypeError('Expected a disclosure trigger and identified panel inside root')
  if (trigger === panel || panel.contains(trigger) || trigger.contains(panel)) throw new TypeError('Trigger and panel must be separate elements')
  trigger.type = 'button'
  let open = options.open ?? trigger.getAttribute('aria-expanded') === 'true'
  let destroyed = false
  function render() {
    if (!open && panel.contains(panel.ownerDocument.activeElement)) trigger.focus({ preventScroll: true })
    root.toggleAttribute('data-open', open)
    trigger.setAttribute('aria-expanded', String(open))
    trigger.setAttribute('aria-controls', panel.id)
    panel.inert = !open
    if (open) panel.removeAttribute('aria-hidden')
    else panel.setAttribute('aria-hidden', 'true')
  }
  function setOpen(value: boolean) { if (destroyed || value === open) return; open = value; render() }
  function click() { if (trigger.disabled || destroyed) return; setOpen(!open); options.onChange?.(open) }
  render()
  trigger.addEventListener('click', click)
  return { get open() { return open }, setOpen, destroy() { if (destroyed) return; destroyed = true; trigger.removeEventListener('click', click) } }
}

export interface AccordionSection {
  readonly value: string
  readonly root: HTMLElement
  readonly trigger: HTMLButtonElement
  readonly panel: HTMLElement
}
export interface AccordionOptions {
  readonly open?: readonly string[]
  readonly multiple?: boolean
  readonly onChange?: (open: readonly string[]) => void
}
export interface AccordionBinding {
  readonly open: readonly string[]
  setOpen(open: readonly string[]): void
  destroy(): void
}
/** Bind a fixed set of existing sections. Remount to change section membership. */
export function mountAccordion(root: HTMLElement, sections: readonly AccordionSection[], options: AccordionOptions = {}): AccordionBinding {
  const items = [...sections]
  const ids = new Set<string>(), values = new Set<string>(), roots = new Set<HTMLElement>()
  for (const section of items) {
    const {value, root: host, trigger, panel} = section
    if (values.has(value) || roots.has(host) || host === root || !root.contains(host) ||
        !host.contains(trigger) || !host.contains(panel) || !panel.id || ids.has(panel.id) ||
        trigger === panel || panel.contains(trigger) || trigger.contains(panel)) throw new TypeError('Invalid or duplicate accordion section')
    values.add(value); roots.add(host); ids.add(panel.id)
  }
  for (const section of items) for (const other of items) {
    if (section !== other && section.root.contains(other.root)) throw new TypeError('Accordion sections must not contain each other')
  }
  const multiple = options.multiple ?? false
  let open = [...openValues(items, options.open ?? items.filter(s => s.trigger.getAttribute('aria-expanded') === 'true').map(s=>s.value), multiple)]
  let destroyed = false
  const bindings: CollapsibleBinding[] = []
  function apply(next: readonly string[]) {
    if (destroyed) return
    open = [...openValues(items, next, multiple)]
    for (const [index, section] of items.entries()) bindings[index]?.setOpen(open.includes(section.value))
  }
  for (const section of items) {
    bindings.push(mountCollapsible(section.root, section.trigger, section.panel, {
      open: open.includes(section.value),
      onChange(expanded) {
        const state = items.map(s => ({ value: s.value, disabled: s.trigger.disabled }))
        const next = updateAccordion(state, open, section.value, expanded, multiple)
        apply(next)
        options.onChange?.([...open])
      },
    }))
  }
  function keyboard(event: KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const enabled = items.filter(s => !s.trigger.disabled)
    const index = enabled.findIndex(s=>s.trigger === event.target)
    const next = nextDisclosureIndex(enabled.length, index, event.key)
    if (next === undefined) return
    event.preventDefault()
    enabled[next]?.trigger.focus()
  }
  root.addEventListener('keydown', keyboard)
  return {
    get open() { return [...open] },
    setOpen: apply,
    destroy() {
      if (destroyed) return
      destroyed = true
      root.removeEventListener('keydown', keyboard)
      for (const binding of bindings) binding.destroy()
    },
  }
}
