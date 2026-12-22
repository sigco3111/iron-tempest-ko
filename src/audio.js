import score from './audio-assets/storm.mp3'
import cannonPCM from './audio-assets/cannon.pcm'
import distantPCM from './audio-assets/distant.pcm'
import rubblePCM from './audio-assets/bricks.pcm'
import enginePCM from './audio-assets/engine.pcm'
import thunderPCM from './audio-assets/thunder.pcm'
import snowPCM from './audio-assets/snow.pcm'
import leavesPCM from './audio-assets/leaves.pcm'
import gustPCM from './audio-assets/gust.pcm'
import steamPCM from './audio-assets/steam.pcm'
import ricochetPCM from './audio-assets/ricochet.pcm'
import clangPCM from './audio-assets/clang.pcm'
import platePCM from './audio-assets/plate.pcm'
import leverPCM from './audio-assets/lever.pcm'
import slidePCM from './audio-assets/slide.pcm'
import {atmosphere} from './conditions.js'

const pack=(typeof __MOBILE__!=='undefined'&&__MOBILE__)||(typeof __ONLINE__!=='undefined'&&__ONLINE__)?window.ironPack:null
const weatherClips={port:thunderPCM,snow:snowPCM,forest:leavesPCM,dunes:gustPCM,foundry:steamPCM}

// Reflection time, wet level, wind centre, high bed, high bed level.
const rooms = {
  port:    [1.85, .25, 210, 3900, .071],
  city:    [2.1,  .39, 120, 1200, .026],
  dunes:   [.48,  .09, 360, 1800, .048],
  snow:    [2.8,  .20, 480, 2700, .013],
  forest:  [.86,  .18, 230, 2300, .042],
  foundry: [2.35, .43,  85, 4900, .038],
  tunnel:  [3.45, .61,  65,  560, .043],
}
// Zero-based eight-bar phrase, then the late gun resonance (Hz, seconds, gain).
const acoustics = {
  port:    [3,  72, 1.46, .068],
  city:    [2,  89, 1.19, .076],
  dunes:   [7,  68,  .61, .022],
  snow:    [5,  54, 2.18, .062],
  forest:  [6,  79,  .85, .038],
  foundry: [9, 113, 1.31, .097],
  tunnel:  [8,  61, 2.72, .108],
}
// WaveShaper clamps its input to ±1. Map ±4 into that domain first and
// restore unity gain in the curve below the knee, independently per channel.
const safetyCurve=Float32Array.from({length:8193},(_,i)=>{
  const v=(i-4096)/1024, magnitude=Math.abs(v)
  return magnitude<=.8?v:Math.sign(v)*(.8+.14*Math.tanh((magnitude-.8)/.14))
})
const random = (a,b) => a + Math.random()*(b-a)
const clamp = v => Math.min(1, Math.max(0,v))

export function createAudio() {
  const opts = {mode:'headphones', volume:.8, music:.6, sfx:.9}
  let cannon,distant,rubble,engineBed,battlefield,weatherBed
  let ricochet,clang,plate,lever,rail,weatherDuck,frontDuck,hitIndex=0
  let ctx, master, limiter, sfx, music, duck, track, noise, reverb, wet
  let motor, tracks, drive, mechanical, wind, air, theme='port', paused=false, dead=false
  let nextFront=0, nextDetail=0, nextTrack=0, nextAlarm=0, lastSpatial=-1
  const engines=new Map()
  let passed=new WeakSet()
  let nextDrop=0
  let lastCycle=-1,lastBeat=-1
  let listener={x:0,z:0,yaw:0}, voices=[]
  const gain = (out,v=1) => {
    const g=ctx.createGain()
    g.gain.value=v
    g.connect(out)
    return g
  }
  const smooth = (param,v,time=.045) => param.setTargetAtTime(v,ctx.currentTime,time)
  function filter(out,type,hz,q=.7) {
    const f=ctx.createBiquadFilter()
    f.type=type
    f.frequency.value=hz
    f.Q.value=q
    f.connect(out)
    return f
  }
  function setOptions(o={}) {
    Object.assign(opts,o)
    if (!ctx) return
    const night=opts.mode==='night'
    smooth(master.gain, paused ? 0 : opts.volume*(night ? .62 : 1))
    smooth(music.gain,opts.music*.46)
    smooth(sfx.gain,opts.sfx)
    limiter.threshold.value=night?-26:-10
    limiter.ratio.value=night?12:6
    for(const v of voices) v.pan.panningModel=opts.mode==='speakers'?'equalpower':'HRTF'
  }
  function buffer(seconds,channels=1) {
    const b=ctx.createBuffer(channels,Math.ceil(ctx.sampleRate*seconds),ctx.sampleRate)
    for(let k=0;k<channels;k++) {
      const a=b.getChannelData(k)
      for(let i=0;i<a.length;i++) a[i]=random(-1,1)
    }
    return b
  }
  function pcm(bytes) {
    if(pack)return pack.sound(bytes)
    const b=ctx.createBuffer(1,bytes.byteLength/2,32000)
    const data=b.getChannelData(0), view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
    for(let i=0;i<data.length;i++) data[i]=view.getInt16(2*i,true)/32768
    return b
  }
  function sample(buffer,out,t,level,repeat=false) {
    const source=ctx.createBufferSource()
    source.buffer=buffer
    source.loop=repeat
    source.connect(gain(out,level))
    source.start(t)
    return source
  }
  function loop(out,hz,vol,shape='sine',pan=0) {
    const p=ctx.createStereoPanner()
    p.pan.value=pan
    p.connect(out)
    const g=gain(p,vol)
    let source, freq
    if(shape==='noise') {
      source=ctx.createBufferSource()
      source.buffer=noise
      source.loop=true
      const f=filter(g,'bandpass',hz,.8)
      freq=f.frequency
      source.connect(f)
      source.start(0,random(0,3))
    } else {
      source=ctx.createOscillator()
      source.type=shape
      freq=source.frequency
      freq.value=hz
      source.connect(g)
      source.start()
    }
    return {freq,level:g.gain,source}
  }
  function enterScore() {
    // Metadata may arrive before or after the main loop picks the level.
    if(track?.readyState>=1) track.currentTime=acoustics[theme][0]*8*4*60/112
  }
  function unlock() {
    if(dead) return
    if(!ctx) {
      const Engine=globalThis.AudioContext || globalThis.webkitAudioContext
      if(!Engine) return
      const active=pack?.take()
      ctx=active?.ctx||new Engine({latencyHint:'interactive'})
      master=gain(ctx.destination,0)
      limiter=ctx.createDynamicsCompressor()
      limiter.attack.value=.003
      limiter.release.value=.23
      const safety=ctx.createWaveShaper()
      safety.curve=safetyCurve
      safety.connect(master)
      limiter.connect(gain(safety,.25))
      sfx=gain(limiter,opts.sfx)
      music=gain(limiter,0)
      weatherDuck=gain(music)
      frontDuck=gain(weatherDuck)
      duck=gain(frontDuck)
      noise=buffer(4)
      cannon=pcm(cannonPCM)
      distant=pcm(distantPCM)
      rubble=pcm(rubblePCM)
      ricochet=pcm(ricochetPCM)
      clang=pcm(clangPCM)
      plate=pcm(platePCM)
      lever=pcm(leverPCM)
      rail=pcm(slidePCM)
      wet=gain(sfx)
      reverb=ctx.createConvolver()
      reverb.connect(wet)
      mechanical=gain(sfx)
      drive=gain(mechanical,0)
      engineBed=sample(pcm(enginePCM),drive,0,.129,true)
      motor=[loop(drive,36,.049,'triangle'),loop(drive,72,.026),loop(drive,290,.003),loop(drive,108,.15,'noise')]
      tracks=loop(drive,780,0,'noise')
      wind=loop(sfx,160,.07,'noise',-.24)
      air=loop(sfx,2700,.03,'noise',.22)
      scene(theme,battlefield)
      setOptions()
      if(globalThis.Audio) {
        track=active?.track||new Audio(pack?undefined:score)
        if(pack)pack.score().then(src=>{
          if(dead)return
          track.loop=true
          track.src=src
          if(!paused)track.play().catch(()=>{})
        }).catch(console.error)
        else track.loop=true
        track.onloadedmetadata=enterScore
        ctx.createMediaElementSource(track).connect(duck)
      }
    }
    if(!paused)ctx.resume().catch(()=>{})
    if(!paused && track?.paused) track.play().catch(()=>{})
  }
  function fadeVehicles() {
    smooth(drive.gain,0)
    smooth(wind.level,.084,.21)
    for(const engine of engines.values()) engine.stop()
    engines.clear()
  }
  function scene(name,map) {
    battlefield=map
    lastCycle=lastBeat=-1
    const previous=theme
    theme=rooms[name]?name:'port'
    if(previous!==theme) enterScore()
    if(!ctx) return
    weatherBed=map?.seed!=null&&weatherClips[theme]?pcm(weatherClips[theme]):null
    for(const bus of [weatherDuck,frontDuck]){
      bus.gain.cancelScheduledValues(ctx.currentTime)
      bus.gain.setValueAtTime(1,ctx.currentTime)
    }
    fadeVehicles()
    passed=new WeakSet()
    for(const v of voices){v.pan.disconnect();v.f.disconnect()}
    voices=[]
    const [decay,send,low,high,level]=rooms[theme]
    const ir=buffer(decay,2)
    for(let k=0;k<2;k++) {
      const a=ir.getChannelData(k)
      let last=0
      for(let i=0;i<a.length;i++) {
        last=.62*last+.38*a[i]
        a[i]=i<ctx.sampleRate*.021?0:last*Math.exp(-6*i/a.length)
      }
    }
    reverb.buffer=ir
    wet.gain.value=send
    smooth(wind.freq,low)
    smooth(air.freq,high)
    smooth(air.level,level*.57)
    nextFront=ctx.currentTime+random(2,5)
    nextDetail=0
  }
  function spatial(v,initial=false) {
    const dx=v.x-listener.x, dz=v.z-listener.z
    const dist=Math.hypot(dx,dz), c=Math.cos(listener.yaw), s=Math.sin(listener.yaw)
    // Keep camera rotation responsive without tracing every wall on each frame.
    if(!v.far && ctx.currentTime>=v.nextTrace) {
      v.block=clamp(listener.occlusion?.(v.x,v.z) || 0)
      v.nextTrace=ctx.currentTime+.15
    }
    // A broad outdoor event also reaches the listener above nearby cover.
    const block=v.block*(v.diffuse ? .56 : 1)
    const set=(p,n)=>{if(initial) p.value=n
      else smooth(p,n,.024)}
    set(v.pan.positionX,c*dx+s*dz)
    set(v.pan.positionZ,-s*dx+c*dz)
    set(v.f.frequency,Math.max(230,15500/(1+dist*(v.diffuse ? .037 : .066))*(1-block*.89)))
    set(v.g.gain,v.scale*(1-.65*block)/Math.pow(1+dist/18,v.diffuse ? .51 : .64))
  }
  function point(x,z,scale=1,far=false,diffuse=false) {
    const pan=ctx.createPanner()
    pan.panningModel=opts.mode==='speakers'?'equalpower':'HRTF'
    pan.rolloffFactor=0
    pan.connect(sfx)
    pan.connect(reverb)
    const f=filter(pan,'lowpass',12000)
    const g=gain(f)
    const t=ctx.currentTime+Math.hypot(listener.x-x,listener.z-z)/343
    const v={x,z,pan,g,f,scale,far,diffuse,block:0,nextTrace:0,end:t+4}
    spatial(v,true)
    voices.push(v)
    return {out:g,t,v}
  }
  // One swept partial or filtered burst. Time is the wave's arrival at the listener.
  function voice(out,t,d,hz,to,amp,type='sine',attack=.003,q=.78) {
    const env=gain(out,0), end=t+d
    env.gain.setValueAtTime(0,t)
    env.gain.linearRampToValueAtTime(amp,t+attack)
    env.gain.exponentialRampToValueAtTime(amp*.001,end)
    let src,freq
    if(type==='bandpass'||type==='lowpass') {
      src=ctx.createBufferSource()
      src.buffer=noise
      src.loop=true
      const f=filter(env,type,hz,q)
      src.connect(f)
      freq=f.frequency
      src.start(t,random(0,3))
    } else {
      src=ctx.createOscillator()
      src.type=type
      src.connect(env)
      freq=src.frequency
      src.start(t)
    }
    freq.setValueAtTime(hz,t)
    freq.exponentialRampToValueAtTime(to,end)
    src.stop(end)
  }
  function dip(depth,duration,bus=duck,t=ctx.currentTime,attack=.013) {
    bus.gain.cancelScheduledValues(t)
    bus.gain.setTargetAtTime(depth,t,attack)
    bus.gain.setTargetAtTime(1,t+duration,.33)
  }
  function blast(out,t,power,pitch,gun=false) {
    const transient=gun?power*.61:power
    voice(out,t,.092,6100,730,transient*.92,'bandpass',.001)
    voice(out,t+.008,.42,1460,120,transient*1.95,'lowpass')
    voice(out,t+.011,.22,137*pitch,42,transient*.61,'triangle')
    voice(out,t+.034,.86,62*pitch,30,power*(gun ? .49 : .60),'sine',.017)
    voice(out,t+.053,1.8,320,50,power*(gun?2.15:2.7),'lowpass',.032)
    voice(out,t+.096,2.6,124,43,power*1.68,'bandpass',.15)
  }
  function bolt(out,t,power) {
    voice(out,t,.13,2400,670,power,'bandpass')
    voice(out,t,.2,285,105,power*.44,'triangle')
    voice(out,t+.036,.19,1210,827,power*.13)
  }
  // Approximate reflection paths in metres. Stagger the return bearings
  // so successive taps come from different sides, even as the turret turns.
  const reflections={
    tunnel:[[23,1.45,.33],[46,-1.7,.33],[89,2.8,.27],[134,-2.9,.21],[203,.96,.14]],
    city:[[42,-1.2,.34],[82,1.8,.24],[145,-2.4,.16]],
    snow:[[103,1.36,.31],[197,-1.9,.26],[281,2.5,.19],[364,-2.8,.12]],
    dunes:[[125,-1.3,.058]],
    foundry:[[30,1.7,.21],[72,-1.8,.14]],
    port:[[66,-1.7,.14]],
  }
  function echo(x,z,own) {
    const dx=x-listener.x,dz=z-listener.z,d=own?0:Math.hypot(dx,dz)
    const angle=own?listener.yaw:Math.atan2(dx,-dz)
    for(const [extra,offset,level] of reflections[theme]||[]) {
      const a=angle+offset, dist=d+extra
      const {out,t}=point(listener.x+dist*Math.sin(a),listener.z-dist*Math.cos(a),
        level*Math.pow(1+extra/18,.48),true)
      // The first two returns preserve the source texture. Later taps
      // carry only diffuse pressure, avoiding a string of duplicate shots.
      if(theme==='city'&&extra<=82){
        sample(cannon,filter(out,'highpass',205),t,extra===42 ? .81 : .51)
      }else if(theme==='snow'&&extra<=197){
        sample(cannon,filter(out,'lowpass',760),t,extra===103 ? .92 : .73)
      }
      voice(out,t,.46,theme==='tunnel'?1660:880,124,1.1,'lowpass',.008)
      voice(out,t+.01,.82,249,53,1.54,'lowpass',.026)
      voice(out,t+.01,.41,86,43,.25,'triangle',.01)
      if(theme==='tunnel'&&extra>40) {
        // Reflected pressure, then the shorter metallic arch resonance.
        voice(out,t+.025,1.63,690,149,.68,'bandpass',.115)
        voice(out,t+.045,1.25,158,139,.103,'sine',.042)
      }else if(theme==='snow') {
        voice(out,t+.03,2.05,410,124,.84,'bandpass',.098)
      }else if(theme==='city') {
        voice(out,t+.03,.68,1290,240,.46,'bandpass',.032)
      }
    }
  }
  // Trace four axis-aligned paths to the first solid 4.5 m quadrant.
  // The mirrored source travels twice the distance to the reflecting face.
  function nearbyWalls() {
    if(!battlefield)return
    const {grid,blocks}=battlefield,{x,z}=listener
    const startX=Math.floor((x+94.5)/4.5),startZ=Math.floor((z+94.5)/4.5)
    const walls=[]
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
      for(let step=1;step<=7;step++){
        const u=startX+dx*step,v=startZ+dz*step
        const row=v>>1,col=u>>1,cell=grid[row]?.[col]
        if(!cell)break
        if(cell!=='S'&&cell!=='B')continue
        const mask=blocks[row][col]
        if(cell==='B'&&!(mask&(1<<((u&1)+2*(v&1)))))continue
        const d=dx?dx*((u+(dx<0?1:0))*4.5-94.5-x):dz*((v+(dz<0?1:0))*4.5-94.5-z)
        const strength=cell==='S' ? .265 : mask===15 ? .177 : .098
        walls.push({dx,dz,d,strength,cutoff:cell==='S'?4100:1550})
        break
      }
    }
    walls.sort((a,b)=>b.strength/(8+b.d)-a.strength/(8+a.d))
    for(const w of walls.slice(0,2)){
      const p=point(x+2*w.d*w.dx,z+2*w.d*w.dz,w.strength,true)
      sample(cannon,filter(p.out,'lowpass',w.cutoff),p.t,1)
    }
  }
  function shot(x,z,isPlayer) {
    if(!ctx||paused) return
    const {out,t}=isPlayer?{out:gain(sfx),t:ctx.currentTime}:point(x,z)
    if(isPlayer) {
      out.connect(reverb)
      nearbyWalls()
      dip(.32,.32)
      dip(.38,.55,mechanical)
      voice(out,t+.017,.48,403,292,.073)
      voice(out,t+.022,.63,186,156,.091)
      // Let the breech ring into the room, then return under load.
      voice(out,t+.045,.97,730,350,.18,'bandpass',.023,3.1)
      voice(out,t+.076,1.34,209,175,.16,'bandpass',.042,4.6)
      const slide=t+random(.279,.342)
      voice(sfx,slide,.73,540,160,.14,'bandpass',.091)
      sample(rail,sfx,slide,.27).playbackRate.value=random(.87,1.04)
      sample(lever,filter(sfx,'lowpass',2150),slide+random(.33,.42),.21).playbackRate.value=random(.79,.93)
    }
    const remote=!isPlayer&&Math.hypot(x-listener.x,z-listener.z)>75
    sample(cannon,out,t,remote ? .71 : .97)
    blast(out,t,isPlayer ? .84 : .76,random(.96,1.04),true)
    // Schedule the direct report before any scene-dependent noise draws.
    echo(x,z,isPlayer)
    const [,hz,tail,level]=acoustics[theme]
    const amount=level*(opts.mode==='night' ? .52 : 1)
    voice(out,t+.145,tail,hz,hz*.89,amount,'sine',.081)
    if(remote){
      // Blend in the field recording only after its initial crack.
      const tail=gain(out,0)
      tail.gain.setValueAtTime(0,t+.085)
      tail.gain.linearRampToValueAtTime(.78,t+.24)
      sample(distant,tail,t,1)
      distantRoll(out,t)
    }
  }
  function distantRoll(out,t) {
    voice(out,t+.18,2.36,215,55,.97,'lowpass',.21)
    voice(out,t+.38,1.82,109,64,.074,'sine',.16)
  }
  function impact(x,z,kind) {
    if(!ctx||paused) return
    const {out,t}=point(x,z)
    if(kind==='explosion'||kind==='base') {
      blast(out,t,1.03,.81)
      blast(out,t+random(.14,.33),.49,.73)
    } else if(kind==='steel'||kind==='tank') {
      const close=kind==='tank'&&Math.hypot(x-listener.x,z-listener.z)<4.6
      const rate=random(.89,1.07)
      if(kind==='steel'){
        sample(ricochet,out,t,.76).playbackRate.value=rate
        sample(plate,out,t+.015,.48).playbackRate.value=rate*1.12
      }else if(close){
        // One strike transmitted through the hull, with a different ringing
        // plate or a short scrape outside the compartment on each impact.
        const variant=hitIndex++%3
        sample(variant===1?plate:clang,out,t,variant===1 ? .85 : .59).playbackRate.value=rate*.83
        sample(variant===2?ricochet:plate,filter(sfx,'lowpass',1690),t+.012,.38).playbackRate.value=rate*.74
        voice(sfx,t+.009,.51,187,69,.39,'lowpass',.008)
        dip(.56,.23,mechanical)
      }else{
        sample(plate,out,t,.95).playbackRate.value=rate
        sample(clang,out,t+.02,.47).playbackRate.value=rate*.92
      }
      voice(out,t,.19,2130,482,.34,'bandpass',.003)
    } else if(kind==='water') {
      voice(out,t,.37,510,116,.93,'lowpass')
      voice(out,t+.07,1.33,2200,5400,.38,'bandpass',.11)
    } else {
      voice(out,t,.58,700,86,1.02,'lowpass')
      voice(out,t,.33,112,44,.27)
      if(kind==='brick')sample(rubble,out,t,.55)
      if(kind==='brick') for(let i=0;i<6;i++)
        voice(out,t+Math.random()**2*.48,.1,random(1200,4200),520,.25,'bandpass')
    }
  }
  function detail() {
    const {out,t:arrival}=point(listener.x+random(-9,9),listener.z+random(-11,11),1,true)
    const t=arrival+(nextDetail===0 ? .65 : 0)
    switch(theme) {
      case 'port':
        voice(out,t,3.3,117,113,.077,'triangle',.46)
        voice(out,t,3.1,174,170,.035,'sine',.39)
        break
      case 'city':
        voice(out,t,2.9,465,630,.021,'triangle',.83)
        voice(out,t+1,2,630,440,.016,'triangle',.41)
        break
      case 'dunes': voice(out,t,3,1200,340,.26,'bandpass',.77,2); break
      case 'snow': voice(out,t,3,840,560,.11,'bandpass',1,11); break
      case 'forest':
        for(let i=0;i<3;i++) voice(out,t+i*.18,.21,random(1850,2400),3100,.021,'sine',.043)
        break
      case 'foundry':
        for(let i=0;i<3;i++) {
          bolt(out,t+i*.8,.19)
          voice(out,t+i*.8,.86,460,453,.038)
        }
        break
      case 'tunnel':
        voice(out,t,.17,820,1650,.063)
        voice(out,t+.39,.18,775,1270,.041)
        break
    }
  }
  function weather(time){
    if(battlefield?.seed==null||time==null)return
    const e=atmosphere(theme,battlefield.seed,time)
    if(e.age<0||e.cycle===lastCycle)return
    lastCycle=e.cycle
    const {out,t:arrival,v}=point(e.x,e.z,.52+.64*e.power,false,e.kind!=='power')
    const t=Math.max(ctx.currentTime,arrival-e.age)
    dip(.55,2.08,weatherDuck,t,.072)
    if(v.diffuse){
      // Quiet lateral returns after the direct, filtered and occluded path.
      for(const [pan,ms] of [[-.8,19],[.8,33]]){
        const side=ctx.createStereoPanner(),delay=ctx.createDelay(.05)
        side.pan.value=pan
        delay.delayTime.value=ms/1000
        v.f.connect(delay).connect(side).connect(gain(sfx,.19))
      }
    }
    v.end=t+5
    switch(e.kind){
      case 'thunder':
        sample(weatherBed,out,t,1.42)
        voice(out,t,.37,2100,230,.31,'lowpass')
        voice(out,t+.053,3.9,210,48,.96,'lowpass',.21)
        voice(out,t+.48,3.34,95,43,.66,'bandpass',.53)
        break
      case 'blast':
        sample(distant,out,t,.95)
        voice(out,t+.02,2.8,216,42,1.4,'lowpass',.063)
        sample(rubble,filter(out,'lowpass',1600),t+.31,.52)
        break
      case 'gust':
        sample(weatherBed,out,t,.64)
        voice(out,t,4.6,220,580,.37,'bandpass',1.26)
        voice(out,t+.39,3.2,3400,670,.18,'bandpass',.86,1.6)
        break
      case 'avalanche':
        sample(weatherBed,out,t,1.28)
        voice(out,t,.48,1240,189,.4,'bandpass')
        voice(out,t+.067,4.7,372,81,.92,'lowpass',.85)
        break
      case 'canopy':
        sample(weatherBed,out,t,.62)
        voice(out,t,3.6,1110,450,.29,'bandpass',.75)
        for(const dt of [.13,.49,1.08])voice(out,t+dt,1.6,2800,1280,.15,'bandpass',.28)
        break
      case 'pour':
        sample(weatherBed,out,t+.08,1.36)
        voice(out,t,3.85,251,113,1.31,'lowpass',.37)
        voice(out,t+.21,3.42,3600,1200,.27,'bandpass',.57)
        for(const dt of [0,.16,.73])bolt(out,t+dt,.24)
        break
      case 'power':
        for(const dt of [0,.086,.32]){
          voice(out,t+dt,.126,4900,1370,.43,'bandpass',.002)
          voice(out,t+dt,.24,107,67,.12,'triangle')
        }
        voice(out,t+.48,1.9,122,98,.23,'bandpass',.25,6)
        break
    }
  }
  // Read the score's transport, including its seek point and loop seam.
  function percussion(t,threat,danger){
    if(!track||track.paused||track.seeking||track.readyState<3||!opts.music)return
    const eighth=30/112,position=track.currentTime
    const beat=Math.ceil(position/eighth),wait=beat*eighth-position
    if(beat===lastBeat||wait>.103)return
    lastBeat=beat
    const force=clamp((threat-.26)*1.6+(danger ? .58 : 0))
    const step=beat%16
    if(!force||!(step===0||step===8||step===11&&force>.44||step===6&&force>.73))return
    const at=t+wait,weight=force*(step===0 ? 1 : step===8 ? .81 : .56)
    const pitch=step%8===0?73.42:110
    voice(duck,at,.49,pitch*1.7,pitch,.127*weight,'sine',.009)
    voice(duck,at+.006,.68,pitch*1.52,pitch*1.43,.061*weight,'sine',.015)
    voice(duck,at,.17,1070,240,.22*weight,'bandpass',.004)
  }
  function traffic(state,t) {
    const {x,z,enemies=[],shells=[]}=state
    // Each active vehicle owns one panner. Stop its loops on exit.
    for(const [id,m] of engines) {
      const e=enemies.find(e=>e.id===id)
      if(!e || e.hp<=0 || Math.hypot(e.x-x,e.z-z)>51) {
        m.stop()
        engines.delete(id)
      }
    }
    for(const e of enemies) {
      const d=Math.hypot(e.x-x,e.z-z)
      if(e.hp<=0 || d>51) continue
      let m=engines.get(e.id)
      if(!m) {
        if(d>45) continue
        const {v,out}=point(e.x,e.z,0)
        v.end=Infinity
        const engine=loop(out,53,.071,'triangle'),grit=loop(out,156,.144,'noise')
        const diesel=sample(engineBed.buffer,out,t,.174,true)
        m={v,engine,grit,diesel,next:t,stop() {
          v.scale=0
          smooth(v.g.gain,0)
          v.end=ctx.currentTime+.22
          engine.source.stop(v.end)
          grit.source.stop(v.end)
          diesel.stop(v.end)
        }}
        engines.set(e.id,m)
      }
      m.v.x=e.x;m.v.z=e.z
      const load=clamp(Math.abs(e.speed)/8)
      m.v.scale=clamp((51-d)/24)*(.4+.6*load)
      smooth(m.engine.freq,43+load*31+e.id%5,.15)
      smooth(m.grit.freq,145+load*260,.1)
      smooth(m.diesel.playbackRate,.68+load*.49+(e.id%7)*.026,.16)
      if(load>.09 && t>=m.next) {
        bolt(m.v.g,t,.14*load)
        m.next=t+.082+.18*(1-load)
      }
    }
    for(const b of shells) {
      if(b.player || passed.has(b)) continue
      const dx=b.x-x,dz=b.z-z,f=Math.sin(b.yaw),g=-Math.cos(b.yaw)
      if(dx*dx+dz*dz>11*11 || dx*f+dz*g>0) continue
      passed.add(b)
      const miss=Math.abs(dx*g-dz*f)
      const near=1-miss/12
      const p=point(b.x,b.z,near,true)
      if(miss>1.9&&miss<7){
        const pass=p.t+Math.max(0,-dx*f-dz*g)/78
        voice(p.out,pass,.087,3080,640,.61,'bandpass',.003)
        voice(p.out,pass+.008,.143,590,172,.32,'lowpass',.007)
      }
      voice(p.out,p.t,.24,2550,330,.4,'bandpass',.04,2.6)
      voice(p.out,p.t,.19,1030,212,.037,'triangle',.042)
      p.v.shell=b
      p.v.end=p.t+.3
    }
  }
  function update(state) {
    listener=state
    if(!ctx||paused) return
    const {speed=0,turn=0,threat=0,baseDanger}=state
    const t=ctx.currentTime
    if(t-lastSpatial<.025) return
    lastSpatial=t
    weather(state.time)
    percussion(t,threat,baseDanger)
    traffic(state,t)
    voices=voices.filter(v=>{
      if(t>v.end) { v.pan.disconnect(); return false }
      if(v.shell) { v.x=v.shell.x;v.z=v.shell.z }
      spatial(v)
      return true
    })
    const load=Math.max(speed,Math.abs(turn)*.58)
    const rpm=35+load*31+Math.sin(t*6)*.58
    motor.forEach((m,i)=>smooth(m.freq,[1,2,8.23,3][i]*rpm,.16))
    smooth(engineBed.playbackRate,.76+load*.46,.19)
    smooth(drive.gain,.48+load*.71,.12)
    smooth(tracks.level,load*.089)
    smooth(wind.level,.084+.022*Math.sin(t*.84)+.014*Math.sin(t*1.93)+load*.042,.32)
    smooth(music.gain,opts.music*(.42+.16*threat),.6)
    if(load>.05 && t>=nextTrack) {
      const strength=load*random(.028,.067)
      voice(drive,t,.115,random(990,1830),480,strength,'bandpass',.006)
      voice(drive,t+.006,.138,random(188,265),88,strength*.39,'triangle')
      nextTrack=t+random(.061,.106)+.134*(1-load)
    }
    if(t>=nextFront) {
      const a=random(-Math.PI,Math.PI), d=random(220,530)
      const p=point(state.x+Math.sin(a)*d,state.z+Math.cos(a)*d,.78,true)
      dip(.87,.72,frontDuck,p.t,.066)
      sample(distant,p.out,p.t,.93)
      blast(p.out,p.t,.73,.81,true)
      distantRoll(p.out,p.t)

      nextFront=t+random(7,16)-threat*3
    }
    if(theme==='port' && t>=nextDrop) {
      const p=ctx.createStereoPanner()
      p.pan.value=random(-1,1)
      p.connect(sfx)
      voice(p,t,.054,random(2100,5800),1080,random(.022,.061),'bandpass',.001,3)
      voice(p,t+.007,.078,random(550,1100),540,.009)
      nextDrop=t+random(.044,.24)
    }
    if(t>=nextDetail) {
      detail()
      nextDetail=t+(theme==='tunnel'?random(2,5):random(7,16))
    }
    if(baseDanger && t>=nextAlarm) {
      for(const dt of [0,.23]) voice(sfx,t+dt,.28,458,388,.083,'triangle',.02)
      nextAlarm=t+2.6
    }
  }
  function cue(name) {
    if(!ctx||paused) return
    const t=ctx.currentTime
    const notes={
      start:[146.83,220,293.66],ready:[698,880],hit:[214],pickup:[440,659,880],
      win:[293.66,440,587.33,739.99,880],lose:[293.66,261.63,220,146.83],button:[608],
    }[name]
    if(!notes) return
    const end=name==='win'||name==='lose'
    if(end) {
      fadeVehicles()
      dip(.16,2.8)
    }
    notes.forEach((n,i)=>{
      const at=t+i*(end ? .28 : .065)
      voice(sfx,at,end?1.6:.19,n,n,name==='hit' ? .026 : .078,'triangle',.009)
      if(end) voice(sfx,at,1.8,n/2,n/2,.105,'sine',.052)
    })
  }
  function pause(value) {
    if(value===paused)return
    paused=value
    if(!ctx) return
    if(paused){
      // Freeze delayed sources and convolution tails on the same audio clock.
      track?.pause()
      ctx.suspend().then(()=>{
        // A very short photo visit can request resume before suspend settles.
        if(!paused&&!dead&&ctx.state==='suspended')return ctx.resume()
      }).catch(()=>{})
    }else{
      smooth(master.gain,opts.volume*(opts.mode==='night' ? .62 : 1))
      unlock()
    }
  }
  function destroy() {
    dead=true
    engines.clear()
    track?.pause()
    if(track) track.onloadedmetadata=null
    track?.removeAttribute('src')
    track=null
    ctx?.close().catch(()=>{})
    ctx=null
    voices=[]
  }
  return {unlock,setOptions,scene,update,shot,impact,cue,pause,destroy}
}
