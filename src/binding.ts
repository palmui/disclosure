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
