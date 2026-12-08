# Palm UI Disclosure

Native Accordion, Collapsible and SwapPanel bindings for existing DOM. Supports keyboard focus, ARIA state, inert panels and cleanup without taking ownership of application markup.

## Setup

Source-package documentation for 0.1.0; registry availability is not assumed. Obtain compatible source-built archives of tokens, styles, disclosure; the [gallery bootstrap](https://github.com/palmui/palmui.github.io/blob/main/scripts/bootstrap.mjs) records a pinned dependency set and packaging order. Install the matching archives in the consumer application. For styled DOM controls, import:

```ts
import '@palmui/tokens/palm.css';
import '@palmui/styles/index.css';
import '@palmui/disclosure/styles.css';
```

## Usage

Provide a root, a native button and a panel with a unique ID, using the Palm disclosure classes.

```ts
import { mountCollapsible } from '@palmui/disclosure';

// The root, trigger and panel are existing elements in your application.
const binding = mountCollapsible(root, trigger, panel, { onChange: console.log });
binding.setOpen(true); // silent programmatic change
// On teardown: binding.destroy();
```

## API overview

### Accordion

`mountAccordion(root, sections, { open: ['general'], multiple: false, onChange })` accepts a fixed list of `{ value, root, trigger, panel }` records for existing Palm markup. Triggers must be native buttons, panel IDs unique, and section roots nonnested within the group. Disabled buttons are skipped. `setOpen()` changes the state without calling `onChange`; `destroy()` removes listeners and leaves the rendered state intact. Use a separate binding for each nested accordion.

A section can belong to only one live binding. Canceled clicks and inherited disabled states do not activate sections. Superseded user notifications are suppressed. When closing a focused panel with a disabled trigger, focus moves to an enabled group trigger or the programmatically focusable host.

### SwapPanel

`swapPanelOrder(swapped)` returns a stable, immutable order for the two slots and their central action. `mountSwapPanel({root,first,action,second,trigger}, options)` binds existing elements, preserves the controls and their state, supports silent `setSwapped()` / `update()`, and emits `onChange` for user actions. It respects reduced motion and restores focus after DOM moves. `destroy()` releases listeners and animations without removing the supplied elements. Load `@palmui/disclosure/swap-panel.css` or the aggregate styles.

## Component guides

[disclosure](https://github.com/palmui/palmui.github.io/blob/main/docs/components/disclosure.md) · [swap panel](https://github.com/palmui/palmui.github.io/blob/main/docs/components/swap-panel.md). [Vue adapter](https://github.com/palmui/vue/tree/main/packages/disclosure). The gallery uses pinned dependencies; its examples are not a complete reference for every source revision.

MIT — [license](LICENSE).
