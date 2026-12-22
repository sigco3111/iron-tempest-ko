import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {recordMetrics} from '../server/metrics.js'

const origin='https://game.example'
const mirror='https://williamyangcn.github.io'
const view={event:'view',device:'mobile',seconds:0}
const sql=name=>readFileSync(new URL('../server/'+name+'.sql',import.meta.url),'utf8')

function request(data=view,headers={},method='POST'){
  return new Request(origin+'/api/metrics',{
    method,headers:{Origin:origin,'Content-Type':'text/plain;charset=UTF-8',...headers},
    body:method==='GET'?null:typeof data==='string'?data:JSON.stringify(data)
  })
}

test('D1 upsert groups devices by Beijing day and serves only mirror CORS',async t=>{
  const sqlite=new DatabaseSync(':memory:')
  t.after(()=>sqlite.close())
  sqlite.exec(sql('schema'))
  const db={prepare:query=>({bind:(...args)=>({run:()=>sqlite.prepare(query).run(...args)})})}
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-31T15:59:59Z')})
  for(const event of ['view','view','start','clear','play','play']){
    const response=await recordMetrics(request({...view,event,seconds:event==='play'?60:0}),db)
    assert.equal(response.status,204)
    assert.equal(response.headers.get('Cache-Control'),'no-store')
    assert.equal(response.headers.get('Access-Control-Allow-Origin'),null)
  }
  const backup=await recordMetrics(request({...view,device:'desktop'},{Origin:mirror,'Content-Type':'text/plain'}),db)
  assert.equal(backup.status,204)
  assert.equal(backup.headers.get('Access-Control-Allow-Origin'),mirror)
  t.mock.timers.tick(1000)
  assert.equal((await recordMetrics(request({...view,event:'play',seconds:1}),db)).status,204)
  const rows=query=>sqlite.prepare(query).all().map(row=>Object.values(row))
  assert.deepEqual(rows('SELECT * FROM daily_metrics ORDER BY day,device'),[
    ['2026-12-31','desktop',1,0,0,0],['2026-12-31','mobile',2,1,1,120],['2027-01-01','mobile',0,0,0,1]
  ])
  assert.deepEqual(rows(sql('report')),[['2027-01-01',0,0,0,1,0,null],['2026-12-31',3,1,1,120,2,66.67]])
})

test('rejects methods, origins, media types and invalid payloads before writing',async()=>{
  const missing=request()
  missing.headers.delete('Origin')
  for(const [req,status] of [
    [request(view,{},'GET'),405],[missing,403],[request(view,{Origin:'null'}),403],
    [request(view,{Origin:mirror+'.example'}),403],[request(view,{'Content-Type':'application/json'}),415],
    [request(view,{'Content-Length':'257'}),413],[request(' '.repeat(257)),413]
  ]){
    const response=await recordMetrics(req)
    assert.equal(response.status,status)
    assert.equal(response.headers.get('Access-Control-Allow-Origin'),null)
  }
  for(const data of ['{',null,[],{...view,extra:true},{...view,device:'unknown'},{...view,event:'other'},
    {...view,seconds:1},{...view,seconds:'0'},{event:'view',device:'mobile'},
    ...[0,-1,61,1.5,'1',true].map(seconds=>({...view,event:'play',seconds}))]){
    assert.equal((await recordMetrics(request(data))).status,400)
  }
})

test('oversized chunked body is cancelled immediately without a length header',async()=>{
  let cancelled=false
  const body=new ReadableStream({
    pull(controller){controller.enqueue(new Uint8Array(100))},
    cancel(){cancelled=true}
  })
  const req=new Request(origin+'/api/metrics',{method:'POST',headers:{Origin:origin,'Content-Type':'text/plain'},body,duplex:'half'})
  assert.equal((await recordMetrics(req)).status,413)
  assert.equal(cancelled,true)
})

test('write failures return an empty non-cacheable error',async()=>{
  const db={prepare:()=>({bind:()=>({run:async()=>{throw new Error('private details')}})})}
  const response=await recordMetrics(request(),db)
  assert.equal(response.status,503)
  assert.equal(response.headers.get('Cache-Control'),'no-store')
  assert.equal(await response.text(),'')
})
