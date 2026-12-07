export interface DisclosureItem { readonly value: string; readonly disabled?: boolean | undefined }
export function openValues(items: readonly DisclosureItem[], values: readonly string[], multiple = false): Set<string> {
  const known = new Set(items.map(item => item.value))
  const open = [...new Set(values.filter(value => known.has(value)))]
  return new Set(multiple ? open : open.slice(0, 1))
}
export function updateAccordion(items: readonly DisclosureItem[], values: readonly string[], value: string, open: boolean, multiple = false): string[] {
  const next = openValues(items, values, multiple)
  const item = items.find(item => item.value === value)
  if (!item || item.disabled) return [...next]
  if (open) { if (!multiple) next.clear(); next.add(value) }
  else next.delete(value)
  return [...next]
}
export function nextDisclosureIndex(count: number, index: number, key: string): number | undefined {
  if (!Number.isSafeInteger(count) || count <= 0 || !Number.isInteger(index) || index < 0 || index >= count) return undefined
  switch (key) {
    case 'Home': return 0
    case 'End': return count - 1
    case 'ArrowDown': return (index + 1) % count
    case 'ArrowUp': return (index - 1 + count) % count
    default: return undefined
  }
}
