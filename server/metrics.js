const mirror='https://williamyangcn.github.io'
const maxBytes=256
const upsert=`INSERT INTO daily_metrics(day,device,views,starts,clears,play_seconds)
  VALUES(?,?,?,?,?,?)
  ON CONFLICT(day,device) DO UPDATE SET
    views=views+excluded.views, starts=starts+excluded.starts,
    clears=clears+excluded.clears, play_seconds=play_seconds+excluded.play_seconds`

export async function recordMetrics(request,db){
  const origin=request.headers.get('Origin')
  const headers={'Cache-Control':'no-store',Vary:'Origin'}
  if(origin===mirror)headers['Access-Control-Allow-Origin']=mirror
  const reply=status=>new Response(null,{status,headers})
  if(request.method!=='POST')return reply(405)
  if(origin!==mirror&&origin!==new URL(request.url).origin)return reply(403)
  if(!/^text\/plain(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?$/i.test(request.headers.get('Content-Type')))return reply(415)
  if(Number(request.headers.get('Content-Length'))>maxBytes)return reply(413)
  if(!request.body)return reply(400)

  let data
  try{
    const reader=request.body.getReader()
    const bytes=new Uint8Array(maxBytes)
    let size=0
    while(true){
      const {done,value}=await reader.read()
      if(done)break
      if(size+value.length>maxBytes){
        reader.cancel().catch(()=>{})
        return reply(413)
      }
      bytes.set(value,size)
      size+=value.length
    }
    data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,size)))
  }catch{return reply(400)}

  if(!data||typeof data!=='object'||Object.keys(data).length!==3)return reply(400)
  const {event,device,seconds}=data
  if(!['mobile','desktop'].includes(device)||!['view','start','clear','play'].includes(event))return reply(400)
  if(event==='play'?(!Number.isInteger(seconds)||seconds<1||seconds>60):seconds!==0)return reply(400)

  // Beijing uses UTC+8. Only the server's calendar date is stored.
  const day=new Date(Date.now()+8*3600000).toISOString().slice(0,10)
  try{
    const result=await db.prepare(upsert).bind(day,device,Number(event==='view'),
      Number(event==='start'),Number(event==='clear'),seconds).run()
    return reply(result.success===false?503:204)
  }catch{return reply(503)}
}
