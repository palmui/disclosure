export type SwapPanelPart = 'first' | 'action' | 'second';
const normal = Object.freeze(['first','action','second'] as const);
const swapped = Object.freeze(['second','action','first'] as const);
export function swapPanelOrder(value: boolean): readonly SwapPanelPart[] { return value ? swapped : normal; }
