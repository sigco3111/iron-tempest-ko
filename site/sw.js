// Keep the old worker in control until all tabs using that release have closed.
const shellPrefix=prefix+'shell:'
const shell=shellPrefix+pages.index+pages.mobile+pages.desktop
const url=name=>new URL(name+'.html',base).href
async function savePage(cache,name){
  if(await cache.match(url(name)))return
  const response=await fetch(url(name),{cache:'no-cache'})
  if(response.status!==200||!response.headers.get('content-type')?.includes('text/html'))throw Error(name)
  const data=await response.arrayBuffer()
  // CDNs can append their own markup. Match the build marker inside the page.
  if(!new TextDecoder().decode(data).includes('<meta name="iron-release" content="'+pages[name]+'">'))throw Error('Stale page: '+name)
  const headers=new Headers(response.headers)
  headers.delete('content-length')
  headers.delete('content-encoding')
  await cache.put(url(name),new Response(data,{headers}))
}
async function saveEdition(name,updating){
  const files=await caches.open(assets)
  const cache=await caches.open(shell)
  if(updating){
    for(const file of Object.values(editions[name])){
      if(!(await cachedAsset(files,file)).saved)throw Error(file)
    }
  }
  await savePage(cache,name)
  await savePage(cache,'index')
}
self.addEventListener('message',event=>{
  const {edition,files}=event.data||{}
  if(!Object.hasOwn(editions,edition)||!event.ports[0])return
  const reply=value=>event.ports[0].postMessage(value)
  if(JSON.stringify(files)!==JSON.stringify(editions[edition]))return reply('unavailable')
  event.waitUntil(saveEdition(edition,false).then(()=>reply('ready'),()=>reply('unavailable')))
})
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const previous=(await caches.keys()).filter(name=>name.startsWith(shellPrefix)&&name!==shell)
  for(const name of Object.keys(editions)){
    for(const key of previous){
      if(await (await caches.open(key)).match(url(name))){
        await saveEdition(name,true)
        break
      }
    }
  }
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys()){
    if(key.startsWith(shellPrefix)&&key!==shell)await caches.delete(key)
  }
  const files=await caches.open(assets)
  const keep=new Set(Object.values(editions).flatMap(group=>Object.values(group).map(file=>new URL(file,base).href)))
  for(const request of await files.keys())if(!keep.has(request.url))await files.delete(request)
  await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
  const request=event.request
  if(request.method!=='GET'||request.mode!=='navigate')return
  const target=new URL(request.url)
  target.search=''
  const name=Object.keys(pages).find(n=>target.href===url(n)||target.href===new URL(n,base).href||
    (n==='index'&&(target.href===base.href||target.href===base.href.slice(0,-1))))
  if(!name)return
  event.respondWith(caches.match(url(name),{cacheName:shell}).catch(()=>null).then(hit=>hit||fetch(request)))
})
