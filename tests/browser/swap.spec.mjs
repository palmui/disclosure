import {test,expect} from './coverage-fixture.mjs';
test.beforeEach(async({page})=>{await page.goto('/tests/browser/swap.html');await expect(page.locator('body')).toHaveAttribute('data-ready','true');});
test('swap preserves control identity, values, focus and silent external updates',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  const second=page.getByRole('textbox',{name:'Second'}),first=page.getByRole('textbox',{name:'First'}),button=page.getByRole('button',{name:'Swap'});
  await second.fill('234');await second.focus();
  const original=await page.evaluateHandle(()=>({first:document.querySelector('#first input'),second:document.querySelector('#second input'),trigger:document.querySelector('#action button')}));
  const controlsUnchanged=()=>page.evaluate(({first,second,trigger})=>first===document.querySelector('#first input')&&second===document.querySelector('#second input')&&trigger===document.querySelector('#action button'),original);
  await page.evaluate(()=>window.api.binding.setSwapped(true));
  await expect(second).toBeFocused();await expect(second).toHaveValue('234');expect(await controlsUnchanged()).toBe(true);
  expect(await page.locator('#root').evaluate(node=>Array.from(node.children,child=>child.id))).toEqual(['second','action','first']);
  expect(await page.evaluate(()=>window.api.events)).toEqual([]);
  await button.focus();await page.keyboard.press('Space');await expect(button).toHaveAttribute('aria-pressed','false');
  await expect(button).toBeFocused();await expect(first).toHaveValue('100');await expect(second).toHaveValue('234');
  expect(await controlsUnchanged()).toBe(true);
  expect(await page.evaluate(()=>window.api.events)).toEqual([false]);
  await original.dispose();
});
test('disabled and destroyed controls cannot emit; duplicate mounting is rejected',async({page})=>{
  const button=page.getByRole('button',{name:'Swap'});
  await page.evaluate(()=>window.api.binding.update({disabled:true}));
  await expect(button).toBeDisabled();
  await button.evaluate(node=>node.click());expect(await page.evaluate(()=>window.api.events)).toEqual([]);
  expect(await page.evaluate(()=>{try{window.api.mountSwapPanel(window.api.elements);return false;}catch{return true;}})).toBe(true);
  await page.evaluate(()=>{window.api.binding.update({disabled:false});window.api.binding.destroy();window.api.binding.destroy();});
  await button.click();expect(await page.evaluate(()=>window.api.events)).toEqual([]);
  await expect(page.getByRole('textbox',{name:'First'})).toHaveValue('100');
});

test('changing reduced motion cancels active swap animation but preserves application animations',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.evaluate(()=>{
    document.getElementById('root').style.setProperty('--palm-motion-duration-normal','5s');
    window.api.binding.setSwapped(true);
    const animation=document.getElementById('first').animate([{opacity:1},{opacity:.9}],{duration:5000});
    animation.id='external';
  });
  const root=page.locator('#root');
  await expect.poll(()=>root.evaluate(el=>el.getAnimations({subtree:true}).some(a=>a.id==='palm-ui-swap-panel'))).toBe(true);
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect.poll(()=>root.evaluate(el=>el.getAnimations({subtree:true}).map(a=>a.id))).toEqual(['external']);
  expect(await root.evaluate(el=>Array.from(el.children,child=>child.id))).toEqual(['second','action','first']);
  await page.evaluate(()=>window.api.binding.setSwapped(false));
  expect(await root.evaluate(el=>el.getAnimations({subtree:true}).map(a=>a.id))).toEqual(['external']);
  await page.evaluate(()=>window.api.binding.destroy());
  expect(await root.evaluate(el=>el.getAnimations({subtree:true}).map(a=>a.id))).toEqual(['external']);
});
