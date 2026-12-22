import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {extname} from 'node:path'
import {chromium,devices,webkit} from 'playwright-core'

const root=new URL('../dist-web/',import.meta.url)
const types={'.js':'text/javascript','.html':'text/html;charset=utf-8','.webp':'image/webp','.mp3':'audio/mpeg'}
const useWebKit=process.argv.includes('--webkit')
const gets=[],posts=[],dropped=[]
let disconnected=false
const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname
  if(disconnected){
    dropped.push(req.method+' '+path)
    return req.socket.destroy()
  }
  if(req.method==='POST'&&path==='/api/metrics'){
    let body=''
    for await(const chunk of req)body+=chunk
    posts.push({headers:req.headers,body})
    return res.writeHead(204).end()
  }
  if(req.method!=='GET'||!/^\/(?:[\w.-]+|assets\/[\w.-]+)?$/.test(path))return res.writeHead(404).end()
  const file=path==='/'?'index.html':path.slice(1)
  try{
    const data=await readFile(new URL(file,root))
    gets.push({file,bytes:data.length})
    res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream',
      'Content-Security-Policy':"connect-src 'self' blob: data:",'Cache-Control':'no-store'}).end(data)
  }catch{res.writeHead(404).end()}
})

async function check(browser,origin,device){
  const mobile=device==='mobile'
  const context=await browser.newContext(mobile?devices['iPhone 13 landscape']:
    {viewport:{width:1280,height:720}})
  const errors=[],attempts=[]
  context.on('request',req=>{if(req.method()==='POST')attempts.push(req.url())})
  const url=origin+'/'+device+'.html'
  const large=()=>gets.filter(g=>g.file.startsWith('assets/')&&g.bytes>=100_000).map(g=>g.file)
  const bytes=()=>gets.reduce((sum,g)=>sum+g.bytes,0)
  async function open(suffix=''){
    const page=await context.newPage()
    page.on('pageerror',error=>errors.push(error.message))
    await page.goto(url+suffix)
    await page.waitForSelector('#ui[data-view=home]')
    return page
  }
  async function ready(page){
    await page.waitForFunction(()=>document.documentElement.dataset.offline==='ready',null,{timeout:90000})
  }
  async function battle(page){
    const start=page.locator('[data-do=start]')
    if(mobile)await start.tap()
    else await start.click()
    await page.waitForSelector('#ui[data-view=battle]',{timeout:90000})
    // The opening shield counts simulation seconds even on a slow renderer.
    await page.waitForFunction(()=>/ [0-4]s/.test(document.querySelector('.it-shield span')?.textContent))
    await page.keyboard.press('p')
    await page.waitForSelector('#ui[data-view=pause]')
  }
  try{
    gets.length=posts.length=0
    const cold=await open()
    await battle(cold)
    await ready(cold)
    await cold.locator('[data-do=home]').click()
    await cold.waitForSelector('#ui[data-view=home]')
    await cold.waitForLoadState('networkidle')
    const events=posts.map(({headers,body})=>{
      assert.equal(headers.origin,origin)
      assert.match(headers['content-type'],/^text\/plain\b/i)
      assert.equal(headers.referer,undefined)
      const {event,seconds}=JSON.parse(body)
      assert.deepEqual(JSON.parse(body),{event,device,seconds})
      if(event==='play')assert(Number.isInteger(seconds)&&seconds>=1&&seconds<=60)
      else assert.equal(seconds,0)
      return event
    })
    assert.deepEqual(events,['view','start','play'])
    const files=large(),duplicates=files.filter((file,i)=>files.indexOf(file)!==i)
    console.log(device,{events,coldBytes:bytes(),largeFiles:files.length,duplicates})
    assert(files.length>0)
    assert.deepEqual(duplicates,[])
    await cold.close()

    gets.length=0
    const warm=await open()
    await ready(warm)
    await warm.waitForLoadState('networkidle')
    console.log(device,{repeatBytes:bytes(),largeFiles:large().length})
    assert.deepEqual(large(),[])
    assert.deepEqual(posts.slice(3).map(p=>JSON.parse(p.body).event),['view'])

    await warm.close()
    // WebKit's offline emulation aborts navigation before the service worker runs.
    // Drop sockets instead. navigator.onLine stays true, so POST attempts may fail.
    const before=attempts.length
    dropped.length=0
    if(useWebKit)disconnected=true
    else await context.setOffline(true)
    const offline=await open('?v=offline')
    await battle(offline)
    if(useWebKit){
      console.log(device,'server disconnected',dropped)
      assert.deepEqual(dropped.filter(r=>r.startsWith('GET ')&&r!=='GET /sw.js'),[])
    }else assert.equal(attempts.length,before)
    assert.equal(posts.length,4)
    assert.deepEqual(errors,[])
    console.log(device,'offline battle and pause passed')
  }finally{await context.close();disconnected=false}
}

const browser=useWebKit?await webkit.launch({headless:true}):
  await chromium.launch({channel:'chrome',headless:true})
try{
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const origin='http://127.0.0.1:'+server.address().port
  for(const device of ['mobile','desktop'])await check(browser,origin,device)

  // The browser determines device share even when a player switches editions.
  const page=await browser.newPage()
  posts.length=0
  await page.goto(origin+'/mobile.html')
  await page.waitForSelector('#ui[data-view=home]')
  await page.waitForLoadState('networkidle')
  assert.deepEqual(posts.map(p=>JSON.parse(p.body)),[{event:'view',device:'desktop',seconds:0}])
  console.log('desktop browser on mobile.html counted as desktop')
}finally{
  server.close()
  server.closeAllConnections()
  await browser.close()
}
