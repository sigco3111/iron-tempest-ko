import * as T from 'three'
import effectsURL from '../assets/fx.webp'
import combustionURL from '../assets/combustion.webp'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

const mobile=typeof __MOBILE__!=='undefined'&&__MOBILE__
const rand=Math.random, tau=Math.PI*2
const up=new T.Vector3(0,1,0)
const smokeColor=0x958c7f, flame=0xff8b25, gold=0xffdf91
// One dynamic draw per particle family. A fixed number of lights keeps the shader variants stable.
export function makeFX(scene,high,theme,grid,manager){
  const wet=theme==='port'||theme==='tunnel',snow=theme==='snow'
  const terrainTint=wet?0xabbfc8:snow?0xe6f1fa:theme==='dunes'?0xd1ab77:smokeColor
  const group=new T.Group(),map=new T.TextureLoader(manager).load(effectsURL),dummy=new T.Object3D(),color=new T.Color(),dir=new T.Vector3()
  const combustion=high?new T.TextureLoader(manager).load(combustionURL):null
  if(combustion)combustion.colorSpace=T.SRGBColorSpace
  map.colorSpace=T.SRGBColorSpace
  scene.add(group)
  const capacity=high?384:168
  function batch(geometry,material,colors=true){
    const mesh=new T.InstancedMesh(geometry,material,capacity)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled=false;mesh.count=0
    if(colors){
      mesh.setColorAt(0,color);mesh.instanceColor.setUsage(T.DynamicDrawUsage)
    }
    group.add(mesh)
    return mesh
  }
  function cloud(tile){
    const additive=tile!==2,atlas=high&&(tile===1||tile===2)
    const mat=new T.MeshBasicMaterial({map:atlas?combustion:map,transparent:true,depthWrite:false,fog:!additive,
      blending:additive?T.AdditiveBlending:T.NormalBlending,toneMapped:!additive})
    mat.customProgramCacheKey=()=>(additive?'incandescent':'smoke')+(atlas?'-atlas':'')
    mat.onBeforeCompile=shader=>{
      shader.vertexShader='attribute float opacityFactor; varying float fade;\n'+shader.vertexShader.replace('#include <begin_vertex>','fade=opacityFactor;\n#include <begin_vertex>')
      shader.fragmentShader='varying float fade;\n'+shader.fragmentShader.replace('#include <opaque_fragment>','diffuseColor.a*=fade;\n#include <opaque_fragment>')
      if(atlas)shader.vertexShader='attribute vec2 tileOrigin;\n'+shader.vertexShader.replace('#include <uv_vertex>',
        '#include <uv_vertex>\nvMapUv=tileOrigin+(vMapUv*.968+.016)/3.;')
      if(!additive)shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        float vapor=texture2D(map,vMapUv).r;
        float soot=1.-smoothstep(.052,.16,diffuseColor.r);
        diffuseColor.a*=smoothstep(.001,mix(.31,.085,soot),vapor);
        diffuseColor.rgb*=.55+vapor*1.45;
      `)
    }
    const geometry=new T.PlaneGeometry(1,1)
    const uv=geometry.attributes.uv
    if(atlas)geometry.setAttribute('tileOrigin',new T.InstancedBufferAttribute(new Float32Array(capacity*2),2))
    else for(let i=0;i<uv.count;i++)uv.setXY(i,(tile%2)*.5+.006+uv.getX(i)*.488,(tile<2?.506:.006)+uv.getY(i)*.488)
    geometry.setAttribute('opacityFactor',new T.InstancedBufferAttribute(new Float32Array(capacity),1))
    const mesh=batch(geometry,mat)
    mesh.renderOrder=additive?5:4
    return mesh
  }
  const fog=cloud(2),fire=cloud(1),blast=cloud(0),shower=cloud(3)
  const chips=batch(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.87}))
  const sparks=batch(new T.BoxGeometry(),new T.MeshBasicMaterial({toneMapped:false}))
  const batches=[fog,fire,blast,shower,chips,sparks]
  // A shared, tileable noise field drives hot gas, scorched edges and tread wear.
  const clock={value:0},marks=[],axles=new WeakMap()
  let noise,plumes,ground,panels
  if(high){
    // One draw for bent, ribbed armour sections with an exposed hinge barrel.
    const pieces=[
      new T.BoxGeometry(1.02,.105,.632),
      new T.BoxGeometry(.417,.092,.632).rotateZ(-.31).translate(.689,-.061,0),
      new T.CylinderGeometry(.064,.064,.641,8).rotateX(Math.PI/2).translate(-.499,.024,0)
    ]
    for(const s of [-1,1]){
      pieces.push(new T.BoxGeometry(.814,.045,.055).translate(.02,.066,s*.224))
      for(const x of [-.34,.365])pieces.push(new T.CylinderGeometry(.033,.033,.033,6).translate(x,.104,s*.224))
    }
    const panel=mergeGeometries(pieces)
    for(const item of pieces)item.dispose()
    panels=batch(panel,new T.MeshStandardMaterial({roughness:.59,metalness:.48}))
    panels.name='shed-armour'
    batches.push(panels)
    const bytes=Uint8Array.from({length:128*128},()=>rand()*256)
    noise=new T.DataTexture(bytes,128,128,T.RedFormat)
    noise.wrapS=noise.wrapT=T.RepeatWrapping
    noise.magFilter=noise.minFilter=T.LinearFilter
    noise.needsUpdate=true
    function layer(geometry,vertex,fragment,additive){
      geometry.setAttribute('opacityFactor',new T.InstancedBufferAttribute(new Float32Array(capacity),1))
      const mat=new T.ShaderMaterial({
        transparent:true,depthWrite:false,
        blending:additive?T.AdditiveBlending:T.NormalBlending,
        uniforms:{field:{value:noise},clock},polygonOffset:!additive,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
        vertexShader:`
          attribute float opacityFactor;
          uniform float clock;
          varying float fade;
          varying vec2 st;
          varying vec3 pos,base;
          void main(){
            st=uv;fade=opacityFactor;base=instanceMatrix[3].xyz;
            vec4 world=instanceMatrix*vec4(position,1.);
            ${vertex}
            pos=world.xyz;
            gl_Position=projectionMatrix*viewMatrix*world;
          }`,
        fragmentShader:`
          varying float fade;
          varying vec2 st;
          varying vec3 pos,base;
          uniform float clock;
          uniform sampler2D field;
          float noiseAt(vec2 q){return texture2D(field,q/128.).r;}
          void main(){
            ${fragment}
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`
      })
      // The plume and ground shaders only consume transforms and opacity.
      const m=batch(geometry,mat,!mobile)
      m.renderOrder=additive?5:2
      batches.push(m)
      return m
    }
    // The cylinder bounds the integration only. Four samples along the
    // viewing ray accumulate hot filaments within a wind-sheared volume.
    plumes=layer(new T.CylinderGeometry(1,1,1,16,7,true).translate(0,.5,0),`
      world.x+=uv.y*uv.y*.74;
    `,`
      if(fade<.005)discard;
      float h=st.y;
      vec2 dir=normalize(cameraPosition.xz-base.xz);
      vec2 centre=base.xz+vec2(h*h*.74,0.);
      vec2 across=pos.xz-centre;
      across-=dir*dot(across,dir);
      float drift=clock*2.1;
      vec3 light=vec3(0.);
      for(int i=0;i<4;i++){
        vec2 r=across+dir*(float(i)-1.5)*.48;
        vec2 q=centre+r;
        vec2 advect=vec2(q.x+.8*q.y,pos.y-drift);
        float curl=noiseAt(advect*vec2(1.8,.94)+q.y*.72);
        vec2 warp=vec2(curl-.5,sin(7.*curl+q.y+clock)*.41);
        float strand=noiseAt((advect+warp*.65)*vec2(5.6,1.75)+vec2(q.y,-clock*.92));
        float fine=noiseAt(advect*vec2(13.,5.)+warp*3.4-clock*1.6);
        float radial=length(r+warp*(.22+h*.43));
        float density=.96-.88*h-radial+.72*(curl-.5)+.56*(strand-.5)+.25*(fine-.5);
        float gas=smoothstep(.015,.4,density)*(1.-smoothstep(.76,1.,h));
        gas*=1.-smoothstep(.83,1.17,length(r));
        vec3 hot=mix(vec3(.48,.013,.001),vec3(2.05,.25,.008),smoothstep(.09,.65,density));
        hot+=vec3(1.45,.97,.17)*smoothstep(.72,1.12,density+fine*.22);
        light+=hot*gas*.43;
      }
      gl_FragColor=vec4(light,fade);
    `,true)
    plumes.name='wreck-plumes'
    ground=layer(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),'',`
      float grain=noiseAt(pos.xz*7.);
      float a;
      if(fade<0.){
        float r=length(st-.5)*2.+.26*(noiseAt(pos.xz*1.7)-.5);
        a=(1.-smoothstep(.36,.99,r))*(.64+.32*grain);
      }else{
        float lateral=abs(st.x-.5)*2.;
        float cleat=abs(fract(st.y*5.+lateral*.28)-.5);
        a=(1.-smoothstep(.77,.99,lateral))*(.41+.59*smoothstep(.07,.19,cleat))*(.66+.34*grain);
      }
      gl_FragColor=vec4(vec3(.022,.019,.017),a*abs(fade));
    `,false)
  }
  function clearGround(x,z){
    const k=grid[Math.round(z/9)+10]?.[Math.round(x/9)+10]
    return k==='.'||k==='F'
  }
  function impression(x,z,yaw,width,length,opacity,life){
    if(marks.length>=capacity)marks.shift()
    marks.push({x,z,yaw,width,length,opacity,life,age:0})
  }
  function tread(t){
    let old=axles.get(t)
    if(!old){old={x:t.x,z:t.z};axles.set(t,old);return}
    const x=t.x-old.x,z=t.z-old.z,d=Math.hypot(x,z)
    if(d<1.28)return
    const yaw=Math.atan2(x,-z)
    if(d<3)for(const side of [-1,1]){
      const u=(t.x+old.x)/2+side*1.57*Math.cos(yaw)
      const v=(t.z+old.z)/2+side*1.57*Math.sin(yaw)
      if(clearGround(u+x*.5,v+z*.5)&&clearGround(u-x*.5,v-z*.5))
        impression(u,v,yaw,.71,d+.045,snow?.38:theme==='dunes'?.34:wet?.16:.23,snow?19:wet?7:13)
    }
    old.x=t.x;old.z=t.z
  }
  const lights=Array.from({length:high?3:1},()=>{
    const light=new T.PointLight(0xff8738,0,18,1.75)
    group.add(light);return light
  })
  const emberLight=high?new T.PointLight(0xff671c,0,11,1.8):null
  if(emberLight)group.add(emberLight)
  let cursor=0,trackTimer=0
  const particles=[],sources=[]
  function flash(x,y,z,power){
    const l=lights[cursor++%lights.length]
    l.position.set(x,y,z);l.intensity=power
  }
  function emit(mesh,x,y,z,vx,vy,vz,size,life,tint,alpha=1,gravity=0){
    if(particles.length>=capacity*2)particles.shift()
    const p={mesh,x,y,z,vx,vy,vz,size,life,tint,alpha,gravity,age:0,angle:rand()*tau}
    if(high&&mesh===fog)p.tile=y<.42?(rand()<.69?6:7):life>1.5?(rand()<.5?3:4):(rand()<.5?5:8)
    if(high&&mesh===fire)p.tile=Math.floor(rand()*3)
    particles.push(p)
    return p
  }
  function burst(n,fn){
    const count=high?n:Math.ceil(n*.54)
    for(let i=0;i<count;i++){
      const a=tau*(i+rand())/count
      fn(Math.sin(a),Math.cos(a))
    }
  }
  function shot(e,muzzle){
    const {x,y,z}=muzzle,pitch=e.pitch??0,h=Math.cos(pitch)
    const dx=Math.sin(e.yaw)*h,dy=Math.sin(pitch),dz=-Math.cos(e.yaw)*h
    const origin=e.player?muzzle.clone():null
    flash(x,y,z,365)
    const first=emit(blast,x,y,z,dx*.8,dy*.8,dz*.8,3.1,.11,0xffffff,.91)
    emit(shower,x,y,z,dx*2,.3+dy*2,dz*2,3.8,.16,0xffcf8a,.46)
    if(e.player){
      particles.at(-1).own=true;particles.at(-2).own=true
    }
    // A narrow hot core, followed by shearing sheets of incandescent gas.
    // Stretch each lobe along its projected velocity, including in side views.
    for(let j=0;j<5;j++){
      const travel=.31+j*.72
      const jet=emit(blast,x+dx*travel,y+dy*travel,z+dz*travel,dx*23,dy*23+rand()*.84,dz*23,
        1.12-j*.104,.068+j*.012,0xffefd7,1.13-j*.16)
      jet.jet=true
      if(origin)jet.core=j+1
    }
    for(const sign of [-1,1]){
      for(let j=0;j<(high?6:3);j++){
        const side=sign*(.18+rand()*.53),forward=.24+rand()*.87
        const u=x+dx*forward-dz*side,v=z+dz*forward+dx*side
        const speed=sign*(11+rand()*14)
        const jet=emit(blast,u,y+dy*forward+rand()*.25-.125,v,dx*6-dz*speed,dy*6+rand()*4-1.8,dz*6+dx*speed,
          .87+rand()*.81,.072+.094*rand(),j%2?0xff9742:0xffce87,.37)
        jet.jet=true
        if(origin)jet.side=true
        emit(fog,u,y+dy*forward+rand()*.38-.18,v,dx*3-dz*speed*.61,dy*3+rand()*1.87,dz*3+dx*speed*.61,
          1.32+rand(),.47+rand()*.52,wet?0xd2dad9:0xc5b7a0,.26)
      }
    }
    burst(11,(u,v)=>{
      const r=4+rand()*10
      emit(fog,x,y,z,dx*3+u*4,dy*3+rand()*1.15,dz*3+v*4,1+rand(),.46+rand()*.75,0xc7c3b9,e.player?.17:.34)
      emit(sparks,x,y,z,dx*15+u*r,dy*15+v*6,dz*15+v*r,.022,.19+rand()*.31,gold,1,14)
      emit(fog,x+u,.18,z+v,u*9,rand()*1.6,v*9,1.5,.63+rand()*.35,terrainTint,.31).groundDust=true
    })
    if(origin)for(let i=particles.length-1;i>=0;i--){
      const p=particles[i]
      if(!p.groundDust)p.origin=origin
      if(p===first)break
    }
  }
  function impact(e){
    const {x,z,kind}=e,boom=kind==='explosion',wall=kind==='brick',water=kind==='water'
    const y=water||kind==='ground'?.14:boom?1.2:e.y??2
    if(!water)flash(x,y,z,boom?816:195)
    if(boom){
      sources.push({x,z,age:0,next:0,drift:1.1+rand()*.9})
      if(high&&clearGround(x,z)){
        let span=7
        for(const a of [-3,0,3])for(const b of [-3,0,3])if(!clearGround(x+a,z+b))span=3.45
        impression(x,z,rand()*tau,span,span,-.86,18)
      }
      burst(6,(u,v)=>{
        const plate=emit(high?panels:chips,x+u*1.3,1.92+rand(),z+v*1.3,u*(3+rand()*5),5+rand()*7,
          v*(3+rand()*5),.56+rand()*.43,4.6,rand()<.5?0x706957:0x484641,1,14)
        plate.plate=true
        emit(fog,x+u,1.1,z+v,u*5,4+rand()*4,v*5,1.93+rand(),1.74,0x292925,.65)
      })
      const bias=rand()<.5?-1:1
      burst(13,(u,v)=>{
        const r=rand()*2.4
        const plume=emit(fire,x+u*r,1.29+rand(),z+v*r,u*4+bias,2.2+rand()*6,v*4,
          2.25+rand()*3.06,.31+rand()*.59,0xffcd92,.79)
        if(high)plume.angle=.32*u
        emit(chips,x+u,2,z+v,u*13,6+rand()*10,v*13,.09+rand()*.21,2.9,0x373531,1,19)
      })
      if(high){
        const flare=emit(fire,x,2.78,z,bias*3,5.9,0,6.94,.66,0xfff4df,.94)
        flare.tile=1;flare.angle=-bias*.23
        emit(blast,x,2.02,z,0,1.8,0,8.46,.28,0xffffda,.75)
        burst(9,(u,v)=>{
          const jet=emit(fog,x+u*2,.41,z+v*2,u*12,2.4+rand()*4,v*12,2+rand()*1.8,.62+rand()*.54,0x695948,.66)
          jet.tile=7
        })
      }else emit(fire,x,1.9,z,0,3,0,7.6,.74,0xffffff,.97)
      // An outward-moving pressure front lifts dust close to the ground.
      burst(30,(u,v)=>emit(fog,x+u,.24,z+v,u*17,.65+rand(),v*17,2.1+rand(),.74,terrainTint,.45))
    }
    if(!water)emit(shower,x,y,z,0,1,0,boom?12:5,.35,0xffffcd,.9)
    burst(boom?42:wall?21:15,(u,v)=>{
      const r=3+rand()*(boom?18:12)
      emit(sparks,x,y,z,u*r,rand()*12-2,v*r,water?.047:.032,.2+rand()*.78,water?0xccefff:rand()<.5?gold:flame,1,19)
    })
    if(wall||boom)burst(wall?32:19,(u,v)=>{
      const r=rand()*7
      emit(chips,x+u,y+rand()*2,z+v,u*r,rand()*9,v*r,rand()*.24+.12,2+rand()*2,
        wall?(rand()<.5?0xae684b:0x82412d):0x3d3e3b,1,18)
    })
    burst(boom?12:6,(u,v)=>{
      if(!water&&rand()<.52)emit(fire,x+u,y,z+v,u*6,rand()*(boom?8:3),v*6,boom?1.7+rand()*3:.52+rand(),boom?.25+rand()*.58:.2,0xffcb89,.64)
      emit(fog,x,y,z,u*3,rand()*(water?9:4),v*3,boom?3:1.5,boom?3:1.3,
        water?0xcde8ed:wall?0xb6957e:boom?0x454342:smokeColor,.53,water?10:0)
    })
    if(boom||wall)burst(18,(u,v)=>emit(fog,x,.2,z,u*10,rand(),v*10,2,1.15,smokeColor,.32))
  }
  function stamp(mesh,tint,alpha=1,cooling=0,tile=1){
    if(mesh.count>=capacity)return
    const i=mesh.count++
    dummy.updateMatrix()
    mesh.setMatrixAt(i,dummy.matrix)
    if(mesh.instanceColor){
      color.setHex(tint)
      if(cooling>0)color.multiplyScalar(1+cooling*2.8)
      if(mesh===fire||mesh===blast||mesh===sparks)color.multiplyScalar(high?(mesh===fire?2.62:3.08):1.4)
      mesh.setColorAt(i,color)
    }
    const uv=mesh.geometry.attributes.tileOrigin
    if(uv)uv.setXY(i,(tile%3)/3,(2-Math.floor(tile/3))/3)
    const opacity=mesh.geometry.attributes.opacityFactor
    if(opacity)opacity.setX(i,alpha)
  }
  // Stamp directly from the living hull, never into its shared paint. A frozen
  // photograph can reorient the smoke sheets without advancing their phase.
  function vent(t,camera){
    const critical=t.hp===1,dx=Math.sin(t.yaw),dz=-Math.cos(t.yaw)
    const x=t.x+dx*3.04-dz*.956,z=t.z+dz*3.04+dx*.956
    const time=clock.value+t.id*.417
    if(t.type==='t14'){
      dummy.position.set(x,1.384,z)
      dummy.quaternion.setFromAxisAngle(up,-t.yaw)
      dummy.rotateX(-Math.PI/2-.433)
      dummy.scale.set(critical?.86:.6,critical?.94:.66,1)
      stamp(fog,0x211d1a,critical?.93:.76,0,3)
    }
    const n=critical?7:4
    for(let i=0;i<n;i++){
      const f=(time*(critical?.52:.68)+i/n)%1
      const drift=f*f*(.33+Math.max(-4,Math.min(4,t.speed))*.24)
      const side=f*(.36+.19*Math.sin(i+time*3))
      dummy.position.set(x-dx*drift-dz*side,1.48+f*(critical?2.92:2.15),z-dz*drift+dx*side)
      dummy.quaternion.copy(camera.quaternion)
      dummy.rotateZ(.31*Math.sin(i*2+time)+f*.46)
      const w=(.36+f*.93)*(critical?1.18:.93)
      dummy.scale.set(w,w*1.38,1)
      stamp(fog,critical?0x413d39:0x868483,Math.sin(Math.PI*f)*(critical?.64:.41),0,3+i%3)
    }
    if(critical)for(let i=0;i<3;i++){
      const f=(time*1.31+i/3)%1
      dummy.position.set(x+.104*Math.sin(i*5+time),1.427+f*f*.53,z+.09*Math.cos(3*i+time))
      dummy.quaternion.copy(camera.quaternion)
      dummy.scale.setScalar(.038+.132*(1-f))
      stamp(fire,0xff7326,.75*(1-f),0,2)
    }
  }
  function tracks(t,own){
    const load=Math.min(1,Math.abs(t.speed)/9)
    if(load<.1)return
    const dx=Math.sin(t.yaw),dz=-Math.cos(t.yaw)
    for(const side of [-1,1]){
      // Forward track spray clears the visible edges of the glacis. Enemy
      // wakes originate behind the moving hull.
      const across=side*(own?2.27:1.6),along=own?3.68:-Math.sign(t.speed)*2.86
      const x=t.x+dx*along-dz*across,z=t.z+dz*along+dx*across
      const outward=side*(1+rand()*2)*load
      emit(fog,x,.26,z,-dz*outward,load*(.7+rand()*1.4),dx*outward,
        (own?.83:1.48)*(.8+rand()*.5),own?.49:1.34,terrainTint,load*(wet?.27:.46))
      if(high&&(wet||snow))for(let j=0;j<3;j++)
        emit(sparks,x,.18,z,-dz*outward+dx*t.speed*.59,load*(2+rand()*3),dx*outward+dz*t.speed*.59,
          .016+rand()*.012,.32+rand()*.2,wet?0x8398a0:0xcbd8e3,1,13)
    }
  }
  const axis=new T.Vector3(),cross=new T.Vector3(),normal=new T.Vector3(),basis=new T.Matrix4()
  function upload(attribute,count){
    if(mobile){
      // Stamps overwrite the live prefix, even if a previous frame was never drawn.
      attribute.clearUpdateRanges()
      attribute.addUpdateRange(0,count*attribute.itemSize)
    }
    attribute.needsUpdate=true
  }
  function update(dt,camera,shells,anchor,player,enemies,frozen=false){
    if(frozen){
      axis.set(Math.sin(player.aim),Math.tan(player.pitch??0),-Math.cos(player.aim)).normalize()
      normal.subVectors(camera.position,anchor)
      cross.crossVectors(normal,axis)
      if(cross.lengthSq()<.0001)cross.copy(up)
      cross.normalize()
      basis.makeBasis(axis,cross,normal.crossVectors(axis,cross))
    }
    trackTimer-=dt
    if(!frozen&&trackTimer<=0){
      trackTimer=high?.07:.14
      tracks(player,true)
      for(const e of enemies)tracks(e,false)
    }
    if(emberLight){
      const s=sources.at(-1)
      emberLight.intensity=s?Math.max(0,1-s.age/5)*(86+21*Math.sin(s.age*29)+16*Math.sin(s.age*11)+269*Math.exp(-s.age*5.1)):0
      if(s)emberLight.position.set(s.x,2.72,s.z)
    }
    for(const light of lights)light.intensity*=Math.exp(-dt*15)
    for(const mesh of batches)mesh.count=0
    if(high){
      clock.value+=dt
      tread(player)
      for(const enemy of enemies){
        tread(enemy)
        if(enemy.hp>0&&enemy.hp<enemy.maxHp)vent(enemy,camera)
      }
      for(let i=marks.length-1;i>=0;i--){
        const m=marks[i]
        m.age+=dt
        if(m.age>=m.life){marks.splice(i,1);continue}
        dummy.position.set(m.x,.018,m.z)
        dummy.rotation.set(0,-m.yaw,0)
        dummy.scale.set(m.width,1,m.length)
        stamp(ground,0xffffff,m.opacity*(1-T.MathUtils.smoothstep(m.age,m.life*.58,m.life)))
      }
    }
    for(let i=sources.length-1;i>=0;i--){
      const s=sources[i]
      s.age+=dt
      if(s.age>6){sources.splice(i,1);continue}
      if(high&&s.age<4.45){
        const heat=1-T.MathUtils.smoothstep(s.age,1.7,4.45)
        const range=Math.hypot(camera.position.x-s.x,camera.position.z-s.z)
        const alpha=heat*T.MathUtils.smoothstep(range,1.8,5.5)
        for(let j=0;j<3;j++){
          const a=j*2.1+s.drift
          dummy.position.set(s.x+Math.sin(a)*1.02,1.09,s.z+Math.cos(a)*.81)
          dummy.rotation.set(0,a,0)
          dummy.scale.set(1.19,(1.64+2.02*heat)*(.9+.15*Math.sin(s.age*4+a)),1.19)
          stamp(plumes,0xffffff,alpha*.8)
        }
      }
      if(!frozen&&s.age>=s.next){
        s.next=s.age+(high?.086:.16)
        const flow=s.drift+.65*Math.sin(s.age*4.1)
        const fade=Math.max(0,1-s.age/5.6)
        const plume=emit(fog,s.x+rand()-.5,2.19,s.z+rand()-.5,flow,3.1+rand()*2,
          rand()-.5,2.9+rand()*1.4,3.15,0x262321,.96*fade)
        plume.soot=true
        if(high&&s.age<4.1){
          const coal=emit(fog,s.x+rand()*2-1,1.65,s.z+rand()*2-1,flow*.62,3.8+rand()*1.2,
            rand()-.5,1.4+rand(),1.7,0x151414,.81*fade)
          coal.soot=true
        }
        if(s.age<3.85){
          for(let j=0;j<(high?3:1);j++){
            const x=s.x+rand()*2.75-1.375,z=s.z+rand()*2.25-1.125
            if(!high){
              const flamelet=emit(fire,x,1.25+rand()*.58,z,flow*.72,1.6+rand()*2.25,rand()-.5,
              (.74+rand()*.85)*fade,.42+rand()*.48,rand()<.55?0xff9836:0xffda78,.68*fade)
              flamelet.tongue=true
            }
            emit(sparks,x,1.6,z,flow+rand()*2-1,3+rand()*5,rand()*3-1.5,.011+rand()*.019,.81+rand()*.55,flame,1,3)
          }
        }
      }
    }
    for(let i=particles.length-1;i>=0;i--){
      const p=particles[i],m=p.mesh
      const f=p.age/p.life
      if(f>=1){particles[i]=particles[particles.length-1];particles.pop();continue}
      dummy.position.set(p.x,p.y,p.z)
      if(p.own&&anchor)dummy.position.copy(anchor)
      if(m===panels){
        dummy.rotation.set(p.angle,p.angle*.75,p.angle*.31)
        if(p.grounded)dummy.rotation.set(.035,p.angle*.75,-.057)
        const k=p.size*Math.min(1,(1-f)*5)
        dummy.scale.set(k,k,k*(.81+.36*Math.sin(p.life+p.size*7)))
      }else if(m===chips){
        dummy.rotation.set(p.angle,p.angle*.75,p.angle*.31)
        dummy.scale.set(1.7,p.plate?.134:.75,1).multiplyScalar(p.size*Math.min(1,(1-f)*4))
      } else if(m===sparks){
        dir.set(p.vx,p.vy,p.vz)
        dummy.scale.set(p.size,Math.max(.08,dir.length()*.038)*(1-f),p.size)
        dummy.quaternion.setFromUnitVectors(up,dir.normalize())
      } else {
        dummy.quaternion.copy(camera.quaternion);dummy.rotateZ(m===blast?.04*Math.sin(p.angle):p.angle+f*.8)
        dummy.scale.setScalar(p.size*(.78+f*(m===fog?2.15:1.1)))
        if(m===blast)dummy.scale.y*=.62
        if(high&&m===fog){
          if(p.tile===6){
            dummy.quaternion.copy(camera.quaternion)
            dummy.rotateZ(Math.sin(p.angle)*.13)
            dummy.scale.x*=1.54;dummy.scale.y*=.55
          }else if(p.tile===7||p.soot){
            dummy.quaternion.copy(camera.quaternion)
            dummy.rotateZ(Math.sin(p.angle)*.39-.16*f)
            dummy.scale.y*=1.22
          }
        }
        if(high&&m===fire&&p.tile===1)dummy.scale.y*=1.3
        if(p.jet){
          dir.set(p.vx,p.vy,p.vz).transformDirection(camera.matrixWorldInverse)
          dummy.quaternion.copy(camera.quaternion)
          dummy.rotateZ(Math.atan2(dir.y,dir.x)+Math.sin(p.angle)*.145)
          dummy.scale.x*=1.12+Math.hypot(dir.x,dir.y)*.75
          dummy.scale.y*=.86
        }
        if(p.tongue){
          dummy.quaternion.copy(camera.quaternion)
          dummy.rotateZ(-.19+Math.sin(f*6+p.angle)*.23)
          dummy.scale.y*=2.14-f
          dummy.scale.x*=.83-f*.55
        }
        if(p.soot)p.vx+=dt*.82
      }
      let alpha=p.alpha*(1-f)
      if(frozen&&p.origin){
        // The outer gun recoils independently of the first-person rig.
        if(!p.own)dummy.position.sub(p.origin).add(anchor)
        if(p.core||p.own){
          // Keep the long axis on the bore. Even edge-on the sheet begins
          // in front of the muzzle instead of rotating through the barrel.
          const index=p.core||0
          const width=index?1.48+f*.81:m===blast?1.26:2.56
          dummy.position.copy(anchor).addScaledVector(axis,width*.5+index*(.48+p.age*3))
          dummy.quaternion.setFromRotationMatrix(basis)
          dummy.scale.set(width,index ? .59+.18*index : m===blast ? .49 : 1.84,1)
        }else if(p.side){
          dummy.position.addScaledVector(axis,.51)
          dummy.scale.multiplyScalar(.72)
          alpha*=.7
        }else if(m===fog)alpha*=.65
      }
      if(p.soot||p.tongue)alpha*=T.MathUtils.smoothstep(dummy.position.distanceTo(camera.position),2.3,6)
      if(high&&m===fog&&!p.soot)alpha*=T.MathUtils.smoothstep(dummy.position.distanceTo(camera.position),.71,3.1)
      stamp(m,p.tint,alpha,p.soot?f:0,p.tile)
      if(frozen)continue
      p.age+=dt
      p.x+=p.vx*dt;p.y+=p.vy*dt-.5*p.gravity*dt*dt;p.z+=p.vz*dt
      p.vy-=p.gravity*dt
      if(m===panels){
        if(!p.grounded)p.angle+=dt*(4+Math.abs(p.vz))
        if(p.y<p.size*.167){
          p.y=p.size*.167
          p.vy=Math.abs(p.vy)*.28;p.vx*=.54;p.vz*=.54
          if(p.vy<1.2){p.grounded=true;p.vx=p.vy=p.vz=p.gravity=0}
        }
      }else if(m===chips){
        p.angle+=dt*(Math.abs(p.vx)+Math.abs(p.vz))
        if(p.y<p.size*.45){
          p.y=p.size*.45;p.vy=Math.abs(p.vy)*.24;p.vx*=.55;p.vz*=.55
        }
      }
    }
    for(const shell of shells){
      const pitch=shell.pitch??0,h=Math.cos(pitch)
      dir.set(Math.sin(shell.yaw)*h,Math.sin(pitch),-Math.cos(shell.yaw)*h)
      dummy.position.set(shell.x,shell.y??2.08,shell.z)
      let length=2.4,size=.75
      if(shell.player){
        if(frozen){
          length=Math.min(length,normal.subVectors(dummy.position,anchor).dot(dir))
          if(length<=.12)continue
          size=.49
        }else{
          // Keep the entire tracer clear of the eye and cap its on-screen size in the scope.
          const depth=-normal.copy(dummy.position).applyMatrix4(camera.matrixWorldInverse).z
          if(depth<6+length)continue
          size=Math.min(.49,.012*depth*Math.tan(camera.fov*Math.PI/360))
        }
      }
      dummy.quaternion.copy(camera.quaternion);dummy.scale.setScalar(size)
      stamp(fire,shell.player?gold:0xff733d,.97)
      dummy.position.addScaledVector(dir,-length*.5)
      const width=Math.min(.069,size*.3)
      dummy.rotation.set(pitch,-shell.yaw,0,'YXZ');dummy.scale.set(width,width,length)
      stamp(sparks,shell.player?gold:0xff7437)
    }
    for(const mesh of batches){
      if(!mesh.count)continue
      const {opacityFactor,tileOrigin}=mesh.geometry.attributes
      upload(mesh.instanceMatrix,mesh.count)
      if(mesh.instanceColor)upload(mesh.instanceColor,mesh.count)
      if(opacityFactor)upload(opacityFactor,mesh.count)
      if(tileOrigin)upload(tileOrigin,mesh.count)
    }
  }
  function restart(nextGrid){
    grid=nextGrid
    marks.length=particles.length=sources.length=0
    clock.value=cursor=trackTimer=0
    for(const light of lights)light.intensity=0
    // The first update rebuilds every batch and ember light from the new tanks.
  }
  return {shot,impact,update,emberLight,restart,dispose(keepScene=false){
    if(!keepScene)scene.remove(group)
    for(const mesh of batches){
      mesh.dispose();mesh.geometry.dispose();mesh.material.dispose()
    }
    noise?.dispose();map.dispose();combustion?.dispose()
  }}
}
