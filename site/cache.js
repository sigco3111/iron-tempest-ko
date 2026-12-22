// Shared by the page on first launch and the worker during a background update.
const base=new URL('./',location.href)
const prefix='iron-tempest:'+base.href
const assets=prefix+'assets'
async function digest(data){
  const hash=await crypto.subtle.digest('SHA-256',data)
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
}
async function download(url,file,mirrorAllowed){
  const options={redirect:'error',credentials:'omit',referrerPolicy:'no-referrer'}
  const controller=new AbortController()
  options.signal=controller.signal
  // Limit the wait for headers separately so slow transfers of the full score can finish.
  let timer=setTimeout(()=>controller.abort(),12000)
  try{
    const response=await fetch(url,options)
    clearTimeout(timer)
    if(response.status!==200||response.headers.get('content-type')?.includes('text/html'))
      throw Object.assign(Error(file),{status:response.status})
    timer=setTimeout(()=>controller.abort(),180000)
    const data=await response.arrayBuffer()
    if(crypto.subtle&&!file.includes(await digest(data)))throw Error(file)
    return data
  }catch(error){
    if(!mirrorAllowed||(error.status>=400&&error.status<500))throw error
    return download(new URL(file,'https://iron-tempest.pages.dev/'),file,false)
  }finally{clearTimeout(timer)}
}
async function cachedAsset(cache,file){
  const url=new URL(file,base)
  const hit=await cache?.match(url).catch(()=>null)
  if(hit)return {response:hit,saved:true}
  const mirrorAllowed=base.href==='https://tank.willyang.me/'&&/^assets\/[a-f0-9]{64}\.[a-z0-9]+$/.test(file)
  if(mirrorAllowed&&!crypto.subtle)throw Error('SHA-256 unavailable')
  const data=await download(url,file,mirrorAllowed)
  const clean=new Response(data)
  const saved=cache&&await cache.put(url,clean.clone()).then(()=>true,()=>false)
  return {response:clean,saved}
}
