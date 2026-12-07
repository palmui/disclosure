# @palmui/disclosure

Accordion state helpers and native Accordion and Collapsible bindings with ARIA, inert panels, focus restoration and explicit cleanup. Supply a root, a native button, and a panel with a unique id using the Palm disclosure classes; import `@palmui/disclosure/styles.css` after tokens and styles. The binding does not construct markup or override application rendering. The Vue adapter retains animated panel markup and controlled model ownership.

```ts
import { mountCollapsible, updateAccordion } from '@palmui/disclosure'
const binding = mountCollapsible(root, trigger, panel, { onChange: console.log })
binding.setOpen(true)
binding.destroy()
```

CSS migrated from palmui/palmui.github.io@cba3db0224656edaecef0737e84bd1f5fa418e2e. Run `npm test`.

## Native accordion

`mountAccordion(root, sections, { open: ['general'], multiple: false, onChange })` accepts a fixed list of `{ value, root, trigger, panel }` records for existing Palm markup. Triggers must be native buttons, panel IDs unique, and section roots nonnested within the group. Disabled buttons are skipped. `setOpen()` changes the state without calling `onChange`; `destroy()` removes listeners and leaves the rendered state intact. Use a separate binding for each nested accordion.

A section can belong to only one live binding. Accordion reconciles all section attributes before focus restoration and change notifications, ignores canceled clicks and inherited disabled state, and suppresses notifications superseded by reentrant authoritative updates. When closing a focused panel with a disabled trigger, focus moves to an enabled group trigger or the programmatically focusable host.

### Swap panel

`swapPanelOrder(swapped)` returns a stable, immutable order for the two slots and their central action. `mountSwapPanel({root,first,action,second,trigger}, options)` binds existing elements, preserves the controls and their state, supports silent `setSwapped()` / `update()`, and emits `onChange` for user actions. It respects reduced motion and restores focus after DOM moves. `destroy()` releases listeners and animations without removing the supplied elements. Load `@palmui/disclosure/swap-panel.css` or the aggregate styles.
