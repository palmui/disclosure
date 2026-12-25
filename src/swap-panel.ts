import { swapPanelOrder, type SwapPanelPart } from './swap-panel-model.js';

export interface SwapPanelElements {
  root: HTMLElement;
  first: HTMLElement;
  action: HTMLElement;
  second: HTMLElement;
  trigger: HTMLButtonElement;
}
export interface SwapPanelOptions {
  swapped?: boolean | undefined;
  disabled?: boolean | undefined;
  animate?: boolean | undefined;
  onChange?: ((swapped:boolean)=>void) | undefined;
}
export interface SwapPanelBinding {
  readonly swapped: boolean;
  update(options: Partial<SwapPanelOptions>): void;
  setSwapped(swapped:boolean):void;
  destroy():void;
}
const roots=new WeakMap<HTMLElement,()=>void>();

function composedParent(element:Element):Element|null {
  if(element.assignedSlot)return element.assignedSlot;
  if(element.parentElement)return element.parentElement;
  const tree=element.getRootNode();
  return 'host' in tree?(tree as ShadowRoot).host:null;
}

/** Do not recover a displaced control over a newer focus in an enclosing tree. */
function canRestoreFocus(root:HTMLElement):boolean {
  if(!root.isConnected)return false;
  const document=root.ownerDocument;
  let tree=root.getRootNode() as Document|ShadowRoot;
  for(;;){
    const active=tree.activeElement;
    if(active&&active!==document.body&&active!==document.documentElement)return false;
    if(!('host' in tree))return true;
    tree=tree.host.getRootNode() as Document|ShadowRoot;
  }
}

/** Recover local translation units from viewport geometry for axis-aligned scales. */
function motionScale(root:HTMLElement,view:Window&typeof globalThis):{x:number;y:number}|undefined {
  let x=1,y=1;
  for(let element:Element|null=root;element;element=composedParent(element)){
    const style=view.getComputedStyle(element);
    // These boxes do not participate in CSS transforms.
    if(style.display==='contents'||style.display==='inline')continue;
    // Keep the existing viewport-delta behavior for non-axis-aligned geometry.
    // Rotation, skew, perspective and CSS zoom are not part of this FLIP contract.
    if((style.rotate&&style.rotate!=='none')||(style.perspective&&style.perspective!=='none'))return {x:1,y:1};
    if(style.transform&&style.transform!=='none'){
      if(typeof view.DOMMatrixReadOnly!=='function')return {x:1,y:1};
      const matrix=new view.DOMMatrixReadOnly(style.transform);
      if(!matrix.is2D||matrix.b!==0||matrix.c!==0)return {x:1,y:1};
      x*=matrix.a;y*=matrix.d;
    }
    if(style.scale&&style.scale!=='none'){
      const factors=style.scale.split(/\s+/).map(value=>value.endsWith('%')?Number(value.slice(0,-1))/100:Number(value));
      const sx=factors[0]??1,sy=factors[1]??sx;
      x*=sx;y*=sy;
    }
  }
  // A collapsed transform has no usable inverse. Commit layout without motion.
  return Number.isFinite(x)&&Number.isFinite(y)&&x!==0&&y!==0?{x,y}:undefined;
}

/** Coordinate the caller's existing nodes without replacing their controls or state. */
export function mountSwapPanel(elements:SwapPanelElements,initial:SwapPanelOptions={}):SwapPanelBinding {
  const {root,first,action,second,trigger}=elements;
  const nodes:Record<SwapPanelPart,HTMLElement>={first,action,second};
  const parts=[first,action,second],unique=new Set(parts);
  if(roots.has(root)||unique.size!==3||root.children.length!==3||parts.some(node=>node.parentElement!==root)||trigger.tagName!=='BUTTON'||!action.contains(trigger)||trigger===action)throw new TypeError('Expected three distinct direct panel children and a separate native action button');
  let options={...initial},swapped=options.swapped??root.hasAttribute('data-swapped'),disabled=options.disabled??trigger.disabled,destroyed=false,revision=0;
  const animations=new Map<HTMLElement,Animation>();
  const document=root.ownerDocument,view=document.defaultView;
  const preference=view?.matchMedia?.('(prefers-reduced-motion: reduce)');
  function cancelAnimations(){for(const animation of animations.values())animation.cancel();animations.clear();}
  function canAnimate(){return (options.animate??true)&&!preference?.matches&&typeof first.animate==='function';}
  function preferenceChanged(){if(preference?.matches)cancelAnimations();}
  function duration(value:string){
    const match=/^([\d.]+)(ms|s)$/.exec(value.trim());
    return match?Math.min(5000,Number(match[1])*(match[2]==='s'?1000:1)):200;
  }
  function attributes(ticket:number){
    if(reconcileIfSuperseded(ticket))return false;
    root.toggleAttribute('data-swapped',swapped);
    if(reconcileIfSuperseded(ticket))return false;
    root.toggleAttribute('data-animate',options.animate??true);
    if(reconcileIfSuperseded(ticket))return false;
    trigger.type='button';
    if(reconcileIfSuperseded(ticket))return false;
    trigger.disabled=disabled;
    if(reconcileIfSuperseded(ticket))return false;
    trigger.setAttribute('aria-pressed',String(swapped));
    return !reconcileIfSuperseded(ticket);
  }
  function reconcile(){reorder(false);}
  // Native DOM writes may dispatch focus/blur or custom-element callbacks
  // synchronously. A completed write must never leave the latest owner with
  // the previous revision's DOM order.
  function reconcileIfSuperseded(ticket:number){
    const owner=roots.get(root);
    if(owner&&owner!==reconcile){owner();return true;}
    if(destroyed)return true;
    if(ticket!==revision){reconcile();return true;}
    return false;
  }
  function reorder(motion:boolean){
    const ticket=revision;
    const tree=root.getRootNode() as Document|ShadowRoot;
    const focus=tree.activeElement;
    const restore=root.contains(focus)&&focus!==null&&typeof (focus as HTMLElement).focus==='function';
    const order=swapPanelOrder(swapped).map(key=>nodes[key]);
    const changes=order.some((node,index)=>root.children[index]!==node);
    if(!changes){if(attributes(ticket)&&!canAnimate())cancelAnimations();return;}
    const animate=motion&&canAnimate();
    const before=animate?new Map(parts.map(node=>[node,node.getBoundingClientRect()])):undefined;
    cancelAnimations();
    if(attributes(ticket))for(const [index,node] of order.entries()){
      const current=root.children[index];
      if(current!==node){
        root.insertBefore(node,current??null);
        if(reconcileIfSuperseded(ticket))break;
      }
    }
    if(!destroyed&&restore&&root.contains(focus)&&canRestoreFocus(root))(focus as HTMLElement).focus({preventScroll:true});
    if(!before||destroyed||ticket!==revision||!canAnimate())return;
    const style=view?.getComputedStyle(root);
    const ms=duration(style?.getPropertyValue('--palm-motion-duration-normal')??'');
    const easing=style?.getPropertyValue('--palm-motion-easing-standard').trim()||'ease';
    if(!(ms>0))return;
    const scale=view?motionScale(root,view):{x:1,y:1};
    if(!scale)return;
    for(const node of parts){
      const previous=before.get(node)!,next=node.getBoundingClientRect();
      const dx=previous.x-next.x,dy=previous.y-next.y;
      if(Math.abs(dx)<.1&&Math.abs(dy)<.1)continue;
      const x=dx/scale.x,y=dy/scale.y;
      if(!Number.isFinite(x)||!Number.isFinite(y))continue;
      try{
        const animation=node.animate([{transform:'translate('+x+'px,'+y+'px)'},{transform:'translate(0,0)'}],{duration:ms,easing});
        animation.id='palm-ui-swap-panel';
        animations.set(node,animation);
        const release=()=>{if(animations.get(node)===animation)animations.delete(node);};
        animation.onfinish=release;animation.oncancel=release;
      }catch{/* Unsupported easing or animation API: the DOM order remains correct. */}
    }
  }
  function apply(next:boolean){
    if(destroyed||next===swapped)return;
    swapped=next;const ticket=++revision;reorder(true);return ticket;
  }
  function click(event:MouseEvent){
    if(destroyed||event.defaultPrevented||trigger.matches(':disabled'))return;
    const ticket=apply(!swapped);
    if(!destroyed&&ticket===revision)options.onChange?.(swapped);
  }
  roots.set(root,reconcile);try{reorder(false);trigger.addEventListener('click',click);preference?.addEventListener('change',preferenceChanged);}catch(error){trigger.removeEventListener('click',click);preference?.removeEventListener('change',preferenceChanged);cancelAnimations();roots.delete(root);throw error;}
  return {
    get swapped(){return swapped;},
    update(next){
      if(destroyed)return;
      options={...options,...next};
      if('disabled' in next)disabled=next.disabled??false;
      if('swapped' in next&&next.swapped!==undefined&&next.swapped!==swapped)apply(next.swapped);
      else{const ticket=revision;if(attributes(ticket)&&!canAnimate())cancelAnimations();}
    },
    setSwapped(next){apply(next);},
    destroy(){if(destroyed)return;destroyed=true;preference?.removeEventListener('change',preferenceChanged);cancelAnimations();trigger.removeEventListener('click',click);roots.delete(root);},
  };
}
