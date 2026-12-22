import {koreanFont} from './korean-font.mjs'
import {build} from 'esbuild'
import {readFile,writeFile} from 'node:fs/promises'
import {basename,relative} from 'node:path'
import {pathToFileURL} from 'node:url'
import {media} from './mobile-media.mjs'

export async function buildPack(online=false,isMobile=true){
const mediaFiles=new Map()
const settings={bundle:true,format:'iife',platform:'browser',write:false,target:'es2022',charset:'utf8',minify:true}
const define={__MOBILE__:String(isMobile),__ONLINE__:String(online),__NO_METRICS__:String(process.env.IRON_DISABLE_METRICS==='1'),__METRICS_ORIGIN__:JSON.stringify(online&&process.env.IRON_METRICS_ORIGIN||'')}
const pack=await build({...settings,define,entryPoints:['src/mobile-pack.js']})
const mobile={...settings,
  define,loader:{'.svg':'text'},
  plugins:[{name:'mobile-media',setup(build){
    build.onResolve({filter:/^\.\/render\.js$/},()=>({path:'renderer',namespace:'mobile'}))
    build.onLoad({filter:/^renderer$/,namespace:'mobile'},()=>({
      contents:'export const createView=canvas=>window.ironEngine.createView(canvas)'
    }))
    build.onLoad({filter:/\.(webp|pcm|mp3)$/},({path})=>{
      const key=basename(path),name=JSON.stringify(key)
      mediaFiles.set(key,relative(process.cwd(),path))
      return {contents:'export default '+(key.endsWith('.webp')?'window.ironPack.image('+name+')':name)}
    })
  }}]
}
const {outputFiles}=await build({...mobile,entryPoints:['src/main.js'],outfile:'game.js'})
const renderer=await build({...mobile,entryPoints:['src/render.js'],globalName:'ironEngine'})
const source=ext=>outputFiles.find(f=>f.path.endsWith(ext)).text
const notices=await Promise.all(['node_modules/three/LICENSE','assets/icons/LICENSE','assets/fonts/OFL.txt','docs/sound.md'].map(path=>readFile(path,'utf8')))
const images=names=>names.split(' ').map(n=>n+'.webp')
const audio='cannon distant bricks engine ricochet clang plate lever slide'.split(' ').map(n=>n+'.pcm')
const common=images('metal_plate rusty_metal_02 armor-wear stowage fx combustion trees bastion industrial')
const ground=name=>images(name+' '+name+'_nor_gl_1k')
const road=ground('asphalt_02'),industrial=images('quay-back debris')
const groups={audio}
function zone(name,files,sky,finalSky=sky){
  for(const [suffix,image] of [['',sky],['5',finalSky]]){
    groups[name+suffix]=[...audio,...common,...files,...(image?images(image):[])]
  }
}
zone('port',[...road,...industrial,'quay-walls.webp','thunder.pcm'],'quay','stormfront')
zone('city',[...road,...industrial,...images('facades outposts district')],'ruins','nightfall')
const terrain=images('facades outposts understory')
zone('dunes',[...ground('coast_sand_03'),...terrain,'gust.pcm'],'dunes','haboob')
zone('snow',[...ground('snow_01'),...terrain,'snow.pcm'],'snow','borealis')
zone('forest',[...ground('forest_ground_04'),...terrain,'leaves.pcm'],'forest','goldwood')
zone('foundry',[...road,...industrial,'quay-walls.webp','steam.pcm'],'smelter')
zone('tunnel',[...road,...images('facades vault')])
const order=new Set(['hero.webp',...groups.port,'storm.mp3',...Object.values(groups).flat()])
for(const key of mediaFiles.keys())if(!order.has(key))throw Error('Unassigned asset '+key)
return {mediaFiles,groups,order,source,notices,pack:pack.outputFiles[0].text,renderer:renderer.outputFiles[0].text}
}

if(import.meta.url===pathToFileURL(process.argv[1]).href){
const {mediaFiles,groups,order,source,notices,pack,renderer}=await buildPack()
const engine=`<script id="engine">${renderer.replace(/<\/script/gi,'<\\/script')}</script>`
const payload={},sizes={}
for(const key of order){
  const data=media(mediaFiles.get(key)).toString('base64')
  sizes[key]=data.length
  payload[key]=data.match(/.{1,98304}/g).map(chunk=>`<script>ironPack.put("${key}","${chunk}")</script>`).join('')
}
const intro=`<!doctype html><html lang="ko"><head><meta charset="utf-8">
<!-- 游戏主架构师 · GPT-6.3 Astra Persistent（OpenAI Codex，AI 助手）
     Lead Game Architect · GPT-6.3 Astra Persistent (OpenAI Codex, AI assistant) -->
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="theme-color" content="#0c1114">
<title>아이언 템페스트 · 모바일판</title><link rel="icon" href="data:image/svg+xml;base64,${(await readFile('site/favicon.svg')).toString('base64')}">
<style>${await koreanFont()}html,body{margin:0;background:#0c1114;overflow:hidden;overscroll-behavior:none}
#game,#ui,#boot{position:fixed;inset:0;width:100%;height:100%;width:100dvw;height:100dvh}
#boot{display:grid;place-content:center;color:#f8eddb;font:700 24px IronKo,system-ui;text-align:center;letter-spacing:.15em}
#boot small{font:14px IronKo,system-ui;color:#dfb572;margin:14px}#boot progress{width:100%;accent-color:#dfb572}</style></head>
<body><canvas id="game"></canvas><div id="ui"></div><div id="boot">아이언 템페스트<small>시작 화면 불러오는 중</small><progress max="1" value="0"></progress></div>
<style>${source('.css').replace(/<\/style/gi,'<\\/style')}</style>
<script>${pack}ironPack.init(${JSON.stringify({sizes,groups})})</script>
${payload['hero.webp']}
<script>${source('.js').replace(/<\/script/gi,'<\\/script')}
document.getElementById('boot').remove()</script>`
const rest=[...order].slice(1).map(key=>payload[key]).join('')
const html=`${intro}${engine}${rest}<!--Poly Haven materials CC0 1.0
${notices.join('\n').replaceAll('-->','--&gt;')}--></body></html>`
const file='Iron-Tempest-Mobile.html',bytes=Buffer.byteLength(html)
const first=Buffer.byteLength(intro+engine)+groups.port.reduce((n,k)=>n+payload[k].length,0)
console.log('menu',Buffer.byteLength(intro),'first battle',first,'bytes')
for(const ext of ['webp','pcm','mp3']){
  const keys=[...order].filter(k=>k.endsWith('.'+ext))
  console.log(ext,keys.length,keys.reduce((n,k)=>n+sizes[k],0),'base64 bytes')
}
if(bytes>=10000000)throw Error('Mobile HTML exceeds budget: '+bytes)
await writeFile(file,html)
console.log(file,bytes,'bytes')
}
