# @palmui/disclosure

Accordion state helpers and a native Collapsible binding with ARIA, inert panels, focus restoration and explicit cleanup. Supply a root, a native button, and a panel with a unique id using the Palm disclosure classes; import `@palmui/disclosure/styles.css` after tokens and styles. The binding does not construct markup or override application rendering. The Vue adapter retains animated panel markup and controlled model ownership.

```ts
import { mountCollapsible, updateAccordion } from '@palmui/disclosure'
const binding = mountCollapsible(root, trigger, panel, { onChange: console.log })
binding.setOpen(true)
binding.destroy()
```

CSS migrated from palmui/palmui.github.io@cba3db0224656edaecef0737e84bd1f5fa418e2e. Run `npm test`.
