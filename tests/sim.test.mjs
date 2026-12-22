import test from 'node:test'
import assert from 'node:assert/strict'
import {LEVELS} from '../src/levels.js'
import {createSim} from '../src/sim.js'
import {makeCockpit} from '../src/armor.js'
import {Vector3} from 'three'

const tick=1/60
function run(sim,seconds,input=()=>({})){
  for(let n=0;n<seconds*60&&sim.status==='playing';n++)sim.step(tick,input())
}

test('35 unique maps, connected roads and passable deployment points',()=>{
  assert.equal(LEVELS.length,35)
  assert.equal(new Set(LEVELS.map(l=>l.grid.flat().join(''))).size,35)
  assert.equal(new Set(LEVELS.map(l=>l.name)).size,35)
  for(const {grid,name} of LEVELS){
    assert.equal(grid.length,21)
    assert.ok(grid.every(row=>row.length===21&&/^[.SBWFH]+$/.test(row.join(''))))
    assert.equal(grid.flat().filter(k=>k==='H').length,1)
    assert.equal(grid[19][10],'H')
    const queue=[[16,10]],seen=new Set([16*21+10])
    const road=k=>k==='.'||k==='F'
    for(const [r,c] of queue)for(const [a,b] of [[r+1,c],[r-1,c],[r,c+1],[r,c-1]]){
      if(!road(grid[a]?.[b])||seen.has(a*21+b))continue
      queue.push([a,b]);seen.add(a*21+b)
    }
    assert.equal(seen.size,grid.flat().filter(road).length,name)
    for(const c of [0,4,10,16,20])assert.ok(seen.has(21+c))
  }
})

test('all starts have room to drive; reversing stops at cover and allows escape',()=>{
  for(let i=0;i<LEVELS.length;i++){
    const s=createSim(i)
    run(s,1,()=>({move:1}))
    assert.ok(s.player.z<50,s.level.name)
  }
  const s=createSim(0)
  run(s,2,()=>({move:-1}))
  assert.ok(s.player.z>63&&s.player.z<=63.9)
  run(s,1,()=>({move:1}))
  assert.ok(s.player.z<58)
})

test('driving keeps the cockpit muzzle level and firing still kicks it back',()=>{
  const s=createSim(0),p=s.player,cockpit=makeCockpit()
  const muzzle=()=>cockpit.muzzle.getWorldPosition(new Vector3())
  const start=muzzle()
  function step(input){
    s.step(tick,input)
    cockpit.update(tick,p.speed,p.recoil)
  }
  for(const move of [1,-1]){
    const z=p.z
    for(let n=0;n<60;n++){
      step({move:n<30?move:0})
      if(n===29)assert.equal(Math.sign(p.speed),move)
      assert.equal(muzzle().y,start.y)
    }
    assert.ok((z-p.z)*move>0)
    assert.equal(p.speed,0)
  }
  step({fire:true})
  assert.ok(muzzle().z>start.z)
  for(let n=0;n<30;n++)step()
  assert.deepEqual(muzzle(),start)
})

test('every stage deploys mobile attackers and punishes an idle defender',()=>{
  for(let i=0;i<35;i++){
    const sim=createSim(i),first=sim.enemies[0],z=first.z
    run(sim,5)
    assert.ok(first.z!==z&&sim.enemies.length>=2,sim.level.name)
    run(sim,6.5)
    assert.equal(sim.status,'playing',sim.level.name)
    run(sim,73.5)
    assert.equal(sim.status,'lost',sim.level.name)
  }
})

test('sector finales open with a visible advancing T-14 that requires three hits',()=>{
  for(let i=0;i<35;i++){
    const events=[],s=createSim(i,e=>events.push(e)),t=s.enemies[0]
    if(i%5!==4){
      assert.equal(t.type,'t72',s.level.name)
      continue
    }
    const z=t.z,d=Math.hypot(t.x,z-s.player.z)
    assert.ok(d>=30&&d<41,s.level.name)
    assert.equal(s.player.shield,6)
    assert.equal(s.occlusion(t.x,z),0)
    s.player.aim=Math.atan2(t.x,s.player.z-z)
    assert.deepEqual(s.target(),{type:'t14',distance:d,hp:3,maxHp:3})
    run(s,5)
    assert.ok(t.z>z+9&&Math.hypot(t.x,t.z-s.player.z)>23,s.level.name)
    assert.ok(events.some(e=>e.type==='shot'&&e.id===t.id))
    assert.equal(s.player.hp,s.player.maxHp)
    assert.equal(s.occlusion(t.x,t.z),0)
    for(let hits=1;hits<=3;hits++){
      s.step(tick,{aim:Math.atan2(t.x,s.player.z-t.z),fire:true})
      run(s,1.28)
      assert.equal(t.hp,3-hits,s.level.name)
      assert.equal(s.enemies.includes(t),hits<3)
    }
    assert.equal(events.filter(e=>e.type==='impact'&&e.player&&e.kind==='tank').length,3)
  }
})

test('first stage can be won by tracking visible enemies, including wave alerts',()=>{
  const events=[],s=createSim(0,e=>events.push(e))
  assert.equal(s.player.z-s.enemies[0].z,54)
  run(s,100,()=>{
    const t=s.enemies.find(t=>!s.occlusion(t.x,t.z))
    return {aim:t?Math.atan2(t.x,54-t.z):0,fire:!!t}
  })
  assert.equal(s.status,'won')
  assert.equal(s.kills,s.total)
  assert.equal(events.filter(e=>e.type==='warning').length,s.waves-1)
  assert.equal(events.filter(e=>e.type==='end').length,1)
  const time=s.time
  s.step(tick)
  assert.equal(s.time,time)
})

test('brick quadrants open separate lanes, steel stops rounds and water passes them',()=>{
  const events=[],s=createSim(0,e=>events.push(e))
  const p=s.player
  s.grid[15][10]='B'
  s.blocks[15][10]=15
  function shoot(x){
    p.x=x
    p.reload=0
    s.step(tick,{fire:true})
    run(s,.16)
  }
  shoot(-2.25)
  assert.equal(s.blocks[15][10],11)
  assert.ok(s.occlusion(-2.25,23)>0)
  shoot(-2.25)
  assert.equal(s.occlusion(-2.25,23),0)
  assert.equal(s.blocks[15][10],10)
  shoot(2.25);shoot(2.25)
  assert.deepEqual(events.filter(e=>e.type==='block').map(e=>e.q),[2,0,3,1])
  assert.equal(s.grid[15][10],'.')
  assert.equal(LEVELS[0].grid[15][10],'.')
  s.grid[15][10]='S'
  shoot(0)
  assert.equal(events.at(-1).kind,'steel')
  s.grid[15][10]='W'
  shoot(0)
  assert.ok(s.shells[0].z<40)
  run(s,1,()=>({move:1}))
  assert.ok(p.z>53)
})

test('incoming rounds respect spawn protection and can destroy headquarters',()=>{
  const events=[],s=createSim(0,e=>events.push(e))
  const round=(x,z,yaw=Math.PI)=>{s.shells.push({x,z,yaw,player:false});s.step(tick)}
  round(0,50)
  assert.equal(s.player.hp,s.player.maxHp)
  s.player.shield=0
  round(0,50)
  assert.equal(s.player.hp,s.player.maxHp-1)
  for(let i=0;i<s.base.maxHp;i++)round(0,86,0)
  assert.equal(s.status,'lost')
  assert.equal(s.base.hp,0)
  assert.equal(events.at(-2).target,'base')
})

test('sight picks the nearest hull, respects cover and returns metres',()=>{
  const s=createSim(0)
  assert.deepEqual(s.target(),{type:'t72',distance:54,hp:1,maxHp:1})
  s.player.aim=.16
  assert.equal(s.target(),null)
  s.player.aim=0
  s.grid[15][10]='S'
  assert.equal(s.target(),null)
  s.grid[15][10]='B'
  s.blocks[15][10]=15
  s.player.x=-1
  assert.equal(s.target(),null)
  s.blocks[15][10]=10
  assert.equal(s.target().type,'t72')
  s.player.x=1
  assert.equal(s.target(),null)
  s.grid[15][10]='W'
  assert.equal(s.target().type,'t72')
  s.enemies.push({...s.enemies[0],type:'t90',x:1,z:27,hp:2,maxHp:2})
  assert.deepEqual(s.target(),{type:'t90',distance:27,hp:2,maxHp:2})
  s.step(tick,{fire:true})
  run(s,.24)
  assert.equal(s.target().hp,1)
})

test('drops share a clear landing spot with the map and remain reachable from the wreck',()=>{
  const s=createSim(0),enemy=s.enemies[0]
  s.step(tick,{fire:true})
  run(s,.5)
  const p=s.pickups[0]
  assert.equal(p.yaw,enemy.yaw)
  assert.ok(Math.abs(Math.hypot(p.x-enemy.x,p.z-enemy.z)-3.28)<1e-6)
  for(const u of [-1.25,1.25])for(const v of [-1.25,1.25]){
    const cell=s.grid[10+Math.round((p.z+v)/9)][10+Math.round((p.x+u)/9)]
    assert.ok(cell==='.'||cell==='F')
  }
  run(s,4.6,()=>({move:1}))
  assert.equal(s.player.rank,1)
  assert.equal(s.pickups.length,0)
})

test('supply skips blocked corners and falls back to the wreck when surrounded',()=>{
  for(const surrounded of [false,true]){
    const s=createSim(0),t=s.enemies[0]
    t.z=9
    s.player.z=13
    s.grid[11][11]='W'
    s.grid[11][9]=surrounded?'S':'F'
    s.grid[10][10]=s.grid[12][10]='S'
    s.shells.push({x:0,z:9,yaw:0,player:true,power:1})
    s.step(tick)
    const p=s.pickups[0]
    assert.equal(p.x,surrounded?0:-3.28)
    assert.equal(p.z,9)
    s.player.x=p.x
    s.player.z=p.z+4.71
    s.step(tick)
    assert.equal(s.pickups.length,1)
    s.player.z=p.z+4.69
    s.step(tick)
    assert.equal(s.pickups.length,0)
  }
})

test('field supplies repair, upgrade and shield',()=>{
  const s=createSim(0)
  s.player.hp=1;s.base.hp=1
  for(const kind of ['upgrade','repair','shield'])s.pickups.push({x:0,z:54,kind})
  s.step(tick)
  assert.equal(s.player.rank,1)
  assert.ok(s.player.shield>10&&s.player.hp>1&&s.base.hp>1)
  assert.equal(s.pickups.length,0)
})
