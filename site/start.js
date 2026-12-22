async function startGame({edition,files,groups}){
  const root=document.documentElement
  const total=Object.keys(files).length
  let complete=true,done=0
  function status(state){
    root.dataset.offline=state
    const label=state==='ready'?'오프라인 플레이 가능':state==='loading'?'오프라인 리소스 저장 중 · '+Math.floor(done*100/total)+'%':'이번에는 온라인 플레이만 가능'
    root.style.setProperty('--cache-label',JSON.stringify(label))
  }
  const registration=(async()=>{
    if(!navigator.serviceWorker.controller||navigator.serviceWorker.controller.scriptURL!==new URL('./sw.js',base).href){
      await navigator.serviceWorker.register('./sw.js')
    }
    return navigator.serviceWorker.ready
  })().catch(()=>null)
  let cache
  try{cache=await caches.open(assets)}catch{}
  const tasks=new Map(),data=new Map()
  status('loading')
  function get(name){
    if(!tasks.has(name)){
      const task=cachedAsset(cache,files[name]).then(async({response,saved})=>{
        if(!saved)complete=false
        done++
        status(complete?'loading':'unavailable')
        data.set(name,new Uint8Array(await response.arrayBuffer()))
      }).catch(error=>{tasks.delete(name);throw error})
      tasks.set(name,task)
    }
    return tasks.get(name)
  }
  async function load(names,progress){
    let count=0
    await Promise.all(names.map(async name=>{
      await get(name)
      progress?.(++count/names.length)
    }))
  }
  function bytes(name){
    const value=data.get(name)
    data.delete(name)
    return value
  }
  function execute(name){
    return get(name).then(()=>new Promise((resolve,reject)=>{
      const script=document.createElement('script')
      script.src=URL.createObjectURL(new Blob([bytes(name)],{type:'text/javascript'}))
      script.onload=()=>{URL.revokeObjectURL(script.src);resolve()}
      script.onerror=reject
      document.head.append(script)
    }))
  }
  let rendering
  const engine=()=>rendering??=execute('engine')
  ironPack.init({groups,load,engine,bytes})
  try{
    await load(['hero.webp','menu'])
    await execute('menu')
    document.getElementById('boot').remove()
    await Promise.all([engine(),load(groups.port)])
    const rest=Object.keys(files)
    async function download(){
      while(rest.length)await get(rest.shift())
    }
    await Promise.all(Array.from({length:4},download))
    const worker=(await registration)?.active
    if(!complete||!worker){status('unavailable');return}
    const channel=new MessageChannel()
    channel.port1.onmessage=event=>{
      status(event.data)
      channel.port1.close()
    }
    worker.postMessage({edition,files},[channel.port2])
  }catch(error){
    complete=false
    status('unavailable')
    const boot=document.getElementById('boot')
    if(boot)boot.textContent='불러오지 못했습니다. 인터넷 연결을 확인한 뒤 게임을 다시 여세요.'
    console.error(error)
  }
}
