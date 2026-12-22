import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {createMetrics} from '../src/metrics.js'

function setup(navigator={},edition='mobile',screen={}){
  const calls=[],settings=new Map()
  const host={
    location:{href:`https://game.example/sub/${edition}.html?source=private#here`},
    ...screen,
    navigator,
    addEventListener(type,listener){this[type]=listener},
    localStorage:{getItem:key=>settings.get(key),setItem:(key,value)=>settings.set(key,value)},
    fetch:async(url,options)=>{calls.push({url,options})}
  }
  return {host,calls,metrics:createMetrics(60,host),events:()=>calls.map(c=>JSON.parse(c.options.body))}
}
function advance(metrics,ticks){
  for(let i=0;i<ticks;i++)metrics.tick()
}

test('same-origin aggregate events only, no referrer or credentials',()=>{
  const {calls,events,metrics}=setup({userAgentData:{mobile:true}})
  metrics.view()
  metrics.start()
  metrics.clear()
  metrics.start()
  assert.deepEqual(events(),['view','start','clear','start'].map(event=>({event,device:'mobile',seconds:0})))
  for(const {url,options} of calls){
    assert.equal(url.href,'https://game.example/sub/api/metrics')
    assert.deepEqual(options,{
      method:'POST',mode:'cors',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',
      keepalive:true,headers:{'Content-Type':'text/plain'},body:options.body
    })
  }
})

test('phone classification is independent of the selected edition',()=>{
  const coarse={matchMedia:()=>({matches:true}),innerWidth:844,innerHeight:390}
  for(const [navigator,expected] of [
    [{userAgentData:{mobile:false},userAgent:'Android Mobile'},'desktop'],
    [{userAgentData:{mobile:true}},'mobile'],
    [{userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'},'desktop'],
    [{userAgent:'Mozilla/5.0 (iPad; CPU OS 16) Mobile Safari'},'desktop'],
    [{userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X) Mobile Safari'},'desktop'],
    [{userAgent:'Mozilla/5.0 (Linux; Android 13) Chrome Safari'},'desktop'],
    [{userAgent:'Mozilla/5.0 (Linux; Android 13) Chrome Mobile Safari'},'mobile'],
    [{userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17)'},'mobile'],
    [{userAgent:'iPod'},'mobile'],
    [{},'mobile']
  ]){
    for(const edition of ['desktop','mobile']){
      const {metrics,events}=setup(navigator,edition,coarse)
      metrics.view()
      assert.deepEqual(events(),[{event:'view',device:expected,seconds:0}])
    }
  }
  for(const screen of [{...coarse,innerHeight:768},{...coarse,matchMedia:()=>({matches:false})}]){
    const {metrics,events}=setup({},'mobile',screen)
    metrics.view()
    assert.equal(events()[0].device,'desktop')
  }
})

test('only battle ticks count, repeated flushes preserve fractions without double-counting',()=>{
  const {metrics,events}=setup()
  advance(metrics,3600)
  assert.deepEqual(events(),[{event:'play',device:'desktop',seconds:60}])
  advance(metrics,89)
  metrics.flush()
  metrics.flush()
  advance(metrics,31)
  metrics.flush()
  assert.deepEqual(events().map(e=>e.seconds),[60,1,1])
})

test('privacy signals override local preference',()=>{
  for(const navigator of [{doNotTrack:'1'},{globalPrivacyControl:true}]){
    const {metrics,calls}=setup(navigator)
    metrics.setEnabled(true)
    assert.equal(metrics.enabled,false)
    metrics.view()
    metrics.start()
    advance(metrics,3600)
    metrics.clear()
    assert.equal(calls.length,0)
  }
})

test('opt-out persists across builds and removes unsent time',()=>{
  const {metrics,host,events}=setup()
  advance(metrics,90)
  metrics.setEnabled(false)
  createMetrics(60,host).view()
  advance(metrics,3600)
  metrics.setEnabled(true)
  advance(metrics,30)
  metrics.flush()
  metrics.start()
  assert.deepEqual(events(),[{event:'start',device:'desktop',seconds:0}])
})

test('offline, rejected requests and synchronous failures never block or retry',async()=>{
  const {host,metrics,events}=setup()
  host.navigator.onLine=false
  metrics.view()
  advance(metrics,3700)
  host.navigator.onLine=true
  const fetch=host.fetch
  host.fetch=()=>Promise.reject(new Error('network'))
  metrics.start()
  host.fetch=()=>{throw new Error('unavailable')}
  metrics.clear()
  host.fetch=fetch
  await new Promise(resolve=>setImmediate(resolve))
  metrics.flush()
  metrics.start()
  assert.deepEqual(events(),[{event:'start',device:'desktop',seconds:0}])
})

test('a second tab can opt out during battle',()=>{
  const {metrics,host,calls}=setup()
  advance(metrics,100)
  host.storage({key:'iron-tempest.metrics',newValue:'off'})
  metrics.flush()
  metrics.clear()
  assert.equal(calls.length,0)
})

test('only the build can select the backup site reporting origin',async()=>{
  for(const origin of ['','https://stats.example']){
    const {outputFiles}=await build({
      entryPoints:['src/metrics.js'],bundle:true,write:false,format:'esm',
      define:{__METRICS_ORIGIN__:JSON.stringify(origin)}
    })
    const module=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
    const {host,calls}=setup()
    host.location.href='https://game.example/mobile.html?origin=https://other.example#https://other.example'
    module.createMetrics(60,host).view()
    assert.equal(calls.length,1)
    assert.equal(calls[0].url.href,(origin||'https://game.example')+'/api/metrics')
    assert.equal(calls[0].options.mode,'cors')
    assert.equal(calls[0].options.referrerPolicy,'no-referrer')
    assert.equal(calls[0].options.credentials,'omit')
  }
})
