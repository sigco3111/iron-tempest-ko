import {readFile} from 'node:fs/promises'

// Embed a Hangul-only subset so both packaged editions also work fully offline.
export async function koreanFont(){
  const faces=[['regular',400],['bold',700]]
  return (await Promise.all(faces.map(async ([name,weight])=>{
    const font=await readFile(new URL('../assets/fonts/iron-ko-'+name+'.woff2',import.meta.url))
    return `@font-face{font-family:IronKo;src:url(data:font/woff2;base64,${font.toString('base64')}) format('woff2');font-weight:${weight};font-display:swap;unicode-range:U+1100-11FF,U+3130-318F,U+AC00-D7A3}`
  }))).join('\n')
}
