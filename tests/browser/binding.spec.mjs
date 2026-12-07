import {test,expect} from '@playwright/test'
test.beforeEach(async({page})=>{await page.goto('/tests/browser/fixture.html');await expect(page.locator('body')).toHaveAttribute('data-ready','true')})
test('accordion coordinates aria state, inertness, focus, disabled controls and cleanup',async({page})=>{
  const general=page.getByRole('button',{name:'general'}),history=page.getByRole('button',{name:'history'})
  await expect(general).toHaveAttribute('aria-expanded','true')
  await expect(page.getByRole('textbox',{name:'general setting'})).toBeVisible()
  await general.focus();await page.keyboard.press('ArrowDown');await expect(history).toBeFocused()
  await page.keyboard.press('Enter');await expect(history).toHaveAttribute('aria-expanded','true')
  await expect(general).toHaveAttribute('aria-expanded','false')
  expect(await page.locator('#general-panel').evaluate(el=>el.inert)).toBe(true)
  await page.getByRole('textbox',{name:'history setting'}).focus()
  await page.evaluate(()=>accordion.setOpen(['general']));await expect(history).toBeFocused()
  await expect(general).toHaveAttribute('aria-expanded','true')
  expect(await page.evaluate(()=>changes)).toEqual([['history']])
  await page.evaluate(()=>{accordion.destroy();accordion.destroy()})
  await history.click();await expect(history).toHaveAttribute('aria-expanded','false')
})

test('accordion publishes a coherent group and avoids stale callbacks after reentrant focus',async({page})=>{
  const root=page.locator('#root'),general=page.getByRole('button',{name:'general'}),history=page.getByRole('button',{name:'history'})
  await page.getByRole('textbox',{name:'general setting'}).focus()
  await page.evaluate(()=>{
    document.querySelector('#general button').addEventListener('focus',()=>{
      if(document.querySelector('#history button').getAttribute('aria-expanded')!=='true')throw new Error('Accordion not reconciled')
      accordion.setOpen(['general'])
    },{once:true})
    document.querySelector('#history button').click()
  })
  await expect(general).toHaveAttribute('aria-expanded','true')
  await expect(history).toHaveAttribute('aria-expanded','false')
  expect(await page.evaluate(()=>changes)).toEqual([])
})
test('accordion ignores prevented synthetic clicks and inherited disabled state',async({page})=>{
  await page.evaluate(()=>{
    const button=document.querySelector('#history button')
    button.addEventListener('click',event=>event.preventDefault(),{once:true,capture:true})
    button.click()
    const fieldset=document.createElement('fieldset'),section=document.getElementById('history')
    section.before(fieldset);fieldset.append(section);fieldset.disabled=true
    button.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}))
  })
  await expect(page.getByRole('button',{name:'general'})).toHaveAttribute('aria-expanded','true')
  expect(await page.evaluate(()=>changes)).toEqual([])
})
