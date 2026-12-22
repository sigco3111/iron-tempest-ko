import assert from 'node:assert/strict'
import {readFile,mkdir} from 'node:fs/promises'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {extname} from 'node:path'
import {chromium,devices} from 'playwright-core'

const out=process.env.IRON_QA_SCREENSHOTS
if(out)await mkdir(out,{recursive:true})
const formats={'.html':'text/html; charset=utf-8','.js':'text/javascript','.webp':'image/webp','.mp3':'audio/mpeg','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon'}
const root=new URL('../dist-web/',import.meta.url)
const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname.match(/^\/iron-tempest\/((?:assets\/)?[\w.-]*)$/)?.[1]
  if(req.method!=='GET'||path===undefined)return res.writeHead(404).end()
  try{
    const data=await readFile(new URL(path||'index.html',root))
    res.writeHead(200,{'content-type':formats[extname(path||'index.html')]||'application/octet-stream'}).end(data)
  }catch{res.writeHead(404).end()}
})
server.listen(0,'127.0.0.1'); await once(server,'listening')
const base=`http://127.0.0.1:${server.address().port}/iron-tempest/`
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
try{
  for(const mobile of process.argv.includes('--mobile')?[true]:process.argv.includes('--desktop')?[false]:[false,true]){
    const portrait=mobile&&process.argv.includes('--portrait')
    const kind=portrait?'mobile-portrait':mobile?'mobile':'desktop'
    const edition=mobile?'mobile':'desktop'
    const context=await browser.newContext(mobile?{...devices[portrait?'iPhone 13':'iPhone 13 landscape'],...(portrait?{viewport:{width:320,height:640}}:{}),deviceScaleFactor:1}:{viewport:{width:960,height:540}})
    try{
      const page=await context.newPage()
      const errors=[],posts=[]
      page.on('console',msg=>{if(msg.type()==='error')console.error(kind,msg.text().slice(0,500))})
      page.on('pageerror',err=>console.error(kind,err.message))
      await page.exposeFunction('announceIronView',(name,text)=>console.log(kind,name,text))
      await page.addInitScript(()=>new MutationObserver(()=>{const ui=document.querySelector('#ui');const view=ui?.dataset.view;if(view!==window.lastIronView){window.lastIronView=view;window.announceIronView(view,view==='error'?ui.innerText:'')}}).observe(document,{attributes:true,childList:true,subtree:true,attributeFilter:['data-view']}))
      page.on('pageerror',err=>errors.push(err.message))
      context.on('request',req=>{if(req.method()==='POST')posts.push(req.url())})
      const shot=async n=>{if(out)await page.screenshot({path:`${out}/iron-${kind}-${n}.png`,timeout:60000})}
      const view=name=>page.locator(`#ui[data-view=${name}]`).waitFor({timeout:55000})
      const action=async name=>mobile?page.locator(`[data-do=${name}]`).tap():page.locator(`[data-do=${name}]`).click()
      await page.goto(base)
      await view('home')
      assert.ok(page.url().endsWith(`${edition}.html`))
      assert.equal(await page.locator('html').getAttribute('lang'),'ko')
      assert.equal(await page.locator('h1').textContent(),'아이언 템페스트')
      await page.evaluate(()=>document.fonts.ready)
      assert(await page.evaluate(()=>document.fonts.check('700 18px IronKo','아이언 템페스트')))
      await shot('menu')
      await action('levels')
      assert.equal(await page.locator('[data-do=choose]').count(),35)
      assert.match(await page.locator('.it-summary').textContent(),/방파제/)
      if(process.env.IRON_QA_ALL_SCREENS)await shot('missions')
      await action('back')
      await action('guide')
      assert.match(await page.locator('#ui').innerText(),/한글 입력 상태에서도/)
      if(process.env.IRON_QA_ALL_SCREENS)await shot('guide')
      await action('back')
      await action('settings')
      const low=page.locator('[data-key=quality][data-value=low]')
      if(mobile)await low.tap();else await low.click()
      if(process.env.IRON_QA_ALL_SCREENS)await shot('settings')
      await action('back')
      await action('start'); await view('battle')
      if(mobile){
        const labels=await page.locator('[data-touch=thermal] span,[data-touch=center] span').evaluateAll(nodes=>nodes.map(el=>{
          const range=document.createRange();range.selectNodeContents(el);const rect=range.getBoundingClientRect(),button=el.parentElement.getBoundingClientRect();
          return {text:el.textContent,lines:range.getClientRects().length,inside:rect.left>=button.left&&rect.right<=button.right};
        }))
        assert.deepEqual(labels,[{text:'열상',lines:1,inside:true},{text:'복귀',lines:1,inside:true}])
      }
      if(process.argv.includes('--visual-only')){await shot('battle');continue}
      const speed=sign=>page.waitForFunction(s=>{
        const n=parseInt(document.querySelector('.it-speed span')?.textContent)
        return s===0?n===0:Math.sign(n)===s&&Math.abs(n)>2
      },sign,{timeout:15000})
      const bearing=sign=>page.waitForFunction(({sign,mobile})=>{
        const value=document.querySelector(mobile?'[data-touch=center] small':'.it-speed small')?.textContent||''
        return new RegExp((sign>0?'우':'좌')+' [1-9]\\d*°').test(value)
      },{sign,mobile},{timeout:15000})
      if(!process.argv.includes('--extra-only'))for(const [letter,sign] of [['w',1],['s',-1]]){
        await page.keyboard.down(letter);await speed(sign);await page.keyboard.up(letter);await speed(0);console.log(kind,letter,'OK')
      }
      if(!process.argv.includes('--extra-only'))for(const [letter,sign] of [['a',-1],['d',1]]){
        await page.keyboard.press('q'); await page.keyboard.down(letter)
        await bearing(sign);await page.keyboard.up(letter);console.log(kind,letter,'OK')
      }
      // Browser event model for Korean composition, not a physical Korean keyboard test.
      const cdp=await context.newCDPSession(page)
      await cdp.send('Input.dispatchKeyEvent',{type:'keyDown',key:'ㅈ',code:'KeyW',windowsVirtualKeyCode:87})
      await speed(1)
      await cdp.send('Input.dispatchKeyEvent',{type:'keyUp',key:'ㅈ',code:'KeyW',windowsVirtualKeyCode:87})
      await speed(0)
      console.log(kind,'Hangul key OK')
      if(mobile){
        const box=await page.locator('[data-touch=stick]').boundingBox()
        const x=Math.round(box.x+box.width/2),y=Math.round(box.y+box.height/2)
        const touch=async(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts})
        await touch('touchStart',[{x,y}]);await touch('touchMove',[{x,y:y-40}]);await speed(1)
        await touch('touchEnd',[]);await speed(0);console.log(kind,'Native touch OK')
      }
      if(out)await shot('battle')
      await page.keyboard.down('w');await speed(1)
      await page.keyboard.press('p');await view('pause')
      await page.keyboard.up('w')
      await page.keyboard.press('p');await view('battle');await speed(0)
      assert.deepEqual(errors,[])
      assert.deepEqual(posts,[],'published-style build must not send analytics')
      console.log(kind,'35 missions, Korean menus, WASD, Hangul key event, pause/resume; touch drive checked on mobile')
    }finally{await context.close()}
  }
}finally{await browser.close();server.close()}
