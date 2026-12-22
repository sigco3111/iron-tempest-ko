import {koreanFont} from './korean-font.mjs'
import {build} from 'esbuild'
import {readFile,writeFile} from 'node:fs/promises'
const {outputFiles}=await build({
  entryPoints:['src/main.js'],define:{__ONLINE__:'false'},bundle:true,format:'iife',platform:'browser',
  outfile:'game.js',write:false,target:'es2022',charset:'utf8',minify:true,
  loader:{'.webp':'dataurl','.jpg':'dataurl','.jpeg':'dataurl','.png':'dataurl',
    '.pcm':'binary','.mp3':'dataurl','.svg':'text','.woff2':'dataurl'}
})
const source=ext=>outputFiles.find(f=>f.path.endsWith(ext)).text
const notices=await Promise.all(['node_modules/three/LICENSE','assets/icons/LICENSE','assets/fonts/OFL.txt','docs/sound.md'].map(path=>readFile(path,'utf8')))
const html=`<!doctype html>
<html lang="ko"><head><meta charset="utf-8">
<!-- 游戏主架构师 · GPT-6.3 Astra Persistent（OpenAI Codex，AI 助手）
     Lead Game Architect · GPT-6.3 Astra Persistent (OpenAI Codex, AI assistant) -->
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>아이언 템페스트 · IRON TEMPEST</title><link rel="icon" href="data:image/svg+xml;base64,${(await readFile('site/favicon.svg')).toString('base64')}">
<style>${await koreanFont()}body{margin:0;background:#0c1114;overflow:hidden}#game,#ui{position:fixed;inset:0;width:100%;height:100%}
${source('.css').replace(/<\/style/gi,'<\\/style')}</style></head>
<body><canvas id="game"></canvas><div id="ui"></div>
<!--${notices.join('\n').replaceAll('-->','--&gt;')}-->
<script>${source('.js').replace(/<\/script/gi,'<\\/script')}</script></body></html>`
await writeFile('Iron-Tempest-Desktop.html',html)
console.log('Iron-Tempest-Desktop.html',Buffer.byteLength(html),'bytes')
