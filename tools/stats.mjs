import {spawnSync} from 'node:child_process'
import {existsSync} from 'node:fs'
import {mkdir,readFile,writeFile,chmod} from 'node:fs/promises'
import {homedir} from 'node:os'
import {dirname,isAbsolute,join} from 'node:path'
import {parseArgs} from 'node:util'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('../',import.meta.url))
const output=join(homedir(),'Library','Caches','Iron-Tempest')
const defaultReport=join(output,'Iron-Tempest-Stats.html')
const fields=['pv','starts','clears','play_seconds','mobile_views']
const labels=['访问 PV','开局','通关','战斗时长','手机 PV 占比']
const day=ms=>new Date(ms+8*3600000).toISOString().slice(0,10)

async function query(){
  const sql=await readFile(join(root,'server/report.sql'),'utf8')
  const local=join(root,'node_modules/.bin/wrangler')
  const args=['d1','execute','iron-tempest-metrics','--remote','--json','--command='+sql]
  const run=(cmd,args)=>spawnSync(cmd,args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe'],
    env:{...process.env,CI:'true',WRANGLER_SEND_METRICS:'false'}})
  let result=run(existsSync(local)?local:'wrangler',args)
  if(result.error?.code==='ENOENT')result=run('npx',['--yes','wrangler@4.176.2',...args])
  if(result.status!==0)throw Error('D1 查询失败。请检查网络、Node.js、Wrangler 登录状态及数据库读取权限，再重新运行。')
  return result.stdout
}

function parse(json){
  const [result]=JSON.parse(json)
  if(result?.success===false||!Array.isArray(result?.results))throw Error('需要 Wrangler D1 的 --json 查询结果。')
  for(const row of result.results){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(row.day)||!fields.every(k=>Number.isSafeInteger(row[k])&&row[k]>=0)||row.mobile_views>row.pv)
      throw Error('日期或统计值无效，请核对 report.sql 查询结果。')
  }
  return result.results.sort((a,b)=>b.day.localeCompare(a.day))
}

function values(row){
  const {pv,starts,clears,play_seconds:s,mobile_views}=row
  const duration=[Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0')).join(':')
  return [pv,starts,clears,duration,pv?(100*mobile_views/pv).toFixed(2)+'%':'无访问']
}
function render(rows,imported){
  const now=Date.now()
  const dates=Array.from({length:7},(_,i)=>day(now-(6-i)*86400000))
  const week=dates.map(d=>rows.find(r=>r.day===d))
  const today=week.at(-1)
  const sum=Object.fromEntries(fields.map(k=>[k,week.reduce((n,r)=>n+(r?.[k]||0),0)]))
  const peak=Math.max(1,...week.map(r=>r?.pv||0))
  const summary=(title,row)=>{
    console.log(title,row?values(row).map((v,i)=>labels[i]+' '+v).join(' · '):'无数据')
    return '<h2>'+title+'</h2>'+(row?'<dl>'+values(row).map((v,i)=>'<div><dt>'+labels[i]+'</dt><dd>'+v+'</dd></div>').join('')+'</dl>':'<p>无数据</p>')
  }
  const stamp=new Date(now+8*3600000).toISOString().slice(0,19).replace('T',' ')
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>钢铁雷雨 · 私有统计</title>
<style>
*{box-sizing:border-box}body{margin:0 auto;padding:32px 5vw;max-width:1140px;background:#0c151c;color:#eef4f5;font:15px/1.5 system-ui,sans-serif;font-variant-numeric:tabular-nums}
header{border-bottom:1px solid #39505b;padding-bottom:16px}small,dd{color:#ffb451}small{letter-spacing:.15em;font-weight:700}
h1{margin:4px 0;font-size:32px}h2{margin:28px 0 10px;font-size:18px}p,dt,th,time{color:#b2c4cd}p{margin:6px 0}
dl,figure{display:grid;gap:2px;margin:0}dl{grid-template-columns:repeat(5,1fr)}dl div,figure{background:#152630;padding:16px}
dd{margin:6px 0 0;font-size:clamp(18px,2.3vw,28px);font-weight:700}
figure{grid-template-columns:repeat(7,1fr);align-items:end;text-align:center;font-size:13px}
figure i{display:block;margin:6px auto;background:#ffb451;width:min(55%,52px)}
section{overflow:auto}table{width:100%;border-collapse:collapse;white-space:nowrap}td,th{text-align:right;padding:10px 12px;border-bottom:1px solid #293e48}tr>:first-child{text-align:left}footer{margin-top:24px;font-size:13px}
@media(max-width:680px){dl{grid-template-columns:repeat(2,1fr)}dl div{padding:10px}figure{padding:12px 3px;font-size:11px}body{padding-top:20px}}
</style><header><small>IRON TEMPEST / PRIVATE</small><h1>钢铁雷雨 · 游戏统计</h1>
<time>北京时间 ${stamp} · ${imported?'本地快照生成时间':'查询更新时间'}</time></header>
${summary('今日',today)}${summary('近 7 日（含今日）',week.some(Boolean)&&sum)}
<h2>近 7 日访问 PV</h2>
<figure>${dates.map((d,i)=>`<div>${week[i]?.pv??'—'}<i style="height:${100*(week[i]?.pv||0)/peak}px"></i>${d.slice(5)}</div>`).join('')}</figure>
<h2>每日明细</h2>
${rows.length?`<section><table><thead><tr><th>日期</th>${labels.map(l=>'<th>'+l+'</th>').join('')}</tr></thead>
<tbody>${rows.map(row=>'<tr><td>'+row.day+'</td>'+values(row).map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')}</tbody></table></section>`:'<p>无数据</p>'}
<footer><p>按北京时间自然日汇总。访问为页面浏览次数，非独立人数。战斗时长按时、分、秒显示。手机占比为期间手机 PV 除以总 PV，总 PV 为零时显示“无访问”。图中横线表示当日无记录。</p>
<p>仅包含成功上报的汇总数据，离线游玩和关闭统计的活动不计入。本页仅保存在本机，重新运行命令可更新。</p></footer></html>`
}

try{
  const {values:{input,output:report=defaultReport}}=parseArgs({options:{input:{type:'string'},output:{type:'string'}}})
  if(!isAbsolute(report)||!report.endsWith('.html'))throw Error('--output 需要以 .html 结尾的绝对文件路径。')
  const rows=parse(input!==undefined?await readFile(input,'utf8'):await query())
  const html=render(rows,input!==undefined)
  await mkdir(dirname(report),{recursive:true,mode:0o700})
  await writeFile(report,html,{mode:0o600})
  await chmod(report,0o600)
  console.log(report)
}catch(error){
  console.error(error instanceof SyntaxError||error instanceof TypeError?'无法解析 Wrangler JSON，请核对输入文件。':error.message)
  process.exitCode=1
}
