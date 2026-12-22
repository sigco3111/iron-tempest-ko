import {MOUSE_GAIN} from '../src/aim.js'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {chromium,webkit} from 'playwright-core'
import assert from 'node:assert/strict'
import {copyFile,mkdir,mkdtemp,rmdir,unlink} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'

const useWebKit=process.argv.includes('--webkit'),low=process.argv.includes('--low')
const all=process.argv.includes('--all'),noFloat=process.argv.includes('--no-float')
const original=new URL('../Iron-Tempest-Desktop.html',import.meta.url)
const dir=join(tmpdir(),'iron-test')+(useWebKit?'-webkit':'')+(low?'-low':'')+(noFloat?'-no-float':'')
const viewport=low?{width:1280,height:720}:{width:1440,height:900}
await mkdir(dir,{recursive:true})
const browser=useWebKit?await webkit.launch({headless:true}):
  await chromium.launch({channel:'chrome',headless:true})
let isolated
try{
  const page=await browser.newPage({viewport})
  const errors=[],requests=[]
  page.on('pageerror',err=>{errors.push(err.message);console.error(err)})
  page.on('console',entry=>{
    if(entry.type()==='error'||/shader error|invalid_(framebuffer_)?operation|framebuffer.*incomplete|incomplete.*framebuffer|framebuffer is not complete/i.test(entry.text())){
      errors.push(entry.text().slice(0,500));console.error(errors.at(-1))
    }
  })
  await page.route(/^https?:/,route=>{requests.push(route.request().url());return route.abort()})
  if(noFloat)await page.addInitScript(()=>{
    const proto=WebGL2RenderingContext.prototype
    const get=proto.getExtension,list=proto.getSupportedExtensions
    const blocked=name=>/^EXT_color_buffer_(half_)?float$/i.test(name)
    window.floatQueries=[]
    proto.getExtension=function(name){
      if(!blocked(name))return get.call(this,name)
      if(this.canvas.id==='game')window.floatQueries.push(name)
      return null
    }
    proto.getSupportedExtensions=function(){
      return list.call(this)?.filter(name=>!blocked(name))??null
    }
  })
  const checkGL=async()=>{
    if(!noFloat)return
    const error=await page.evaluate(()=>document.querySelector('#game').getContext('webgl2').getError())
    assert.equal(error,0,'WebGL error 0x'+error.toString(16))
  }
  await page.addInitScript(()=>{
    const lock=Element.prototype.requestPointerLock
    if(lock)Element.prototype.requestPointerLock=function(...args){
      const pending=lock.apply(this,args)
      pending?.catch(e=>{window.lockFailure=e.name+' '+e.message})
      return pending
    }
    const create=AudioContext.prototype.createMediaElementSource
    AudioContext.prototype.createMediaElementSource=function(element){
      window.musicElement=element
      window.musicContext=this
      return create.call(this,element)
    }
  })
  const shot=async name=>{
    await page.screenshot({path:dir+'/'+name+'.png',timeout:60000})
    console.log(name)
  }
  const action=key=>page.locator('[data-do="'+key+'"]').click()
  const screen=key=>page.locator('#ui[data-view="'+key+'"]').waitFor({timeout:60000})
  const remaining=count=>page.waitForFunction(n=>{
    const match=document.querySelector('.it-wave')?.textContent.match(/잔여\s*(\d+)\s*대\s*$/)
    return !!match&&Number(match[1])===n
  },count)
  const key=code=>page.keyboard.press(code)
  const frames=count=>page.evaluate(n=>new Promise(resolve=>{
    const start=performance.now(),step=()=>--n?requestAnimationFrame(step):resolve(performance.now()-start)
    requestAnimationFrame(step)
  }),count)
  let game=original
  if(all){
    isolated=await mkdtemp(join(tmpdir(),'iron-offline-'))
    game=pathToFileURL(isolated+'/Iron-Tempest-Desktop.html')
    await copyFile(original,game)
    console.log('isolated HTML',game.href)
  }
  await page.goto(game.href)
  await screen('home')
  await page.waitForLoadState('load')
  await frames(4)
  await shot('menu')
  await action('settings')
  assert.equal(await page.locator('[data-key="mode"][aria-pressed=true]').getAttribute('data-value'),'headphones')
  if(low){
    await page.locator('[data-key="quality"][data-value="low"]').click()
    assert.equal(await page.locator('[data-key="quality"][aria-pressed=true]').getAttribute('data-value'),'low')
  }
  const scopeSlider=page.locator('[data-setting=scopeSensitivity]')
  assert.deepEqual(await scopeSlider.evaluate(el=>[el.min,el.max,el.value]),['0.3','1.5','1'])
  await scopeSlider.press('End')
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('iron-tempest.v1')).options.scopeSensitivity),1.5)
  assert.equal(await page.locator('[data-setting=sensitivity]').inputValue(),'1')
  await scopeSlider.evaluate(el=>{el.value='1';el.dispatchEvent(new Event('input',{bubbles:true}))})
  await shot('settings')
  await page.locator('[data-key="mode"][data-value="speakers"]').click()
  assert.equal(await page.locator('[data-key="mode"][aria-pressed=true]').getAttribute('data-value'),'speakers')
  await page.locator('[data-key="mode"][data-value="headphones"]').click()
  await action('preview')
  await page.waitForFunction(()=>musicElement.currentTime>0&&musicContext.state==='running')
  await key('Escape')
  await page.waitForFunction(()=>musicContext.state==='closed')
  await action('levels')
  assert.equal(await page.locator('[data-do="choose"]').count(),35)
  const firstTitle=await page.locator('.it-summary b').textContent()
  assert.ok(firstTitle.startsWith('01 · '))
  await shot('levels')
  const filter=kind=>page.locator('[data-do=filter][data-value="'+kind+'"]')
  const selectedLevel=page.locator('[data-do=choose][aria-pressed=true]')
  const originalMap=await page.locator('.it-select canvas').evaluate(el=>el.toDataURL())
  await filter('final').press('Enter')
  assert.equal(await filter('final').getAttribute('aria-pressed'),'true')
  assert.deepEqual(await page.locator('[data-do=choose]').evaluateAll(list=>list.map(b=>+b.dataset.value)),[4,9,14,19,24,29,34])
  assert.equal(await selectedLevel.getAttribute('data-value'),'4')
  await page.locator('[data-do=choose][data-value="29"]').press('Space')
  assert.equal(await selectedLevel.locator('span').textContent(),'용강')
  const finaleTitle=await page.locator('.it-summary b').textContent()
  assert.equal(finaleTitle,'30 · '+await selectedLevel.locator('small').textContent())
  const finaleMap=await page.locator('.it-select canvas').evaluate(el=>el.toDataURL())
  assert.notEqual(finaleMap,originalMap)
  await shot('finales')
  await filter('all').click()
  assert.equal(await page.locator('[data-do=choose]').count(),35)
  assert.equal(await selectedLevel.getAttribute('data-value'),'29')
  assert.equal(await page.locator('.it-summary b').textContent(),finaleTitle)
  assert.equal(await page.locator('.it-select canvas').evaluate(el=>el.toDataURL()),finaleMap)
  await page.locator('[data-do=choose][data-value="0"]').click()
  assert.equal(await page.locator('.it-summary b').textContent(),firstTitle)
  await action('deploy')
  await screen('battle')
  await shot('intro')
  if(noFloat){
    const queries=await page.evaluate(()=>window.floatQueries)
    console.log('Game float attachment queries',queries)
    assert.ok(queries.length>0,'No float extension query intercepted from the game')
    const hidden=await page.evaluate(()=>{
      const gl=document.querySelector('#game').getContext('webgl2')
      const names=gl.getSupportedExtensions()
      return ['EXT_color_buffer_float','EXT_color_buffer_half_float'].every(name=>
        !names.includes(name)&&gl.getExtension(name)===null)
    })
    assert.ok(hidden,'Float color attachments should be hidden from both WebGL APIs')
    await checkGL()
  }
  console.log(await page.evaluate(()=>{
    const gl=document.querySelector('#game').getContext('webgl2')
    const ext=gl.getExtension('WEBGL_debug_renderer_info')
    return {renderer:gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER),locked:!!document.pointerLockElement,lockFailure:window.lockFailure}
  }))
  await key('q')
  await frames(3)
  await shot('port')
  await page.mouse.move(710,425)
  await key('q')
  await frames(2)
  const sight=()=>page.locator('.it-sight').evaluate(el=>el.toDataURL())
  const forward=await sight()
  await page.mouse.move(835,425)
  await frames(3)
  assert.ok(await sight()!==forward,'mouse must move the compass')
  await key('q')
  const optics=page.locator('.it-optics')
  const ranging=optics.locator('.it-ranging')
  let lastRange=54
  async function checkOptics(mode){
    await optics.locator('.it-channel strong').filter({hasText:mode}).waitFor()
    await ranging.waitFor()
    assert.equal(await ranging.locator('b').textContent(),'T‑72B3M')
    const text=await ranging.locator('strong').textContent()
    assert.match(text,/^\d+ m$/)
    const metres=Number.parseInt(text,10)
    // The first attacker approaches from 54 m. Even close assaults stop at 24 m.
    assert.ok(metres>=24&&metres<=lastRange,`unexpected approaching target range: ${text}`)
    lastRange=metres
  }
  await page.mouse.down({button:'right'})
  await checkOptics('광학')
  await shot('scope')
  for(const y of [170,670]){
    await page.mouse.move(835,y)
    await ranging.waitFor({state:'hidden'})
    await key('q')
    await checkOptics('광학')
  }
  await key('t')
  await checkOptics('백색 열상')
  await shot('thermal')
  for(const arrow of ['ArrowUp','ArrowDown']){
    await page.keyboard.down(arrow)
    await ranging.waitFor({state:'hidden'})
    await page.keyboard.up(arrow)
    await key('q')
    await checkOptics('백색 열상')
  }
  await page.mouse.up({button:'right'})
  await optics.locator('.it-channel strong').waitFor({state:'hidden'})
  await page.mouse.down({button:'right'})
  await checkOptics('백색 열상')
  await key('t')
  await checkOptics('광학')
  await shot('optical-return')
  await page.keyboard.down('ArrowRight')
  await ranging.waitFor({state:'hidden'})
  await page.keyboard.up('ArrowRight')
  await key('q')
  await checkOptics('광학')
  await page.mouse.up({button:'right'})
  await page.keyboard.down('Tab')
  await page.locator('.it-map.it-big').waitFor()
  await shot('map')
  await page.keyboard.up('Tab')
  await page.locator('.it-map.it-big').waitFor({state:'hidden'})
  await key('q')
  // Fire and flick away in the same task, before another physics step can run.
  await page.locator('#game').evaluate(el=>{
    const mouse=(type,x,dx)=>el.dispatchEvent(new MouseEvent(type,{bubbles:true,clientX:x,clientY:670,movementX:dx}))
    mouse('mousedown',835,0)
    mouse('mouseup',835,0)
    mouse('mousemove',320,-515)
  })
  await shot('fire')
  await remaining(4)
  await shot('hit')
  await checkGL()
  const startTime=await page.evaluate(()=>musicElement.currentTime)
  console.log('10 frames ms',Math.round(await frames(10)))
  await page.waitForFunction(t=>!musicElement.paused&&!musicElement.seeking&&musicElement.currentTime>t+.1,startTime)
  const media=await page.evaluate(()=>({position:musicElement.currentTime,error:musicElement.error?.code??0,state:musicContext.state}))
  console.log('audio',{startTime,...media})
  assert.ok(media.position>startTime&&media.error===0&&media.state==='running')
  await key('p')
  await screen('pause')
  assert.equal(await page.locator('.it-interlude small').textContent(),firstTitle)
  await shot('pause')
  await action('resume')
  await screen('battle')
  await frames(3)
  if(await page.evaluate(()=>!document.pointerLockElement)){
    // Exercise the fallback just before restart so no aim or elapsed time
    // from this check is carried into the photo and outcome scenarios.
    const {width,height}=viewport
    const angle=()=>page.locator('.it-speed small').textContent()
    await page.mouse.move(width*.94,height/2)
    await key('q')
    await page.mouse.move(width-3,height/2)
    await page.locator('.it-speed small').filter({hasText:/차체 좌/}).waitFor()
    const turned=await angle()
    await page.waitForTimeout(700)
    assert.equal(await angle(),turned,'Stationary cursor continued turning')
    await page.keyboard.down('Shift')
    await page.mouse.move(width/2,height/2)
    await page.keyboard.up('Shift')
    await page.waitForTimeout(180)
    assert.equal(await angle(),turned,'Repositioning changed aim')
    await page.mouse.move(width/2+100,height/2)
    await page.waitForFunction(old=>document.querySelector('.it-speed small').textContent!==old,turned)
    await key('q')
    await page.locator('.it-speed small').filter({hasText:'차체 0°'}).waitFor()
    console.log('Unlocked edge stop and Shift reposition',turned)
  }
  await key('p')
  await screen('pause')
  await action('restart')
  await screen('battle')
  await remaining(5)
  // Keep the trigger down across the freeze. A fresh keydown is needed to fire again.
  await page.keyboard.down('Space')
  await page.locator('.it-load b').filter({hasText:/[0-9] s/}).waitFor()
  await key('f')
  await screen('photo')
  assert.ok(await page.evaluate(()=>musicElement.paused&&!document.pointerLockElement))
  const clock=await page.locator('.it-photo time').textContent()
  await page.waitForTimeout(1450)
  await key('f')
  await screen('battle')
  assert.match(await page.locator('.it-load b').textContent(),/[0-9] s/,'reload advanced while frozen')
  await page.keyboard.down('Space')
  await page.waitForTimeout(1500)
  assert.equal(await page.locator('.it-load b').textContent(),'준비','held trigger leaked across photography')
  await page.keyboard.up('Space')
  await page.mouse.down({button:'right'})
  await optics.locator('.it-channel strong').filter({hasText:'광학'}).waitFor()
  assert.equal(await optics.evaluate(el=>el.hidden),false)
  await key('f')
  await page.mouse.up({button:'right'})
  await screen('photo')
  console.log('photo clocks',clock,await page.locator('.it-photo time').textContent())
  await key('Escape')
  await screen('pause')
  await key('f')
  assert.equal(await page.locator('#ui').getAttribute('data-view'),'pause')
  await action('restart')
  await screen('battle')
  await remaining(5)
  if(process.argv.includes('--outcomes')){
    // Use the rendered map only. No access to simulation state or clock.
    await screen('result')
    assert.match(await page.locator('h2').innerText(),/패배/)
    await shot('lost')
    await action('restart')
    await screen('battle')
    const deadline=Date.now()+130000
    while(Date.now()<deadline&&await page.locator('[data-view=battle]').count()){
      const enemy=await page.evaluate(()=>{
        const map=document.querySelector('.it-map canvas')
        if(!map)return
        const a=map.getContext('2d').getImageData(0,0,504,504).data
        const points=[]
        for(let z=0;z<504;z+=2) for(let x=0;x<504;x+=2){
          const i=(z*504+x)*4
          if(a[i]!==255||a[i+1]!==97||a[i+2]!==79)continue
          let p=points.find(p=>Math.hypot(p.x-x,p.z-z)<28)
          if(!p){p={x,z,n:0};points.push(p)}
          p.n++;p.x+=(x-p.x)/p.n;p.z+=(z-p.z)/p.n
        }
        const distance=p=>Math.hypot(p.x-252,396-p.z)
        return points.sort((a,b)=>distance(a)-distance(b))[0]
      })
      if(enemy){
        const angle=Math.atan2(enemy.x-252,396-enemy.z)
        const margin=low?55:110
        const left=angle<0?viewport.width-margin:margin
        await page.mouse.move(left,420)
        await key('q')
        let pixels=Math.round(Math.abs(angle)/MOUSE_GAIN)
        const sweep=viewport.width-2*margin
        while(pixels>0){
          await page.mouse.move(left+Math.sign(angle)*Math.min(sweep,pixels),420)
          pixels-=sweep
          if(pixels>0){
            await page.keyboard.down('Shift')
            await page.mouse.move(left,420)
            await page.keyboard.up('Shift')
          }
        }
        await key('Space')
      }
      await page.waitForTimeout(170)
    }
    await screen('result')
    await shot('result')
    assert.match(await page.locator('h2').innerText(),/승리/)
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('iron-tempest.v1')))
    assert.ok(saved.cleared.includes(0)&&saved.selected===1)
    await action('next')
    await screen('battle')
  }
  const sectors=['port','city','dunes','snow','forest','foundry','tunnel']
  await key('p')
  await screen('pause')
  for(let i=all?1:5;i<35;i+=all?1:5){
    await action('home')
    await action('levels')
    if(i%5===4)await filter('final').click()
    await page.locator('[data-do="choose"][data-value="'+i+'"]').click()
    const title=await page.locator('.it-summary b').textContent()
    assert.ok(title.startsWith(String(i+1).padStart(2,'0')+' · '))
    const total=Number((await page.locator('.it-summary span').textContent()).match(/\d+/)[0])
    await action('deploy')
    await screen('battle')
    await remaining(total)
    await key('q')
    await frames(5)
    if(i%5===0)await shot(sectors[i/5])
    await checkGL()
    await key('p')
    await screen('pause')
    assert.equal(await page.locator('.it-interlude small').textContent(),title)
    console.log('loaded',title)
  }
  await action('home')
  await screen('home')
  assert.deepEqual(errors,[])
  assert.deepEqual(requests,[])
  console.log(all?'35 levels loaded':'7 sectors loaded','Settings, shots, pause, restart OK. No HTTP requests or script/shader errors.')
}finally{
  await browser.close()
  if(isolated){
    await unlink(isolated+'/Iron-Tempest-Desktop.html')
    await rmdir(isolated)
  }
}
