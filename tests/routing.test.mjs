import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {runInNewContext} from 'node:vm'
import {join} from 'node:path'

const source=await readFile('site/index.html','utf8')
async function route({ua='',mobile=false,touch=0,pointers=[],online=true,cached=[]},html=source){
  const links=Object.fromEntries([...html.matchAll(/<a id="(\w+)" href="([^"]+)"/g)].map(m=>[m[1],m[2]]))
  let target
  await runInNewContext(html.split('<script>')[1].split('</script>')[0],{
    navigator:{userAgent:ua,userAgentData:{mobile},maxTouchPoints:touch,onLine:online},
    localStorage:{getItem:()=>cached.at(-1)},
    caches:{match:async path=>cached.includes(path.replace('.html',''))},
    matchMedia:query=>({matches:pointers.includes(query)}),
    document:{getElementById:id=>({getAttribute:()=>links[id]})},
    location:{href:'https://example.org/iron-tempest/',replace:path=>{target=path}},URL
  })
  return target
}

test('phone and tablet signals take priority over screen width, mouse and last edition',async()=>{
  for(const input of [{mobile:true},{ua:'iPhone'},{ua:'iPad'},{ua:'Android 14; Tablet'},{ua:'Macintosh',touch:5}]){
    assert.equal(await route({...input,pointers:['(pointer: fine)'],cached:['desktop']}),'mobile.html')
  }
  assert.equal(await route({pointers:['(pointer: coarse)']}),'mobile.html')
})

test('a narrow mouse desktop or hybrid laptop can return from the manual mobile link',async()=>{
  const narrow='(max-width: 768px)'
  for(const pointers of [[narrow,'(pointer: fine)'],['(pointer: coarse)','(any-pointer: fine)']]){
    assert.equal(await route({ua:'Windows NT',touch:10,pointers,cached:['mobile']}),'desktop.html')
  }
  assert.equal(await route({pointers:[narrow]}),'desktop.html')
})

test('offline prefers the matching edition and can fall back to the only cached one',async()=>{
  assert.equal(await route({online:false,cached:['mobile']}),'mobile.html')
  assert.equal(await route({mobile:true,online:false,cached:['desktop']}),'desktop.html')
  assert.equal(await route({mobile:true,online:false,cached:['mobile','desktop']}),'mobile.html')
})

// With both builds available, check the emitted links and SW marker without rebuilding media in npm test.
if(process.env.IRON_ROUTE_BUILDS){
  for(const target of ['pages','github'])test(target+' links and worker release agree',async()=>{
    const dir=join(process.env.IRON_ROUTE_BUILDS,target)
    const html=await readFile(join(dir,'index.html'),'utf8')
    for(const icon of ['favicon.ico','favicon.svg','apple-touch-icon.png']){
      assert.deepEqual(await readFile(join(dir,icon)),await readFile(join('site',icon)))
    }
    for(const page of [html,await readFile(join(dir,'mobile.html'),'utf8'),await readFile(join(dir,'desktop.html'),'utf8')]){
      assert.match(page,/<link rel="icon" href="favicon\.ico"/)
      assert.match(page,/<link rel="icon" href="favicon\.svg"/)
      assert.match(page,/<link rel="apple-touch-icon" href="apple-touch-icon\.png"/)
    }
    const worker=await readFile(join(dir,'sw.js'),'utf8')
    const marker=html.match(/name="iron-release" content="([a-f0-9]+)"/)[1]
    assert.ok(worker.includes('"index":"'+marker+'"'))
    for(const mobile of [true,false]){
      const edition=mobile?'mobile':'desktop'
      const path=await route({mobile},html)
      assert.equal(path,edition+(target==='pages'?'':'.html'))
    }
  })
}
