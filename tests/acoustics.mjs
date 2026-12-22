import {tmpdir} from 'node:os'
import {join} from 'node:path'
// Render the game's actual Web Audio graph in an isolated offline context.
// The score is omitted so that changes of musical phrase do not bias the RMS.
import assert from 'node:assert/strict'
import {writeFile,mkdir} from 'node:fs/promises'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {atmosphere} from '../src/conditions.js'

const rate=44100
const wav=process.argv.includes('--wav')
const out=process.env.IRON_ACOUSTICS_DIR||join(tmpdir(),'iron-acoustics')
const zones=['port','city','dunes','snow','forest','foundry','tunnel']

async function measure({theme,x,rate,wav,mode,overlap,wall,event,score,scenario}) {
  const tone=score==='tone'
  const ctx=new OfflineAudioContext(2,rate*(scenario==='front'?11:event?6.5:3),rate)
  let frontAt
  let time=0,seed=173
  Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32)
  // Schedule motion at fixed frame times without advancing the live audio clock.
  let paused=0,resumed=0,points=0,state='suspended'
  globalThis.Audio=score?class{
    paused=true;readyState=4
    get currentTime(){return time+.33}
    set currentTime(_){}
    async play(){this.paused=false}
    pause(){this.paused=true}
    removeAttribute(){}
  }:undefined
  globalThis.AudioContext=class {
    constructor(){
      return new Proxy(ctx,{get(c,k){
        if(k==='currentTime')return time
        if(k==='state')return state
        if(k==='resume')return async()=>{resumed++;state='running'}
        if(k==='suspend')return async()=>{paused++;await Promise.resolve();state='suspended'}
        if(k==='close')return async()=>{}
        if(k==='createPanner')return ()=>{points++;return c.createPanner()}
        if(k==='createBufferSource'&&scenario==='front')return ()=>{
          const src=c.createBufferSource(),start=src.start.bind(src)
          src.start=(at,...args)=>{
            if(Math.abs(src.buffer.duration-1.86)<.001)frontAt??=at
            start(at,...args)
          }
          return src
        }
        if(k==='createMediaElementSource')return ()=>{
          const g=c.createGain()
          if(tone){
            const ref=c.createOscillator()
            ref.frequency.value=400
            ref.connect(g)
            g.gain.value=.08
            ref.start()
          }
          return g
        }
        const value=c[k]
        return typeof value==='function'?value.bind(c):value
      }})
    }
  }
  const a=globalThis.GameSound.createAudio()
  a.setOptions({mode,volume:1,sfx:score?0:1,music:score?1:0})
  a.unlock()
  const grid=Array.from({length:21},()=>Array(21).fill('.'))
  const blocks=grid.map(row=>row.map(()=>0))
  if(wall&&wall!=='blocked'){
    grid[10][11]=wall==='steel'?'S':'B'
    blocks[10][11]=15
  }
  a.scene(theme,{grid,blocks,seed:event?.seed})
  const own=x===0&&!event&&!scenario
  // During event renders, stop scheduling incidental sounds before the
  // distant front starts. The graph continues rendering through the tail.
  for(let frame=0;frame<(scenario==='front'?160:event?59:90);frame++){
    time=frame/30
    if(event)seed=873+frame
    a.update({x:event?event.x-x:0,z:event?.z??0,time:event?event.first+time-.5:time,
      yaw:0,speed:own?1:0,turn:0,threat:score===true?1:0,occlusion:()=>wall==='blocked'?1:0})
    if(frame===17&&event){
      a.pause(true);a.pause(true);a.pause(false)
      await Promise.resolve();await Promise.resolve()
    }
    if(scenario==='overlap'&&frame===27)a.shot(0,0,true)
    if(scenario==='armor'&&[15,36,60].includes(frame)){
      a.impact(frame===36?-2:2,0,'tank')
      a.cue('hit')
    }
    if(scenario==='volley'){
      if([15,40,65].includes(frame))a.shot(0,0,true)
      if(frame===17)a.impact(-13,0,'steel')
      if(frame===42)a.impact(23,0,'tank')
      if(frame===67)a.impact(2,0,'tank')
    }
    if(frame===15&&!event&&!score&&!scenario){
      if(wall==='hole')blocks[10][11]=3
      if(wall==='partial')blocks[10][11]=4
      seed=854
      a.shot(x,0,own)
      if(overlap){
        seed=854
        a.shot(x,0,own)
      }
      seed=873
    }
  }
  const rendered=await ctx.startRendering()
  a.destroy()
  const channels=[rendered.getChannelData(0),rendered.getChannelData(1)]
  const at=.5+Math.abs(x)/343
  function rms(from,to,data=channels){
    const lo=Math.round((from+at)*rate),hi=Math.round((to+at)*rate)
    let energy=0
    for(const ch of data)for(let i=lo;i<hi;i++)energy+=ch[i]*ch[i]
    return +(10*Math.log10(energy/(hi-lo)/data.length)).toFixed(2)
  }
  let peak=0
  for(const ch of channels)for(const value of ch)peak=Math.max(peak,Math.abs(value))
  const result={theme,x,mode,attack:rms(0,.12),tail:rms(.4,1.4),peak:+peak.toFixed(4),
    left:rms(0,.4,[channels[0]]),right:rms(0,.4,[channels[1]])}
  if(event){
    Object.assign(result,{paused,resumed,points,state})
    result.probe=[]
    for(let i=0;i<rate*1.8;i+=16)result.probe.push(channels[1][i])
  }
  if(score)result.onset=channels[0].findIndex(v=>Math.abs(v)>.0001)/rate
  if(tone){
    const start=frontAt??at
    const level=dt=>rms(start-at+dt,start-at+dt+.1)
    result.levels=[level(-.15),level(.3),level(1.65),level(3.8)]
    result.frontAt=frontAt
  }
  if(scenario==='armor')result.strikes=[0,.7,1.5].map(t=>[rms(t,t+.18,[channels[0]]),rms(t,t+.18,[channels[1]])])
  if(wall)result.wall=wall
  if(theme==='dunes'&&own){
    result.probe=[]
    for(let i=Math.round((at+.025)*rate);i<(at+.28)*rate;i+=24)result.probe.push(channels[1][i])
  }
  if(wav){
    const pcm=new Int16Array(rendered.length*2)
    for(let i=0;i<pcm.length;i++)pcm[i]=Math.round(channels[i%2][i>>1]*32767)
    const bytes=new Uint8Array(pcm.buffer)
    let binary=''
    for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192))
    result.audio=btoa(binary)
  }
  return result
}

async function save(name,data,reference){
  const pcm=Buffer.from(data,'base64'),header=Buffer.alloc(44)
  if(reference){
    // Same graph and seed, with the ambient bed subtracted after limiting.
    const bed=Buffer.from(reference,'base64')
    for(let i=0;i<pcm.length;i+=2)pcm.writeInt16LE(pcm.readInt16LE(i)-bed.readInt16LE(i),i)
  }
  header.write('RIFF');header.writeUInt32LE(36+pcm.length,4)
  header.write('WAVEfmt ',8);header.writeUInt32LE(16,16)
  header.writeUInt16LE(1,20);header.writeUInt16LE(2,22)
  header.writeUInt32LE(rate,24);header.writeUInt32LE(rate*4,28)
  header.writeUInt16LE(4,32);header.writeUInt16LE(16,34)
  header.write('data',36);header.writeUInt32LE(pcm.length,40)
  await writeFile(out+'/'+name+'.wav',Buffer.concat([header,pcm]))
}

const offline=!!globalThis.OfflineAudioContext
const {outputFiles:[bundle]}=await build({entryPoints:['src/audio.js'],bundle:true,write:false,
  format:offline?'esm':'iife',globalName:'GameSound',loader:{'.pcm':'binary','.mp3':'empty'}})
let browser,page
try{
  if(offline){
    globalThis.GameSound=await import('data:text/javascript;base64,'+Buffer.from(bundle.contents).toString('base64'))
  }else{
    browser=await chromium.launch({headless:true,channel:'chrome'})
    page=await browser.newPage()
    await page.addScriptTag({content:bundle.text})
  }
  if(wav)await mkdir(out,{recursive:true})
  async function check(theme,x=0,mode='headphones',overlap=false,wall){
    const args={theme,x,mode,rate,wav,overlap,wall}
    const {audio,probe,...metrics}=await (offline?measure(args):page.evaluate(measure,args))
    console.log(JSON.stringify(overlap?{...metrics,overlap}:metrics))
    assert.ok(metrics.peak>0&&metrics.peak<1,'invalid peak')
    if(wav)await save([theme,x,mode].join('-')+(overlap?'-double':'')+(wall?'-'+wall:''),audio)
    return {...metrics,probe}
  }
  const scenes={}
  for(const zone of zones)scenes[zone]=await check(zone)
  assert.ok(Math.abs(scenes.tunnel.attack-scenes.dunes.attack)<2,'direct report diverged')
  assert.ok(scenes.tunnel.tail-scenes.dunes.tail>3,'weak room contrast')
  const left=await check('dunes',-24),right=await check('dunes',24),far=await check('dunes',120)
  assert.ok(left.left>left.right&&right.right>right.left,'reversed image')
  assert.ok(right.attack>far.attack,'distance attenuation')
  assert.ok((await check('tunnel',0,'night')).peak<scenes.tunnel.peak,'night peak')
  await check('port',0,'headphones',true)
  const blocked=await check('dunes',24,'headphones',false,'blocked')
  assert.ok(right.attack>blocked.attack+2,'weak occlusion')
  const dry=scenes.dunes.probe,delta={}
  for(const wall of ['steel','brick','partial','hole']){
    const {probe}=await check('dunes',0,'headphones',false,wall)
    delta[wall]=Math.sqrt(probe.reduce((sum,v,i)=>sum+(v-dry[i])**2,0)/dry.length)
  }
  console.log('Right channel RMS difference from open ground',delta)
  assert.ok(delta.steel>delta.brick&&delta.brick>delta.partial&&delta.partial>.0005,'wall response')
  assert.ok(delta.hole<delta.partial*.1,'destroyed wall still reflects')
  // A city blast 68.6 m to the right must arrive 200 ms after the visual.
  const city=atmosphere('city',1776,0)
  const event={x:city.x,z:city.z,first:-city.age}
  const run=args=>offline?measure(args):page.evaluate(measure,args)
  const args={theme:'city',rate,x:68.6,mode:'headphones'}
  const base=await run({...args,event,wav})
  const live=await run({...args,event:{...event,seed:1776},wav})
  const onset=live.probe.findIndex((v,i)=>Math.abs(v-base.probe[i])>.0001)*16/rate
  console.log('City onset, extra panners, peak',onset,live.points-base.points,live.peak)
  assert.ok(onset>=.697&&onset<.74,'blast propagation')
  assert.equal(live.points-base.points,1)
  assert.equal(live.paused,1);assert.equal(live.resumed,3);assert.equal(live.state,'running')
  assert.ok(live.peak>0&&live.peak<1)
  if(wav)await save('city-blast',live.audio,base.audio)
  for(const theme of zones){
    if(theme==='city')continue
    const seed=431+zones.indexOf(theme)*5*269
    const {kind,x,z,age}=atmosphere(theme,seed,0)
    const params={...args,theme,x:theme==='tunnel'?11:-36,wav}
    const dry=await run({...params,event:{x,z,first:-age}})
    const clip=await run({...params,event:{x,z,first:-age,seed}})
    const energy=clip.probe.reduce((sum,v,i)=>sum+(v-dry.probe[i])**2,0)
    console.log(kind,'peak',clip.peak,'event RMS',Math.sqrt(energy/clip.probe.length))
    assert.ok(clip.peak>0&&clip.peak<1)
    assert.equal(clip.points-dry.points,1)
    assert.ok(energy/clip.probe.length>1e-7,'missing event')
    if(wav)await save(theme+'-'+kind,clip.audio,dry.audio)
  }
  const drums=await run({...args,score:true,wav})
  console.log('Percussion onset, peak',drums.onset,drums.peak)
  const expected=6*30/112-.33
  assert.ok(Math.abs(drums.onset-expected)<.025,'percussion transport')
  assert.ok(drums.peak>.01&&drums.peak<1)
  if(wav)await save('drums',drums.audio)
  // Probe the music bus alone. Zero threat keeps percussion out of the tone.
  const reference=await run({...args,score:'tone',event})
  for(const scenario of ['weather','overlap','front']){
    const clip=await run({...args,score:'tone',scenario,event:scenario==='front'?null:{...event,seed:1776}})
    const change=clip.levels.map((v,i)=>+(v-(scenario==='front'?clip.levels[0]:reference.levels[i])).toFixed(2))
    const [before,early,late,after]=change
    console.log(scenario,'music change dB',change,'arrival',clip.frontAt??.7)
    assert.ok(Math.abs(before-after)<.35,'music did not recover')
    if(scenario==='front'){
      assert.ok(clip.frontAt>2&&before-early>.75&&before-early<2,'distant report duck')
    }else{
      assert.ok(before-late>3&&before-late<6,'weather duck')
      assert.ok(scenario==='overlap'?before-early>10:before-early>3&&before-early<6,'layered duck')
    }
  }
  for(const scenario of ['armor','volley']){
    const clip=await run({...args,x:0,scenario,wav})
    console.log(scenario,'peak',clip.peak,clip.strikes??'')
    assert.ok(clip.peak>.1&&clip.peak<1,'combat peak')
    if(clip.strikes)for(const [i,[l,r]] of clip.strikes.entries()){
      assert.ok(i===1?l>r:r>l,'hull impact bearing')
    }
    if(wav)await save(scenario,clip.audio)
  }
}finally{
  await browser?.close()
}
