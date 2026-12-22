import assert from 'node:assert/strict'
import {basename} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium,webkit} from 'playwright-core'

const args=process.argv.slice(2),useWebKit=args.includes('--webkit')
const files=args.filter(arg=>arg!=='--webkit')
if(!files.length)files.push('Iron-Tempest-Mobile.html')
const round=n=>Number(n.toFixed(3))
const mean=values=>round(values.reduce((a,b)=>a+b,0)/values.length)
function percentile(values,p){
  const sorted=values.slice().sort((a,b)=>a-b)
  const index=(sorted.length-1)*p,lo=Math.floor(index),hi=Math.ceil(index)
  return round(sorted[lo]+(sorted[hi]-sorted[lo])*(index-lo))
}
function summary(rows){
  const intervals=rows.slice(1).map((row,i)=>row.time-rows[i].time)
  assert(intervals.length>0)
  return {frames:rows.length,rafMedianMs:percentile(intervals,.5),rafP95Ms:percentile(intervals,.95),
    callbackMeanMs:mean(rows.map(r=>r.ms)),subDataBytesPerFrame:mean(rows.map(r=>r.bytes)),
    subDataCallsPerFrame:mean(rows.map(r=>r.calls))}
}

function observe(){
  const info=window.perfRun={starts:[],frames:[],thermal:[],loadingMaxGapMs:null}
  const pixel=new Uint8Array(4)
  let thermalTap
  let clicked,executing,loop,current,previousLoadingStart
  document.addEventListener('click',event=>{
    if(event.target.closest('[data-do=start],[data-do=restart]'))clicked=performance.now()
  },true)
  const gl=WebGL2RenderingContext.prototype,upload=gl.bufferSubData
  gl.bufferSubData=function(target,dst,src,offset=0,length=0){
    const result=upload.apply(this,arguments)
    if(current){
      const size=src.BYTES_PER_ELEMENT||1
      current.bytes+=length?length*size:src.byteLength-offset*size
      current.calls++
    }
    return result
  }
  // Identify the game's self-scheduling callback without replacing its clock.
  const raf=window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame=fn=>{
    if(fn===executing&&!loop)loop=fn
    return raf(time=>{
      executing=fn
      const view=fn===loop?document.getElementById('ui')?.dataset.view:undefined
      const active=view==='battle'
      if(active)current={time,bytes:0,calls:0}
      const begin=performance.now()
      try{fn(time)}finally{
        const end=performance.now()
        // Exclude the click-to-first-loading delay, but include the transition into battle.
        if(clicked!==undefined&&!info.starts.length&&(view==='loading'||active)){
          if(previousLoadingStart!==undefined)
            info.loadingMaxGapMs=Math.max(info.loadingMaxGapMs??0,begin-previousLoadingStart)
          previousLoadingStart=begin
        }
        if(active){
          if(thermalTap!==undefined){
            const ctx=document.getElementById('game').getContext('webgl2')
            ctx.readPixels(0,0,1,1,ctx.RGBA,ctx.UNSIGNED_BYTE,pixel)
            const done=performance.now()
            const whiteHot=document.querySelector('.it-optics:not([hidden]) .it-channel strong')?.textContent==='白热'
            info.thermal.push({frameSyncMs:done-begin,pointerSyncMs:done-thermalTap,
              valid:whiteHot&&ctx.getError()===ctx.NO_ERROR&&!ctx.isContextLost()})
            thermalTap=undefined
          }
          current.ms=end-begin
          info.frames.push(current)
          if(clicked!==undefined){
            info.starts.push(end-clicked)
            clicked=undefined
          }
        }
        current=null
        executing=null
      }
    })
  }
  document.addEventListener('pointerdown',e=>{
    if(e.target.closest('[data-touch=fire]'))info.frames=[]
    if(e.target.closest('[data-touch=thermal][aria-pressed=false]'))thermalTap=performance.now()
  },true)
  document.addEventListener('keydown',e=>{
    if(e.code==='ArrowRight'&&!e.repeat)info.frames=[]
  },true)
}

async function measure(file){
  const browser=useWebKit?await webkit.launch({headless:true}):await chromium.launch({channel:'chrome',headless:true})
  try{
    // WebKit offline emulation also blocks file: navigation. Both engines abort HTTP(S) below.
    const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:3,
      hasTouch:true,isMobile:true,offline:!useWebKit})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.route(/^https?:/,route=>{errors.push('external request');return route.abort()})
    await page.addInitScript(observe)
    await page.goto(pathToFileURL(file).href)
    const action=key=>page.locator('[data-do='+key+']').tap()
    const touch=key=>page.locator('[data-touch='+key+']').tap()
    const started=n=>page.waitForFunction(n=>perfRun.starts.length>=n,n)
    const sample=async()=>{
      await page.waitForFunction(()=>perfRun.frames.length>=48)
      return summary(await page.evaluate(()=>perfRun.frames.slice(0,48)))
    }
    assert.match(await page.locator('.it-mission strong').textContent(),/^01/)
    await action('settings')
    await page.locator('[data-key=quality][data-value=high]').tap()
    await action('back')
    await action('start')
    await started(1)
    await touch('center')
    await page.waitForFunction(()=>perfRun.frames.length>=12)
    await page.evaluate(()=>{perfRun.frames=[]})
    const idle=await sample()
    await touch('fire')
    const shot=await sample()
    await page.waitForFunction(()=>document.querySelector('.it-wave')?.textContent.includes('剩 4 辆'))
    await page.keyboard.down('ArrowRight')
    const turn=await sample()
    await page.keyboard.up('ArrowRight')
    assert.notEqual(await page.locator('[data-touch=center] small').textContent(),'正前')
    for(let i=0;i<2;i++){
      await touch(i?'thermal':'zoom')
      await page.waitForFunction(()=>document.querySelector('.it-optics:not([hidden]) .it-channel strong')?.textContent==='光学')
      const start=await page.evaluate(()=>perfRun.frames.at(-1).time)
      await page.waitForFunction(t=>perfRun.frames.at(-1).time-t>=200,start)
      await touch('thermal')
      await page.waitForFunction(i=>perfRun.thermal.length>i,i)
    }
    await touch('zoom')
    const thermal=(await page.evaluate(()=>perfRun.thermal)).map(({valid,frameSyncMs,pointerSyncMs})=>{
      assert(valid,'Expected white-hot HUD and a valid WebGL readback')
      return {frameSyncMs:round(frameSyncMs),pointerSyncMs:round(pointerSyncMs)}
    })
    for(let i=0;i<3;i++){
      await action('pause')
      await action('restart')
      await started(i+2)
    }
    const {starts,pixels,loadingMaxGapMs}=await page.evaluate(()=>({starts:perfRun.starts,loadingMaxGapMs:perfRun.loadingMaxGapMs,
      pixels:[document.querySelector('#game').width,document.querySelector('#game').height]}))
    assert.deepEqual(errors,[])
    console.log(JSON.stringify({file:basename(file),browser:useWebKit?'webkit':'chrome',version:browser.version(),
      viewport:[390,844],dpr:3,quality:'high',pixels,startMs:round(starts[0]),
      loadingMaxGapMs:loadingMaxGapMs===null?null:round(loadingMaxGapMs),
      retryMs:starts.slice(1).map(round),retryMedianMs:percentile(starts.slice(1),.5),
      idle,shot,turn,thermal},null,2))
  }finally{await browser.close()}
}
for(const file of files)await measure(file)
