import * as T from 'three'
import {atmosphere,stageOf} from './conditions.js'

export const finalePalettes={
  port:[0x394f62,0x0c1e35,0xa0c7f6,0xa9d1ff,0x444b54,.0062],
  city:[0x594c4e,0x151e32,0xffb173,0xb9cfea,0x524e51,.0069],
  dunes:[0xb78050,0x74543c,0xffbd76,0xffd8ad,0xd49f60,.0085],
  snow:[0x486877,0x091c2c,0x91cedf,0xa1deed,0x9fbad0,.0067],
  forest:[0xa48a5e,0x705747,0xffb759,0xffe0a9,0x756045,.008],
  foundry:[0x593b39,0x25182a,0xff8a47,0xbebbd0,0x624b44,.0069],
  tunnel:[0x31212b,0x17131b,0xf9836b,0xa8bed0,0x605151,.008]
}

// All particle positions are functions of simulation time. No animation clock survives a scene.
export function addWeather({root,theme,seed,high,key,hemi,sky,halo,noise,landmark,emergency}){
  const stage=stageOf(seed),final=stage===5,port=theme==='port',city=theme==='city',snow=theme==='snow',
    forest=theme==='forest',dunes=theme==='dunes',foundry=theme==='foundry',tunnel=theme==='tunnel'
  const source=atmosphere(theme,seed,0)
  const baseline=key.intensity,fill=hemi.intensity,baseColor=key.color.clone()
  const dummy=new T.Object3D(),clock={value:0}
  let state=seed
  function random(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
  const vapor=new T.MeshBasicMaterial({transparent:true,map:halo,depthWrite:false,fog:false,
    color:port?0xadbdc8:city?0x948a7c:snow?0xcbddea:dunes?0xd7a260:forest?0xb6c1a8:tunnel?0x718597:0x997567})
  vapor.onBeforeCompile=shader=>{
    shader.uniforms.vaporTime=clock
    shader.uniforms.turbidity={value:noise}
    shader.vertexShader='varying float rangeFade;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      vec4 mvPosition=viewMatrix*instanceMatrix[3];
      rangeFade=smoothstep(5.,23.,-mvPosition.z);
      mvPosition.xy+=position.xy*vec2(instanceMatrix[0].x,instanceMatrix[1].y);
      gl_Position=projectionMatrix*mvPosition;
    `)
    shader.fragmentShader='uniform float vaporTime;uniform sampler2D turbidity;varying float rangeFade;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float plume=texture2D(turbidity,vMapUv*vec2(1.27,.47)-vec2(vaporTime*.056,0.)).r;
      diffuseColor.a*=rangeFade*smoothstep(.18,.71,plume);
    `)
  }
  const n=high?33:16,clouds=new T.InstancedMesh(new T.PlaneGeometry(),vapor,n)
  clouds.name='weather-'+source.kind;clouds.frustumCulled=false;root.add(clouds)
  const banks=Array.from({length:n},()=>[random()*182-91,random()*177-89,random(),random()])
  const bolt=port?new T.Group():null
  if(bolt){
    const vertices=[]
    function fork(x,y,drift,len,steps,split){
      for(let i=0;i<steps;i++){
        const nx=x+drift+(random()-.5)*3.7,ny=y-len/steps
        vertices.push(x,y,0,nx,ny,0)
        if(split&&(i===4||i===11||i===15))fork(nx,ny,random()<.5?-1.56:1.56,13,9,false)
        x=nx;y=ny
      }
    }
    fork(0,83,.29,82,29,true)
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    const line=new T.LineSegments(geo,new T.LineBasicMaterial({color:new T.Color(5,7,10),transparent:true,fog:false,depthWrite:false}))
    bolt.add(line);bolt.position.set(source.x,0,source.z);bolt.visible=false;root.add(bolt)
  }
  const sparks=foundry||forest?new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial({
    color:foundry?new T.Color(4.8,1.16,.13):0xae843e}),high?127:46):null
  if(sparks){sparks.frustumCulled=false;root.add(sparks)}
  const furnace=foundry?root.getObjectByName('landmark-foundry'):null
  const fire=city||foundry?new T.PointLight(0xff7432,0,54,1.45):null
  if(fire){fire.position.set(source.x,18,source.z);root.add(fire)}
  // Jets rise from the far stacks. Small shards fan out from the same world-space source.
  const plume=fire?new T.InstancedMesh(new T.ConeGeometry(.5,1,6),new T.MeshBasicMaterial({
    color:new T.Color(3.6,.94,.14),transparent:true,depthWrite:false,blending:T.AdditiveBlending,fog:false
  }),high?39:17):null
  if(plume){plume.frustumCulled=false;root.add(plume)}
  const lightningTint=new T.Color(0xbbdfff),alarmTint=new T.Color(1,.038,.009)
  const emergencyRows=tunnel?emergency.map(m=>m.color.clone()):[]
  return time=>{
    const e=atmosphere(theme,seed,time),t=e.age
    const attack=port?.075:city?.18:.92,decay=port?.32:city?1.2:3.2
    const pulse=t<0?0:e.power*Math.min(1,t/attack)*Math.exp(-Math.max(0,t-attack)/decay)
    const flash=port?pulse:0
    clock.value=time
    sky.material.uniforms.eventPower.value=pulse
    key.intensity=baseline*(1+flash*2.15+(city?.49:foundry?.66:tunnel?-.38:forest?.19:-.13)*pulse)
    key.color.copy(baseColor)
    if(port)key.color.lerp(lightningTint,flash)
    hemi.intensity=fill*(1+flash*1.6+(tunnel?-.24:0)*pulse)
    if(bolt){
      bolt.visible=t>=0&&t<.54
      bolt.children[0].material.opacity=Math.min(1,flash*1.62)
      bolt.rotation.y=Math.sin(e.cycle*2.6)*.45
    }
    if(fire){
      const burst=foundry&&final?.46+.12*Math.sin(time*2.6)+.57*pulse:pulse
      fire.intensity=(final?245:56)+burst*1550
      plume.visible=burst>.012
      if(plume.visible){
        plume.material.opacity=.84*Math.sqrt(burst)
        for(let i=0;i<plume.count;i++){
          const u=(time*(city?.74:.57)+i*.618)%1,a=i*2.4,r=(2.5+u*8)*Math.sin(a*3.1)
          const h=(foundry?12:6)+burst*(city?28:21)
          dummy.position.set(e.x+r*Math.cos(a)+u*4,4+h*u,e.z+r*Math.sin(a))
          dummy.rotation.set(.17*Math.sin(a),a,-.18+.25*Math.cos(a))
          const w=(1-u)*(.86+burst*2.86)+.02
          dummy.scale.set(w,w*(3+Math.cos(a)),w);dummy.updateMatrix()
          plume.setMatrixAt(i,dummy.matrix)
        }
        plume.instanceMatrix.needsUpdate=true
      }
    }
    if(tunnel)for(let i=0;i<emergency.length;i++){
      const k=Math.max(0,t-i*.24)
      const strength=t<0?0:Math.min(1,k*4)*Math.exp(-Math.max(0,k-1.6)*1.2)
      emergency[i].color.copy(emergencyRows[i]).lerp(alarmTint,strength)
    }
    dummy.rotation.set(0,0,0)
    vapor.opacity=(tunnel?.067:forest?.19:port?.18:.13)*(final?1.23:1)+pulse*(snow||dunes?.28:.088)
    for(let i=0;i<n;i++){
      const [x,z,a,b]=banks[i]
      const event=i<n*.32
      let X=((x+91+time*(.46+1.23*b))%182)-91,Y=.14+a*(forest?3.71:1.29),Z=z
      let w=13+21*a,h=1.6+3.26*b
      if(event){
        const u=Math.max(0,Math.min(t/8,1)),fade=Math.sin(u*Math.PI)
        X=e.x+(a-.5)*56+(dunes||forest?u*139:u*13)
        Z=e.z+(b-.5)*58+(snow?u*43:0)
        Y=city||foundry?11+u*36:snow?5+(1-u)*18:1.52+2*b
        w=(12+25*b)*fade;h=(city||snow||foundry?26:6)*fade
      }
      dummy.position.set(X,Y,Z);dummy.scale.set(Math.max(.001,w),Math.max(.001,h),1)
      dummy.updateMatrix();clouds.setMatrixAt(i,dummy.matrix)
    }
    clouds.instanceMatrix.needsUpdate=true
    if(sparks){
      sparks.visible=!furnace||furnace.visible
      for(let i=0;i<sparks.count;i++){
        const u=(time*(foundry?.74:.164)+i*.618)%1,a=i*2.4
        if(foundry){
          const r=(1.5+3*pulse)*u
          dummy.position.set(furnace.position.x-10+Math.cos(a)*r,12.44+(5+5*pulse)*u-9*u*u,furnace.position.z+2.75+Math.sin(a)*r)
          dummy.scale.set(.036,.14+.2*u,.038)
        }else{
          dummy.position.set((i*17.31+time*1.21+Math.sin(time+i)*.72+4*pulse)%118-59,12*(1-u),i*13.3%117-56)
          dummy.scale.set(.081,.037,.15).multiplyScalar(1+pulse*.8)
        }
        dummy.rotation.set(a+time,a,Math.sin(a)*u);dummy.updateMatrix();sparks.setMatrixAt(i,dummy.matrix)
      }
      sparks.instanceMatrix.needsUpdate=true
    }
    landmark?.event?.(pulse)
  }
}
