import {createSim} from '../src/sim.js'
import {LEVELS} from '../src/levels.js'
import assert from 'node:assert/strict'
const D=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const A=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z)
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
const clamp=(n,m)=>Math.min(m,Math.max(-m,n))
const slow=process.argv.includes("--slow")
// Hold spawn first. If that fails, try central positions and then side roads.
const plans=[]
const add=(z,offsets=[0],policy='nearest')=>{
  for(const x of offsets)plans.push({x,z,policy})
}
add(54)
for(const z of [27,63,36,45,54,18,9,0,-9]){
  add(z,[0],'weak')
  add(z,[0],'nearest')
}
for(const z of [27,63,54,45,36,18,9]){
  add(z,[9,-9,17,-17,27,-27,36,-36],'weak')
  add(z,[9,-9,17,-17,27,-27,36,-36],'nearest')
}
function run(index,plan){
  let hits=0,shots=0,supplies=0,lastKill=0,maxGap=0
  const s=createSim(index,e=>{
    if(e.type==='shot'&&e.player)shots++
    if(e.type==='impact'&&e.kind==='tank'&&e.player)hits++
    if(e.type==='pickup')supplies++
    if(e.type==='kill'){maxGap=Math.max(maxGap,s.time-lastKill);lastKill=s.time}
  })
  const p=s.player
  let destination={x:0,z:plan.z},arrived=false,aim=p.aim,desiredAim=p.aim,move=0,turn=0,fire=false,stuck=0
  for(let i=0;i<150*60&&s.status==='playing';i++){
    if(i%(slow?12:5)===0){
      if(!arrived&&(D(destination,p)<2.1||stuck>16)){
        if(destination.x===plan.x||stuck>16)arrived=true
        else destination=plan
        stuck=0
      }
      if(!arrived){
        const diff=wrap(A(p,destination)-p.yaw),reverse=Math.abs(diff)>Math.PI/2+.03
        const yaw=reverse?wrap(diff+Math.PI):diff
        turn=clamp(yaw*6,1)
        move=Math.abs(yaw)<.23?(reverse?-1:1):0
        if(move&&!p.speed)stuck++
        else if(p.speed)stuck=0
      }else move=turn=0
      // Lead only visible targets. If behind cover, pre-aim using the tactical map.
      const candidates=[]
      for(const t of s.enemies){
        if(s.occlusion(t.x,t.z))continue
        const range=D(p,t),lead=t.speed*range/135
        const x=t.x+Math.sin(t.yaw)*lead,z=t.z-Math.cos(t.yaw)*lead
        const desired=A(p,s.occlusion(x,z)?t:{x,z})
        const score=plan.policy==='nearest'?range:range*.39+Math.abs(wrap(desired-aim))*6+(t.hp-1)*22+Math.min(40,D(s.base,t))*.2
        candidates.push({desired,score})
      }
      const selected=candidates.sort((a,b)=>a.score-b.score)[0]
      desiredAim=selected?.desired??(s.enemies.length?A(p,s.enemies[0]):aim)
      fire=!!selected
    }
    aim+=clamp(wrap(desiredAim-aim),(slow?1.73:4)/60)
    s.step(1/60,{move,turn,aim,fire:fire&&Math.abs(wrap(aim-desiredAim))<.006})
  }
  return {status:s.status,kills:s.kills,total:s.total,time:+s.time.toFixed(1),hp:p.hp,base:s.base.hp,x:+p.x.toFixed(1),z:+p.z.toFixed(1),shots,hits,supplies,maxGap:+Math.max(maxGap,s.time-lastKill).toFixed(1)}
}
const rows=[]
for(const [i,l] of LEVELS.entries()){
  const history=[]
  for(const plan of plans){
    const result=run(i,plan)
    history.push({plan,result})
    if(result.status==='won')break
  }
  const best=history.find(e=>e.result.status==='won')||history.slice().sort((a,b)=>b.result.kills-a.result.kills)[0]
  const row={number:i+1,name:l.name,tries:history.length,timeout:history.filter(x=>x.result.status==='playing').length,...best}
  rows.push(row)
  console.log(i+1,l.name,history.length,row.timeout,best.result.status,best.result.kills+'/'+best.result.total,best.plan.x,best.plan.z,best.plan.policy,best.result.time)
}
const report={turnRate:slow?1.73:4,updatesPerSecond:slow?5:12,wins:rows.filter(x=>x.result.status==='won').length,stationary:rows.filter(x=>x.tries===1).length,trials:rows.reduce((a,b)=>a+b.tries,0),timeouts:rows.reduce((a,b)=>a+b.timeout,0)}
console.log(report)
assert.equal(report.wins,35,'all 35 missions must have a winning route')
