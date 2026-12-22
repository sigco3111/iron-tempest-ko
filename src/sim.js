import {LEVELS} from './levels.js'
import {EYE_HEIGHT,REST_PITCH,clampPitch} from './aim.js'

const cell=i=>(i-10)*9, index=x=>Math.floor(x/9+10.5)
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const bearing=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z)
const angle=a=>Math.atan2(Math.sin(a),Math.cos(a))
const clamp=(n,r)=>Math.max(-r,Math.min(r,n))
const types={
  m1:[6,13,1.26], t72:[1,6.2,4.8], t80:[1,9.6,4.1],
  t90:[2,7.1,3.8], t14:[3,6.8,3.3]
}

// Clip the entire segment against each slab, including entry through the roof.
function hit(x,z,dx,dz,w,h,y=0,dy=0,bottom=0,top=Infinity) {
  let lo=0,hi=1
  if(dx===0){if(Math.abs(x)>w) return Infinity}
  else {
    const a=(-w-x)/dx,b=(w-x)/dx
    lo=Math.max(lo,Math.min(a,b)); hi=Math.min(hi,Math.max(a,b))
  }
  if(dz===0){if(Math.abs(z)>h) return Infinity}
  else {
    const a=(-h-z)/dz,b=(h-z)/dz
    lo=Math.max(lo,Math.min(a,b)); hi=Math.min(hi,Math.max(a,b))
  }
  if(dy===0){if(y<bottom||y>top)return Infinity}
  else {
    const a=(bottom-y)/dy,b=(top-y)/dy
    lo=Math.max(lo,Math.min(a,b)); hi=Math.min(hi,Math.max(a,b))
  }
  return lo<=hi?lo:Infinity
}

export function createSim(levelIndex=0,onEvent=()=>{}) {
  const level=LEVELS[levelIndex],grid=level.grid.map(r=>r.slice())
  const blocks=grid.map(r=>r.map(k=>k==='B'?15:0))
  const difficulty=levelIndex/34
  const base={x:0,z:81,hp:5,maxHp:5}
  let serial=0,sent=0,spawnWait=0,remaining=0
  function tank(type,x,z,yaw){
    const [maxHp,,reloadTime]=types[type]
    return {id:++serial,type,x,z,yaw,aim:yaw,hp:maxHp,maxHp,speed:0,recoil:0,
      reload:0,reloadTime:type==='m1'?reloadTime:reloadTime-.73*difficulty}
  }
  const player=Object.assign(tank('m1',0,54,0),{shield:6,rank:0,pitch:REST_PITCH})
  const enemies=[],shells=[],pickups=[],waveSize=2+Math.floor(levelIndex/12)
  const wallHeights=new Float32Array(21*21*4)
  const s={level,grid,blocks,wallHeights,base,player,enemies,shells,pickups,kills:0,total:level.total,
    time:0,status:'playing',threat:0,baseDanger:false,step,occlusion,target,sightAt,
    wave:0,waves:Math.ceil(level.total/waveSize),nextWave:0}
  const event=(type,props)=>onEvent({type,...props})

  function terrain(x,z,dx,dz,pad=0,drive=false,y=0,dy=0) {
    let first=Infinity,obstacle
    const x0=Math.max(0,index(Math.min(x,x+dx)-pad)),x1=Math.min(20,index(Math.max(x,x+dx)+pad))
    const z0=Math.max(0,index(Math.min(z,z+dz)-pad)),z1=Math.min(20,index(Math.max(z,z+dz)+pad))
    for(let row=z0;row<=z1;row++) for(let col=x0;col<=x1;col++){
      const k=grid[row][col]
      if(k==='.'||k==='F'||(!drive&&k==='W'))continue
      const brick=k==='B',half=(brick?2.25:4.5)+pad
      for(let q=0;q<(brick?4:1);q++){
        if(brick&&!(blocks[row][col]&(1<<q)))continue
        const X=cell(col)+(brick?(q%2?2.25:-2.25):0)
        const Z=cell(row)+(brick?(q<2?-2.25:2.25):0)
        const top=brick?(wallHeights[(row*21+col)*4+q]||4.9):k==='H'?5.95:4.93
        const t=hit(x-X,z-Z,dx,dz,half,half,y,dy,0,top)
        if(t<first){
          first=t
          obstacle={t,row,col,q,kind:brick?'brick':k==='H'?'base':'steel'}
        }
      }
    }
    return obstacle
  }
  function occlusion(x,z){
    const wall=terrain(player.x,player.z,x-player.x,z-player.z)
    return wall ? wall.kind==='brick'?.64:.9 : 0
  }

  // The swept centre segment plus 1.92 m on either side approximates the hull.
  function fits(t,x,z,yaw){
    const dx=1.69*Math.sin(yaw),dz=-1.69*Math.cos(yaw)
    if(Math.max(Math.abs(x)+Math.abs(dx),Math.abs(z)+Math.abs(dz))>92.58)return false
    if(terrain(x-dx,z-dz,2*dx,2*dz,1.92,true))return false
    const close=o=>{
      if(o===t||Math.abs(x-o.x)>7.6||Math.abs(z-o.z)>7.6)return false
      const a=1.69*Math.sin(o.yaw),b=-1.69*Math.cos(o.yaw)
      for(const i of [-1,0,1]) for(const j of [-1,0,1])
        if((x+i*dx-o.x-j*a)**2+(z+i*dz-o.z-j*b)**2<3.84**2)return true
      return false
    }
    return !close(player)&&!enemies.some(close)
  }
  function drive(t,turn,speed,dt) {
    if(turn&&fits(t,t.x,t.z,t.yaw+turn))t.yaw=angle(t.yaw+turn)
    const x=t.x+Math.sin(t.yaw)*speed*dt,z=t.z-Math.cos(t.yaw)*speed*dt
    t.speed=0
    if(speed&&fits(t,x,z,t.yaw)) {t.x=x;t.z=z;t.speed=speed}
  }
  function fire(t,origin) {
    const own=t===player
    t.reload=t.reloadTime
    t.recoil=1
    const shot={x:origin?.x??t.x,y:own?EYE_HEIGHT:2.08,z:origin?.z??t.z,
      yaw:origin?.yaw??t.aim,pitch:origin?.pitch??t.pitch??0,player:own}
    shells.push({id:++serial,...shot,power:own&&player.rank>=2?2:1})
    event('shot',{...shot,id:t.id})
  }
  function dropSupply(t,kind){
    const p={id:++serial,x:t.x,z:t.z,yaw:t.yaw,kind}
    const corners=[-1.25,1.25]
    for(const offset of [Math.PI,0,Math.PI/2,-Math.PI/2]){
      const x=t.x+3.28*Math.cos(t.yaw+offset),z=t.z+3.28*Math.sin(t.yaw+offset)
      if(corners.every(u=>corners.every(v=>{
        const cell=grid[index(z+v)]?.[index(x+u)]
        return cell==='.'||cell==='F'
      }))){
        p.x=x
        p.z=z
        break
      }
    }
    pickups.push(p)
  }
  function destroy(t) {
    enemies.splice(enemies.indexOf(t),1)
    s.kills++
    event('kill',{x:t.x,z:t.z,id:t.id})
    event('impact',{kind:'explosion',x:t.x,y:0,z:t.z,pitch:0,player:true})
    if(s.kills%2===1&&s.kills<s.total) {
      const kind=['upgrade','shield','repair'][((s.kills-1)/2)%3]
      dropSupply(t,kind)
    }
  }
  function trace(b,d) {
    const dx=Math.sin(b.yaw)*d,dz=-Math.cos(b.yaw)*d
    const y=b.y??2.08,dy=b.player?Math.tan(b.pitch??0)*d:0
    let wall=terrain(b.x,b.z,dx,dz,0,false,y,dy)
    let first=wall?.t??Infinity,target
    if(dy<0&&y+dy<=0&&-y/dy<first){
      first=-y/dy
      wall=null
    }
    const check=t=>{
      const x=b.x-t.x,z=b.z-t.z
      function box(yaw,w,h,bottom,top){
        const c=Math.cos(yaw),a=Math.sin(yaw)
        return hit(x*c+z*a,z*c-x*a,dx*c+dz*a,dz*c-dx*a,w,h,y,dy,bottom,top)
      }
      // The turret rotates independently. Incoming fire keeps its planar hull test.
      const time=b.player?Math.min(box(t.yaw,1.89,3.57,0,1.56),
        box(t.aim,1.55,1.78,1.56,t.type==='t14'?2.75:2.52)):box(t.yaw,1.89,3.57,0,Infinity)
      if(time<first){first=time;target=t}
    }
    if(b.player) enemies.forEach(check)
    else check(player)
    return {dx,dy,dz,first,wall,target}
  }
  function target(yaw=player.aim,pitch=player.pitch,x=player.x,z=player.z){
    const {target:t}=trace({x,y:EYE_HEIGHT,z,yaw,pitch,player:true},Math.SQRT2*21*9)
    return t?{type:t.type,distance:dist({x,z},t),hp:t.hp,maxHp:t.maxHp}:null
  }
  function sightAt(t,x=player.x,z=player.z){
    if(!enemies.includes(t))return null
    const range=dist({x,z},t),pitch=Math.atan2(1.3-EYE_HEIGHT,range)
    if(clampPitch(pitch)!==pitch)return null
    const yaw=bearing({x,z},t)
    const hit=trace({x,y:EYE_HEIGHT,z,yaw,pitch,player:true},range)
    return hit.target===t?{yaw,pitch}:null
  }
  function flight(b,dt) {
    const {dx,dy,dz,first,wall,target}=trace(b,dt*(b.player?135:78))
    const fraction=Math.min(1,first)
    b.x+=dx*fraction; b.z+=dz*fraction; b.y=(b.y??2.08)+dy*fraction
    if(first===Infinity){
      if(Math.max(Math.abs(b.x),Math.abs(b.z))<94.5)return false
      if(b.player)return true
    }
    const kind=target?'tank':wall?.kind??'ground'
    event('impact',{kind,x:b.x,y:b.y,z:b.z,pitch:b.pitch??0,player:b.player})
    if(kind==='brick') {
      const {row,col,q}=wall
      blocks[row][col]&=~(1<<q)
      if(!blocks[row][col])grid[row][col]='.'
      event('block',{row,col,q})
    }else if(target&&b.player) {
      target.hp-=b.power
      if(target.hp<=0)destroy(target)
    }else if(!b.player&&(kind==='base'||(target&&player.shield<=0))){
      const victim=target||base
      victim.hp=Math.max(0,victim.hp-1)
      if(target)player.shield=1.5
      event('damage',{target:target?'player':'base',yaw:angle(b.yaw+Math.PI)})
    }
    return true
  }

  // Replan over open roads at junctions, avoiding occupied squares.
  function route(t,goal){
    const start=index(t.z)*21+index(t.x), end=index(goal.z)*21+index(goal.x)
    const prev=new Int16Array(441).fill(-1),queue=[start]
    const occupied=new Set(enemies.filter(o=>o!==t).map(o=>index(o.z)*21+index(o.x)))
    prev[start]=start
    let best=start,score=Infinity
    for(let i=0;i<queue.length;i++){
      const at=queue[i],r=Math.floor(at/21),c=at%21
      const cost=Math.abs(cell(r)-goal.z)+Math.abs(cell(c)-goal.x)
      if(cost<score){best=at;score=cost}
      if(at===end)break
      for(const next of [at+21,at+t.side,at-t.side,at-21]){
        const x=next%21,z=Math.floor(next/21)
        if(Math.abs(x-c)>1||prev[next]!==-1||occupied.has(next))continue
        const kind=grid[z][x]
        if(kind!=='.'&&kind!=='F')continue
        prev[next]=at
        queue.push(next)
      }
    }
    while(prev[best]!==start)best=prev[best]
    return {x:cell(best%21),z:cell(Math.floor(best/21))}
  }

  function ai(t,dt){
    const range=dist(t,player),home=dist(t,base)
    const sees=range<70&&!terrain(t.x,t.z,player.x-t.x,player.z-t.z)
    const path=home<39?terrain(t.x,t.z,base.x-t.x,base.z-t.z):null
    const assault=path&&path.kind!=='steel'&&(!sees||t.raider&&range>23)
    const target=assault?base:sees?player:null
    if(home<39)s.baseDanger=true
    s.threat=Math.max(s.threat,1-Math.min(home,range)/82)
    if(target){
      const diff=angle(bearing(t,target)-t.aim)
      t.aim=angle(t.aim+clamp(diff,dt*1.28))
      t.lock+=dt
      if(t.reload<=0&&t.lock>1.3-difficulty*.45&&Math.abs(diff)<.026)fire(t)
      const advancing=t.raider||(level.leadSlot&&t.type==='t14')
      if(assault||range<(advancing?24:48)){
        t.speed=0
        const face=angle(bearing(t,target)-t.yaw)
        drive(t,clamp(face,dt*.85),0,dt)
        return
      }
    }else {
      t.lock=0
      t.aim=angle(t.aim+clamp(angle(t.yaw-t.aim),dt*.91))
    }
    if(t.flank&&t.z>=26)t.flank=false
    const goal=t.flank?{x:54*t.side,z:27}:t.raider?{x:t.side*18,z:81}:player
    t.retry-=dt
    if(!t.next||dist(t,t.next)<.25||t.retry<=0){
      t.next=route(t,goal)
      t.retry=3.8
    }
    const diff=angle(bearing(t,t.next)-t.yaw)
    const speed=Math.abs(diff)<.11?types[t.type][1]*(1+difficulty*.24):0
    drive(t,clamp(diff,dt*1.62),speed,dt)
    if(speed&&!t.speed)t.retry=Math.min(t.retry,.36)
  }

  function spawn(){
    const side=sent%2?1:-1
    const opening=sent===0&&(level.leadSlot||(levelIndex===0&&[10,10]))
    const slots=opening?[opening]:[[10+side*6,1],[10-side*6,1],[10,1],[20,1],[0,1],[10,0]]
    const slot=slots.find(([c,r])=>fits(null,cell(c),cell(r),Math.PI)&&dist(player,{x:cell(c),z:cell(r)})>24)
    if(!slot)return false
    // Exchange only the first and final hulls, keeping wave roles in place.
    const last=level.total-1
    const order=level.leadSlot&&(sent===0||sent===last)?last-sent:sent
    const type=order===0?'t72':order===last&&levelIndex>=4?'t14':
      levelIndex>=2&&sent%4===3?'t90':sent%3===1?'t80':'t72'
    const t=tank(type,cell(slot[0]),cell(slot[1]),Math.PI)
    Object.assign(t,{side,raider:sent%3===1,flank:sent%3===1&&levelIndex>0,
      retry:0,lock:0,reload:sent===0?3.5:2.1})
    enemies.push(t)
    sent++
    return true
  }
  function wave(){
    s.wave++
    remaining=Math.min(waveSize,s.total-sent)
    s.nextWave=0
    spawnWait=0
    if(s.wave>1)event('wave',{wave:s.wave,total:s.waves})
  }
  function reinforce(dt){
    if(remaining){
      spawnWait-=dt
      if(spawnWait<=0&&enemies.length<6){
        const deployed=spawn()
        spawnWait=deployed?1.9:.5
        if(deployed)remaining--
      }
    }else if(sent<s.total){
      if(!s.nextWave)s.nextWave=16-difficulty*6
      const before=s.nextWave
      s.nextWave=Math.min(s.nextWave-dt,enemies.length?Infinity:3)
      if(before>3&&s.nextWave<=3)event('warning',{wave:s.wave+1})
      if(s.nextWave<=0)wave()
    }
  }
  function collect(){
    for(let i=pickups.length-1;i>=0;i--){
      const p=pickups[i]
      if(dist(player,p)>4.7)continue
      pickups.splice(i,1)
      if(p.kind==='upgrade'){
        player.rank=Math.min(3,player.rank+1)
        player.reloadTime=1.26-.17*player.rank
      }else if(p.kind==='repair'){
        player.hp=Math.min(player.maxHp,player.hp+3)
        base.hp=Math.min(base.maxHp,base.hp+2)
      }else player.shield=12
      event('pickup',{kind:p.kind,label:{upgrade:'사격통제 강화',repair:'현장 긴급 수리',shield:'능동 방호'}[p.kind]})
    }
  }

  function step(dt,{move=0,turn=0,aim=player.aim,pitch=player.pitch,fire:trigger=false,shotOrigin}={}){
    if(s.status!=='playing')return
    s.time+=dt
    s.threat=0
    s.baseDanger=false
    reinforce(dt)
    for(const t of [player,...enemies]){
      t.recoil=Math.max(0,t.recoil-dt*3.6)
      t.reload=Math.max(0,t.reload-dt)
    }
    player.shield=Math.max(0,player.shield-dt)
    player.aim=aim
    player.pitch=pitch
    const desired=move*(move<0?8:types.m1[1])
    drive(player,turn*dt*1.67,player.speed+clamp(desired-player.speed,dt*(move?15:25)),dt)
    collect()
    if(trigger&&player.reload===0)fire(player,shotOrigin)
    for(const t of enemies)ai(t,dt)
    for(let i=shells.length-1;i>=0;i--){
      if(flight(shells[i],dt))shells.splice(i,1)
    }
    if(!base.hp||!player.hp)s.status='lost'
    else if(s.kills===s.total)s.status='won'
    if(s.status!=='playing')event('end',{status:s.status})
  }
  wave()
  if(spawn())remaining--
  spawnWait=2.9
  return s
}
