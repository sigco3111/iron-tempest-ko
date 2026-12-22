import roadNormalURL from '../assets/materials/asphalt_02_nor_gl_1k.webp'
import sandNormalURL from '../assets/materials/coast_sand_03_nor_gl_1k.webp'
import soilNormalURL from '../assets/materials/forest_ground_04_nor_gl_1k.webp'
import iceNormalURL from '../assets/materials/snow_01_nor_gl_1k.webp'
import nightfallURL from '../assets/nightfall.webp'
import haboobURL from '../assets/haboob.webp'
import borealisURL from '../assets/borealis.webp'
import goldwoodURL from '../assets/goldwood.webp'
import {stageOf} from './conditions.js'
import {addWeather,finalePalettes} from './atmosphere.js'
import stormfrontURL from '../assets/stormfront.webp'
import {buildLandmark} from './landmarks.js'
import bastionURL from '../assets/bastion.webp'
import industrialURL from '../assets/industrial.webp'
import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import districtURL from '../assets/district.webp'
import outpostURL from '../assets/outposts.webp'
import facadeURL from '../assets/facades.webp'
import treeURL from '../assets/trees.webp'
import skyURL from '../assets/quay.webp'
import quayWalls from '../assets/quay-walls.webp'
import cityURL from '../assets/ruins.webp'
import sideURL from '../assets/quay-back.webp'
import vaultURL from '../assets/vault.webp'
import debrisURL from '../assets/debris.webp'
import foundryURL from '../assets/smelter.webp'
import dunesURL from '../assets/dunes.webp'
import snowURL from '../assets/snow.webp'
import understoryURL from '../assets/understory.webp'
import forestURL from '../assets/forest.webp'
import roadURL from '../assets/materials/asphalt_02.webp'
import sandURL from '../assets/materials/coast_sand_03.webp'
import soilURL from '../assets/materials/forest_ground_04.webp'
import iceURL from '../assets/materials/snow_01.webp'

const PI = Math.PI
const palettes = {
  // haze, zenith, sunlight, fill, ground, fog density
  port:    [0x788288,0x28465e,0xffcf96,0xc5e7ff,0x65686a,.0051],
  city:    [0x748592,0x324357,0xfff2dc,0xcde4fd,0x777779,.006],
  dunes:   [0xe3be88,0x3d80ab,0xffe1b5,0xcdeaff,0xe6b577,.005],
  snow:    [0xc8dbe4,0x557ca4,0xffedd6,0xc2deff,0xddebf3,.0059],
  forest:  [0x778b8b,0x45647a,0xffdb9e,0xd3e9fa,0x716e53,.0076],
  foundry: [0x37475e,0x121c38,0x94bfff,0xadcaff,0x565466,.0064],
  tunnel:  [0x263744,0x111923,0xa7c9ef,0xc9e7ff,0x656269,.0074],
}

function paint(size,draw) {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  draw(canvas.getContext('2d'),size)
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.anisotropy=4
  return tex
}

// Tileable noise octaves. Preserve a fine aggregate even on relatively clean surfaces.
function grain(ctx,n,random,strength) {
  const pixels=ctx.getImageData(0,0,n,n), a=pixels.data
  const field=new Float32Array(n*n)
  // Reuse horizontal interpolation across each strip, without rounding it to Float32.
  const top=new Float64Array(n),bottom=new Float64Array(n)
  for(let k=4;k<=n;k*=4) {
    if(k===n) {
      for(let i=0;i<field.length;i++) field[i]+=Math.fround(random()-.5)
      break
    }
    const values=new Float32Array(k*k)
    for(let i=0;i<values.length;i++) values[i]=random()-.5
    let previousJ=-1
    for(let y=0;y<n;y++){
      const v=y*k/n,j=v|0,t=v-j
      if(j!==previousJ) {
        previousJ=j
        const row=j*k,next=((j+1)%k)*k
        for(let x=0;x<n;x++){
          const u=x*k/n,i=u|0,s=u-i,b=(i+1)%k
          top[x]=(1-s)*values[row+i]+s*values[row+b]
          bottom[x]=(1-s)*values[next+i]+s*values[next+b]
        }
      }
      for(let x=0;x<n;x++) field[y*n+x]+=top[x]*(1-t)+bottom[x]*t
    }
  }
  for(let i=0;i<field.length;i++) {
    const d=(field[i]+random()-.5)*strength
    for(let k=0;k<3;k++) a[4*i+k]+=d
  }
  ctx.putImageData(pixels,0,0)
}

function surface(kind,rand) {
  return paint(kind==='road'?1024:512,(c,n)=>{
    function rect(x,y,w,h,col) { c.fillStyle=col;c.fillRect(x,y,w,h) }
    rect(0,0,n,n,'#cccccc')
    if(kind==='road') {
      rect(0,0,n,n,'#aaaeb0')
      for(let i=0;i<3;i++){
        const m=(i+.5)*n/3
        for(let k of [-94,-42,42,94]) {
          for(let j=0;j<19;j++) rect(m+k+rand()*22-11,0,2+rand()*4,n,'#0c17200b')
        }
        for(let j=0;j<n;j+=8) {
          if(rand()>.15) rect(m-3,j,6,8,'#d6c498a0')
          if(rand()>.25) rect(m+5,j,3,8,'#f6da92b0')
          if(j%128<78) rect(m+138,j,5,8,'#e2e2dacc')
        }
      }
      for(let i=0;i<55;i++) {
        let x=rand()*n,y=rand()*n,ang=rand()*PI*2
        c.beginPath();c.moveTo(x,y)
        for(let j=0;j<22;j++){
          ang+=(rand()-.5)*1.65
          x+=Math.cos(ang)*rand()*15;y+=Math.sin(ang)*rand()*15
          c.lineTo(x,y)
        }
        c.strokeStyle='#25303966';c.lineWidth=rand()*2+.3;c.stroke()
      }
      for(let i=0;i<4800;i++) rect(rand()*n,rand()*n,rand()*5,rand()*4,'#36404735')
      // Tar repairs and islands of chipped paint, baked into the road once.
      for(let j=0;j<82;j++){
        const x=rand()*n,y=rand()*n
        c.save();c.translate(x,y);c.scale(.5+rand(),.32+rand()*.35)
        const g=c.createRadialGradient(0,0,1,0,0,35+rand()*64)
        g.addColorStop(0,'#191b21a8');g.addColorStop(.62,'#2223275a');g.addColorStop(1,'#22232700')
        rect(-100,-100,200,200,g);c.restore()
      }
      for(let k=0;k<3;k++)for(let j=0;j<n;j+=3){
        const x=(k+.5)*n/3
        if(rand()>.4)rect(x-5+rand()*11,j,rand()*6,rand()*11,'#655b4dba')
        if(j%256<18)rect(x+14,j,107,3,rand()<.7?'#d4c9a695':'#a79d8380')
      }
    }
    grain(c,n,rand,kind==='earth'?44:30)
  })
}

export function makeWorld({scene,renderer,onProgress,theme,grid,wallHeights,cell,base,seed,quality,halfFloat=false}) {
  const mobile=typeof __MOBILE__!=='undefined'&&__MOBILE__
  const ultra=quality==='ultra',high=ultra||quality==='high',snow=theme==='snow',dunes=theme==='dunes',forest=theme==='forest'
  const tunnel=theme==='tunnel',city=theme==='city',port=theme==='port',foundry=theme==='foundry'
  const wet=port||city||foundry||tunnel, span=grid.length*cell,edge=span/2
  const stage=stageOf(seed),final=stage===5
  const [mist,zenith,sunColor,fill,ground,density]=final?finalePalettes[theme]:palettes[theme]
  const eventPower={value:0}
  const emergency=tunnel?Array.from({length:3},(_,i)=>new T.MeshBasicMaterial({color:final&&i!==1?0xff3420:0xffffff,toneMapped:false})):[]
  // Keep signed 32-bit state and convert to unsigned only for normalization.
  let state=seed|0
  function rand(){state=(Math.imul(state,1664525)+1013904223)|0;return (state>>>0)/4294967296}
  const root=new T.Group()
  scene.add(root)
  scene.background=new T.Color(mist)
  scene.fog=new T.FogExp2(mist,density*[1,.84,1.17,1.09,1][stage-1])
  const key=new T.DirectionalLight(sunColor,tunnel?1.34:foundry?1.63:city?1.94:2.65)
  key.position.set(city?42:-75,tunnel||city?110:55,foundry?62:-85)
  const sunPosition=new T.Vector3(-.188/.42,.34/1.26,-1).normalize()
  if(city)sunPosition.set(.19/.42,.37/1.26,-1).normalize()
  if(port||city)key.position.copy(sunPosition).setLength(152)
  else sunPosition.copy(key.position).normalize()
  if(final&&(port||city)){
    sunPosition.set(-.56,.35,-1).normalize()
    key.position.copy(sunPosition).setLength(152)
  }
  if(final&&(dunes||forest)){
    const elevation=((dunes?.5:.38)-(dunes?.07:.105))/1.28,angle=-.24/.292
    sunPosition.set(Math.sin(angle)*Math.sqrt(1-elevation**2),elevation,-Math.cos(angle)*Math.sqrt(1-elevation**2))
    key.position.copy(sunPosition).setLength(152)
  }
  key.intensity*=final?(forest?1.15:foundry?1.21:tunnel?.91:.72):[1,1.12,.79,.95][stage-1]
  if(stage===2||stage===4)key.color.lerp(new T.Color(stage===2?0xffbf8a:0xa6caff),.26)
  key.castShadow=!mobile||high
  const size=mobile?(ultra?1536:1024):ultra?Math.min(4096,renderer.capabilities.maxTextureSize):high?2048:1024
  key.shadow.mapSize.set(size,size)
  Object.assign(key.shadow.camera,{left:-span*.69,right:span*.69,top:span*.69,bottom:-span*.69,near:.5,far:320})
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.normalBias=.085;key.shadow.bias=-.00022
  renderer.shadowMap.enabled=key.castShadow;renderer.shadowMap.type=T.PCFShadowMap
  const hemi=new T.HemisphereLight(fill,final?0x555362:tunnel?0x988779:0x827872,tunnel?1.36:foundry?1.24:city?2.02:1.85)
  if(final)hemi.intensity*=forest||dunes?.93:.79
  root.add(key,key.target,hemi)
  const manager=new T.LoadingManager()
  let rejectUpload
  const ready=new Promise((resolve,reject)=>{
    rejectUpload=reject
    if(onProgress)manager.onProgress=(_,loaded,total)=>onProgress(loaded/total)
    manager.onLoad=resolve
    manager.onError=()=>reject(new Error('전장 텍스처를 읽을 수 없습니다'))
  })
  const loader=new T.TextureLoader(manager)
  const uploaded=mobile?new Set():null
  function loadTexture(url,onLoad){
    if(!mobile)return loader.load(url,onLoad)
    return loader.load(url,tex=>{
      if(!root.parent)return
      try{
        onLoad?.(tex)
        uploaded.add(tex)
        renderer.initTexture(tex)
      }catch(error){
        // ImageLoader still has to call manager.itemEnd after this callback.
        rejectUpload(error)
      }
    })
  }
  const noise=surface('earth',rand)
  const finalSkies={port:stormfrontURL,city:nightfallURL,dunes:haboobURL,snow:borealisURL,forest:goldwoodURL}
  const photoURL=(final&&finalSkies[theme])||{foundry:foundryURL,city:cityURL,dunes:dunesURL,snow:snowURL,forest:forestURL}[theme]||skyURL
  // Feed a small, horizon-aligned probe to the PBR materials. Keep the full sky for the backdrop.
  function probe(image){
    if(!halfFloat||!root.parent)return
    const canvas=document.createElement('canvas')
    canvas.width=256;canvas.height=128
    const ctx=canvas.getContext('2d')
    ctx.fillStyle=final?'#233543':tunnel?'#334154':'#7890a3';ctx.fillRect(0,0,256,64)
    if(image){
      for(let i=0;i<2;i++){
        ctx.save()
        ctx.translate(i*256,0);ctx.scale(i?-1:1,1)
        ctx.drawImage(image,0,0,image.width,image.height*(final?(snow?.98:port?.89:forest?.895:.93):port?.82:.9),0,18,128,46)
        ctx.restore()
      }
    }else{
      for(let x=0;x<256;x+=32){
        ctx.fillStyle=final?'#cd3426':x%64?'#ffb463':'#84d4ff';ctx.fillRect(x,38,17,5)
      }
    }
    ctx.fillStyle=final?(snow?'#638897':dunes?'#b48256':forest?'#675736':'#1a222e'):tunnel?'#302822':dunes?'#be995e':snow?'#a8bfca':'#434141'
    ctx.fillRect(0,64,256,64)
    const env=new T.CanvasTexture(canvas)
    env.mapping=T.EquirectangularReflectionMapping;env.colorSpace=T.SRGBColorSpace
    scene.environment=env;scene.environmentIntensity=tunnel?.31:foundry?.6:final?.53:.46
  }
  if(tunnel)probe()
  const skyMap=tunnel?noise:loadTexture(photoURL,tex=>probe(tex.image))
  skyMap.colorSpace=T.SRGBColorSpace
  const industrial=port||city||foundry
  const backdrop=industrial?loadTexture(sideURL):noise
  backdrop.colorSpace=T.SRGBColorSpace
  const sky=new T.Mesh(new T.SphereGeometry(800,48,24),new T.ShaderMaterial({
    uniforms:{eventPower,stormDir:{value:new T.Vector3(-43,46,-112)},sideCloud:{value:backdrop},sunDir:{value:sunPosition},coldSky:{value:false},cloud:{value:skyMap},noise:{value:noise},horizon:{value:new T.Color(mist)},topColor:{value:new T.Color(zenith)}},
    side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 ray;
      void main(){ray=position;gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.);}`,
    fragmentShader:`varying vec3 ray;
      uniform sampler2D cloud,noise,sideCloud;
      uniform bool coldSky;
      uniform float eventPower;uniform vec3 stormDir;
      uniform vec3 horizon,topColor,sunDir;
      void main(){
        vec3 d=normalize(ray);
        float h=max(d.y,0.);
        vec3 col=mix(horizon,topColor,smoothstep(0.,.68,h));
        ${industrial?`
        // Only the north-facing rectilinear view contains the sun or moon.
        // A single east-to-west arc covers the other bearings, with its cut behind the north view.
        float angle=atan(d.x,-d.z);
        float backU=fract(angle/6.2831853);
        vec2 backUV=vec2(clamp((backU-.04)/.92,.002,.998),.12+1.34*asin(h));
        vec3 side=texture2D(sideCloud,clamp(backUV,.002,.998)).rgb;
        side=mix(side*${final&&(port||city)?'vec3(.13,.18,.26)':foundry?'vec3(.21,.26,.35)':city?'vec3(.84,.91,1.)':'vec3(1.)'},topColor,smoothstep(.85,1.12,backUV.y));
        float forward=max(-d.z,.01);
        vec2 uv=vec2(${port?'.52+.465':city?'.50+.42':'.515+.47'}*d.x/forward,
          ${final&&port?'.11+1.26':final&&city?'.07+1.26':port?'.18+1.26':city?'.08+1.26':'.11+1.53'}*d.y/forward);
        ${port&&!final?`uv.y-=.128*smoothstep(.205,.355,abs(uv.x-.5))*smoothstep(.14,.43,uv.y);`:''}
        vec3 photo=texture2D(cloud,clamp(uv,.002,.998)).rgb;
        photo=mix(photo,topColor,smoothstep(.89,1.09,uv.y));
        // Keep the skyline sharp. Vary only the mask in angular space, never the boom geometry.
        float altitude=smoothstep(.19,.46,h);
        float margin=min(uv.x,1.-uv.x);
        float cloudBreak=texture2D(noise,vec2(angle*.32+h*.13,h*.68)).r;
        float width=mix(.155,.303,altitude)+(.045+.123*altitude)*(cloudBreak-.5);
        float weight=smoothstep(.004,width,margin);
        ${foundry?`weight=max(weight,1.-smoothstep(.028,.092,length(uv-vec2(.904,.84))));`:''}
        weight*=step(.1,-d.z);
        // Interpolate in approximate perceptual lightness so pale clouds do not create a hard rim.
        vec3 skyLight=mix(sqrt(side),sqrt(photo),weight);
        float overlap=4.*weight*(1.-weight);
        float neutral=dot(skyLight,vec3(.24,.65,.11));
        skyLight=mix(skyLight,neutral*vec3(.96,1.,1.026),overlap*.22);
        col=mix(col,skyLight*skyLight*${final&&city?'1.52':final&&port?'1.39':'1.21'},smoothstep(-.055,.017,d.y));`:skyMap!==noise?`
        // Two forward-running arcs overlap at the sides, without reversing the skyline.
        float az=atan(d.x,-d.z);
        float back=atan(-d.x,d.z);
        float v=clamp(${final?(snow?'.02+h*1.51':forest?'.105+h*1.28':'.07+h*1.28'):snow?'.048+h*1.60':forest?'.11+h*1.24':'.026+h*1.23'},.01,.99);
        vec3 front=texture2D(cloud,vec2(clamp(.5+.292*az,.003,.997),v)).rgb;
        vec3 rear=texture2D(cloud,vec2(${final&&(dunes||forest)?'.728+.077*back':'.49+.151*back'},.061+.87*v)).rgb;
        vec3 photo=mix(front,mix(rear,horizon,.23),smoothstep(1.26,1.69,abs(az)));
        col=mix(col,photo*${final&&snow?'1.38':'1.16'},smoothstep(-.06,.018,d.y)*(1.-smoothstep(${snow?'.48,.59':'.58,.76'},h)));`:`
        vec2 uv=d.xz/(.2+h)*.21;
        float v=texture2D(noise,uv).r;
        col=mix(col,vec3(1.2),smoothstep(.48,.95,v)*.45);`}
        float s=max(dot(d,sunDir),0.);
        col+=vec3(1.,.68,.34)*(.5*pow(s,18.)+2.5*pow(s,420.))*${foundry||final&&!forest?'0.':city?'.08':port?'.19':'1.'};
        ${port||city||foundry?`
        vec3 stormRay=normalize(stormDir-cameraPosition);
        float hotspot=pow(max(dot(d,stormRay),0.),${port?'8.':'26.'});
        col+=${port?'vec3(.46,.64,1.)':'vec3(1.5,.36,.062)'}*eventPower*hotspot*(.12+sqrt(max(col.b,0.)));
        `:''}
        if(coldSky){
          float haze=dot(col,vec3(.24,.65,.11));
          col=vec3(.014+.115*haze/(.35+haze));
        }
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  sky.onBeforeRender=(r,s,cam)=>{sky.material.uniforms.coldSky.value=!!cam.userData.thermal}
  if(city||foundry)sky.material.uniforms.stormDir.value.set(city?34:-41,city?19:26,-102)
  sky.frustumCulled=false;sky.renderOrder=-10;root.add(sky)

  const asphalt=wet?surface('road',rand):noise
  const grainMap=atlas(dunes?sandURL:forest?soilURL:snow?iceURL:roadURL)
  grainMap.wrapS=grainMap.wrapT=T.RepeatWrapping
  grainMap.anisotropy=ultra?Math.min(16,renderer.capabilities.getMaxAnisotropy()):high?8:4
  const reliefMap=high?loadTexture(dunes?sandNormalURL:forest?soilNormalURL:snow?iceNormalURL:roadNormalURL):null
  if(reliefMap){
    reliefMap.colorSpace=T.NoColorSpace
    reliefMap.wrapS=reliefMap.wrapT=T.RepeatWrapping
    reliefMap.anisotropy=grainMap.anisotropy
  }
  // Average linear albedo of each local scan. Preserve the theme tint and relative texture contrast.
  const mean=dunes?'.224,.197,.143':forest?'.153,.109,.064':snow?'.490,.475,.469':'.112,.110,.098'
  const pavement=new T.MeshStandardMaterial({map:asphalt,color:ground,roughness:wet?.45:.93,
    normalMap:reliefMap,bumpMap:high?null:asphalt,bumpScale:wet?.055:.12})
  const plane=new T.PlaneGeometry(span+100,span+100)
  const mirror=wet&&high&&!mobile?new Reflector(plane,{textureWidth:ultra?1024:512,textureHeight:ultra?576:288,multisample:0,clipBias:.0001}):null
  // Reflector defaults to RGBA16F. Reuse the HDR framebuffer probe before the first GPU allocation.
  if(mirror&&!halfFloat)mirror.getRenderTarget().texture.type=T.UnsignedByteType
  const floor=mirror||new T.Mesh(plane,pavement)
  const mirrorShader=mirror?.material
  const reflection={value:1},rainTime={value:0}
  if(mirror){
    const reflect=mirror.onBeforeRender
    mirror.material=pavement
    mirror.onBeforeRender=function(r,s,cam){
      reflection.value=cam.userData.thermal?0:1
      if(!reflection.value)return
      const visible=cam.visible
      cam.visible=false
      try {reflect.call(this,r,s,cam)}
      finally {cam.visible=visible}
    }
  }
  floor.name='terrain-surface'
  floor.rotation.x=-PI/2
  floor.receiveShadow=true;floor.renderOrder=-5
  root.add(floor)
  pavement.onBeforeCompile=shader=>{
    shader.uniforms.weatherPulse=eventPower
    shader.uniforms.rainTime=rainTime
    shader.uniforms.reflectionWeight=reflection
    shader.uniforms.detailMap={value:noise}
    shader.uniforms.grainMap={value:grainMap}
    if(mirror) Object.assign(shader.uniforms,mirrorShader.uniforms)
    shader.vertexShader=`varying vec3 street;
      ${mirror?'uniform mat4 textureMatrix; varying vec4 projected;':''}
      `+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      #ifdef USE_INSTANCING
        street=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
      #else
        street=(modelMatrix*vec4(position,1.)).xyz;
      #endif
      ${mirror?'projected=textureMatrix*vec4(position,1.);':''}`)
    shader.fragmentShader=`varying vec3 street;
      uniform sampler2D detailMap,grainMap;
      uniform float reflectionWeight,rainTime,weatherPulse;
      ${mirror?'uniform sampler2D tDiffuse; varying vec4 projected;':''}
      `+shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 p=street.xz;
      vec2 st=p/${(cell*3).toFixed(1)}+.5;
      float patchValue=texture2D(detailMap,p*.045).r*.72+texture2D(detailMap,p*.14).r*.28;
      float fine=texture2D(detailMap,p*.32).r;
      diffuseColor.rgb*=texture2D(map,st).rgb*(.42+.87*patchValue+.3*fine);
      vec2 offset=.23*vec2(sin(p.y*.63),cos(p.x*.51));
      vec2 nearUV=(p+offset)/${forest?'4.2':wet?'5.6':'6.8'};
      vec3 nearGrain=texture2D(grainMap,nearUV).rgb;
      vec3 farGrain=texture2D(grainMap,mat2(.8,.6,-.6,.8)*(p-offset)/13.7).rgb;
      float farWeight=.13+.49*smoothstep(9.,47.,distance(cameraPosition,street))+.22*patchValue;
      vec3 relief=mix(nearGrain,farGrain,farWeight)/vec3(${mean});
      diffuseColor.rgb*=clamp(1.+(relief-1.)*${snow?'1.28':wet?'.72':'.84'},.31,2.15);
      float pits=dot(nearGrain,vec3(.26,.57,.17));
      float wetness=smoothstep(.53,.71,patchValue+.1*(fine-.6)-.16*(pits-.11));
      float ripple=0.;
      vec2 spray=vec2(0.);
      ${port&&high?`
        vec2 dropCell=p*1.78;
        vec2 dropId=floor(dropCell);
        vec3 hash=fract(vec3(dropId.xyx)*vec3(.1031,.1030,.0973));
        hash+=dot(hash,hash.yzx+33.33);
        vec2 shift=fract((hash.xx+hash.yz)*hash.zy);
        float age=fract(rainTime*1.45+shift.x*7.21);
        vec2 fromDrop=fract(dropCell)-(.25+shift*.5);
        float wave=length(fromDrop)-age*.27;
        ripple=sin(wave*105.)*(1.-smoothstep(.012,.091,abs(wave)))*(1.-age);
        ripple*=wetness*(1.-smoothstep(7.,26.,distance(cameraPosition,street)));
        spray=fromDrop*ripple*.09;
      `:''}
      // Paired worn tracks with transverse impressions, broken up by the surface grain.
      float lane=abs(mod(p.x+.45*sin(p.y*.16)+4.5,9.)-4.5);
      float tread=1.-smoothstep(.21,.39,abs(lane-1.48));
      float groove=smoothstep(.32,.61,fract((p.y+lane*.22)*4.6));
      diffuseColor.rgb*=1.-tread*(.13+.24*groove)*smoothstep(.24,.78,patchValue);
      ${city?`
        // Worn centre dashes and paired edge lines on the main approach and cross streets.
        vec2 streetDist=abs(mod(p+18.,36.)-18.);
        float wear=smoothstep(.32,.69,.5*fine+.36*patchValue+1.22*pits);
        float dash=1.-smoothstep(2.3,2.38,abs(mod(p.y+4.,8.)-4.));
        float width=.089+.067*(fine-.5);
        float marking=(1.-smoothstep(width,width+.033,streetDist.x))*dash;
        float curb=1.-smoothstep(.065,.098,abs(streetDist.x-5.71));
        float stopLine=(1.-smoothstep(.14,.19,abs(streetDist.y-5.14)))*(1.-step(5.69,streetDist.x));
        float paintMask=max(marking,max(curb,stopLine))*wear;
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.59,.54,.42),vec3(.68,.41,.12),marking),paintMask*.72);
        wetness*=1.-.74*paintMask;
      `:''}
      ${!wet?`
        // A second, curving pair of old tread marks crosses the more regular service lanes.
        float bend=2.8*sin(p.y*.108+.48)+.83*sin(p.y*.22);
        float rut=abs(abs(p.x-bend)-1.59);
        float pressed=1.-smoothstep(.22,.53,rut+(patchValue-.5)*.24);
        float barPhase=fract((p.y+.19*abs(p.x-bend))*3.67);
        float tooth=smoothstep(.08,.18,barPhase)*(1.-smoothstep(.55,.69,barPhase));
        float imprint=pressed*(.55+.45*tooth)*smoothstep(.21,.53,patchValue);
        diffuseColor.rgb*=mix(vec3(1.),${snow?'vec3(.47,.61,.77)':dunes?'vec3(.61,.50,.39)':'vec3(.47,.35,.26)'},imprint);
        diffuseColor.rgb+=vec3(.053)*(1.-smoothstep(.01,.13,abs(rut-.49)))*pressed;
      `:''}
      ${dunes?`diffuseColor.rgb*=.94+.08*sin(10.*p.x+5.*sin(p.y*.8+patchValue));`:''}
      ${forest?`float moss=texture2D(detailMap,p*.019+offset*.06).r;
        diffuseColor.rgb*=mix(vec3(.28,.52,.24),vec3(1.18,.87,.68),smoothstep(.34,.66,patchValue*.7+moss*.3));
        diffuseColor.rgb*=mix(.65,1.12,smoothstep(.3,.67,moss));`:''}
      `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      ${wet?'roughnessFactor=mix(.73,.21,wetness);':''}
      `).replace('#include <normal_fragment_maps>',`
      ${high?`
        vec3 detailN=texture2D(normalMap,nearUV).xyz*2.-1.;
        float reliefWeight=${wet?'.74*(1.-.95*wetness)':dunes?'.34':snow?'.35':'.56'}*
          (1.-smoothstep(7.,36.,distance(cameraPosition,street)));
        detailN.xy=clamp(detailN.xy,vec2(-.69),vec2(.69))*reliefWeight;
        normal=normalize(tbn*vec3(detailN.xy,max(.64,detailN.z)));
      `:'#include <normal_fragment_maps>'}
      ${wet?`
        vec3 roughNormal=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
        vec2 slope=vec2(dFdx(pits),dFdy(pits))*(1.-.86*wetness);
        normal=normalize(normal+vec3(slope*${high?'.34':'1.65'},0.)+.12*ripple*roughNormal);
      `:''}
      `).replace('#include <opaque_fragment>',`
      ${wet?`
      float puddle=wetness;
      vec3 v=normalize(cameraPosition-street);
      float fresnel=pow(1.-abs(v.y),3.);
      ${mirror?`
      vec3 reflected=texture2D(tDiffuse,projected.xy/projected.w+
        spray+vec2(fine-.6,patchValue-.6)*mix(.046,.008,puddle)).rgb;
      outgoingLight+=vec3(max(0.,ripple)*.16);
      outgoingLight=mix(outgoingLight,reflected,reflectionWeight*((.035+.135*fresnel)+puddle*(.12+.33*fresnel)));`:`
      // Reuse shadowed direct diffuse rather than sampling the shadow map a second time.
      vec3 luma=vec3(.24,.65,.11);
      float exposureToSky=smoothstep(.012,.31,dot(reflectedLight.directDiffuse,luma)/max(.002,dot(diffuseColor.rgb,luma)));
      float gloss=1.-roughnessFactor;
      vec3 reflected=${tunnel?'vec3(.012,.022,.037)':
        foundry?'vec3(.018,.032,.064)+vec3(.24,.035,.004)*pow(abs(sin(6.*atan(v.x,v.z))),18.)':
        final?'vec3(.015,.028,.05)':city?'vec3(.078,.092,.108)':
        'vec3(.048,.072,.092)+vec3(.205,.084,.024)*pow(max(dot(normalize(v.xz),normalize(vec2(.45,1.))),0.),38.)*exposureToSky'};
      reflected*=mix(.37,1.,exposureToSky);
      outgoingLight=mix(outgoingLight,reflected,(.06+.41*fresnel)*gloss*(.37+.63*puddle));`}`:''}
      ${tunnel?`
      vec2 delta=mod(p+vec2(6.,6.75),vec2(18.,13.5))-vec2(9.,6.75);
      float pool=exp(-dot(delta,delta)*.033);
      vec3 lightTint=mix(vec3(1.,.43,.13),vec3(.16,.52,1.),step(.5,fract((p.x+6.)/36.)));
      float redRow=step(.44,fract((p.y+6.75)/40.5));
      lightTint=mix(lightTint,vec3(1.,.052,.016),max(${final?'redRow':'0.'},weatherPulse));
      outgoingLight*=.51+.46*pool;
      float strip=exp(-.09*delta.x*delta.x-.56*delta.y*delta.y);
      outgoingLight+=lightTint*((.075+.16*puddle)*pool+(.084+.14*puddle)*strip*(.51+fine));`:''}
      ${port?'outgoingLight+=weatherPulse*vec3(.032,.061,.11)*(.25+wetness);':''}
      #include <opaque_fragment>`)
    // Derive both tangent axes from the exact projected UVs, including the +Z / +V orientation.
    if(high)shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
      T.ShaderChunk.normal_fragment_begin.replace('vNormalMapUv','nearUV'))
  }
  pavement.customProgramCacheKey=()=>theme+quality
  // Keep bump coordinates in phase with the lane artwork.
  if(asphalt!==noise) asphalt.repeat.setScalar((span+100)/(cell*3))
  else noise.repeat.setScalar((span+100)/(cell*3))
  const standard=new T.MeshStandardMaterial({roughness:.76})
  // World-space weathering stays the same scale on the tall pylons and narrow trusses.
  const dock=(port||tunnel)?standard.clone():null
  if(dock)dock.onBeforeCompile=shader=>{
    shader.uniforms.corrosion={value:noise}
    shader.vertexShader='varying vec3 dockPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      dockPos=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
    `)
    shader.fragmentShader='varying vec3 dockPos; uniform sampler2D corrosion;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec2 grainUV=vec2(dockPos.x+.73*dockPos.z,dockPos.y);
        float rust=texture2D(corrosion,grainUV*vec2(.128,.037)).r;
        diffuseColor.rgb*=mix(vec3(.38,.23,.16),vec3(1.52,1.36,1.17),rust);
        diffuseColor.rgb*=.48+.52*smoothstep(3.,32.,dockPos.y);
      `).replace('#include <fog_fragment>',`
        #include <fog_fragment>
        float mistBand=${port?'1.-smoothstep(5.,42.,dockPos.y)':'0.'};
        gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.82,.74,.65),mistBand*.31*smoothstep(65.,180.,vFogDepth));
      `)
  }
  const lamp=new T.MeshBasicMaterial({toneMapped:false})
  const cube=new T.BoxGeometry(),pole=new T.CylinderGeometry(.5,.5,1,10)
  function atlas(url){
    const map=loadTexture(url)
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=ultra?Math.min(8,renderer.capabilities.getMaxAnisotropy()):4
    return map
  }
  function region(geo,x,y,w,h){
    const uv=geo.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setXY(i,x+w*uv.getX(i),y+h*uv.getY(i))
    return geo
  }
  const vaultMap=tunnel?atlas(vaultURL):null
  const vault=tunnel?new T.MeshStandardMaterial({map:vaultMap,bumpMap:vaultMap,bumpScale:.095,roughness:.71}):null
  const facade=atlas(port||foundry?quayWalls:facadeURL)
  const regionId={city:0,dunes:1,forest:2,snow:3}[theme]
  const cladding=regionId===undefined?facade:atlas(outpostURL)
  const masonry=new T.MeshStandardMaterial({map:cladding,bumpMap:cladding,bumpScale:.08,roughness:.83})
  const steel=new T.MeshStandardMaterial({map:facade,bumpMap:facade,bumpScale:.039,roughness:.41,metalness:.21})
  // Damp courses and rain streaks follow the wall rather than the camera.
  for(const material of [masonry,steel])material.onBeforeCompile=shader=>{
    shader.uniforms.dirt={value:noise}
    shader.vertexShader='varying vec3 wallPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      wallPos=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
    `)
    shader.fragmentShader='varying vec3 wallPos; uniform sampler2D dirt;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float stain=texture2D(dirt,vec2((wallPos.x+.77*wallPos.z)*.125,wallPos.y*.027)).r;
      float foot=smoothstep(.03,1.7,wallPos.y+stain*.68-.22);
      diffuseColor.rgb*=mix(vec3(.28,.24,.19),vec3(.91,.96,1.),foot)*(.74+.47*stain);
    `)
  }
  const pitch=cube.clone(),roofVertex=pitch.attributes.position
  for(let i=0;i<roofVertex.count;i++)if(roofVertex.getY(i)>0)roofVertex.setY(i,.08-.84*roofVertex.getZ(i))
  pitch.computeVertexNormals()
  const walls=[0,1,2,3].map(i=>region(cube.clone(),(i%2)*.5+.006,i<2?.506:.006,.488,.488))
  // Alternate broad elevations with details cropped from the ends of the same building.
  const localFaces=regionId===undefined||city?null:[0,.54].map(u=>region(cube.clone(),
    (regionId%2)*.5+.006+u*.488,regionId<2?.506:.006,.46*.488,.488))
  // Separate street and return elevations keep shop doors off the upper storeys.
  const districtMap=city?atlas(districtURL):null
  const district=city?new T.MeshStandardMaterial({map:districtMap,bumpMap:districtMap,bumpScale:.068,roughness:.85}):null
  if(city)district.onBeforeCompile=masonry.onBeforeCompile
  const elevations=city?[[0,6],[2,1],[6,2],[4,6],[6,0],[8,6],[1,5],[5,6],
    [1,3],[3,6],[4,5],[5,1],[6,7],[7,3],[8,1],[3,5],[1,6],[7,5]].map(([face,side])=>{
    const geo=cube.clone(),uv=geo.attributes.uv
    // BoxGeometry emits the two X faces first, then Y and Z.
    for(let i=0;i<uv.count;i++){
      const tile=i<8?side:face
      uv.setXY(i,(tile%3+.014+uv.getX(i)*.972)/3,(2-Math.floor(tile/3)+.014+uv.getY(i)*.972)/3)
    }
    return geo
  }):null
  const foliage=new T.MeshBasicMaterial({map:atlas(treeURL),alphaTest:.54,side:T.DoubleSide})
  function breeze(shader){
    shader.uniforms.wind=rainTime
    shader.vertexShader='uniform float wind;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 anchor=instanceMatrix[3].xyz;
      float phase=dot(anchor.xz,vec2(.47,.21))+wind*1.57;
      float tip=position.y+.5;
      transformed.x+=tip*tip*(.022*sin(phase)+.012*sin(phase*2.17+position.x*2.));
    `)
  }
  if(forest||snow||dunes)foliage.onBeforeCompile=shader=>{
    breeze(shader)
    shader.vertexShader='varying float crownHeight;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      crownHeight=(modelMatrix*instanceMatrix*vec4(position,1.)).y;
    `)
    shader.fragmentShader='varying float crownHeight;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float tips=smoothstep(1.3,12.,crownHeight);
      diffuseColor.rgb*=mix(vec3(.58,.70,.61),vec3(1.34,1.23,.93),tips);
      float lowMist=(1.-tips)*smoothstep(24.,118.,vFogDepth);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.39,.47,.43),.31*lowMist);
    `)
  }
  const leaves=[[0,423],[430,852],[869,1256],[1265,1774]].map(([a,b])=>
    region(new T.PlaneGeometry(1,1,1,high?4:2),a/1774,0,(b-a)/1774,1))
  const flat=new T.PlaneGeometry().rotateX(-PI/2),upright=new T.PlaneGeometry()
  const halo=paint(128,(c,n)=>{
    const g=c.createRadialGradient(64,64,0,64,64,64)
    g.addColorStop(0,'white');g.addColorStop(.28,'#ffffff96');g.addColorStop(1,'#ffffff00')
    c.fillStyle=g;c.fillRect(0,0,n,n)
  })
  const contact=new T.MeshBasicMaterial({map:halo,transparent:true,opacity:.74,depthWrite:false,color:0x0f1011})
  const glowMap=paint(128,(c,n)=>{
    const g=c.createRadialGradient(64,64,0,64,64,64)
    for(const [r,a] of [[0,1],[.1,.64],[.25,.21],[.5,.053],[.76,.012],[1,0]])g.addColorStop(r,`rgba(255,255,255,${a})`)
    c.fillStyle=g;c.fillRect(0,0,n,n)
  })
  const glow=new T.MeshBasicMaterial({map:glowMap,transparent:true,opacity:tunnel?.085:.105,depthWrite:false,
    side:T.DoubleSide,blending:T.AdditiveBlending,fog:false})
  const rock=new T.IcosahedronGeometry(.5,2),positions=rock.attributes.position
  for(let i=0;i<positions.count;i++){
    const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i)
    const warp=.96+.12*Math.sin(11*x+8*z)*Math.cos(y*15)+.08*Math.sin(x*18+z*4+y*7)
    positions.setXYZ(i,x*warp,(y+.1*Math.sin(x*6+z*2))*warp,z*warp)
  }
  rock.computeVertexNormals()
  // Shared indexed bank with a buried skirt and smooth windward shoulder.
  const bank=new T.PlaneGeometry(1,1,high?12:8,high?8:5).rotateX(-PI/2)
  const verts=bank.attributes.position
  for(let i=0;i<verts.count;i++){
    const x=2*verts.getX(i),z=2*verts.getZ(i)
    const profile=(1-x*x)*(1-z*z)*(.5+.19*x+.055*Math.sin(5*z+3*x))
    verts.setY(i,profile-.025)
  }
  bank.computeVertexNormals()
  // The drift and road share projected albedo and tracks down to the buried skirt.
  const drift=dunes||snow?pavement:null
  const gravel=new T.DodecahedronGeometry(.5,0)
  const wire=new T.CylinderGeometry(.5,.5,1,4,1,true)
  const granite=new T.MeshStandardMaterial({map:noise,bumpMap:noise,bumpScale:.27,roughness:1})
  const batches=new Map(),parts=new Map(),dummy=new T.Object3D(),up=new T.Vector3(0,1,0)
  let active=null,distant=false
  function add(geo,mat,col,x,y,z,w,h,d,rotation=0) {
    if(mat===glow&&geo===upright){w*=.74;h*=.58}
    if(geo===bank&&y<.1)col=0xffffff
    if(geo===rock&&w<1)geo=gravel
    if(geo===pole&&w<.16)geo=wire
    if(distant&&dock&&mat===standard)mat=dock
    const id=geo.id+'_'+mat.id+'_'+distant
    if(!batches.has(id)) batches.set(id,{geo,mat,distant,entries:[]})
    const batch=batches.get(id)
    dummy.position.set(x,y,z);dummy.scale.set(w,h,d)
    if(typeof rotation==='number') dummy.rotation.set(0,rotation,0)
    else dummy.quaternion.setFromUnitVectors(up,rotation)
    dummy.updateMatrix()
    if(active) active.push([batch,batch.entries.length])
    batch.entries.push([dummy.matrix.clone(),col])
  }
  const box=(x,y,z,w,h,d,color,mat=standard,angle=0)=>add(mat===steel?walls[3]:cube,mat,color,x,y,z,w,h,d,angle)
  function beam(x,y,z,X,Y,Z,r,color,mat=standard,geo=pole){
    const dir=new T.Vector3(X-x,Y-y,Z-z),height=dir.length()
    add(geo,mat,color,(X+x)/2,(Y+y)/2,(Z+z)/2,r,height,r,dir.normalize())
  }
  const iron=0x38434a,concrete=0x888782,amber=0xffbd59
  function rubble(x,z,scale){
    add(flat,contact,0xffffff,x,.019,z,scale*2.5,scale*1.5,1)
    for(let i=0;i<(high?12:6);i++){
      const a=rand()*PI*2,r=rand()*scale*.67,w=(.08+rand()*.31)*(1-r/scale)
      box(x+r*Math.cos(a),w*.16,z+r*Math.sin(a),w,w*.44,w*.66,
        dunes?0xa67c4f:snow?0x89949a:rand()<.5?0x5f5045:0x494440,standard,a)
    }
  }
  // Local variation must not move the seeded buildings, vehicles or skyline.
  let scatterSeed=seed^0xb8e21
  function scatter(){scatterSeed=(Math.imul(scatterSeed,1664525)+1013904223)>>>0;return scatterSeed/4294967296}
  const tuft=forest||snow||dunes?new T.MeshLambertMaterial({
    side:T.DoubleSide,alphaTest:.39,map:atlas(understoryURL)
  }):null
  if(tuft)tuft.onBeforeCompile=shader=>{
    breeze(shader)
    if(forest)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      // Soft transmitted skylight lifts the backs of the dark fern leaves without whitening stems.
      float tipLight=smoothstep(.515,.96,vMapUv.y);
      vec3 transmitted=sqrt(max(diffuseColor.rgb,vec3(0.)))*vec3(.23,.31,.15);
      outgoingLight+=transmitted*(.35+.78*tipLight);
      #include <opaque_fragment>
    `)
  }
  const shrubs=tuft?[0,1,2,3].map(i=>region(new T.PlaneGeometry(1,1,2,high?3:1),
    .006+i%2*.5,i<2?.514:.016,.488,.473)):null
  function brush(x,z,h,kind){
    const angle=scatter()*PI,w=h*(1.41+scatter()*.71)
    const tint=kind===3?0xc7d7e0:forest?(scatter()<.54?0xd3d6ac:0xf0ecc8):scatter()<.54?0xa5a382:0xd5cfa8
    add(flat,contact,0xffffff,x,.026,z,w*1.27,w*.81,1,angle)
    add(shrubs[kind],tuft,tint,x,.438*h,z,w,h,1,angle)
    if(high||h>.49)add(shrubs[kind],tuft,tint,x,.418*h,z,w*.86,h*.95,1,angle+1.38)
  }
  function verge(x,z,angle,alongWall){
    const length=alongWall?4.6:1.3+scatter()*5.4
    const count=forest?Math.ceil((high?3:1.5)+scatter()*(high?9:4)):high?3:2
    const kind=forest?(scatter()<.7?0:1):snow?3:2
    const scale=(alongWall?.36:.2)+scatter()*(alongWall?.58:.41)
    add(flat,contact,0xffffff,x,.021,z,length*1.46,alongWall?2.3:1.67,1,angle)
    for(let k=0;k<count;k++){
      const u=(scatter()-.5)*length,v=(scatter()-.5)*(alongWall?1.14:2.52)
      const X=x+Math.cos(angle)*u+Math.sin(angle)*v,Z=z-Math.sin(angle)*u+Math.cos(angle)*v
      if(forest){
        brush(X,Z,scale*(.47+scatter()*.76),scatter()<.21?1-kind:kind)
      }else{
        const size=1.7+scatter()*2.9
        add(bank,drift,0xffffff,X,-.014,Z,size,(alongWall?.58:.31)+scatter()*.39,1+scatter()*1.27,angle)
        if(scatter()<(snow?.43:.65))brush(X+.42,Z-.57,.4+scatter()*.48,kind)
      }
    }
    if(scatter()<.49)for(let k=0;k<3;k++){
      const w=.23+scatter()*.47
      add(rock,granite,snow?0x939fad:dunes?0xa8815c:0x7f7968,x+scatter()-.5,.016,z+scatter()-.5,w,w*.65,w*.8,k)
    }
  }
  function tree(x,z,h){
    const species=dunes?3:snow?(scatter()<.49?0:2):rand()<(forest?.25:.55)?1:0
    if((forest||snow)&&!distant)h*=1.41
    const w=h*(dunes?.69:forest?.65:.52),angle=rand()*PI
    const shade=snow?(species===0?0x567477:scatter()<.46?0x9eafba:0x768d9a):rand()<.5?0xb6c6c5:0xedede1
    add(pole,standard,0x534939,x,h*.24,z,h*.033,h*.48,h*.033)
    const count=distant||!high?2:3
    for(let i=0;i<count;i++)add(leaves[species],foliage,shade,x,h*.494,z,w,h,1,angle+PI*i/count)
    if(!distant){
      add(flat,contact,0xffffff,x,.021,z,w*1.4,w*1.4,1)
      if(tuft){
        if(snow||dunes)add(bank,drift,0xffffff,x,-.02,z,3.4,.69,2.7,angle)
        for(let i=0;i<(high?6:3);i++){
          const r=.64+scatter()*1.73,a=scatter()*2*PI
          brush(x+r*Math.cos(a),z+r*Math.sin(a),.3+scatter()*.65,snow?3:dunes?2:scatter()<.7?0:1)
        }
      }else for(let i=0;i<4;i++){
        const dx=(rand()-.5)*4,dz=(rand()-.5)*4
        add(leaves[species],foliage,shade,x+dx,.08,z+dz,1,.68,1,rand()*PI)
      }
    }
  }
  const glass=city?new T.MeshStandardMaterial({roughness:.18,metalness:.55}):null
  const litter=forest?new T.MeshLambertMaterial({alphaTest:.36,map:paint(256,c=>{
    for(let i=0;i<128;i++){
      const a=scatter()*2*PI,r=scatter()*107
      c.save();c.translate(128+r*Math.cos(a),128+r*Math.sin(a));c.rotate(a+scatter()*4)
      c.fillStyle=['#655332','#b69045','#846634','#604927','#868044'][Math.floor(scatter()*5)]
      c.beginPath();c.moveTo(-7,0);c.lineTo(0,3+scatter()*3);c.lineTo(8,0);c.lineTo(-1,-4);c.fill()
      c.restore()
    }
  })}):null
  const debris=industrial?new T.MeshStandardMaterial({map:atlas(debrisURL),alphaTest:.56,side:T.DoubleSide,roughness:.95}):null
  const rubbleFace=region(new T.PlaneGeometry(),0,.18,1,.65)
  const splash=new T.MeshStandardMaterial({color:0x305663,roughness:.19,bumpMap:noise,bumpScale:.17})
  function roof(X,Z,top,sz,style){
    const zinc=snow?0xdce8f2:forest?0x475a49:dunes?0xaa865b:0x4b5052
    if(style===0){
      // Half-gables meet above the centre of the cell, each on its own damage quadrant.
      const h=snow?1.79:1.17
      add(pitch,standard,zinc,X,top+h*.5,Z,4.49,h,4.54,sz>0?0:PI)
      for(let i of [-1,1])beam(X+i*2.19,top+.16*h,Z+sz*2.4,X+i*2.19,top+h,Z-sz*2.25,.13,iron,standard,cube)
      box(X,top+h,Z-sz*2.22,4.51,.16,.24,zinc)
      if(high)for(let n=-2;n<=2;n++)beam(X+n*.69,top+.16*h,Z+sz*2.4,X+n*.69,top+h,Z-sz*2.25,.053,zinc)
    }else if(style===1){
      // Missing bricks and bent reinforcing bars along a fractured parapet.
      for(let k=0;k<6;k++){
        const height=.08+scatter()*.61
        box(X-1.85+k*.74,top+height*.5,Z+sz*2.02,.72,height,.29,k%2?0x63564d:0x846f5b)
        if(scatter()<.5)beam(X-1.81+k*.74,top+height,Z+sz*2,X-1.57+k*.74,top+height+.61*scatter(),Z+sz*2.12,.041,0x65402d)
      }
      if(high)for(let i=0;i<4;i++)box(X+scatter()*3-1.5,top+.14,Z+sz*(1+scatter()),.42,.14,.61,concrete,standard,scatter()*PI)
    }else if(style===2){
      const vent=.7+scatter()*.67
      box(X,top+vent*.5,Z,2.8,vent,1.85,0x575853)
      box(X,top+vent,Z,3.06,.17,2.06,zinc)
      for(let k=-2;k<=2;k++)box(X+k*.51,top+vent*.51,Z+sz*.94,.45,vent*.58,.075,iron)
    }
  }
  function collapsedStorey(x,z,sx,sz,y,h){
    // The floor below stays intact. All open structure belongs to this damage quadrant.
    const back=z-sz*1.97,side=x-sx*1.98
    const stone=scatter()<.5?0x8c8276:0x665d53
    for(let i=0;i<5;i++){
      const u=(i-2)*.83,broken=h*(.32+.64*scatter())*(1-.14*i)
      add(walls[2],steel,stone,x+sx*u,y+broken*.5,back,.839,broken,.29)
      box(side,y+broken*.31,z+sz*u,.34,broken*.62,.83,stone)
    }
    for(let [a,b,t] of [[side,back,h],[x+sx*1.87,back,h],[side,z+sz*1.91,h*(.3+.48*scatter())]]){
      box(a,y+t*.5,b,.4,t,.42,0x645e56)
      for(let k of [-1,1])beam(a+k*.1,y+t,b,a+k*.18,y+t+.28+.49*scatter(),b+sz*.24,.046,0x523528)
    }
    box(x,y+h,back,4.35,.34,.43,stone)
    beam(side,y+h-.28,back,side+.2*sx,y+h*.61,back+sz*2.11,.25,iron,standard,cube)
    for(let i=0;i<6;i++){
      const u=i/6,v=(i+1)/6
      beam(x+(u-.5)*3.8,y+h-.19-5*u*(1-u),back+sz*.21,
           x+(v-.5)*3.8,y+h-.19-5*v*(1-v),back+sz*.21,.051,0x221c18)
    }
    for(let i=0;i<(high?12:6);i++){
      const w=.32+scatter()*.84
      add(gravel,granite,stone,x+scatter()*3.17-1.58,y+.13,z+scatter()*3.16-1.58,w,w*.7,w*.86,scatter()*PI)
    }
  }
  function frontage(px,pz,dx,dz,top,front,height){
    function at(u,y,v,w,h,d,tint,mat=standard){
      box(px+dz*u+dx*v,y,pz+dx*u+dz*v,dx?d:w,h,dx?w:d,tint,mat)
    }
    function strut(u,y,v,U,Y,V,r,tint,shape=pole){
      beam(px+dz*u+dx*v,y,pz+dx*u+dz*v,px+dz*U+dx*V,Y,pz+dx*U+dz*V,r,tint,standard,shape)
    }
    const depth=front===1?.89:.28+scatter()*.29
    const roofTint=dunes?0xb59665:forest?0x354536:snow?0xc2d1de:iron
    at(0,top-.03,depth*.45,4.5,.15,depth+.16,roofTint)
    at(0,top-.13,depth,4.48,.14,.09,0x282e31)
    at(-2.13,top*.5,.04,.145,top,.19,roofTint)
    if(high||front===1)for(let side of [-1,1])strut(side*1.79,top-.74,.02,side*1.79,top-.12,depth*.95,.083,iron,cube)
    if(forest||snow){
      const timber=snow?0x693b2c:0x47372a
      at(0,top-.28,.09,4.52,.24,.24,timber)
      for(let u of [-1.91,1.91]){
        at(u,top*.5,.098,.19,top,.21,timber)
        strut(u,top-1.36,.14,u*.51,top-.31,.14,.17,timber,cube)
      }
      if(snow){
        at(0,top+.067,depth*.53,4.49,.16,depth+.18,0xe5f1fb)
        if(high)for(let i=0;i<8;i++){
          const u=scatter()*4.2-2.1
          strut(u,top,depth+.08,u,top-.13-scatter()*.33,depth+.08,.036,0xcadbe2)
        }
      }else if(scatter()<.45){
        for(let i=0;i<4;i++)strut(-1.96,.13+i*.22,.27,-.25,.13+i*.22,.27,.21,i%2?0x725138:0x563f2d)
      }
      return
    }
    if(dunes){
      at(0,top+.14,-.13,4.49,.39,.37,0xd3aa71)
      const shade=scatter()<.45
      for(let i=-2;i<=2;i++)at(i*.86,top-.61,.18,.117,.15,shade?1.28:.59,0x503827)
      if(shade)at(0,top-.5,.41,3.79,.09,.92,scatter()<.5?0x446e77:0xc7a574)
      return
    }
    if(city){
      const span=2.31+scatter()*1.59
      at(0,.105,.21,span,.21,.47,0x78726b)
      if(scatter()<.52){
        const u=scatter()*2.6-1.3
        for(let j=0;j<(high?10:5);j++){
          const a=u+scatter()*2.2-1.1,b=.52+scatter()*1.52,w=.079+scatter()*.21
          add(gravel,glass,j%2?0x718787:0x97b7bb,px+dz*a+dx*b,.034,pz+dx*a+dz*b,w,.046,w*.51,scatter()*PI)
        }
        for(let j=0;j<4;j++)at(u+scatter()-.5,.086,.34+scatter()*.84,.36,.17,.21,j%2?0x915437:0x664132)
      }
      if(scatter()<.48){
        const u=scatter()*3-1.5
        for(let i=0;i<(high?9:5);i++){
          const w=.25+scatter()*.59
          add(gravel,granite,i%2?0x8f7865:0x6c6154,px+dz*(u+scatter()-.5)+dx*(.3+scatter()*.52),
            .11+scatter()*.17,pz+dx*(u+scatter()-.5)+dz*(.3+scatter()*.52),w,w*.78,w*.7,scatter()*PI)
        }
        strut(u-.37,.16,.48,u+.48,.42,.96,.096,0x503c31,cube)
      }
      for(let y=height;y<top-.1;y+=height){
        if(scatter()<.48)continue
        const end=.71+scatter()*1.18
        at((end-1.94)/2,y,.29,end+1.94,.22,.8,0x857e70)
        for(let u of [-1.78,end-.13])strut(u,y,.64,u,y+.79,.64,.068,iron)
        strut(-1.78,y+.79,.64,end-.13,y+.79,.64,.061,iron)
        strut(end-.13,y+.79,.64,end+.28,y+.43,.69,.056,iron)
        for(let i=0;i<3;i++)strut(end,y,.19+i*.19,end+scatter()*.51,y-scatter()*.28,.23+i*.19,.046,0x69452d)
      }
    }
    if(scatter()<.47){
      const u=1.86
      strut(u,.23,.14,u,top-.42,.14,.128,0x645548)
      strut(u,top-.42,.14,u,top-.12,depth,.128,0x645548)
      for(let y=.46;y<top;y+=1.84)at(u,y,.14,.21,.069,.21,iron)
      strut(u,.23,.14,u,.13,.38,.128,0x645548)
    }
    if(high&&scatter()<.31){
      const sag=.22+scatter()*.67
      for(let i=0;i<6;i++){
        const a=i/6,b=(i+1)/6
        strut((a-.5)*4.18,top-.22-4*sag*a*(1-a),.17,(b-.5)*4.18,top-.22-4*sag*b*(1-b),.17,.039,0x231f1d)
      }
    }
    if((port||foundry)&&front===0){
      at(0,top*.24,.09,4.4,.12,.22,0x6f6153)
      if(high)for(let u of [-1.25,-.08,1.12])at(u,top*.55,.036,.045,top*.6,.08,iron)
      if(scatter()<.32){
        const u=scatter()*2.6-1.3
        at(u,top*.65,.04,.35,.27,.033,0xffb971,lamp)
        add(upright,glow,amber,px+dz*u+.1*dx,top*.65,pz+dx*u+.1*dz,3.4,2,1,dx?PI/2:0)
      }
    }
    if(front===1){
      for(let side of [-1,1])at(side*1.96,.39,.45,.18,.78,.18,0xab772d)
      at(0,.086,.24,3.88,.17,.52,0x574e42)
    }else if(scatter()<.23){
      const y=top-.55
      at(-1.42,y,.14,.82,.28,.27,iron)
      at(-1.42,y-.06,.29,.62,.12,.05,foundry?0xff7016:0xffd481,lamp)
      add(upright,glow,amber,px-1.42*dz+.34*dx,y,pz-1.42*dx+.34*dz,3,1.9,1,dx?PI/2:0)
    }
    if(debris&&front!==1&&scatter()<.52){
      const width=1.71+scatter()*2.36
      add(rubbleFace,debris,0xe1dacf,px+dx*.26,width*.086,pz+dz*.26,width,width*.222,1,dx?PI/2:0)
      for(let i=0;i<5;i++){
        const u=(scatter()-.5)*width
        add(gravel,granite,0x857266,px+u*dz+dx*.53,.08,pz+u*dx+dz*.53,.49,.37,.56,scatter()*PI)
      }
    }
    if(wet&&scatter()<.45){
      const count=high?6:3
      for(let i=0;i<count;i++){
        const u=scatter()*1.8-1.72,w=.21+scatter()*.48
        add(rock,granite,scatter()<.5?0x886554:0x726962,px+u*dz+dx*.37,.04,pz+u*dx+dz*.37,w,w*.57,w*.76,scatter()*PI)
      }
    }
  }
  function wall(r,c,x,z){
    const side=cell/2,faceColors=[0xfff4ed,0xc9bcb1,0xf8d4b5,0xd5d6d6]
    const color=dunes?0xffdfad:forest?0xcdd0af:snow?0xe0eeff:faceColors[Math.floor(rand()*4)]
    const shell=dunes||snow||forest?2:rand()<(tunnel?.72:port?.51:.22)?2:0
    const rise=city?1+Math.floor(rand()*3):foundry&&rand()<.36?2:1
    const height=4.8+rand()*(wet?1.45:.78)
    const style=tunnel?3:city?1:snow||forest?(scatter()<.78?0:3):dunes?scatter()<.65?1:3:Math.floor(scatter()*4)
    for(let q=0;q<4;q++){
      active=[]
      parts.set((r*grid.length+c)*4+q,active)
      const sx=q%2?1:-1,sz=q<2?-1:1,X=x+sx*side/2,Z=z+sz*side/2
      const broken=city&&rise>1&&scatter()<.36
      const floors=rise>1&&(rand()<.21||broken)?rise-1:rise
      const top=height*floors
      if(wallHeights)wallHeights[(r*grid.length+c)*4+q]=top
      const front=localFaces||city?2:rand()<.29?1:shell
      for(let level=0;level<floors;level++){
        const y=(level+.5)*height
        if(city){
          const oldFront=level===0&&scatter()<.052
          const index=level===0?Math.floor(scatter()*8):8+Math.floor(scatter()*10)
          add(oldFront?walls[0]:elevations[index],oldFront?masonry:district,color,X,y,Z,side-.013,height,side-.013)
        }else{
          const face=localFaces?(scatter()<.53?localFaces[scatter()<.5?0:1]:walls[regionId]):walls[level===0?front:shell]
          add(face,masonry,color,X,y,Z,side-.013,height,side-.013)
        }
        box(X,y+height*.5,Z,side+.045,.16,side+.045,snow?0xdde4e7:0x494643)
      }
      box(X,.09,Z,side,.18,side,0x544e46)
      if(broken)collapsedStorey(X,Z,sx,sz,top,height)
      else roof(X,Z,top,sz,style)
      if(snow&&style!==0)add(bank,drift,0xeaf4ff,X,top+.04,Z,4.4,.61+scatter()*.47,4.18)
      if(rand()<.32&&style===1)for(let k=-1;k<2;k++){
        beam(X+k*.31,top,Z,X+k*.31+.18,top+.29+rand()*.83,Z+.18,.051,iron)
      }
      if(dunes&&rand()<.56)for(let k=-1;k<2;k++)box(X+k*1.28,top-.25,Z,.22,.3,side+.87,0x61442e)
      if(tunnel&&rand()<.48)box(X,(top+24)*.5,Z,.39,24-top,.39,iron)
      for(let axis=0;axis<2;axis++){
        const dx=axis?sx:0,dz=axis?0:sz
        if(grid[r+dz]?.[c+dx]==='B')continue
        const px=X+dx*(side*.5+.022),pz=Z+dz*(side*.5+.022)
        frontage(px,pz,dx,dz,top,front,height)
        add(flat,contact,0xffffff,px,.026,pz,axis?4.7:8,axis?8:4.7,1)
        add(flat,contact,0xffffff,px,.034,pz,axis?1.21:7.4,axis?7.4:1.21,1)
        if(tuft&&grid[r+dz]?.[c+dx]!=='W')verge(px+dx*.46,pz+dz*.46,axis?PI/2:0,true)
        if(rand()<.38)rubble(px+dx*.55+dz, pz+dz*.55+dx,1.3+rand()*1.4)
        if(foundry&&rand()<.36){
          const y=1.38+scatter()*.72
          box(px,y,pz,axis?.52:2.57,1.52,axis?2.57:.52,0x332820)
          for(let k=-3;k<=3;k++){
            const u=k*.303
            box(px+dx*.27+dz*u,y,pz+dz*.27+dx*u,axis?.048:.224,1.08,axis?.224:.048,
              Math.abs(k)===3?0xad320e:scatter()<.54?0xff6818:0xffb43d,lamp)
          }
          for(let s of [-1,1])box(px+dx*.315,y+s*.23,pz+dz*.315,axis?.13:2.43,.087,axis?2.43:.13,0x38261e)
          add(upright,glow,0xff5d0d,px+dx*.4,y,pz+dz*.4,8.9,6.8,1,axis?PI/2:0)
          add(flat,glow,0xff6610,px+dx*.89,.039,pz+dz*.89,8,8,1)
        }
        const fixture=rand()
        if(front===1){
          box(px, height*.94,pz,axis?.18:.43,.11,axis?.43:.18,amber,lamp)
          add(upright,glow,amber,px+dx*.13,height*.94,pz+dz*.13,2.9,1.7,1,axis?PI/2:0)
        } else if(fixture<(city?.045:.27)&&wet){
          const a=px+dz*1.65,b=pz+dx*1.65
          beam(a,.17,b,a,top,b,.155,0x56524c)
          for(let y of [.65,2.63,4.72]) add(pole,standard,0x8d8780,a,y,b,.23,.096,.23)
          box(px,1.6,pz,axis?.25:.81,1.04,axis?.81:.25,0x747f7e)
          for(let j=0;j<4;j++) box(px+dx*.129,1.72+j*.064,pz+dz*.129,axis?.028:.51,.031,axis?.51:.028,iron)
        }
      }
      if(rand()<.28&&style>2&&wet) {
        box(X,top+.3,Z,1.7,.5,1.24,0x7d8584)
        for(let j=-2;j<3;j++) box(X+j*.28,top+.56,Z,.17,.04,1,iron)
      }
      active=null
    }
  }
  // One complete elevation per face. Adjacent garages turn the corner in the city and port.
  const bastionMap=grid.some(row=>row.includes('S'))?atlas(bastionURL):null
  const bastion=new T.MeshStandardMaterial({map:bastionMap,bumpMap:bastionMap,bumpScale:.103,
    roughness:forest||dunes?.92:.64,metalness:forest||dunes?.035:.16})
  bastion.onBeforeCompile=masonry.onBeforeCompile
  const defense=cube.clone(),defUV=defense.attributes.uv
  const faceId={city:0,dunes:1,snow:2,forest:3,foundry:4,port:5,tunnel:6}[theme]
  for(let i=0;i<defUV.count;i++){
    const tile=i<8&&city?8:i<8&&port?7:faceId
    defUV.setXY(i,(tile%3+.009+.982*defUV.getX(i))/3,(2-Math.floor(tile/3)+.009+.982*defUV.getY(i))/3)
  }
  const bag=dunes||city?new T.SphereGeometry(.5,8,5):null
  function revetment(x,z){
    const brace=forest?0x4b3526:dunes?0x86653f:snow?0x566b79:iron
    for(let [dx,dz] of [[0,-1],[0,1],[-1,0],[1,0]]){
      const nr=Math.round((z+edge)/cell-.5)+dz,nc=Math.round((x+edge)/cell-.5)+dx
      if(grid[nr]?.[nc]==='S')continue
      function panel(u,y,v,w,h,d,color,mat=standard,geo=cube){
        add(geo,mat,color,x+dz*u+dx*v,y,z+dx*u+dz*v,dx?d:w,h,dx?w:d)
      }
      function rail(u,y,v,U,Y,V,r,col,geo=cube){
        beam(x+dz*u+dx*v,y,z+dx*u+dz*v,x+dz*U+dx*V,Y,z+dx*U+dz*V,r,col,standard,geo)
      }
      for(let s of [-1,1]){
        // Short recessed chevrons identify steel from both directions without hiding the cladding.
        const u=s*3.49,y=dunes?1.76:snow?2.73:2.42
        panel(u,y,4.364,1.04,.48,.069,0x26271f)
        for(let j of [-.31,0,.31])rail(u+j-.12,y-.19,4.422,u+j+.12,y+.19,4.422,.106,0xe4aa39)
      }
      if(city){
        for(let s of [-1,1]){
          panel(s*3.96,1.54,4.32,.43,3.08,.34,0x9b9281,steel,walls[2])
          rail(s*3.96,3,4.37,s*3.82,3.78,4.38,.073,0x714534)
        }
        for(let k=-3;k<=3;k++){
          const h=.28+scatter()*.41
          panel(k*1.08,4.78+h*.5,3.79,1.04,h,1.17,0xb7b4a8,steel,walls[2])
          if(k!==0&&k!==1)panel(k*1.08,4.86+h,3.96,1.17,.53,.93,0x8d795e,standard,bag)
        }
        for(let k=0;k<(high?16:7);k++){
          const w=.3+scatter()*.67
          panel((scatter()-.5)*8,.08+scatter()*.11,4.56+scatter()*.37,w,w*.76,w*.86,k%2?0x806f5c:0x756e69,granite,gravel)
        }
      }else if(forest){
        for(let i=0;i<3;i++)rail(-3.91,.29+i*.26,4.36,3.91,.29+i*.26,4.36,.257,i%2?0x6f492f:0x55381f,pole)
        for(let u of [-3.94,3.94])rail(u,.15,4.31,u,5.26,4.31,.36,brace,pole)
        rail(-4.03,4.66,4.28,4.03,4.66,4.28,.39,0x493826,pole)
        for(let i=0;i<(high?7:4);i++){
          const u=(scatter()-.5)*7.62,h=.68+scatter()*.96
          add(shrubs[0],tuft,0x87936a,x+dx*4.4+dz*u,4.59+h*.23,z+dz*4.4+dx*u,2.14,h,1,dx?PI*.5:0)
          brush(x+dx*4.61+dz*u,z+dz*4.61+dx*u,.37+scatter()*.58,0)
        }
      }else if(dunes){
        for(let k=-3;k<=3;k++){
          panel(k*1.057,4.99,3.93,1.26,.51,.82,k%2?0xaf8358:0xcba67c,standard,bag)
          if(k<0||k>1)panel(k*1.06+.25,5.29,3.87,1.18,.46,.85,0xbc9567,standard,bag)
        }
        for(let k of [-1,1])panel(k*2.04,2.42,4.372,.065,4.74,.081,0x7a5a39)
      }else if(snow){
        panel(0,4.74,4.19,8.74,.35,.58,0xeaf5fb)
        for(let s of [-1,1]){
          rail(s*3.93,.22,4.36,s*2.56,4.54,4.36,.238,0x576b7a)
          panel(s*3.84,.92,4.31,.64,1.76,.36,0xa1b6c1)
        }
        if(high)for(let k=0;k<12;k++){
          const u=(scatter()-.5)*8.29
          rail(u,4.73,4.46,u,4.45-scatter()*.84,4.46,.047+scatter()*.052,0xd5e8f4,pole)
        }
      }else if(foundry){
        for(let s of [-1,1]){
          rail(s*3.9,.17,4.28,s*3.9,4.81,4.28,.35,0x683a29,pole)
          for(let y of [.68,2.66,4.29])panel(s*3.9,y,4.28,.54,.19,.42,0x4c4d50)
          panel(s*2.69,4.05,4.4,.32,.16,.1,0xff6829,lamp)
        }
        panel(0,4.56,4.29,7.58,.39,.38,0x402f27)
      }else{
        panel(0,4.59,4.35,8.58,.26,.25,iron)
        for(const s of [-1,1])panel(s*3.95,2.37,4.34,.26,4.53,.29,0x4c5352)
      }
      if(snow||dunes)verge(x+dx*4.58,z+dz*4.58,dx?PI/2:0,true)
    }
    if(snow)add(bank,drift,0xe3edf4,x,4.92,z,8.97,1.38,8.95)
  }
  function bunker(x,z){
    add(defense,bastion,forest?0xe1ebce:dunes?0xffe3be:0xeeeff1,x,2.45,z,cell-.34,4.82,cell-.34)
    revetment(x,z)
    add(flat,contact,0xffffff,x,.018,z,17,17,1)
    if(tunnel){
      for(const side of [-1,1]){
        add(walls[2],vault,0xe5dfd4,x,.62,z+side*4.51,8.94,1.25,.16)
        add(walls[2],vault,0xe5dfd4,x+side*4.51,.62,z,.16,1.25,8.94)
        add(walls[0],vault,0xaaa49c,x,5.93,z+side*3.72,8.72,1.65,1.48)
      }
    }
    if(tunnel||foundry){
      for(let s of [-1,1]){
        const X=x+s*3.1
        beam(X,4.95,z-4.3,X,4.95,z+4.3,.56,0x73452c)
        if(tunnel){
          add(walls[1],vault,0xc7c3be,X,12.85,z,1.57,16,1.61)
          for(let n of [-1,1])box(X+n*.72,12.85,z,.16,16,1.68,iron)
          for(let y of [7,12,17,20.7])box(X,y,z,1.85,.39,1.87,0x535054)
          for(let n of [-1,1])beam(X,17,z,X+n*3.7,21,z,.49,0x56504a,standard,cube)
        }
        for(let j=-3;j<=3;j+=3)beam(X,4.95,z+j-.08,X,4.95,z+j+.08,.73,0x616464)
      }
    }
    box(x,.112,z,cell,.224,cell,forest?0x534934:dunes?0x8e6e4d:0x53595a)
    box(x,4.83,z,cell,.2,cell,snow?0xe1ecf3:iron)
    for(let i of [-1,1]) for(let j of [-1,1]){
      box(x+i*(cell/2-.2),2.52,z+j*(cell/2-.2),.4,4.84,.4,iron)
      box(x+i*(cell/2-.2),4.56,z+j*(cell/2-.2),.42,.12,.42,amber,lamp)
    }
  }
  function command(x,z){
    box(x,1.65,z,8.8,3.3,8.8,0x9ba5a0,steel)
    box(x,3.55,z,9,.55,9,iron)
    box(x,4.59,z,7.78,1.55,7.78,0x173a47)
    for(let i of [-1,1]){
      for(let k=-3;k<=3;k++){
        box(x+k,4.6,z+i*3.9,.09,1.55,.15,0x8c9c9e)
        box(x+i*3.9,4.6,z+k,.15,1.55,.09,0x8c9c9e)
      }
      box(x,5.28,z+i*3.96,7.9,.12,.12,0x67efff,lamp)
      box(x+i*3.96,5.28,z,.12,.12,7.9,0x67efff,lamp)
    }
    box(x,5.65,z,8.84,.6,8.84,0x838e91)
    for(let i=0;i<3;i++){
      const a=i*PI*2/3
      beam(x+Math.sin(a)*1.3,5.9,z+Math.cos(a)*1.3,x,13,z,.15,iron)
    }
    beam(x,6,z,x,15,z,.22,0xe9e0cc)
    beam(x-2,11,z,x+2,11,z,.23,iron)
    box(x,15,z,.28,.44,.28,0xff522e,lamp)
    add(pole,standard,0x9ca8a9,x+2,6.9,z+2,2.4,.32,2.4,new T.Vector3(.25,.73,.63).normalize())
  }
  for(let r=0;r<grid.length;r++) for(let c=0;c<grid[r].length;c++){
    const x=(c+.5)*cell-edge,z=(r+.5)*cell-edge,type=grid[r][c]
    if(tuft&&(type==='.'||type==='F')){
      if(forest&&scatter()<(type==='F'?.96:.49)){
        const w=1.96+scatter()*3.38
        add(flat,litter,0xffffff,x+scatter()*7-3.5,.019,z+scatter()*7-3.5,w,w*.83,1,scatter()*PI)
      }
      if((snow||dunes)&&scatter()<.36){
        const side=scatter()<.5?-1:1,X=x+side*(2.9+scatter()*1.44),Z=z+scatter()*6-3
        add(bank,drift,0xffffff,X,-.026,Z,4.41+scatter()*3.14,.45+scatter()*.57,2.18+scatter()*1.91,
          dunes?.2+scatter()*.42:1.02+scatter()*.87)
      }
      const grove=.5+.25*Math.sin(x*.116+z*.083)+.25*Math.cos(z*.146-x*.21)
      if(scatter()<(forest?.27+grove*.67:.11+grove*.51)){
        const X=x+scatter()*8-4,Z=z+scatter()*8-4
        const angle=dunes?.16+scatter()*.64:scatter()*PI
        verge(X,Z,angle,false)
        if(forest&&grove>.56&&high)verge(X+scatter()*4-2,Z+scatter()*4-2,angle+.78,false)
      }
      if(forest&&high){
        for(let i=0;i<grove*6;i++)brush(x+scatter()*8-4,z+scatter()*8-4,.11+scatter()*.18,scatter()<.56?1:0)
      }
    }
    if(type==='.'&&rand()<(wet?.09:.36)){
      const X=x+(rand()-.5)*8,Z=z+(rand()-.5)*8
      rubble(X,Z,1+rand())
    }
    if(type==='B') wall(r,c,x,z)
    if(type==='S') bunker(x,z)
    if(type==='H') command(x,z)
    if(type==='W'){
      box(x,.016,z,cell,.024,cell,0xffffff,splash)
      for(let [i,j] of [[0,1],[0,-1],[-1,0],[1,0]]) if(grid[r+i]?.[c+j]!=='W'){
        box(x+j*(cell/2-.1),.15,z+i*(cell/2-.1),i?cell:.2,.34,j?cell:.2,concrete)
        for(let k of [-3,0,3]) add(pole,standard,0xb67b36,x+j*(cell/2-.45)+i*k,.42,z+i*(cell/2-.45)+j*k,.29,.84,.29)
      }
    }
    if(type==='F'){
      for(let k=0;k<3;k++) tree(x+(rand()-.5)*6,z+(rand()-.5)*6,5+rand()*5)
    }
  }

  // Choose a pair of actual street corners, leaving the main firing lane and all windows clear.
  const cinders=[]
  if(city)for(const side of [-1,1]){
    let best=Infinity,corner
    for(let r=1;r<grid.length;r++)for(let c=0;c<grid.length;c++){
      if(grid[r][c]!=='.'||grid[r-1][c]!=='B')continue
      const x=(c+.5)*cell-edge,z=r*cell-edge+.91
      if(x*side<8)continue
      const score=Math.hypot(x-side*16,z-(side>0?16:29))
      if(score<best){best=score;corner={x:x-side*2.51,z}}
    }
    if(!corner)continue
    const {x,z}=corner
    cinders.push(corner)
    add(flat,contact,0xffffff,x,.025,z,3.47,2.47,1)
    for(let k=0;k<16;k++){
      const a=k*2.39,r=.17+scatter()*.84,w=.19+scatter()*.49
      add(gravel,granite,k%3?0x332b26:0x574438,x+r*Math.cos(a),.09+(1-r)*.17,z+.53*r*Math.sin(a),w,w*.72,w*.73,a)
    }
    for(let k=0;k<9;k++)
      box(x+scatter()*1.11-.56,.31+scatter()*.12,z+scatter()*.66-.33,.09+scatter()*.19,.045,.063,
        k%3?0xb2370f:0xff8924,lamp,scatter()*PI)
    beam(x-.95,.08,z-.06,x+.59,.55,z+.11,.093,0x27221e,standard,cube)
  }
  const landmark=buildLandmark({root,theme,grid,cell,high,region,plateMap:atlas(industrialURL),
    standard,lamp,glow,cube,pole,upright})
  // Service lines rise from a permanent steel roof; their outer terminal is beyond the fence.
  if(port||city||foundry){
    let anchor,best=Infinity
    for(let r=0;r<grid.length;r++)for(let c=0;c<grid.length;c++)if(grid[r][c]==='S'){
      const x=(c+.5)*cell-edge,z=(r+.5)*cell-edge
      const score=Math.hypot(x-(city?-22:22),z+9)
      if(score<best){best=score;anchor={x,z}}
    }
    if(anchor){
      const {x,z}=anchor,end=(edge+5)*(x<0?-1:1),far=z-22,h=city?23:16
      for(const [X,Z,baseY] of [[x,z,4.69],[end,far,0]]){
        beam(X,baseY,Z,X,h,Z,.31,0x4a4140)
        box(X,h-.28,Z,.27,.26,4.1,iron)
        for(let k=-1;k<=1;k++)add(pole,standard,0x998a79,X,h+.04,Z+k*1.55,.23,.52,.23)
      }
      for(let k=-1;k<=1;k++)for(let j=0;j<16;j++){
        const a=j/16,b=(j+1)/16,sag=12+k*2.8
        beam(x+(end-x)*a,h-sag*a*(1-a),z-22*a+k*1.55,
          x+(end-x)*b,h-sag*b*(1-b),z-22*b+k*1.55,.081,0x242325)
      }
    }
  }
  distant=true
  // The working apron starts outside the playable square.
  // Keep the silhouettes low. Three-dimensional service structures supply the
  // parallax in front of the distant skyline without blocking the firing lanes.
  function floodTower(x,z,h){
    const lampColor=foundry?0xff6328:0xffd794
    for(const side of [-1,1]){
      beam(x+side*.94,0,z,x+side*.48,h,z,.17,iron)
      for(let y=1;y<h-2;y+=3)beam(x-side*(.94-y*.46/h),y,z,x+side*(.94-(y+3)*.46/h),y+3,z,.086,iron)
    }
    box(x,h,z,4,.22,2.4,iron)
    for(let i=-1;i<=1;i++){
      box(x+i*1.07,h+.68,z,1,1,.55,iron)
      for(let j of [-1,1])box(x+i*1.07,h+.72,z+j*.29,.83,.65,.05,lampColor,lamp)
    }
    add(upright,glow,lampColor,x,h+.72,z+.34,10,7,1)
    add(upright,glow,lampColor,x,h+.72,z-.34,10,7,1)
  }
  function yard(x,z,axis){
    const h=2.35+scatter()*.6,stacks=1+Math.floor(scatter()*3)
    const tints=[0xae4933,0x7b8b88,0xb27340,0x3e655f,0x685d5b]
    for(let j=0;j<stacks;j++){
      const X=x+(axis?0:j*3.18),Z=z+(axis?j*3.18:0)
      const number=scatter()<.42?2:1
      for(let k=0;k<number;k++){
        const Y=(k+.5)*h,tint=tints[Math.floor(scatter()*tints.length)]
        box(X,Y,Z,axis?11.85:2.91,h-.025,axis?2.91:11.85,tint,steel)
        for(let sign of [-1,1]){
          for(let end of [-1,1])box(X+(axis?end*5.91:sign*1.44),Y,Z+(axis?sign*1.44:end*5.91),.17,h,.17,iron)
          if(high)for(let n=-5;n<=5;n++)box(X+(axis?n:sign*1.46),Y,Z+(axis?sign*1.46:n),.085,h-.14,.085,tint)
        }
      }
    }
  }
  function boundary(i,j){
    const length=span+10
    for(let k=-edge;k<edge;k+=6){
      const x=i*(edge+1.2)+j*k,z=j*(edge+1.2)+i*k
      box(x,.52,z,i?1:5.84,1.04,i?5.84:1,0x686962)
      box(x,.89,z,i?1.05:5.84,.15,i?5.84:1.05,0xcda350)
      if(wet&&!tunnel&&Math.abs(k%24)<3){
        add(pole,standard,iron,x,5.25,z,.21,10.5,.21)
        beam(x,10.5,z,x-i*2,11,z-j*2,.17,iron)
        box(x-i*2,10.9,z-j*2,1.2,.18,1.2,amber,lamp)
      }
    }
    if(wet) for(let h of [2.4,3.9]){
      beam(i*(edge+7)-j*length*.5,h,j*(edge+7)-i*length*.5,
        i*(edge+7)+j*length*.5,h,j*(edge+7)+i*length*.5,1.15,h>3?0x776456:0x54616a)
      for(let k=-edge;k<edge;k+=9){
        const x=i*(edge+7)+j*k,z=j*(edge+7)+i*k
        add(pole,standard,iron,x,h,z,1.38,.32,1.38,new T.Vector3(j,0,i))
        if(h<3) box(x,1,z,1.6,2,1.6,concrete)
      }
    }
    for(let k=-edge;k<edge;k+=12+rand()*12){
      const dist=edge+15+rand()*24,x=i*dist+j*k,z=j*dist+i*k
      if(city||foundry||port){
        if(scatter()<.65)yard(x,z,!!j)
        if(scatter()<.18)floodTower(x,z,11+scatter()*7)
      } else if(!tunnel){
        const h=dunes?3+rand()*7:5+rand()*12
        add(drift?bank:rock,drift||granite,snow?0xd7e5ee:dunes?0xf4bd74:0x817c63,x,-1,z,38,h,33,rand()*PI)
        if(forest||snow) for(let l=0;l<9;l++) tree(x+rand()*19-9,z+rand()*19-9,6+rand()*16)
      }
    }
  }
  for(let n of [-1,1]){boundary(n,0);boundary(0,n)}
  if(port){
    floodTower(-62,-edge-9,14.9)
    floodTower(73,-edge-13,19.5)
    // East quay. The entire crane sits outside the fence and clear of the starting sightline.
    const X=edge+36,Z=21,oxide=0x663c2e,web=0x28353c,cable=0x141d21
    // This crane is backlit by the dark eastern squall, outside the warm dock haze.
    const crane=new T.MeshStandardMaterial({roughness:.68,metalness:.41,fog:false})
    crane.onBeforeCompile=shader=>{
      shader.uniforms.pitting={value:noise}
      shader.vertexShader='varying vec3 cranePos;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        cranePos=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
      `)
      shader.fragmentShader='uniform sampler2D pitting; varying vec3 cranePos;\n'+shader.fragmentShader
        .replace('#include <map_fragment>',`
          vec2 st=vec2(cranePos.z+.69*cranePos.x,cranePos.y);
          float streaks=texture2D(pitting,st*vec2(.38,.046)).r;
          float wear=texture2D(pitting,st*.174).r;
          diffuseColor.rgb*=.34+.54*streaks+.36*wear;
          diffuseColor.rgb+=vec3(.092,.034,.012)*smoothstep(.64,.83,wear)*streaks;
        `).replace('#include <opaque_fragment>',`
          float fogAmount=.52*smoothstep(30.,220.,length(vViewPosition));
          outgoingLight=mix(outgoingLight*.52,vec3(.024,.046,.067),fogAmount);
          #include <opaque_fragment>
        `)
    }
    const workLight=new T.MeshBasicMaterial({color:new T.Color(1.,.94,.86).multiplyScalar(2.8),fog:false})
    const spill=glow.clone()
    spill.opacity=.46
    function plate(x,y,z,w,h,d,color){box(X+x,y,Z+z,w,h,d,color,crane)}
    function light(x,y,z,color,width){
      box(X+x,y,Z+z,.2,.19,width,color,workLight)
      add(upright,spill,color,X+x-.13,y,Z+z,3.5,2.96,1,PI/2)
    }
    function truss(x,y,z,u,v,w,r,color=web){
      beam(X+x,y,Z+z,X+u,v,Z+w,r,color,crane,cube)
    }
    for(let s of [-1,1]){
      for(let t of [-1,1]){
        truss(s*6.1,.1,t*8,s*3.1,23,t*4,.97,oxide)
        truss(s*5.4,5,t*7.15,s*3.4,21,-t*3.5,.32)
        plate(s*6.1,1.1,t*8,2.6,2.2,3.5,iron)
      }
      truss(s*3,23,4,s*1.4,43,1,.63,oxide)
      truss(s*3,23,-4,s*1.4,43,1,.58,oxide)
      truss(s*1.4,43,1,s*1.7,32.75,-31,.138,cable)
      truss(s*1.4,43,1,s*1.7,29,-16,.116,cable)
      truss(s*1.4,43,1,s*1.7,26,14,.157,cable)
      for(let k=0;k<2;k++)truss(s*1.7,23+k*3,14,s*1.7,29.75+k*3,-31,.39,oxide)
      for(let n=0;n<15;n++){
        const y=23+n*.45,z=14-n*3
        truss(s*1.7,y+(n%2)*3,z,s*1.7,y+.45+(1-n%2)*3,z-3,.23)
        if(high&&n%3===0)truss(s*1.7,y,z,s*1.7,y+3,z,.17)
      }
      truss(s*.69,28.72,-24,s*.43,15,-24,.105,cable)
    }
    plate(0,23,0,8.5,1.14,13,oxide)
    plate(0,22.37,0,8.68,.23,13.25,web)
    // Counterweight packs are separately hung beneath the service catwalk.
    plate(0,26.44,10.8,6.15,.36,8.1,web)
    for(let i=0;i<4;i++){
      const z=7.91+i*1.94
      plate(0,24.37,z,5.75,3.69,1.85,i%2?0x3a474d:0x485155)
      for(let s of [-1,1]){
        plate(s*2.94,24.47,z,.14,3.79,.21,web)
        if(high)for(let j of [-1,1])plate(s*2.9,24.45+j*.83,z,.13,.108,1.87,web)
      }
    }
    for(let s of [-1,1]){
      for(let y of [27.07,27.62])truss(s*2.94,y,6.82,s*2.94,y,14.79,.067)
      for(let i=0;i<=5;i++)truss(s*2.94,26.62,6.82+i*1.59,s*2.94,27.62,6.82+i*1.59,.076)
      truss(s*1.42,42.6,1,s*2.81,26.58,13.83,.086,cable)
      truss(s*1.7,29.74,-31,s*1.7,32.71,-31,.29)
    }
    plate(-3.6,25.6,-3.7,2.86,3.36,4.1,oxide)
    plate(-3.6,27.32,-3.7,3.4,.21,4.68,web)
    plate(-5.05,26.1,-3.7,.08,1.36,3.34,0x162930)
    for(let j of [-1,0,1])plate(-5.13,26.1,-3.7+j*1.09,.13,1.55,.103,web)
    plate(-5.08,24.75,-3.69,.13,.89,2.71,cable)
    for(let i=0;i<5;i++)plate(-5.19,24.39+i*.174,-3.69,.14,.054,2.64,0x626864)
    plate(-4.96,23.85,-3.7,1.57,.18,4.82,web)
    for(let j=0;j<4;j++)truss(-5.69,23.9,-5.98+1.51*j,-5.69,24.99,-5.98+1.51*j,.072)
    truss(-5.69,24.99,-5.98,-5.69,24.99,-1.45,.074)
    truss(-4.95,27.42,-3.02,-4.95,29.07,-3.02,.075)
    plate(0,43,1,3.48,.52,.95,iron)
    plate(0,28.72,-24,3.5,1,2.85,web)
    plate(0,14.7,-24,1.25,1.26,1.23,0x97622b)
    light(-1.48,43.42,1,0xff4829,.25)
    light(-5.35,27.29,-5.4,0xffcc87,.47)
    light(-3.17,26.4,12.68,0xffb96c,.51)
    light(-1.82,28.54,-24,0xffdc9e,.33)
    truss(0,14.1,-24,0,13.24,-24,.29)
    truss(0,13.24,-24,0,12.75,-23.46,.28)
    truss(0,12.75,-23.46,0,13.31,-23.02,.26)
  }
  if(tunnel){
    const shaft=high?new T.MeshBasicMaterial({map:paint(128,c=>{
      for(let y=0;y<128;y++){
        const t=y/128,w=18+46*t
        const g=c.createLinearGradient(64-w,0,64+w,0)
        g.addColorStop(0,'#ffffff00');g.addColorStop(.5,'#ffffff');g.addColorStop(1,'#ffffff00')
        c.fillStyle=g;c.globalAlpha=(1-t)**1.56;c.fillRect(0,y,128,1)
      }
    }),side:T.DoubleSide,depthWrite:false,transparent:true,opacity:.072,blending:T.AdditiveBlending,fog:false}):null
    const ceiling=26
    box(0,ceiling+1,0,span+23,2,span+23,0x131a1f)
    for(let s of [-1,1]){
      box(s*(edge+5),13,0,2,26,span+11,0x636766)
      box(0,13,s*(edge+5),span+11,26,2,0x1a2832)
      for(let x=-90;x<=90;x+=18){
        const bay=(x+90)/18,vent=bay%3===1
        add(walls[vent?3:1],vault,vent?0xabb8bb:0xc7ced0,x,7,s*(edge+3.7),17.81,14,.5)
        if(!vent){
          add(walls[0],vault,0xaca29c,x,7.36,s*(edge+3.24),14.7,3.26,.54)
          for(let k of [-1,1])beam(x+k*4.82,3,s*(edge+2.91),x+k*4.82,14,s*(edge+2.91),.53,iron)
        }
        add(walls[0],vault,0x8f949c,x,17,s*(edge+3.6),18,4,.85)
        add(walls[2],vault,0xefdfbd,x,1.43,s*(edge+3.3),15,2.86,.36)
        for(let side of [-1,1]){
          box(x+side*7.8,7,s*(edge+3.3),1,15,.95,0x49555b)
          beam(x+side*7.8,11,s*(edge+2.69),x+side*4.91,14,s*(edge+2.69),.44,0x596165,standard,cube)
        }
        box(x,14,s*(edge+3.3),17.94,.72,.88,0x555b5e)
        if(bay%2){
          const tint=vent?0xffb678:0xa6d9ee
          box(x,12.7,s*(edge+2.66),3.2,.32,.47,tint,lamp)
          add(upright,glow,tint,x,12.7,s*(edge+2.35),10,5,1)
        }
      }
    }
    for(let z=-edge;z<=edge;z+=cell*1.5){
      for(let n=0;n<32;n++){
        const a=PI*n/32,b=PI*(n+1)/32
        const x0=(edge+3)*Math.cos(a),x1=(edge+3)*Math.cos(b)
        const y0=5+18*Math.sin(a),y1=5+18*Math.sin(b)
        const along=new T.Vector3(x1-x0,y1-y0,0).normalize()
        const length=Math.hypot(x1-x0,y1-y0)+.16
        add(walls[1],vault,0xd3dde1,(x0+x1)*.5,(y0+y1)*.5+1.24,z,.63,length,13.61,along)
        beam(x0,y0,z,x1,y1,z,1.24,0x525e63,standard,cube)
        if(high){
          add(cube,standard,0x393839,(x0+x1)*.5,(y0+y1)*.5-.64,z,.16,length,1.52,along)
          box(x0,y0,z,.41,1.47,1.54,0x584941)
        }
      }
      for(let x=-edge+7;x<edge;x+=18){
        const y=5+18*Math.sqrt(1-(x/(edge+3))**2)
        const circuit=emergency[Math.round((z+edge)/13.5)%3]
        const hue=final&&circuit!==emergency[1]?0xffcbb1:Math.round((x+edge-7)/18)%2?0x84cfff:0xffae55
        box(x,y-.98,z,6,.68,1.8,0x1b242a)
        box(x,y-1.35,z,4.8,.16,.92,hue,circuit)
        add(upright,glow,hue,x,y-1.42,z,8,2,1)
        if(shaft&&scatter()<.69){
          const length=(y-1.44)*(.67+scatter()*.32)
          add(upright,shaft,hue,x,y-1.44-length*.5,z,14,length,1,scatter()*.42-.21)
          add(upright,shaft,hue,x,y-1.44-length*.5,z,8,length,1,PI*.5)
        }
        add(walls[0],vault,0xc3b8ad,x-4.15,y+.13,z,13.6,.75,2.72,PI/2)
        for(let side of [-1,1])beam(x+side*3.42,y-.35,z,x+side*3.42,y-.35,z+13.5,.25,0x735c47)
        if(high)for(let k=-2;k<=2;k++){
          const a=x+k*1.3
          beam(a,y-1.27,z,a+.58,y+1.3,z+.82,.096,iron)
        }
        for(let side of [-1,1]){
          beam(x+side*2.7,y-1,z,x+side*2.7,ceiling,z,.13,iron)
          beam(x+side*3.4,y+1,z,x+side*3.4,y+1,z+13.5,.6,side===1?0x875032:0x384a53)
        }
      }
    }
  }
  if(snow||dunes){
    // A single moving bank of soft billboards. Fade close to the gunner and at the map seam.
    const spindrift=new T.MeshBasicMaterial({map:halo,color:dunes?0xe8b472:0xd9edf7,
      transparent:true,opacity:dunes?.21:.154,depthWrite:false,fog:false})
    spindrift.onBeforeCompile=shader=>{
      shader.uniforms.gustTime=rainTime
      shader.uniforms.turbulence={value:noise}
      shader.vertexShader='uniform float gustTime; varying float veil;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        vec3 center=instanceMatrix[3].xyz;
        float phase=center.z*.745;
        center.x=mod(center.x+gustTime*(${dunes?'5.8':'2.2'}+.83*sin(phase))+${edge.toFixed(2)},${span.toFixed(2)})-${edge.toFixed(2)};
        center.y+=.17*sin(phase+gustTime*.96);
        vec4 mvPosition=viewMatrix*vec4(center,1.);
        veil=smoothstep(6.,24.,-mvPosition.z)*(1.-smoothstep(${(edge-13).toFixed(2)},${edge.toFixed(2)},abs(center.x)));
        mvPosition.xy+=position.xy*vec2(instanceMatrix[0].x,instanceMatrix[1].y);
        gl_Position=projectionMatrix*mvPosition;
      `)
      shader.fragmentShader='uniform float gustTime;uniform sampler2D turbulence;varying float veil;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        float grain=texture2D(turbulence,vMapUv*vec2(1.83,.5)-vec2(gustTime*.059,0.)).r;
        diffuseColor.a*=veil*smoothstep(.23,.76,grain);
      `)
    }
    for(let i=0;i<(high?85:31);i++)
      add(upright,spindrift,0xffffff,scatter()*span-edge,.35+scatter()*1.54,scatter()*span-edge,
        12+scatter()*27,1.8+scatter()*4.3,1)
  }
  for(const batch of batches.values()){
    const {entries,geo,mat,distant}=batch
    const mesh=batch.mesh=new T.InstancedMesh(geo,mat,entries.length)
    entries.forEach(([matrix,color],i)=>{
      mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,new T.Color(color))
    })
    mesh.castShadow=!distant&&mat!==tuft&&mat!==litter&&mat!==lamp&&!mat.transparent
    mesh.receiveShadow=!distant&&!mat.transparent
    mesh.computeBoundingSphere();root.add(mesh)
    batch.entries=null
  }

  const smoke=[],flames=[]
  if(port||foundry||city){
    const map=paint(128,(c,n)=>{
      for(let i=0;i<55;i++){
        const x=64+(rand()-.5)*56,y=64+(rand()-.5)*56
        const g=c.createRadialGradient(x,y,0,x,y,30)
        g.addColorStop(0,'#ffffff77');g.addColorStop(1,'#ffffff00')
        c.fillStyle=g;c.fillRect(0,0,n,n)
      }
    })
    for(const {x,z} of cinders)for(let i=0;i<(high?5:3);i++){
      const puff=new T.Sprite(new T.SpriteMaterial({map,color:0x393837,transparent:true,depthWrite:false}))
      puff.name='curb-smoke';root.add(puff)
      smoke.push({puff,x,y:.34,z,phase:i/(high?5:3),curb:true})
    }
    const sources=foundry?[[-41,-edge-4,1],[edge+5,57,0],[22,edge+5,2]]:[[-edge*.31,-edge-7],[edge+7,41],[18,edge+5],[-edge-7,-55]]
    for(let [x,z,h] of sources){
      const fire=new T.Sprite(new T.SpriteMaterial({map:glowMap,color:0xff571b,transparent:true,opacity:.15,blending:T.AdditiveBlending,depthWrite:false,fog:false}))
      fire.position.set(x,foundry?h+4:4,z);fire.scale.set(8,4,1);root.add(fire)
      if(foundry)flames.push(fire)
      for(let i=0;i<10;i++){
        const puff=new T.Sprite(new T.SpriteMaterial({map,color:0x292d31,transparent:true,depthWrite:false}))
        root.add(puff);smoke.push({puff,x,z,y:foundry?h+5:5,phase:i*.1})
      }
    }
  }
  const weather=addWeather({root,theme,seed,high,key,hemi,sky,halo,noise,landmark,emergency})
  let storm,travel
  if(port||snow||dunes||forest||tunnel){
    const count=tunnel?(high?680:230):Math.floor((high?1600:700)*[1,.68,1.25,1.13,1.48][stage-1])
    const points=new Float32Array(count*6),tints=new Float32Array(count*8)
    for(let i=0;i<points.length;i+=6){
      points[i]=rand()*54-27;points[i+1]=rand()*26-10;points[i+2]=rand()*54-27
      const length=.18+rand()*.49
      points[i+3]=points[i]+(tunnel?.009:snow?.025:dunes?.14:-.33*length)
      points[i+4]=points[i+1]-(tunnel?.018:snow?.04:dunes?.025:length)
      points[i+5]=points[i+2]
      const strength=.39+rand()*.61
      tints.set([1,1,1,port?.04:strength,1,1,1,strength],i/6*8)
    }
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.BufferAttribute(points,3))
    geometry.setAttribute('color',new T.BufferAttribute(tints,4))
    storm=new T.LineSegments(geometry,new T.LineBasicMaterial({vertexColors:true,color:dunes?0xffdaa4:0xdceeff,transparent:true,
      opacity:tunnel?.26:snow?.68:dunes?.17:.107,depthWrite:false}))
    if(mobile){
      travel=new T.Vector2()
      // Both ends wrap on the leading vertex, even when the tail crosses first.
      const head=new Float32Array(count*4)
      for(let i=0;i<count;i++){
        head[i*4]=head[i*4+2]=points[i*6]
        head[i*4+1]=head[i*4+3]=points[i*6+1]
      }
      geometry.setAttribute('head',new T.BufferAttribute(head,2))
      storm.material.onBeforeCompile=shader=>{
        shader.uniforms.travel={value:travel}
        shader.vertexShader='attribute vec2 head;uniform vec2 travel;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
          vec2 offset=travel;
          vec2 lead=head+travel;
          if(lead.x>27.)offset.x-=54.;
          if(lead.x< -27.)offset.x+=54.;
          if(lead.y< -10.)offset.y+=26.;
          vec3 transformed=position+vec3(offset,0.);
        `)
      }
    }
    storm.frustumCulled=false;root.add(storm)
  }
  // Damage uses visual-only pools. Loading an already damaged level must not replay the blast.
  const scars=paint(128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,60)
    for(const [r,col] of [[0,'#080809'],[.26,'#201c1b'],[.31,'#b29872'],[.39,'#554132'],[.51,'#221912db'],[1,'#09080600']])g.addColorStop(r,col)
    c.fillStyle=g;c.fillRect(0,0,128,128)
    c.fillStyle='#1c1916ae'
    for(let j=0;j<37;j++){
      const a=j*2.4,r=23+scatter()*32
      c.fillRect(64+Math.cos(a)*r,64+Math.sin(a)*r,1+scatter()*4,1+scatter()*4)
    }
  })
  const scorch=new T.InstancedMesh(upright,new T.MeshBasicMaterial({map:scars,transparent:true,
    depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),high?64:24)
  scorch.count=0;scorch.frustumCulled=false;scorch.name='steel-impact';root.add(scorch)
  // r180 merges overlapping ranges at upload, including hits before the next draw.
  function changed(attribute,index,count=1){
    if(mobile)attribute.addUpdateRange(index*attribute.itemSize,count*attribute.itemSize)
    attribute.needsUpdate=true
  }
  let cursor=0,blast=false
  function impact(e){
    blast=e.kind==='brick'
    if(e.kind!=='steel')return
    const c0=Math.round(e.x/cell+grid.length*.5-.5),r0=Math.round(e.z/cell+grid.length*.5-.5)
    let best=Infinity,nx=0,nz=0,X=0,Z=0
    for(let r=r0-1;r<=r0+1;r++)for(let c=c0-1;c<=c0+1;c++){
      if(grid[r]?.[c]!=='S')continue
      const x=(c+.5)*cell-edge,z=(r+.5)*cell-edge,dx=e.x-x,dz=e.z-z
      if(Math.max(Math.abs(dx),Math.abs(dz))>cell*.5+.05)continue
      const d=Math.abs(Math.max(Math.abs(dx),Math.abs(dz))-cell*.5)
      if(d>=best)continue
      best=d;X=x;Z=z;nx=Math.abs(dx)>Math.abs(dz)?Math.sign(dx):0;nz=nx?0:Math.sign(dz)
    }
    if(!Number.isFinite(best))return
    const reach=4.345
    const defaultY=2.09+scatter()*.24
    dummy.position.set(nx?X+nx*reach:e.x,e.y??defaultY,nz?Z+nz*reach:e.z)
    dummy.rotation.set(0,Math.atan2(nx,nz),scatter()*PI,'YXZ')
    dummy.scale.setScalar(.71+scatter()*.49);dummy.updateMatrix()
    scorch.setMatrixAt(cursor,dummy.matrix);changed(scorch.instanceMatrix,cursor)
    cursor=(cursor+1)%scorch.instanceMatrix.count
    scorch.count=Math.min(scorch.instanceMatrix.count,scorch.count+1)
  }
  const fragments=high?17:8
  const remains=new T.InstancedMesh(cube,granite,parts.size*fragments)
  remains.count=0;remains.frustumCulled=false;remains.receiveShadow=true;remains.name='brick-remains'
  // Allocate the color buffer with the empty pool, not on the first hit.
  if(mobile)remains.instanceColor=new T.InstancedBufferAttribute(new Float32Array(remains.instanceMatrix.count*3),3)
  root.add(remains)
  const falling=[],loosening=[],hidden=new T.Matrix4().makeScale(0,0,0)
  function fallPiece(piece,t){
    const y=Math.max(piece.w*.13,piece.h+piece.v*t-9.81*t*t)
    const u=Math.min(1,t/piece.duration)
    dummy.position.set(piece.x+piece.dx*(.76+.24*u),y,piece.z+piece.dz*(.76+.24*u))
    dummy.rotation.set(.16+(1-u)*piece.spin,piece.angle+u*.71,.17*(1-u))
    dummy.scale.set(piece.w*(2.45-1.45*u),piece.w*(1.6-1.23*u),piece.w*(1.14-.57*u))
    dummy.updateMatrix();remains.setMatrixAt(piece.i,dummy.matrix)
  }
  const initialScatter=scatterSeed,damaged=[]
  function restart(nextGrid,nextHeights){
    if(nextHeights)nextHeights.set(wallHeights)
    grid=nextGrid
    for(const {id,items,matrices} of damaged){
      parts.set(id,items)
      items.forEach(([batch,index],i)=>{
        dummy.matrix.fromArray(matrices,i*16)
        batch.mesh.setMatrixAt(index,dummy.matrix)
        changed(batch.mesh.instanceMatrix,index)
      })
    }
    damaged.length=loosening.length=falling.length=0
    cursor=scorch.count=remains.count=0
    blast=false
    scatterSeed=initialScatter
    landmark?.restart()
    travel?.set(0,0)
  }
  return {
    restart,impact,
    ready,manager,key,sunPosition,sunVisible:forest||dunes||!final&&(port||snow),
    removeBlock(row,col,quadrant){
      const id=(row*grid.length+col)*4+quadrant,items=parts.get(id)
      const live=blast;blast=false
      if(!items)return
      if(mobile){
        // Keep only the original transforms of pieces actually hit this battle.
        const matrices=new Float32Array(items.length*16)
        items.forEach(([batch,index],i)=>{
          batch.mesh.getMatrixAt(index,dummy.matrix)
          dummy.matrix.toArray(matrices,i*16)
        })
        damaged.push({id,items,matrices})
      }
      landmark?.breakAt(id,live)
      let top=4.8,slots=high?11:5
      for(let [batch,index] of items){
        const facade=batch.mat===masonry||batch.mat===district
        if(live&&(facade||batch.mat===standard&&slots>0)){
          batch.mesh.getMatrixAt(index,dummy.matrix)
          const y=dummy.matrix.elements[13]
          if(facade)top=Math.max(top,y+dummy.matrix.elements[5]*.5)
          if(y>2.34){
            const pos=new T.Vector3(),rot=new T.Quaternion(),scale=new T.Vector3()
            dummy.matrix.decompose(pos,rot,scale)
            loosening.push({mesh:batch.mesh,index,pos,rot,scale,age:0,tilt:(scatter()-.5)*1.3,
              duration:facade?.29+Math.min(.38,y*.028):.35+Math.min(.49,y*.061)})
            slots--
            continue
          }
        }
        batch.mesh.setMatrixAt(index,hidden)
        changed(batch.mesh.instanceMatrix,index)
      }
      parts.delete(id)
      const x=(col+(quadrant%2?.75:.25))*cell-edge
      const z=(row+(quadrant<2?.25:.75))*cell-edge
      for(let k=0;k<fragments;k++){
        const radius=.31+scatter()*1.61,a=scatter()*PI*2,w=.2+scatter()*.56
        const h=.39+Math.min(top,9)*scatter(),v=scatter()*1.8
        const piece={i:remains.count++,x,z,dx:radius*Math.cos(a),dz:radius*Math.sin(a),h,v,w,
          spin:scatter()*3.4-1.7,angle:a,age:0,duration:(v+Math.sqrt(v*v+39.24*(h-.13*w)))/19.62}
        remains.setColorAt(piece.i,new T.Color(k%3===0?0xa19888:0x8d5844))
        if(live)falling.push(piece)
        fallPiece(piece,live?0:piece.duration)
      }
      changed(remains.instanceMatrix,remains.count-fragments,fragments)
      changed(remains.instanceColor,remains.count-fragments,fragments)
    },
    update(dt,time,camera){
      rainTime.value=time
      weather(time)
      landmark?.update(time,dt)
      if(dt>0)for(let i=loosening.length-1;i>=0;i--){
        const p=loosening[i],u=Math.min(1,(p.age+=dt)/p.duration)
        if(u===1){
          p.mesh.setMatrixAt(p.index,hidden);loosening.splice(i,1)
        }else{
          dummy.position.copy(p.pos);dummy.position.y*=1-u*u
          dummy.quaternion.copy(p.rot);dummy.rotateZ(p.tilt*u);dummy.rotateX(.46*u)
          dummy.scale.copy(p.scale).multiplyScalar(1-u*u)
          dummy.scale.y*=1-u;dummy.updateMatrix()
          p.mesh.setMatrixAt(p.index,dummy.matrix)
        }
        changed(p.mesh.instanceMatrix,p.index)
      }
      if(dt>0&&falling.length){
        for(let i=falling.length-1;i>=0;i--){
          const p=falling[i]
          p.age+=dt;fallPiece(p,p.age)
          if(mobile)remains.instanceMatrix.addUpdateRange(p.i*16,16)
          if(p.age>=p.duration)falling.splice(i,1)
        }
        remains.instanceMatrix.needsUpdate=true
      }
      for(const fire of flames){
        const pulse=Math.sin(time*11+fire.position.x)+Math.cos(time*23+fire.position.z)
        fire.material.opacity=.23+pulse*.036;fire.scale.set(9,6+pulse,1)
      }
      for(const {puff,x,y,z,phase,curb} of smoke){
        if(curb){
          const t=(time*.31+phase)%1
          puff.position.set(x+.93*t*t+.13*Math.sin(9*t+phase),y+t*2.26,z+.17*Math.cos(phase*9+t*5))
          puff.scale.set(.45+t*1.51,.51+t*1.29,1);puff.material.opacity=.32*(1-t)
          continue
        }
        const u=(time*.054+phase)%1
        puff.position.set(x+20*u+Math.sin(u*18)*1.6,y+u*48,z+Math.sin(phase*18)*2)
        puff.scale.setScalar(9+u*19);puff.material.opacity=(foundry?.61:.36)*(1-u)
      }
      if(storm){
        storm.position.copy(camera.position)
        const dx=dt*(tunnel?.21:dunes?14:snow?1.1:-8.25),dy=-dt*(tunnel?.08:dunes?.8:snow?2:25)
        if(mobile){
          travel.x=(travel.x+dx)%54
          travel.y=(travel.y+dy)%26
          return
        }
        const pos=storm.geometry.attributes.position,a=pos.array
        for(let k=0;k<a.length;k+=6){
          let x=dx,y=dy
          if(a[k]+x>27)x-=54
          if(a[k]+x<-27)x+=54
          if(a[k+1]+y<-10)y+=26
          a[k]+=x;a[k+3]+=x;a[k+1]+=y;a[k+4]+=y
        }
        pos.needsUpdate=true
      }
    },
    dispose(keepScene=false){
      if(!keepScene)scene.remove(root)
      const resources=new Set([skyMap,backdrop,debris,vault,glowMap,noise,asphalt,grainMap,reliefMap,drift,district,glass,litter,bastion,masonry,steel,foliage,standard,dock,tuft,lamp,halo,contact,glow,granite,splash,pavement,mirrorShader])
      if(mobile){
        for(const tex of uploaded)resources.add(tex)
        if(!keepScene)uploaded.clear()
      }
      root.traverse(obj=>{
        if(obj.isInstancedMesh)obj.dispose()
        if(obj.geometry&&!obj.isSprite)resources.add(obj.geometry)
        if(obj.material)resources.add(obj.material)
      })
      for(const res of resources) {
        if(res?.map)resources.add(res.map)
        res?.dispose()
      }
      mirror?.getRenderTarget().dispose()
      key.shadow.dispose()
      scene.environment?.dispose()
      if(keepScene)return
      scene.environment=null
      scene.background=null;scene.fog=null
      parts.clear();batches.clear()
    },
  }
}
