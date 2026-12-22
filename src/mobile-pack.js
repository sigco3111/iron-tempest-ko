// The parser delivers each embedded chunk independently, even before DOMContentLoaded.
const parts=new Map(), urls=new Map(), sounds=new Map(), pending=new Set()
let session,decoder,manifest
function put(name,data){
  document.currentScript.remove()
  parts.set(name,(parts.get(name)||'')+data)
  if(name==='hero.webp'){
    const fraction=parts.get(name).length/manifest.sizes[name]
    document.querySelector('#boot progress').value=fraction
    if(fraction===1)document.querySelector('#boot small').textContent='메뉴를 여는 중'
  }
  for(const check of pending)check()
}
function bytes(name){
  if(__ONLINE__)return manifest.bytes(name)
  const data=parts.get(name)
  parts.delete(name)
  if(Uint8Array.fromBase64)return Uint8Array.fromBase64(data)
  const raw=atob(data),out=new Uint8Array(raw.length)
  for(let i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i)
  return out
}
function url(name){
  if(!urls.has(name)){
    const type=name.endsWith('.webp')?'image/webp':'audio/mpeg'
    urls.set(name,URL.createObjectURL(new Blob([bytes(name)],{type})))
  }
  return urls.get(name)
}
function received(names,progress){
  if(__ONLINE__)return manifest.load(names,progress)
  const total=names.reduce((n,key)=>n+manifest.sizes[key],0)
  return new Promise((resolve,reject)=>{
    function check(){
      const count=names.reduce((n,key)=>n+(urls.has(key)||sounds.has(key)?manifest.sizes[key]:parts.get(key)?.length||0),0)
      progress?.(count/total)
      if(count===total||document.readyState!=='loading'){
        pending.delete(check)
        if(count===total)resolve()
        else reject(new Error('리소스가 누락되었습니다. 완전한 모바일판 파일을 다시 여세요.'))
      }else pending.add(check)
    }
    check()
  })
}
document.addEventListener('DOMContentLoaded',()=>{for(const check of pending)check()})
async function wait(theme,stage,progress){
  const names=manifest.groups[theme==='audio'?'audio':theme+(stage===5?'5':'')]
  await received(names,progress)
  if(__ONLINE__&&theme!=='audio')await manifest.engine()
  if(theme!=='audio'&&!window.ironEngine?.createView)throw new Error('3D 엔진을 불러오지 못했습니다')
  if(!window.AudioContext&&!window.webkitAudioContext)return
  decoder??=new OfflineAudioContext(1,1,32000)
  await Promise.all(names.filter(n=>n.endsWith('.pcm')).map(async name=>{
    if(!sounds.has(name)){
      const data=bytes(name)
      if(__ONLINE__&&!__MOBILE__){
        const buffer=decoder.createBuffer(1,data.length/2,32000)
        const out=buffer.getChannelData(0),raw=new DataView(data.buffer)
        for(let i=0;i<out.length;i++)out[i]=raw.getInt16(i*2,true)/32768
        sounds.set(name,buffer)
      }else sounds.set(name,decoder.decodeAudioData(data.buffer))
    }
    sounds.set(name,await sounds.get(name))
  }))
}
function cancelUnlock(){
  session?.track.pause()
  session?.ctx.close().catch(()=>{})
  session=null
}
function unlock(){
  cancelUnlock()
  const Engine=window.AudioContext||window.webkitAudioContext
  if(!Engine)return
  const ctx=new Engine({latencyHint:'interactive'})
  // Prime this very element during the tap. The score can arrive after battle starts.
  const track=new Audio('data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQIAAACAgA==')
  session={ctx,track}
  ctx.resume().catch(()=>{})
  track.play().catch(()=>{})
}
window.ironPack={
  init(info){manifest=info},put,wait,unlock,cancelUnlock,
  take(){const active=session;session=null;return active},
  sound(name){return sounds.get(name)},
  score(){return received(['storm.mp3']).then(()=>url('storm.mp3'))},
  image(name){return {toString:()=>url(name)}}
}
