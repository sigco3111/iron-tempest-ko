const metricsOrigin=typeof __METRICS_ORIGIN__==='undefined'?'':__METRICS_ORIGIN__
const preference='iron-tempest.metrics'

function isPhone(host){
  const nav=host.navigator
  if(typeof nav.userAgentData?.mobile==='boolean')return nav.userAgentData.mobile
  if(nav.userAgent)return /iPhone|iPod|Android.*Mobile|Windows Phone/i.test(nav.userAgent)
  return host.matchMedia?.('(pointer: coarse)').matches&&Math.min(host.innerWidth,host.innerHeight)<600
}

export function createMetrics(ticksPerSecond,host=window){
  const nav=host.navigator
  const blocked=nav.globalPrivacyControl===true||[nav.doNotTrack,host.doNotTrack,nav.msDoNotTrack].some(v=>v==='1'||v==='yes')
  let enabled=false,ticks=0,device
  try{enabled=!blocked&&host.localStorage.getItem(preference)!=='off'}catch{}

  host.addEventListener('storage',event=>{
    if(event.key===preference){
      enabled=!blocked&&event.newValue==='on'
      if(!enabled)ticks=0
    }
  })

  function send(event,seconds=0){
    if(!enabled||nav.onLine===false)return
    try{
      device??=isPhone(host)?'mobile':'desktop'
      const endpoint=metricsOrigin?new URL('/api/metrics',metricsOrigin):new URL('./api/metrics',host.location.href)
      host.fetch(endpoint,{
        method:'POST',mode:'cors',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',
        keepalive:true,headers:{'Content-Type':'text/plain'},body:JSON.stringify({event,device,seconds})
      }).catch(()=>{})
    }catch{}
  }
  // Keep fractional seconds across pauses. Failed or offline reports are discarded.
  function flush(){
    const seconds=Math.floor(ticks/ticksPerSecond)
    ticks%=ticksPerSecond
    if(seconds)send('play',seconds)
  }
  return {
    blocked,
    get enabled(){return enabled},
    setEnabled(value){
      enabled=value&&!blocked
      ticks=0
      try{host.localStorage.setItem(preference,enabled?'on':'off')}catch{}
    },
    view(){send('view')},
    start(){send('start')},
    clear(){send('clear')},
    tick(){if(enabled&&nav.onLine!==false&&++ticks===60*ticksPerSecond)flush()},
    flush
  }
}
