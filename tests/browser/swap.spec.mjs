import {test,expect} from '@playwright/test';
test.beforeEach(async({page})=>{await page.goto('/tests/browser/swap.html');await expect(page.locator('body')).toHaveAttribute('data-ready','true');});
test('swap preserves control identity, values, focus and silent external updates',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  const second=page.getByRole('textbox',{name:'Second'}),first=page.getByRole('textbox',{name:'First'}),button=page.getByRole('button',{name:'Swap'});
  await second.fill('234');await second.focus();
  await second.evaluate(node=>node.dataset.identity='stable');
  await page.evaluate(()=>window.api.binding.setSwapped(true));
  await expect(second).toBeFocused();await expect(second).toHaveValue('234');await expect(second).toHaveAttribute('data-identity','stable');
  expect(await page.locator('#root').evaluate(node=>Array.from(node.children,child=>child.id))).toEqual(['second','action','first']);
  expect(await page.evaluate(()=>window.api.events)).toEqual([]);
  await button.focus();await page.keyboard.press('Space');await expect(button).toHaveAttribute('aria-pressed','false');
  await expect(button).toBeFocused();await expect(first).toHaveValue('100');
  expect(await page.evaluate(()=>window.api.events)).toEqual([false]);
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
