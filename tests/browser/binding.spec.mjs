import {test,expect} from './coverage-fixture.mjs'
test.beforeEach(async({page})=>{await page.goto('/tests/browser/fixture.html');await expect(page.locator('body')).toHaveAttribute('data-ready','true')})
test('accordion coordinates aria state, inertness, focus, disabled controls and cleanup',async({page})=>{
  const general=page.getByRole('button',{name:'general'}),history=page.getByRole('button',{name:'history'})
  await expect(general).toHaveAttribute('aria-expanded','true')
  await expect(general).toHaveAttribute('aria-controls','general-panel')
  await expect(history).toHaveAttribute('aria-expanded','false')
  await expect(page.getByRole('button',{name:'security'})).toBeDisabled()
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
  await expect(general).toHaveAttribute('aria-expanded','true')
  expect(await page.evaluate(()=>({open:accordion.open,changes}))).toEqual({open:['general'],changes:[['history']]})
})

test('accordion publishes a coherent group and avoids stale callbacks after reentrant focus',async({page})=>{
  const general=page.getByRole('button',{name:'general'}),history=page.getByRole('button',{name:'history'})
  const editor=page.getByRole('textbox',{name:'general setting'})
  await editor.focus();await expect(editor).toBeFocused()
  const observations=await page.evaluate(()=>{
    const seen=[]
    document.querySelector('#general button').addEventListener('focus',()=>{
      seen.push({open:accordion.open,
        expanded:['general','history'].map(id=>document.querySelector('#'+id+' button').getAttribute('aria-expanded')),
        inert:['general','history'].map(id=>document.getElementById(id+'-panel').inert)})
      accordion.setOpen(['general'])
    },{once:true})
    document.querySelector('#history button').click()
    return seen
  })
  expect(observations).toEqual([{open:['history'],expanded:['false','true'],inert:[true,false]}])
  await expect(general).toHaveAttribute('aria-expanded','true')
  await expect(history).toHaveAttribute('aria-expanded','false')
  expect(await page.evaluate(()=>({open:accordion.open,changes}))).toEqual({open:['general'],changes:[]})
  await history.click()
  await expect(history).toHaveAttribute('aria-expanded','true')
  expect(await page.evaluate(()=>({open:accordion.open,changes}))).toEqual({open:['history'],changes:[['history']]})
})
test('accordion ignores prevented synthetic clicks and inherited disabled state',async({page})=>{
  const general=page.getByRole('button',{name:'general'}),history=page.getByRole('button',{name:'history'})
  const read=()=>page.evaluate(()=>({open:accordion.open,changes}))
  expect(await history.evaluate(button=>{
    button.addEventListener('click',event=>event.preventDefault(),{once:true,capture:true})
    return button.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}))
  })).toBe(false)
  await expect(general).toHaveAttribute('aria-expanded','true')
  await expect(history).toHaveAttribute('aria-expanded','false')
  expect(await read()).toEqual({open:['general'],changes:[]})
  await page.evaluate(()=>{
    const fieldset=document.createElement('fieldset'),section=document.getElementById('history')
    section.before(fieldset);fieldset.append(section);fieldset.disabled=true
  })
  await expect(history).toBeDisabled()
  expect(await history.evaluate(button=>button.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true})))).toBe(true)
  await expect(general).toHaveAttribute('aria-expanded','true')
  await expect(history).toHaveAttribute('aria-expanded','false')
  expect(await read()).toEqual({open:['general'],changes:[]})
  await page.evaluate(()=>{document.getElementById('history').closest('fieldset').disabled=false})
  await history.click()
  await expect(history).toHaveAttribute('aria-expanded','true')
  expect(await read()).toEqual({open:['history'],changes:[['history']]})
})

for (const mode of ['open','closed']) {
 test('disclosure and swap preserve focus in '+mode+' nested shadow roots',async({page})=>{
  const result=await page.evaluate(async mode=>{
   const {mountCollapsible,mountAccordion,mountSwapPanel}=await import('/dist/index.js');
   const outer=document.createElement('div');document.body.prepend(outer);
   const inner=document.createElement('div');outer.attachShadow({mode:'closed'}).append(inner);
   const tree=inner.attachShadow({mode}),sibling=document.createElement('button');tree.append(sibling);
   function section(id){
    const root=document.createElement('div'),trigger=document.createElement('button'),panel=document.createElement('div'),input=document.createElement('input');
    panel.id=id;trigger.textContent=id;panel.append(input);root.append(trigger,panel);
    return {root,trigger,panel,input,value:id};
   }
   const a=section('a'),b=section('b'),group=document.createElement('div');group.append(a.root,b.root);tree.append(group);
   const c=section('c');tree.append(c.root);
   const swap=document.createElement('div'),first=document.createElement('div'),second=document.createElement('div'),action=document.createElement('div'),trigger=document.createElement('button'),input=document.createElement('input');
   input.value='retained';second.append(input);action.append(trigger);swap.append(first,action,second);tree.append(swap);
   const collapsible=mountCollapsible(c.root,c.trigger,c.panel,{open:true}),accordion=mountAccordion(group,[a,b],{open:['a']}),binding=mountSwapPanel({root:swap,first,action,second,trigger},{animate:false});
   try{
    c.input.focus();collapsible.setOpen(false);const collapsed=tree.activeElement===c.trigger&&c.panel.inert;
    a.input.focus();accordion.setOpen(['b']);const switched=tree.activeElement===a.trigger&&a.panel.inert&&!b.panel.inert;
    b.input.focus();b.trigger.disabled=true;accordion.setOpen([]);const fallback=tree.activeElement===a.trigger;
    input.focus();binding.setSwapped(true);const swapped=tree.activeElement===input&&swap.firstElementChild===second&&input.value==='retained';
    sibling.focus();binding.setSwapped(false);collapsible.setOpen(true);collapsible.setOpen(false);const untouched=tree.activeElement===sibling;
    return {collapsed,switched,fallback,swapped,untouched};
   }finally{binding.destroy();accordion.destroy();collapsible.destroy();outer.remove();}
  },mode);
  expect(result).toEqual({collapsed:true,switched:true,fallback:true,swapped:true,untouched:true});
 });
}
