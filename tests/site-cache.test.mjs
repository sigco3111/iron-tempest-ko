import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {runInNewContext} from 'node:vm'
import {createHash,webcrypto} from 'node:crypto'

const shared=await readFile('site/cache.js','utf8')
const worker=await readFile('site/sw.js','utf8')
const hash=value=>createHash('sha256').update(value).digest('hex')
const scope='https://example.org/iron-tempest/'
const key=request=>request.href||request.url||request
function browser(){
  const stores=new Map(),network=new Map(),requests=[]
  const caches={
    async keys(){return [...stores.keys()]},
    async delete(name){return stores.delete(name)},
    async match(url,{cacheName}){return stores.get(cacheName)?.match(url)},
    async open(name){
      if(!stores.has(name)){
        const files=new Map()
        stores.set(name,{
          async put(url,response){files.set(key(url),response)},
          async match(url){return files.get(key(url))?.clone()},
          async keys(){return [...files.keys()].map(url=>({url}))},
          async delete(url){return files.delete(key(url))}
        })
      }
      return stores.get(name)
    }
  }
  async function fetch(url){
    requests.push(key(url))
    if(!network.has(key(url)))throw Error('offline')
    return network.get(key(url)).clone()
  }
  function release(version){
    const pages={},events={}
    for(const name of ['index','mobile','desktop']){
      const html=name+version
      pages[name]=hash(html)
      network.set(scope+name+'.html',new Response(html+'<meta name="iron-release" content="'+pages[name]+'"><!-- CDN -->',{headers:{'content-type':'text/html'}}))
    }
    const editions={mobile:{hero:'assets/'+hash('hero')+'.webp'},desktop:{hero:'assets/'+hash('other')+'.webp'}}
    network.set(scope+editions.mobile.hero,new Response('hero'))
    const self={addEventListener(name,fn){events[name]=fn},clients:{async claim(){}}}
    const context={URL,Headers,TextDecoder,AbortController,setTimeout,clearTimeout,crypto:webcrypto,Response,fetch,caches,self,pages,editions,location:new URL('sw.js',scope)}
    runInNewContext(shared+'\n'+worker,context)
    const dispatch=(name,event={})=>new Promise((resolve,reject)=>{
      events[name]({...event,waitUntil:task=>task.then(resolve,reject)})
    })
    return {
      install:()=>dispatch('install'),activate:()=>dispatch('activate'),
      asset:()=>runInNewContext('caches.open(assets).then(cache=>cachedAsset(cache,editions.mobile.hero))',context),
      async save(){
        let status
        await dispatch('message',{data:{edition:'mobile',files:editions.mobile},ports:[{postMessage:value=>{status=value}}]})
        return status
      },
      navigate(path,method='GET'){
        let result
        events.fetch({request:{mode:'navigate',method,url:scope+path},respondWith:task=>{result=task}})
        return result
      }
    }
  }
  return {requests,network,caches,release}
}

test('first launch, offline navigation, scoped cleanup and update without reloading a tab',async()=>{
  const {release,requests,network,caches}=browser()
  await caches.open('unrelated')
  const first=release('1')
  await first.install()
  await first.activate()
  assert.deepEqual(requests,[])
  assert.equal((await first.asset()).saved,true)
  assert.equal(await first.save(),'ready')
  network.clear()
  assert.equal(await (await first.navigate('?v=2')).text().then(html=>html.split('<')[0]),'index1')
  assert.equal(await (await first.navigate('mobile?v=3')).text().then(html=>html.split('<')[0]),'mobile1')
  assert.equal(await (await first.navigate('mobile.html')).text().then(html=>html.split('<')[0]),'mobile1')
  assert.equal(first.navigate('api/metrics','POST'),undefined)
  assert.equal(first.navigate('other'),undefined)
  assert.equal((await first.asset()).saved,true)
  const second=release('2')
  await second.install()
  assert.equal(await (await first.navigate('mobile')).text().then(html=>html.split('<')[0]),'mobile1')
  await second.activate()
  network.clear()
  assert.equal(await (await second.navigate('mobile')).text().then(html=>html.split('<')[0]),'mobile2')
  assert.equal(requests.filter(path=>path.includes('/assets/')).length,1)
  assert.equal(requests.some(path=>path.includes('desktop')),false)
  assert.ok((await caches.keys()).includes('unrelated'))
})

test('error pages and stale HTML cannot become offline releases',async()=>{
  const {release,network}=browser()
  const app=release('1')
  const file=[...network.keys()].find(url=>url.includes('/assets/'))
  network.set(file,new Response('fallback',{headers:{'content-type':'text/html'}}))
  await assert.rejects(app.asset())
  network.set(file,new Response('truncated'))
  await assert.rejects(app.asset())
  network.set(file,new Response('hero'))
  assert.equal((await app.asset()).saved,true)
  network.set(scope+'mobile.html',new Response('old',{headers:{'content-type':'text/html'}}))
  assert.equal(await app.save(),'unavailable')
})

const production='https://tank.willyang.me/'
const mirror='https://iron-tempest.pages.dev/'
const hero='assets/'+hash('hero')+'.webp'
function assetLoader(origin,respond){
  const requests=[],saved=new Map()
  const cache={
    async match(url){return saved.get(url.href)?.clone()},
    async put(url,response){saved.set(url.href,response)}
  }
  const fetch=async(url,options)=>{
    requests.push({url:url.href,options})
    return respond(requests.length)
  }
  const load=runInNewContext(shared+'\ncachedAsset',{
    URL,Response,crypto:webcrypto,location:new URL(origin),AbortController,setTimeout,clearTimeout,fetch
  })
  return {requests,saved,get:(file=hero)=>load(cache,file)}
}

test('production recovers a broken body once and reuses the verified original URL offline',async()=>{
  const {get,requests,saved}=assetLoader(production,n=>n===1?
    new Response(new ReadableStream({start(controller){controller.error(Error('broken stream'))}})):new Response('hero'))
  assert.equal((await get()).saved,true)
  assert.equal(await (await get()).response.text(),'hero')
  assert.deepEqual(requests.map(r=>r.url),[production+hero,mirror+hero])
  assert.deepEqual([...saved.keys()],[production+hero])
  const options=requests[1].options
  assert.equal(options.credentials,'omit')
  assert.equal(options.referrerPolicy,'no-referrer')
  assert.equal(options.redirect,'error')
})

test('wrong mirror content is never cached or retried',async()=>{
  for(const bad of [new Response('bad'),new Response('unavailable',{status:503})]){
    const {get,saved,requests}=assetLoader(production,n=>n===1?bad:new Response('truncated'))
    await assert.rejects(get())
    assert.equal(requests.length,2)
    assert.equal(saved.size,0)
  }
})

test('normal loads, other origins, pages, metrics and 404s never use the mirror',async()=>{
  const ok=assetLoader(production,()=>new Response('hero'))
  assert.equal((await ok.get()).saved,true)
  assert.equal(ok.requests.length,1)
  for(const [origin,file,status] of [[mirror,hero,503],[scope,hero,503],['http://localhost/',hero,503],
    [production,'mobile.html',503],[production,'api/metrics',503],[production,hero,404]]){
    const loader=assetLoader(origin,()=>new Response('',{status}))
    await assert.rejects(loader.get(file))
    assert.equal(loader.requests.length,1)
  }
})

test('a stalled origin request aborts before the single mirror request',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const loader=assetLoader(production,n=>n===1?new Promise((resolve,reject)=>{
    const signal=loader.requests[0].options.signal
    signal.addEventListener('abort',()=>reject(signal.reason))
  }):new Response('hero'))
  const pending=loader.get()
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(loader.requests.length,1)
  t.mock.timers.tick(12000)
  assert.equal((await pending).saved,true)
  assert.equal(loader.requests.length,2)
})
