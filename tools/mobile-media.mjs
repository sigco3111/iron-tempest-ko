import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,readFileSync,renameSync} from 'node:fs'
import {basename,extname} from 'node:path'

const dir=join(tmpdir(),'iron-mobile-pack')
mkdirSync(dir,{recursive:true})
const skies='quay quay-back ruins dunes snow forest smelter stormfront nightfall haboob borealis goldwood'.split(' ')
function webp(name){
  if(name==='hero')return [1672,84]
  if(skies.includes(name))return [1728,78]
  if(name.includes('_nor_gl'))return [512,64]
  if(['trees','bastion','debris'].includes(name))return [1280,65]
  if(['armor-wear','stowage'].includes(name))return [1080,77]
  if(['metal_plate','rusty_metal_02'].includes(name))return [640,62]
  return [896,70]
}
export function media(path){
  const ext=extname(path),name=basename(path,ext)
  const [width,quality]=webp(name)
  const args=ext==='.webp'?['cwebp','-quiet','-m','5','-resize',width,0,'-q',quality,'-alpha_q','65',path,'-o']:
    ['ffmpeg','-v','error',...(ext==='.pcm'?['-f','s16le','-ar','32000','-ac','1']:[]),
      '-i',path,'-codec:a','libmp3lame','-b:a','96k','-f','mp3']
  const key=createHash('sha256').update(JSON.stringify(args)).update(readFileSync(path)).digest('hex')
  const file=dir+'/'+key
  if(!existsSync(file)){
    const tmp=file+'.'+process.pid
    execFileSync(args[0],[...args.slice(1),tmp].map(String))
    renameSync(tmp,file)
  }
  return readFileSync(file)
}
