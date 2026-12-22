import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {chromium,webkit} from 'playwright-core'

const file=new URL('../Iron-Tempest-Mobile.html',import.meta.url)
const html=await readFile(file)
const menu=html.indexOf('<script id="engine">')
const battle=html.indexOf('<script>ironPack.put("storm.mp3"')
assert(menu>0&&menu<=600000&&battle>menu&&battle<=3700000&&html.length<10000000)
let response
const server=createServer((_,res)=>{
  response=res
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':html.length})
  res.write(html.subarray(0,menu))
})
const useWebKit=process.argv.includes('--webkit')
const browser=useWebKit?await webkit.launch({headless:true}):
  await chromium.launch({channel:'chrome',headless:true})
async function multiTouch(page,tap){
  const cdp=await page.context().newCDPSession(page)
  const send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
  const center=(selector,id)=>page.evaluate(({selector,id})=>{
    const r=document.querySelector(selector).getBoundingClientRect()
    return {id,x:r.left+r.width/2,y:r.top+r.height/2}
  },{selector,id})
  const ready=()=>document.querySelector('.it-load b')?.textContent==='준비'
  await page.waitForFunction(ready)
  const stick=await center('[data-touch=stick]',1),fire=await center('[data-touch=fire]',2)
  const hud=()=>({
    speed:parseInt(document.querySelector('.it-speed span').textContent,10),
    bearing:document.querySelector('[data-touch=center] small').textContent,
    gun:document.querySelector('.it-load b').textContent
  })
  const before=await page.evaluate(hud)
  assert.equal(before.speed,0)
  assert.equal(before.bearing,'정면')
  await send('touchStart',stick,fire)
  await send('touchMove',stick,{...fire,x:fire.x-3})
  await page.waitForFunction(()=>parseFloat(document.querySelector('.it-load b').textContent)>0)
  assert.equal((await page.evaluate(hud)).bearing,'정면')
  // Only the first 4 px of the entire fire gesture are ignored.
  await send('touchMove',stick,{...fire,x:fire.x-45})
  await page.waitForFunction(()=>document.querySelector('[data-touch=center] small').textContent==='우 7°')
  await send('touchMove',{...stick,y:stick.y-52},{...fire,x:fire.x-90})
  await page.waitForFunction(()=>parseInt(document.querySelector('.it-speed span').textContent,10)>0&&
    document.querySelector('[data-touch=center] small').textContent!=='정면'&&
    parseFloat(document.querySelector('.it-load b').textContent)>0)
  const moving=await page.evaluate(hud)
  assert.equal(moving.bearing,'우 15°')
  await send('touchCancel')
  // A stuck trigger fires again in the very simulation step that clears reload.
  await page.waitForFunction(ready)
  await page.waitForFunction(()=>parseInt(document.querySelector('.it-speed span').textContent,10)===0)
  const stopped=await page.evaluate(hud)
  assert.equal(stopped.gun,'준비')
  assert.equal(stopped.bearing,moving.bearing)
  assert.equal(await page.locator('[data-touch].held').count(),0)
  console.log('two fingers and cancel',moving,stopped)

  const aim=await center('#game',3)
  // Keep the stick pressed independently while the aiming finger lifts to fire.
  await page.mouse.move(stick.x,stick.y)
  await page.mouse.down()
  let touching=false
  try{
    await send('touchStart',aim)
    touching=true
    // Free aiming responds immediately, including movements below 4 px.
    await send('touchMove',{...aim,x:aim.x-3})
    await page.waitForFunction(()=>document.querySelector('[data-touch=center] small').textContent==='우 16°')
    await page.mouse.move(stick.x+52,stick.y)
    await send('touchMove',{...aim,x:aim.x+90,y:aim.y-40})
    const waitBearing=degrees=>page.waitForFunction(min=>{
      const text=document.querySelector('[data-touch=center] small').textContent
      return Number(text.match(/^우 (\d+)°$/)?.[1])>=min
    },degrees,{timeout:3000})
    await waitBearing(20)
    await send('touchEnd')
    touching=false
    const lifted=(await page.evaluate(hud)).bearing
    await waitBearing(parseInt(lifted.slice(1),10)+20)
    console.log('hull turning after aim release',lifted,(await page.evaluate(hud)).bearing)
  }finally{
    await page.mouse.up()
    if(touching)await send('touchCancel')
  }
  assert.equal(await page.locator('[data-touch].held').count(),0)
  // Start beside the stick, drive out of the zone and lift over the pause button.
  const zone=await page.locator('.it-drive').boundingBox()
  const disc=await page.locator('[data-touch=stick]').boundingBox()
  const edge=disc.x+disc.width
  const outside={id:6,x:(edge+zone.x+zone.width)/2,y:stick.y}
  assert.ok(outside.x>edge&&outside.y>zone.y&&outside.y<zone.y+zone.height)
  await send('touchStart',outside)
  const base=await center('[data-touch=stick].held',outside.id)
  const knob=await center('[data-touch=stick] i',outside.id)
  assert.ok(Math.hypot(knob.x-base.x,knob.y-base.y)<1,'outside press must start neutral')
  assert.equal((await page.evaluate(hud)).speed,0)
  await send('touchMove',{...outside,y:zone.y/2})
  await page.waitForFunction(()=>parseInt(document.querySelector('.it-speed span').textContent,10)>0)
  // Browser controls can resize a visible page and briefly take focus mid-drive.
  assert.equal(await page.evaluate(()=>{
    for(const type of ['resize','blur','focus'])window.dispatchEvent(new Event(type))
    return document.hidden
  }),false)
  assert.equal(await page.locator('#ui[data-view=battle] [data-touch=stick].held').count(),1)
  // Reverse with the same finger to rule out coasting after a lost gesture.
  await send('touchMove',{...outside,y:outside.y+disc.height/3})
  await page.waitForFunction(()=>parseInt(document.querySelector('.it-speed span').textContent,10)<0)
  await send('touchMove',await center('[data-do=pause]',outside.id))
  await send('touchEnd')
  await page.waitForFunction(()=>document.querySelector('#ui[data-view=battle]')&&
    parseInt(document.querySelector('.it-speed span').textContent,10)===0)
  assert.equal(await page.locator('[data-touch=stick].held').count(),0)
  await tap('pause')
  await page.waitForSelector('#ui[data-view=pause]')
  console.log('outside-stick drive, release over pause and deliberate pause')
  await tap('enterPhoto')
  const read=()=>({distance:parseFloat(document.querySelector('.it-orbit').textContent),scale:visualViewport.scale})
  const photo=await page.evaluate(read)
  const mid=await center('#game',3),left={...mid,x:mid.x-50},right={...mid,id:4,x:mid.x+50}
  await send('touchStart',left,right)
  await send('touchMove',{...left,x:left.x-50},{...right,x:right.x+50})
  await send('touchEnd')
  await page.waitForFunction(d=>parseFloat(document.querySelector('.it-orbit').textContent)<d-4,photo.distance)
  const zoomed=await page.evaluate(read)
  assert.equal(zoomed.scale,photo.scale)
  await tap('leavePhoto')
  await page.waitForFunction(()=>document.querySelector('#ui[data-view=battle]')&&window.ctx.state==='running'&&!track.paused)
  const point=await center('[data-touch=fire]',5)
  await send('touchStart',point)
  await send('touchEnd')
  await page.waitForFunction(()=>parseFloat(document.querySelector('.it-load b').textContent)>0)
  console.log('photo pinch and resumed fire',photo,zoomed)
  await cdp.detach()
}

try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
  const errors=[],requests=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('request',req=>{if(/^https?:/.test(req.url())&&!req.isNavigationRequest())requests.push(req.url())})
  await page.addInitScript(()=>{
    const create=AudioContext.prototype.createMediaElementSource
    AudioContext.prototype.createMediaElementSource=function(track){
      window.track=track
      window.ctx=this
      return create.call(this,track)
    }
  })
  if(!useWebKit)await page.addInitScript(()=>{
    window.fullscreenAttempts=0
    Element.prototype.requestFullscreen=async()=>{
      window.fullscreenAttempts++
      throw new DOMException('Denied by test','NotAllowedError')
    }
  })
  await page.goto('http://127.0.0.1:'+server.address().port,{waitUntil:'commit'})
  const touch=async selector=>{
    const [x,y]=await page.evaluate(selector=>{
      const r=document.querySelector(selector).getBoundingClientRect()
      return [r.left+r.width/2,r.top+r.height/2]
    },selector)
    await page.touchscreen.tap(x,y)
  }
  const tap=name=>touch('[data-do="'+name+'"]')
  await page.waitForFunction(()=>document.querySelector('[data-do="start"]'))
  assert.equal(await page.evaluate(()=>typeof window.ironEngine),'undefined')
  await tap('guide')
  await tap('back')
  await tap('levels')
  assert.equal(await page.evaluate(()=>document.querySelectorAll('[data-do=choose]').length),35)
  await tap('back')
  await tap('start')
  if(!useWebKit){
    assert.equal(await page.evaluate(()=>window.fullscreenAttempts),1)
    await tap('home')
    await tap('start')
    assert.equal(await page.evaluate(()=>window.fullscreenAttempts),1)
  }
  await touch('.it-range i')
  await touch('.it-training button')
  assert.match(await page.evaluate(()=>document.querySelector('.it-tip').textContent),/^명중/)
  assert.equal(await page.evaluate(()=>document.readyState),'loading')
  console.log('guide, 35 levels and range hit before engine',menu)
  await page.evaluate(()=>{
    window.samples=[]
    ironPack.wait('port',1,value=>samples.push(value)).then(()=>window.ready=true)
  })
  response.write(html.subarray(menu,battle))
  await page.waitForFunction(()=>window.ready&&window.ctx?.state==='running'&&document.querySelector('#ui[data-view=battle]'))
  const progress=await page.evaluate(()=>samples)
  assert(progress[0]===0&&progress.at(-1)===1&&progress.some(p=>p>0&&p<1))
  await page.waitForFunction(()=>document.querySelector('.it-wave')?.textContent.includes('잔여 5 대'))
  if(!useWebKit){
    const cdp=await page.context().newCDPSession(page)
    const drag=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
    // Move the first tank 80 CSS pixels left of center, then tap its visible hull.
    await drag('touchStart',{x:195,y:422})
    await drag('touchMove',{x:275,y:422})
    await drag('touchEnd')
    const bearing=page.locator('[data-touch=center] small')
    await bearing.filter({hasText:'좌 8°'}).waitFor()
    await page.touchscreen.tap(114,430)
    await bearing.filter({hasText:'정면'}).waitFor()
    await touch('[data-touch=zoom]')
    const range=page.locator('.it-ranging')
    await range.waitFor()
    assert.equal(await page.locator('.it-load b').textContent(),'준비')
    console.log('tap reacquired visible tank without firing')
    await drag('touchStart',{x:195,y:422})
    await drag('touchMove',{x:195,y:220})
    await drag('touchEnd')
    await range.waitFor({state:'hidden'})
    await touch('[data-touch=center]')
    await range.waitFor()
    await touch('[data-touch=zoom]')
    await cdp.detach()
  }
  await touch('[data-touch=fire]')
  await page.waitForFunction(()=>document.querySelector('.it-wave')?.textContent.includes('잔여 4 대'))
  assert.equal(await page.evaluate(()=>document.readyState),'loading')
  console.log('live battle and first kill before score',battle)
  response.end(html.subarray(battle))
  await page.waitForFunction(()=>window.track?.duration>205&&!track.paused&&track.currentTime>0)
  console.log('score',await page.evaluate(()=>track.duration))
  const fillsViewport=({width,height})=>{
    const game=document.querySelector('#game'),ui=document.querySelector('#ui')
    return ui.dataset.view==='battle'&&innerWidth===width&&innerHeight===height&&
      [game,ui,document.documentElement].every(el=>el.clientWidth===width&&el.clientHeight===height)&&
      document.documentElement.scrollWidth===width&&document.documentElement.scrollHeight===height&&
      Math.abs(game.width/game.height-width/height)<.01
  }
  await page.waitForFunction(fillsViewport,{width:390,height:844})
  const landscape={width:844,height:390}
  await page.setViewportSize(landscape)
  await page.waitForFunction(fillsViewport,landscape)
  console.log('battle viewport 390x844 -> 844x390')
  if(!useWebKit){
    assert.equal(await page.evaluate(()=>window.fullscreenAttempts),1)
    console.log('fullscreen denied once across two starts')
    await multiTouch(page,tap)
  }
  const canLose=await page.evaluate(()=>{
    window.lossExtension=document.querySelector('#game').getContext('webgl2').getExtension('WEBGL_lose_context')
    if(!window.lossExtension)return false
    window.lossExtension.loseContext()
    return true
  })
  if(canLose){
    await page.waitForSelector('#ui[data-view=recovering]')
    await page.evaluate(()=>window.lossExtension.restoreContext())
    await page.waitForSelector('#ui[data-view=pause]')
    await tap('resume')
    await page.waitForSelector('#ui[data-view=battle]')
    await touch('[data-touch=thermal]')
    await page.waitForFunction(()=>document.querySelector('.it-channel strong')?.textContent==='백색 열상')
    // Read after the game draws the next frame, before presentation clears the back buffer.
    const {lost,error,range}=await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>{
      const gl=document.querySelector('#game').getContext('webgl2'),pixels=new Uint8Array(40*40*4)
      gl.readPixels(gl.drawingBufferWidth>>1,gl.drawingBufferHeight>>1,40,40,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      resolve({lost:gl.isContextLost(),error:gl.getError(),range:new Set(pixels).size})
    })))
    assert.equal(lost,false)
    assert.equal(error,0)
    assert(range>5,'empty thermal frame after WebGL recovery')
    console.log('WebGL restored, resumed battle and thermal readback',range)
  }else console.log('skip WebGL recovery: WEBGL_lose_context unavailable')
  await page.goto(file.href)
  const assets=[...new Set([...html.toString().matchAll(/ironPack\.put\("([^"]+)"/g)].map(m=>m[1]))]
  const counts=await page.evaluate(async names=>{
    for(const theme of ['port','city','dunes','snow','forest','foundry','tunnel']){
      for(const stage of [1,5])await ironPack.wait(theme,stage)
    }
    const images=names.filter(n=>n.endsWith('.webp')),fx=names.filter(n=>n.endsWith('.pcm'))
    for(const name of images){
      const img=new Image()
      img.src=ironPack.image(name)
      await img.decode()
    }
    return [images.length,fx.filter(name=>ironPack.sound(name).duration>0).length]
  },assets)
  assert.deepEqual(counts,[37,14])
  await page.setContent(html.subarray(0,menu).toString())
  assert.equal(await page.evaluate(()=>ironPack.wait('port',1).then(()=>false,()=>true)),true)
  console.log('incomplete pack rejected')
  assert.deepEqual(errors,[])
  assert.deepEqual(requests,[])
  console.log('offline decode',counts,'external requests',requests.length)
}finally{
  await browser.close()
  server.close()
}
