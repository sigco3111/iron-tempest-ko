import {koreanFont} from './korean-font.mjs'
import {createHash} from 'node:crypto'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {extname,join} from 'node:path'
import {buildPack} from './build-mobile.mjs'
import {media} from './mobile-media.mjs'

const out=process.argv[2]||'dist-web'
await mkdir(join(out,'assets'),{recursive:true})
const digest=data=>createHash('sha256').update(data).digest('hex')
async function emit(file,data){
  if(Buffer.byteLength(data)>25*1024*1024)throw Error(file+' exceeds 25 MiB')
  await writeFile(join(out,file),data)
}
const read=name=>readFile('site/'+name,'utf8')
const cache=await read('cache.js'),start=await read('start.js')
const icons=`<link rel="icon" href="favicon.ico" sizes="16x16 32x32 48x48">
<link rel="icon" href="favicon.svg" type="image/svg+xml" sizes="any">
<link rel="apple-touch-icon" href="apple-touch-icon.png" sizes="180x180">`
for(const name of ['favicon.ico','favicon.svg','apple-touch-icon.png'])await emit(name,await readFile('site/'+name))
const pages={},editions={}
async function page(name,html){
  html=html.replace('</title>','</title>\n'+icons)
  pages[name]=digest(html)
  html=html.replace('<head>','<head><meta name="iron-release" content="'+pages[name]+'">')
  await emit(name+'.html',html)
  return Buffer.byteLength(html)
}
const font=await koreanFont()
const index=(await read('index.html')).replace('<style>','<style>'+font)
await page('index',process.argv.includes('--pages')?index.replace(/href="(mobile|desktop)\.html"/g,'href="$1"'):index)
for(const edition of ['mobile','desktop']){
  const mobile=edition==='mobile'
  const {pack,renderer,order,source,mediaFiles,groups,notices}=await buildPack(true,mobile)
  const files=editions[edition]={}
  const scripts={menu:source('.js'),engine:renderer}
  let total=0,first=0,intro=0
  for(const name of ['menu','engine',...order]){
    const path=mediaFiles.get(name)
    const data=scripts[name]?Buffer.from(scripts[name]):mobile?media(path):await readFile(path)
    const ext=scripts[name]?'.js':mobile&&name.endsWith('.pcm')?'.mp3':extname(name)
    const file='assets/'+digest(data)+ext
    await emit(file,data)
    files[name]=file
    total+=data.length
    if(name==='hero.webp'||name==='menu')intro+=data.length
    if(name==='engine'||groups.port.includes(name))first+=data.length
  }
  const script=[pack,cache,start,'startGame('+JSON.stringify({edition,files,groups})+')'].join('\n')
  const html=`<!doctype html><html lang="ko"><head><meta charset="utf-8">
<!-- 游戏主架构师 · GPT-6.3 Astra Persistent（OpenAI Codex，AI 助手）
     Lead Game Architect · GPT-6.3 Astra Persistent (OpenAI Codex, AI assistant) -->
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0c1114"><meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<title>아이언 템페스트 · ${mobile?'모바일판':'IRON TEMPEST'}</title>
<style>${font}html,body{margin:0;background:#0c1114;overflow:hidden;overscroll-behavior:none}
#game,#ui,#boot{position:fixed;inset:0;width:100%;height:100%;width:100dvw;height:100dvh}
.it-corner::before{content:var(--cache-label);align-self:center;white-space:nowrap;color:#f8eddb;background:#071521a8;padding:.4em .75em;font:600 clamp(11px,1vw,15px)/1.4 IronKo,system-ui;border-radius:3px}
#boot{display:grid;place-content:center;color:#f8eddb;font:700 22px IronKo,system-ui;text-align:center}
${source('.css').replace(/<\/style/gi,'<\\/style')}</style></head>
<body><canvas id="game"></canvas><div id="ui"></div><div id="boot">아이언 템페스트 · 시작 화면 불러오는 중</div>
<script>${script.replace(/<\/script/gi,'<\\/script')}</script>
<!--Poly Haven materials CC0 1.0
${notices.join('\n').replaceAll('-->','--&gt;')}--></body></html>`
  const bytes=await page(edition,html)
  const menu=bytes+intro
  console.log(edition,'menu',menu,'first battle',menu+first,'all',total+bytes,'bytes')
}
const manifest=JSON.stringify({pages,editions})
await emit('sw.js',`const {pages,editions}=${manifest}\n${cache}\n${await read('sw.js')}`)
