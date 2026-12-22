import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {EYE_HEIGHT,REST_PITCH} from './aim.js'
import {makeWorld} from './world.js'
import {makeTank,makeCockpit,setArmorClimate,armorReady,releaseArmorGPU} from './armor.js'
import {stageOf} from './conditions.js'
import {makeFX} from './fx.js'
import {makeOptics} from './optics.js'

const mobile=typeof __MOBILE__!=='undefined'&&__MOBILE__

if(mobile){
  // Three r180: skip direct lighting and shadow lookups only for zero contribution.
  // These chunk boundaries must be rechecked when upgrading Three.
  const shader=T.ShaderChunk.lights_fragment_begin
  T.ShaderChunk.lights_fragment_begin=shader
    .replace(/getPointLightInfo\( pointLight, geometryPosition, directLight \);[\s\S]*?RE_Direct\([^;]*;/, block=>
      'if (pointLight.color != vec3(0.) && (pointLight.distance <= 0. || distance(pointLight.position,geometryPosition) < pointLight.distance)) {\n'+block+'\n}')
    .replace(/getDirectionalLightInfo\( directionalLight, directLight \);[\s\S]*?RE_Direct\([^;]*;/, block=>
      'if (dot(geometryNormal,directionalLight.direction) > 0.) {\n'+block+'\n}')
}

const lootColors={upgrade:0xffb139,repair:0x55ff9a,shield:0x48caff}
const clamp=T.MathUtils.clamp

// Batch the stamped case, clasps and reinforced corners into a single body.
function supplyCase(){
  const panels=[],lights=[]
  function part(tint,x,y,z,w,h,d,angle=0){
    const box=new T.BoxGeometry(w,h,d)
    box.rotateZ(angle);box.translate(x,y,z)
    if(tint===null){lights.push(box);return}
    const rgb=new T.Color(tint)
    const values=new Float32Array(box.attributes.position.count*3)
    for(let i=0;i<values.length;i+=3)rgb.toArray(values,i)
    box.setAttribute('color',new T.BufferAttribute(values,3))
    panels.push(box)
  }
  part(0x626554,0,.59,0,1.85,1.04,1.31)
  part(0x313b36,0,1.12,0,1.94,.18,1.4)
  part(0x303531,0,.09,0,1.92,.17,1.38)
  for(const sign of [-1,1]){
    part(0x929281,sign*.59,.64,0,.118,1.19,1.44)
    part(null,sign*.94,.76,0,.045,.17,.95)
    part(0x252a28,0,.51,sign*.668,.91,.32,.04)
    for(let i=-2;i<=2;i++)part(0xd5a553,i*.158,.51,sign*.698,.083,.279,.035,-.53)
    for(const side of [-1,1]){
      part(0x252b2d,side*.59,.95,sign*.746,.205,.33,.08)
      part(0xb2b2a7,side*.59,.98,sign*.796,.128,.095,.033)
      part(0x3b4745,side*.89,.58,sign*.65,.16,1.06,.14)
    }
    part(null,0,.91,sign*.689,.77,.13,.06)
  }
  part(0x151f24,0,1.28,0,.72,.16,.44)
  part(null,0,1.43,0,.57,.18,.34)
  part(0x333c3e,0,1.55,0,.65,.06,.4)
  return [mergeGeometries(panels),mergeGeometries(lights)]
}

// Keep the original depth test and draw order. Zero alpha marks visible hot armour
// in this private render target, so a wall depth write masks it in either draw order.
function makeThermal(){
  const buffer=new T.WebGLRenderTarget(1,1)
  const armor=new T.ShaderMaterial({
    vertexColors:true,
    vertexShader:`
      varying vec3 surface,localPosition,paint;
      void main(){
        surface=normalMatrix*normal;
        localPosition=position;
        paint=color;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 surface,localPosition,paint;
      void main(){
        vec3 n=normalize(surface);
        float tracks=smoothstep(1.17,1.46,abs(localPosition.x))*(1.-smoothstep(.65,1.24,localPosition.y));
        float engine=smoothstep(1.7,3.2,localPosition.z)*smoothstep(.8,1.25,localPosition.y);
        float relief=dot(n,normalize(vec3(-.54,.65,.52)));
        float heat=.64+.13*relief+.31*max(engine,tracks)+.44*paint.g;
        gl_FragColor=vec4(vec3(clamp(heat,.45,1.)),0.);
      }`
  })
  const screen=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    depthTest:false,depthWrite:false,uniforms:{frameMap:{value:buffer.texture}},
    vertexShader:`varying vec2 st;
      void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 st;uniform sampler2D frameMap;
      void main(){
        vec4 sampleColor=texture2D(frameMap,st);
        float luma=dot(sampleColor.rgb,vec3(.24,.65,.11));
        float fire=smoothstep(.35,.95,sampleColor.r)*smoothstep(.16,.64,sampleColor.r-sampleColor.b);
        float cold=.005+.16*sqrt(luma);
        float hot=mix(sampleColor.r,fire,sampleColor.a);
        vec3 image=mix(vec3(.61,.82,1.)*cold,vec3(.97,.995,1.),hot*hot);
        gl_FragColor=vec4(image,1.);
        #include <colorspace_fragment>
      }`
  }))
  screen.add(quad)
  const originals=new Map()
  return {
    draw(renderer,scene,camera,tanks,warmupGroup=null){
      // Only the offscreen warmup uses 1×1. Live thermal always matches the canvas.
      if(warmupGroup)buffer.setSize(1,1)
      else buffer.setSize(renderer.domElement.width,renderer.domElement.height)
      for(const model of tanks.values())model.root.traverse(o=>{
        if(o.isMesh){originals.set(o,o.material);o.material=armor}
      })
      const previous=renderer.getRenderTarget(),wasThermal=camera.userData.thermal
      try{
        camera.userData.thermal=true
        renderer.setRenderTarget(buffer)
        if(warmupGroup){
          renderer.compile(warmupGroup,camera,scene)
          renderer.compile(scene,camera)
        }
        renderer.render(scene,camera)
      }finally{
        camera.userData.thermal=wasThermal
        renderer.setRenderTarget(previous)
        for(const [mesh,mat] of originals)mesh.material=mat
        originals.clear()
      }
      if(warmupGroup)renderer.compile(screen,lens)
      else renderer.render(screen,lens)
    },
    dispose(){
      buffer.dispose();armor.dispose();quad.material.dispose();quad.geometry.dispose()
    }
  }
}

export function createView(canvas){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.1
  renderer.outputColorSpace=T.SRGBColorSpace
  const camera=new T.PerspectiveCamera(62,1,.045,1600)
  camera.rotation.order='YXZ'
  // A second depth buffer pass keeps the near gun and hull clear of map geometry.
  const cabin=new T.Scene()
  let cockpit=makeCockpit()
  const key=new T.DirectionalLight(),fill=new T.HemisphereLight(),flash=new T.PointLight(0xff912f,0,9,1.6)
  const bounce=new T.PointLight(0xffa256,0,17,1.85)
  const rim=new T.DirectionalLight(0xbad9fc)
  rim.position.set(-.72,.47,-.91)
  cabin.add(camera,key,fill,flash,bounce,rim)
  camera.add(cockpit.root)
  let own=makeTank('m1')
  const tanks=new Map(),wrecks=[],drops=new Map()
  const [crate,beacon]=supplyCase()
  const metal=new T.MeshStandardMaterial({vertexColors:true,roughness:.59,metalness:.31})
  const char=new T.MeshStandardMaterial({color:0x353331,roughness:.95})
  const luminous=Object.fromEntries(Object.entries(lootColors).map(([k,color])=>[k,new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(2.7),toneMapped:false})]))
  const muzzle=new T.Vector3(),centre=new T.Vector3()
  const orbit=new T.PerspectiveCamera(51,1,.075,1600)
  let zoomTime,lens=0,shotAge
  let scene,world,fx,high,ultra,intro,kick,shock,roll,elapsed,sensor,optics
  let warmupGroup,warmupWreck
  let shade,skyFill,afterglow,wetTime
  const passed=new WeakSet()
  let width,height,portrait=0
  function resize(){
    const w=canvas.clientWidth||window.innerWidth,h=canvas.clientHeight||window.innerHeight
    const dpr=window.devicePixelRatio||1
    if(mobile){
      const budget=ultra?2300000:high?1550000:820000
      const ratio=Math.min(dpr,ultra?2.6:high?2:1.35,Math.sqrt(budget/(w*h)))
      if(w===width&&h===height&&ratio===renderer.getPixelRatio())return false
      width=w;height=h
      portrait=clamp((1-w/h)/.54,0,1)
      renderer.setDrawingBufferSize(w,h,ratio)
    }else if(ultra){
      const gl=renderer.getContext()
      const limit=Math.min(renderer.capabilities.maxTextureSize,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE))
      const viewport=gl.getParameter(gl.MAX_VIEWPORT_DIMS)
      renderer.setPixelRatio(Math.min(clamp(dpr,1.5,2),Math.sqrt(3840*2160/(w*h)),
        Math.min(limit,viewport[0])/w,Math.min(limit,viewport[1])/h))
    }else renderer.setPixelRatio(Math.min(dpr,high?1.5:1,Math.sqrt((high?2950000:1350000)/(w*h))))
    if(!mobile)renderer.setSize(w,h,false)
    camera.aspect=w/h;camera.updateProjectionMatrix()
    return true
  }
  function releaseGPU(){
    // Detach the old context's disposal listeners while its handles are invalid.
    // Three can upload these same objects again from their CPU data on restore.
    sensor?.dispose();sensor=null
    optics?.dispose()
    world?.dispose(true);fx?.dispose(true)
    releaseArmorGPU()
    for(const w of wrecks)w.material.dispose()
    for(const resource of [crate,beacon,metal,char,...Object.values(luminous)])resource.dispose()
    warmupWreck?.dispose()
  }
  function clear(){
    if(!scene)return
    warmupWreck?.dispose()
    warmupGroup=warmupWreck=null
    sensor?.dispose();sensor=null
    optics?.dispose();optics=null
    cabin.environment=cabin.fog=skyFill=null
    for(const w of wrecks)w.material.dispose()
    world?.dispose();fx?.dispose()
    scene.clear();tanks.clear();wrecks.length=0;drops.clear()
    scene=world=fx=null
    renderer.renderLists.dispose()
  }
  function load(s,quality,onProgress){
    clear()
    ultra=quality==='ultra';high=ultra||quality==='high';resize()
    scene=new T.Scene()
    const stage=stageOf(s.level.seed)
    setArmorClimate(s.level.theme,stage)
    // Reflected skylight at the furnace and the cool strip lights over the gallery.
    // The extra directional light belongs to the near pass alone.
    rim.visible=stage===5&&(s.level.theme==='foundry'||s.level.theme==='tunnel')
    rim.color.setHex(s.level.theme==='foundry'?0xb5cced:0xadd7ff)
    // The environment probe needs the same framebuffer support even without post-processing.
    const pipeline=makeOptics(renderer,s.level.theme)
    if(mobile?ultra:high)optics=pipeline
    else pipeline?.dispose()
    world=makeWorld({scene,renderer,onProgress,halfFloat:!!pipeline,theme:s.level.theme,grid:s.level.grid,wallHeights:s.wallHeights,cell:9,base:s.base,seed:s.level.seed,quality})
    scene.traverse(obj=>{
      if(obj.isHemisphereLight)skyFill=obj
    })
    for(let r=0;r<s.grid.length;r++)for(let c=0;c<s.grid[r].length;c++)if(s.level.grid[r][c]==='B'){
      for(let q=0;q<4;q++)if(!(s.blocks[r][c]&(1<<q)))world.removeBlock(r,c,q)
    }
    fx=makeFX(scene,high,s.level.theme,s.grid,mobile?world.manager:undefined)
    reset(s)
    if(mobile){
      onProgress(0)
      return Promise.all([world.ready,armorReady()])
    }
    return world.ready
  }
  function reset(s){
    scene.add(own.root)
    shade=1;afterglow=wetTime=bounce.intensity=0
    intro=s.time===0
    kick=shock=roll=elapsed=0
    zoomTime=lens=0
    shotAge=1
    flash.intensity=0
    camera.fov=62;camera.updateProjectionMatrix()
  }
  function restart(s){
    for(const t of tanks.values())scene.remove(t.root)
    for(const w of wrecks){scene.remove(w.root);w.material.dispose()}
    for(const drop of drops.values())scene.remove(drop)
    tanks.clear();wrecks.length=0;drops.clear()
    // Fresh vehicle joints share cached geometry, paint and textures.
    scene.remove(own.root);camera.remove(cockpit.root)
    own=makeTank('m1');cockpit=makeCockpit()
    camera.add(cockpit.root)
    world.restart(s.grid,s.wallHeights);fx.restart(s.grid);optics?.restart()
    resize()
    reset(s)
  }
  function place(model,t,dt){
    model.root.position.set(t.x,0,t.z)
    model.root.rotation.y=-t.yaw
    model.turret.rotation.y=t.yaw-t.aim
    model.update(dt,t.speed,t.recoil,1-t.hp/t.maxHp,t.pitch)
  }
  function vehicles(s,dt){
    for(const t of s.enemies){
      let model=tanks.get(t.id)
      if(!model){
        model=makeTank(t.type);scene.add(model.root);tanks.set(t.id,model)
      }
      place(model,t,dt)
    }
    for(let i=wrecks.length-1;i>=0;i--){
      const w=wrecks[i]
      w.age+=dt
      w.root.position.y=-.23*(1-Math.exp(-3*w.age))-Math.max(0,w.age-4.3)*1.85
      w.material.emissiveIntensity=.85*Math.exp(-.72*w.age)*(1+.15*Math.sin(w.age*12))
      if(w.age>6.5){scene.remove(w.root);w.material.dispose();wrecks.splice(i,1)}
    }
    for(const [id,model] of drops){
      if(!s.pickups.some(p=>p.id===id)){scene.remove(model);drops.delete(id)}
    }
    for(const p of s.pickups){
      let obj=drops.get(p.id)
      if(!obj){
        obj=new T.Group()
        obj.name='supply-case'
        const body=new T.Mesh(crate,metal)
        body.castShadow=body.receiveShadow=true
        obj.add(body,new T.Mesh(beacon,luminous[p.kind]))
        obj.rotation.y=-p.yaw
        obj.position.set(p.x,0,p.z)
        obj.userData.age=0
        scene.add(obj);drops.set(p.id,obj)
      }
      obj.userData.age+=dt
      const fall=Math.min(1,obj.userData.age/.85)
      obj.position.y=3.5*(1-fall*fall)+.018
    }
  }
  function wreckMaterial(){
    const material=char.clone()
    if(high){
      material.emissive.setHex(0xeb3206)
      material.onBeforeCompile=shader=>{
        shader.vertexShader='varying vec3 scorched;\n'+shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\nscorched=(modelMatrix*vec4(transformed,1.)).xyz;')
        shader.fragmentShader='varying vec3 scorched;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
          vec3 p=scorched;
          float vein=sin(dot(p,vec3(3.,8.,4.))+sin(p.z*13.+p.x*7.)*2.1);
          float fleck=sin(dot(p,vec3(36.,21.,-57.))+vein*4.);
          diffuseColor.rgb*=.54+.26*vein+.19*fleck;
          totalEmissiveRadiance*=smoothstep(.74,1.68,p.y)*
            (.024+.73*smoothstep(1.18,1.71,vein+fleck*.81));
        `)
      }
    }
    return material
  }
  function event(e){
    if(!scene)return
    if(e.type==='block')world.removeBlock(e.row,e.col,e.q)
    if(e.type==='shot'){
      if(e.player){
        intro=false;kick=1;shotAge=0;afterglow=1;flash.intensity=74
      }
      const tank=tanks.get(e.id)
      if(tank)tank.muzzle.getWorldPosition(muzzle)
      else if(e.player){
        const pitch=e.pitch??REST_PITCH
        muzzle.set(0,-.888,-5.65).applyEuler(new T.Euler(pitch,-e.yaw,0,'YXZ'))
        muzzle.x+=e.x;muzzle.y+=e.y??EYE_HEIGHT;muzzle.z+=e.z
      }else muzzle.set(e.x+Math.sin(e.yaw)*5.65,1.97,e.z-Math.cos(e.yaw)*5.65)
      fx.shot(e,muzzle)
    }
    if(e.type==='impact'){
      world.impact(e)
      fx.impact(e)
      if(e.kind==='explosion')optics?.impact(e.x,e.z,elapsed)
      if(e.kind!=='water'&&Math.hypot(e.x-camera.position.x,e.z-camera.position.z)<15){
        bounce.position.set(e.x,2.6,e.z)
        bounce.intensity=e.kind==='explosion'?430:90
      }
    }
    if(e.type==='damage'&&e.target==='player'){
      shock=1;roll=Math.sin(e.yaw+camera.rotation.y)
    }
    if(e.type==='kill'){
      const model=tanks.get(e.id)
      if(!model)return
      tanks.delete(e.id);model.update(0,0,0,1)
      model.turret.position.y-=.29
      model.turret.rotation.z=.037;model.turret.rotation.x=.056
      const material=wreckMaterial()
      model.root.traverse(o=>{if(o.isMesh)o.material=material})
      wrecks.push({root:model.root,age:0,material})
    }
  }
  function photograph(s,photo){
    const p=s.player
    centre.set(p.x,1.48,p.z)
    // Walk from the vehicle to the lens in sub-cell increments. Individual
    // demolished brick quadrants remain traversable by the camera.
    function blocked(x,z){
      const col=Math.round(x/9)+10,row=Math.round(z/9)+10
      const cell=s.grid[row]?.[col]
      if(cell==='B'){
        const q=(x>=(col-10)*9?1:0)+(z>=(row-10)*9?2:0)
        return !!(s.blocks[row][col]&(1<<q))
      }
      return !cell||cell==='S'||cell==='H'
    }
    const dx=-Math.sin(photo.yaw),dz=Math.cos(photo.yaw)
    const pitch=clamp(photo.pitch,-.35,1.45),range=clamp(photo.distance,3,65)
    const horizontal=range*Math.cos(pitch)
    let reach=horizontal
    for(let d=.18;d<=horizontal+.18;d+=.18){
      const x=p.x+d*dx,z=p.z+d*dz
      if(blocked(x,z)){reach=Math.max(0,d-.4);break}
    }
    const up=reach<4.2&&reach<horizontal?Math.sqrt(Math.max(0,Math.min(range,6)**2-reach**2)):reach*Math.tan(pitch)
    orbit.position.set(p.x+dx*reach,clamp(centre.y+up,.39,s.level.theme==='tunnel'?6.9:65),p.z+dz*reach)
    orbit.aspect=camera.aspect
    if(mobile)orbit.fov=clamp(2*Math.atan(.49/orbit.aspect)*180/Math.PI,51,105)
    orbit.updateProjectionMatrix()
    orbit.lookAt(centre);orbit.updateMatrixWorld()
    own.root.visible=true
    place(own,p,0)
    world.update(0,s.time,orbit)
    fx.update(0,orbit,s.shells,own.muzzle.getWorldPosition(muzzle),p,s.enemies,true)
    optics?.begin()
    renderer.render(scene,orbit)
    optics?.finish(orbit,world,wetTime,false,1,elapsed,0,
      photo.focus||orbit.position.distanceTo(centre),photo.aperture)
  }
  function pickAim(s,clientX,clientY,zoom){
    if(!scene)return null
    const {left,top,width:w,height:h}=canvas.getBoundingClientRect()
    const x=clientX-left-w/2,y=clientY-top-h/2
    const inside=(u,v)=>Math.abs(u)<=w/2&&Math.abs(v)<=h/2&&(!zoom||Math.hypot(u,v)<=Math.min(w,h)*.445)
    if(!inside(x,y))return null
    const point=new T.Vector3(),eye=camera.position
    let best=Infinity,result=null
    for(const t of s.enemies){
      point.set(t.x,1.3,t.z).applyMatrix4(camera.matrixWorldInverse)
      const depth=-point.z
      if(depth<camera.near||depth>camera.far)continue
      point.applyMatrix4(camera.projectionMatrix)
      const u=point.x*w/2,v=-point.y*h/2
      // Estimate the visible hull width from its aspect, in CSS pixels.
      const angle=t.yaw-Math.atan2(t.x-eye.x,eye.z-t.z)
      const scale=h*camera.projectionMatrix.elements[5]/(2*depth)
      const rx=Math.max(19,8+scale*(1.89*Math.abs(Math.cos(angle))+3.57*Math.abs(Math.sin(angle))))
      const ry=Math.max(19,8+scale*1.3)
      const distance=Math.hypot(x-u,y-v)
      if(distance>=best)continue
      if(inside(u,v)){
        if(Math.hypot((x-u)/rx,(y-v)/ry)>1)continue
      }else{
        // No touch padding beyond the rim. Require a hit on the exposed mesh.
        const model=tanks.get(t.id)
        if(!model)continue
        const ray=new T.Raycaster()
        ray.setFromCamera({x:2*x/w,y:-2*y/h},camera)
        if(!ray.intersectObject(model.root).length)continue
      }
      let sight=s.sightAt(t,eye.x,eye.z)
      // The fly-in camera is offset from the actual firing position.
      if(intro&&sight)sight=s.sightAt(t)
      if(sight){best=distance;result=sight}
    }
    return result
  }
  function frame(s,dt,{x=s.player.x,z=s.player.z,aim=s.player.aim,pitch=s.player.pitch??REST_PITCH,zoom=false,thermal=false,shake=true,activeInput=false,photo=null}={}){
    if(!scene)return
    if(photo){photograph(s,photo);return}
    elapsed+=dt
    const p=s.player
    if(activeInput||zoom||p.speed||p.recoil||s.time>=1.84||Math.abs(aim)>.001||Math.abs(pitch-REST_PITCH)>.001)intro=false
    zoomTime=clamp(zoomTime+dt*(zoom?7.6:-9),0,1)
    lens=zoomTime*zoomTime*(3-2*zoomTime)
    const fov=62-39*lens+portrait*(intro?22:12-9*lens)
    const cockpitVisible=!intro&&!zoom&&lens<.075
    if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
    shotAge=Math.min(1,shotAge+dt)
    const recoil=shotAge<.48?Math.exp(-shotAge*9.8)*Math.sin(shotAge*26)*(1-T.MathUtils.smoothstep(shotAge,.29,.48)):0
    const sway=shake&&cockpitVisible?1:0
    // A passing enemy round crosses the plane perpendicular to its velocity.
    // Exclude direct hits and trigger only once for each shell.
    if(sway&&dt>0)for(const b of s.shells){
      if(b.player||passed.has(b))continue
      const dx=b.x-p.x,dz=b.z-p.z,u=Math.sin(b.yaw),v=-Math.cos(b.yaw)
      const along=dx*u+dz*v,lateral=dx*v-dz*u
      if(along>=0&&along<8&&Math.abs(lateral)<5.7&&Math.abs(lateral)>1.9){
        passed.add(b)
        const pressure=(5.7-Math.abs(lateral))*.113
        if(pressure>shock){shock=pressure;roll=Math.sign(lateral)}
      }
    }
    own.root.visible=intro
    if(intro){
      place(own,p,dt)
      const u=clamp(s.time/1.84,0,1),a=1-u*u
      camera.position.set(p.x-(5.3-2*portrait)*a,3.5+1.85*a,p.z+4.25+(5.75+1.4*portrait)*a)
      camera.lookAt(p.x,1.85,p.z-2.35-u*3.5+portrait*2.35*a)
    }else{
      // Roll about the optical axis keeps the reticle on the simulated ray.
      camera.position.set(x,EYE_HEIGHT,z)
      camera.rotation.set(pitch,-aim,sway*.024*shock*roll,'YXZ')
    }
    camera.updateMatrixWorld()
    cockpit.update(dt,p.speed,p.recoil+sway*.34*recoil)
    const vibration=Math.sin(elapsed*53)*shock
    cockpit.root.position.y+=sway*(.058*vibration-.056*recoil)
    cockpit.root.rotation.set(sway*(.017*kick-.007*recoil+.015*vibration),
      sway*.009*shock*Math.cos(elapsed*41),0,'YXZ')
    flash.position.set(0,-.12,-4.65).applyMatrix4(camera.matrixWorld)
    vehicles(s,dt);world.update(dt,s.time,camera)
    fx.update(dt,camera,s.shells,cockpitVisible?cockpit.muzzle.getWorldPosition(muzzle):null,p,s.enemies)
    wetTime+=dt*(1+Math.abs(p.speed)*.043)
    if(cockpitVisible){
      // Approximate sunlight at roof height against the destructible map.
      const sun=key.position.subVectors(world.key.position,world.key.target.position)
      key.color.copy(world.key.color)
      if(skyFill){
        fill.color.copy(skyFill.color);fill.groundColor.copy(skyFill.groundColor)
        fill.intensity=skyFill.intensity
        if(rim.visible){
          fill.intensity*=1.48
          rim.intensity=skyFill.intensity*(s.level.theme==='tunnel'?.98:.81)
        }
      }
      const ember=fx.emberLight
      if(ember&&ember.intensity>bounce.intensity&&ember.position.distanceToSquared(camera.position)<225){
        bounce.position.copy(ember.position)
        bounce.intensity=ember.intensity
      }
      const scale=4/Math.max(sun.y,.12*sun.length())
      const block=world.sunVisible===false?0:s.occlusion(p.x+sun.x*scale,p.z+sun.z*scale)
      shade=T.MathUtils.damp(shade,1-block,10,dt)
      key.intensity=world.key.intensity*shade
      cabin.fog=scene.fog
      cabin.environmentRotation.copy(scene.environmentRotation)
      cabin.environment=scene.environment
      cabin.environmentIntensity=scene.environmentIntensity*(.91+.33*shade)
    }
    if(thermal&&zoom){
      sensor??=makeThermal()
      sensor.draw(renderer,scene,camera,tanks)
    }else{
      optics?.begin()
      renderer.render(scene,camera)
      if(cockpitVisible){
        renderer.autoClear=false
        // Remap cabin Z into [0, .5]. The world's depth survives outside the
        // cabin silhouette, and the composite reconstructs both intervals.
        const matrix=camera.projectionMatrix.elements,a=matrix[10],b=matrix[14]
        if(optics){matrix[10]=.5*(a+1);matrix[14]=b*.5}
        else renderer.clearDepth()
        try{renderer.render(cabin,camera)}
        finally{matrix[10]=a;matrix[14]=b;renderer.autoClear=true}
      }
      optics?.finish(camera,world,wetTime,s.level.theme==='port'&&!zoom,
        1-.23*afterglow*(1-kick),elapsed,4*lens*(1-lens))
    }
    afterglow*=Math.exp(-dt*4.1)
    bounce.intensity*=Math.exp(-dt*11)
    kick*=Math.exp(-dt*17);shock*=Math.exp(-dt*7);flash.intensity*=Math.exp(-dt*22)
  }
  function prepareMaterials(){
    if(warmupGroup)return
    // Keep these variants alive across retries without adding meshes to the battlefield.
    warmupWreck=wreckMaterial()
    warmupGroup=new T.Group()
    warmupGroup.add(new T.Mesh(crate,warmupWreck),new T.Mesh(crate,metal),new T.Mesh(beacon,luminous.repair))
    renderer.compile(warmupGroup,camera,scene)
  }
  async function compile(s,interior){
    if(interior){
      cabin.fog=scene.fog
      cabin.environment=scene.environment
    }else{
      vehicles(s,0)
      if(mobile)prepareMaterials()
    }
    // Three r180's compileAsync keeps polling stale programs after context loss.
    // Keep its readiness check, but stop when clear() discards this load.
    const current=scene,materials=renderer.compile(interior?cabin:scene,camera)
    while(scene===current&&materials.size){
      for(const mat of materials){
        if(renderer.properties.get(mat).currentProgram.isReady())materials.delete(mat)
      }
      if(materials.size)await new Promise(resolve=>setTimeout(resolve,10))
    }
  }
  function warmup(s){
    frame(s,0,{activeInput:true})
  }
  function warmSensor(s){
    if(mobile){
      prepareMaterials()
      sensor??=makeThermal()
      sensor.draw(renderer,scene,camera,tanks,warmupGroup)
    }
    intro=s.time===0
  }
  function destroy(){
    clear()
    for(const resource of [crate,beacon,metal,char,...Object.values(luminous)])resource.dispose()
    renderer.dispose()
  }
  return {load,compile,warmup,warmSensor,restart,frame,pickAim,event,resize,releaseGPU,clear,destroy,get fov(){return intro?62+12*portrait:camera.fov},get lens(){return lens}}
}
