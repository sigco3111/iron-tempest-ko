import * as T from 'three'

// The static spans and each moving assembly have independent instance batches.
export function buildLandmark({root,theme,grid,cell,high,region,plateMap,standard,lamp,glow,cube,pole,upright}){
  const pi=Math.PI,side=grid.length,targets={
    port:[27,9],city:[-36,9],dunes:[12,-18],forest:[36,9],snow:[-36,0],foundry:[36,0]
  }
  const fixed=new T.Group(),movements=[],batches=new Map(),supports=new Set()
  root.add(fixed);fixed.name='landmark-'+theme
  function support(wantX,wantZ,exclude){
    let best=Infinity,site
    for(let r=0;r<side;r++)for(let c=0;c<side;c++){
      const type=grid[r][c]
      if(type!=='S'&&type!=='B')continue
      const x=(c-(side-1)/2)*cell,z=(r-(side-1)/2)*cell
      if(exclude&&Math.hypot(x-exclude.x,z-exclude.z)<17)continue
      const score=Math.hypot(x-wantX,z-wantZ)+(type==='B'?9:0)+(Math.abs(x)<5?15:0)
      if(score<best){best=score;site={x,z,r,c,type}}
    }
    if(site?.type==='B'){
      // A narrow pylon sits entirely on the inner rear quadrant. Remove the span with that footing.
      const q=site.x>0?0:1
      supports.add((site.r*side+site.c)*4+q)
      site.x+=(q?.25:-.25)*cell;site.z-=.25*cell
    }
    return site
  }
  const site=theme==='tunnel'?{x:11,z:1}:support(...targets[theme])
  if(!site)return
  const {x:X,z:Z}=site
  fixed.position.set(X,0,Z)
  const black=0x19242b,iron=0x364049,oxide=0x753d2a,brass=0xb77931,wood=0x67452b
  const skin=new T.MeshStandardMaterial({map:plateMap,bumpMap:plateMap,bumpScale:.074,roughness:.68,metalness:.12})
  const tiles=new Map(),up=new T.Vector3(0,1,0),dummy=new T.Object3D()
  let parent=fixed
  function part(geo,mat,color,x,y,z,w,h,d,rotation=0){
    const key=parent.id+':'+geo.id+':'+mat.id
    if(!batches.has(key))batches.set(key,{geo,mat,parent,list:[]})
    dummy.position.set(x,y,z);dummy.scale.set(w,h,d)
    if(typeof rotation==='number')dummy.rotation.set(0,rotation,0)
    else dummy.quaternion.setFromUnitVectors(up,rotation)
    dummy.updateMatrix();batches.get(key).list.push([dummy.matrix.clone(),color])
  }
  function box(x,y,z,w,h,d,col=iron,tile=-1,angle=0){
    if(tile===-1){part(cube,standard,col,x,y,z,w,h,d,angle);return}
    if(!tiles.has(tile))tiles.set(tile,region(cube.clone(),(tile%3+.012)/3,(2-Math.floor(tile/3)+.012)/3,.976/3,.976/3))
    part(tiles.get(tile),skin,col,x,y,z,w,h,d,angle)
  }
  function bar(x,y,z,u,v,w,r,col=iron,round=false){
    const dir=new T.Vector3(u-x,v-y,w-z),len=dir.length()
    part(round?pole:cube,standard,col,(x+u)/2,(y+v)/2,(z+w)/2,r,len,r,dir.normalize())
  }
  function rope(x,y,z,u,v,w,sag,r=.063,col=black){
    const n=high?14:8
    for(let i=0;i<n;i++){
      const a=i/n,b=(i+1)/n
      bar(x+(u-x)*a,y+(v-y)*a-4*sag*a*(1-a),z+(w-z)*a,
        x+(u-x)*b,y+(v-y)*b-4*sag*b*(1-b),z+(w-z)*b,r,col)
    }
  }
  function light(x,y,z,col=0xffcd87,w=.52){
    part(cube,lamp,col,x,y,z,w,.16,.21)
    part(upright,glow,col,x,y,z+.15,w*6.6,2.5,1)
  }
  function assemble(x,y,z,update,draw){
    parent=new T.Group();fixed.add(parent);parent.position.set(x,y,z)
    draw();const group=parent
    movements.push(t=>update(group,t));parent=fixed
  }
  function tower(x,z,h,w,col){
    for(const a of [-1,1])for(const b of [-1,1]){
      box(x+a*w,(h+4)/2,z+b*w,.35,h-4,.35,col)
      for(let y=5;y<h-1;y+=4){
        const top=Math.min(y+4,h)
        if(a===1)bar(x-w,y,z+b*w,x+w,top,z+b*w,.175,col)
        if(b===1)bar(x+a*w,y,z-w,x+a*w,top,z+w,.175,col)
        if(a===1)box(x,y,z+b*w,w*2,.19,.19,col)
      }
    }
    box(x,h,z,w*2+.93,.45,w*2+.93,col)
  }
  if(theme==='port'){
    tower(0,0,19,1.76,oxide)
    box(0,13.2,0,2.5,12.3,2.44,0xdec9ae,2)
    for(const s of [-1,1]){
      bar(s*1.7,17,0,0,24.8,0,.46,oxide)
      bar(0,24.8,s*1.09,-17.8,21,s*1.09,.092,black)
      bar(0,24.8,s*1.09,6.3,21,s*1.09,.092,black)
      for(const y of [18.52,20.95])box(-6,y,s*1.23,25.9,.29,.27,oxide)
      for(let i=0;i<13;i++)bar(-19+i*2,18.52+(i%2)*2.43,s*1.23,-17+i*2,20.95-(i%2)*2.43,s*1.23,.193,iron)
      rope(-18.8,18.47,s*1.08,-2,18.47,s*1.08,1.25,.068)
      for(const x of [-17,-10])bar(x,18.4,s*1.02,x,14.91,s*1.02,.073,black)
      box(-13.5,18.38,s*1.12,7.74,.43,.48,brass)
    }
    box(0,24.68,0,1.21,.41,2.58,black)
    box(4.41,19.67,0,4.2,2.41,3.22,0xb9c1c2,2)
    box(-13.5,13.5,0,8.63,2.77,2.74,0xdae3ea,1)
    for(const s of [-1,1]){
      box(-13.5+s*4.34,13.5,0,.12,2.75,2.77,0xe8ddc9,0)
      for(const y of [12.13,14.9])box(-13.5,y,s*1.39,8.88,.145,.15,black)
      box(-13.5,15.02,s*1.1,7.89,.2,.22,brass)
    }
    for(let i=0;i<=9;i++)box(-18.8+i*2.67,21.43,1.26,.064,.99,.064)
    box(-6.74,21.91,1.26,24.18,.067,.067)
    light(-18.81,18.58,1.43);light(-1.14,18.52,1.46);light(0,25,0,0xff593a,.22)
  }
  if(theme==='city'){
    // A sheared viaduct with exposed longitudinal reinforcement and a hanging utility run.
    box(0,12.8,0,3.41,17.9,3.47,0xbeb6a7,3)
    for(const s of [-1,1])bar(0,15.3,0,4.45*s,20.75,0,1.26,0x77736a)
    box(0,20.91,0,11.41,1.42,4.92,0xbcb6b2,3)
    for(let i=0;i<6;i++){
      const x=-13.21+i*4.82
      box(x,22.4,0,4.86,1.48,7.65,0xe0dace,3)
      for(const s of [-1,1]){
        box(x,21.53,s*2.67,4.83,.6,.57,0x635b51)
        box(x,23.48,s*3.59,4.73,.75,.48,0xc7beb2,3)
        bar(x-2.23,23.76,s*3.59,x-2.23,24.57,s*3.59,.093)
        bar(x-2.23,24.57,s*3.59,x+2.6,24.57,s*3.59,.091)
      }
    }
    for(let i=0;i<11;i++){
      const z=i*.69-3.46,len=1.3+1.28*Math.sin(i*1.13)
      box(13.3+len*.5,22.4,z,len+.32,1.21,.69,0xaa9a8b,3)
      bar(13.27+len,22.57,z,15.77+len,21.8+Math.sin(i),z+.14,.076,oxide)
      bar(15.77+len,21.8+Math.sin(i),z+.14,16.2+len,20.9+Math.sin(i),z+.3,.069,oxide)
    }
    for(const s of [-1,1])rope(-14.5,21.72,s*3.2,12.5,21.77,s*3.28,5.38+s,.11)
    bar(7,23,3.3,8.4,28.46,3.3,.18)
    bar(8.4,28.46,3.3,10.7,28.19,3.3,.13);light(10.67,28.08,3.3)
  }
  if(theme==='dunes'){
    // A walking beam pivots over the well, with its rod constrained to the guide.
    tower(0,0,8.6,1.62,iron)
    box(1.9,8.46,0,11.7,.79,4.13,0xdec5a1,5)
    box(4.85,10,0,3.25,2.47,2.37,0xbbb18c,2)
    for(const z of [-1.19,1.19]){
      for(const x of [-1.12,5.04])bar(x,8.71,z,1.9,16.15,z,.47,oxide)
      bar(-.08,11.12,z,3.99,11.12,z,.26)
      bar(.87,13.61,z,2.93,13.61,z,.26)
      bar(-3.3,8.9,z,-3.3,10.48,z,.23,black)
    }
    bar(1.9,16.13,-1.78,1.9,16.13,1.78,1.19,iron,true)
    box(-3.3,10.43,0,.94,.55,2.67,brass)
    const tilt=t=>.208*Math.sin(t*1.38)
    assemble(1.9,16.13,0,(g,t)=>g.rotation.z=tilt(t),()=>{
      box(.39,0,0,11.52,1.07,1.88,0xc59867,2)
      for(const z of [-1,1]){
        for(const y of [-.51,.51])box(.3,y,z,11.84,.16,.19,oxide)
        for(let j=-4;j<6;j++)box(j,0,z,.085,1.03,.122,iron)
        for(let i=0;i<7;i++){
          const a=.119*i-.36,b=a+.119
          bar(-5.54*Math.cos(a),5.54*Math.sin(a),z,-5.54*Math.cos(b),5.54*Math.sin(b),z,.36,brass)
        }
        bar(-5.26,1.78,z,-3.94,.38,z,.23,oxide)
        bar(-5.26,-1.78,z,-3.94,-.38,z,.23,oxide)
      }
      box(5.49,0,0,1.35,1.74,2.39,0x776451,6)
    })
    assemble(-3.32,0,0,(g,t)=>g.position.y=-5.23*Math.sin(tilt(t)),()=>{
      bar(0,9.2,0,0,16.48,0,.176,0xadb3af,true)
      box(0,13.13,0,.4,.37,1.75,black)
      for(const z of [-.85,.85])bar(0,13.13,z,0,16.27,z,.082)
    })
    for(const z of [-1.47,1.47]){
      assemble(6.54,10.3,z,(g,t)=>g.rotation.z=1.38*t,()=>{
        bar(0,0,-.17,0,0,.17,2.71,oxide,true)
        bar(0,0,-.23,0,0,.23,.65,black,true)
        box(0,-.75,0,1.57,.76,.51,brass)
      })
      assemble(6.54,10.3,z,(g,t)=>{
        const a=tilt(t),b=t*1.38,x=6.54+1.03*Math.cos(b),y=10.3+1.03*Math.sin(b)
        const dx=1.9+4.64*Math.cos(a)-x,dy=16.13+4.64*Math.sin(a)-y
        g.position.set(x,y,z);g.rotation.z=-Math.atan2(dx,dy);g.scale.y=Math.hypot(dx,dy)
      },()=>box(0,.5,0,.25,1,.22,black))
    }
    light(7.46,8.87,1.93)
  }
  if(theme==='forest'||theme==='snow'){
    const snow=theme==='snow',second=support(snow?34:-19,snow?-11:-16,site)
    if(!second)return
    const dx=second.x-X,dz=second.z-Z,len=Math.hypot(dx,dz)
    const h=snow?22:15.6,material=snow?iron:wood
    for(const [x,z] of [[0,0],[dx,dz]]){
      tower(x,z,h,1.71,material)
      if(snow){
        box(x,h+.21,z,6,.57,4.39,0xc3d3db)
        box(x,h-.53,z,4.79,1.17,4.72,0xba8f6e,2)
        for(let k of [-1,1]){
          bar(x+k*1.44,h-3.29,z,x+k*2.89,h,z,.28,oxide)
          bar(x+k*1.94,h+.78,z-1.66,x+k*1.94,h+.78,z+1.66,.85,black,true)
        }
      }else{
        for(let k of [-1,1])bar(x,h-4,z,x+k*3.36,h,z,.31,wood)
        box(x,h+.16,z,7.35,.37,6.52,0xdbc5a1,4)
        box(x,h+1.21,z,4.67,2.2,4.85,0xe4d1b1,4)
        box(x,h+2.92,z,4.51,1.12,4.71,0x263438)
        for(let k of [-1,1])for(let j=-2;j<=2;j++){
          box(x+j*1.11,h+2.94,z+k*2.39,.13,1.68,.15,wood)
          box(x+k*2.27,h+2.94,z+j*1.13,.15,1.68,.13,wood)
        }
        box(x,h+3.68,z,6.73,.3,6.14,0x39443c)
        const cap=new T.ConeGeometry(4.73,2.1,4)
        part(cap,standard,0x414a38,x,h+4.84,z,1,1,1,pi/4)
        bar(x,h+4,z,x,h+8.34,z,.099,iron)
        light(x,h+8.36,z,0xff744a,.19)
        for(let k of [-1,1]){
          bar(x-3.51,h+1.37,z+k*3.08,x+3.51,h+1.37,z+k*3.08,.11,wood)
          for(let j=-3;j<=3;j++)box(x+j*1.14,h+.84,z+k*3.08,.114,1.11,.114,wood)
        }
      }
    }
    const yaw=-Math.atan2(dz,dx),sag=snow?2.19:1.63
    const level=u=>h+(snow?1.06:.24)-4*sag*u*(1-u)
    if(snow){
      for(const z of [-.76,.76])rope(0,h+1.06,z,dx,h+1.06,dz+z,sag,.094)
      assemble(0,0,0,(g,t)=>{
        const u=.5+.365*Math.sin(t*.062-1.14)
        g.position.set(u*dx,level(u),u*dz);g.rotation.set(0,yaw,.018*Math.sin(t*1.33),'YXZ')
      },()=>{
        box(0,-.07,0,2.28,.36,1.91,black)
        for(const x of [-.91,.91])bar(x,-.18,0,0,-1.97,0,.2,iron)
        box(0,-3.65,0,4.84,3.25,2.85,0xe8ecee,8)
        box(0,-1.94,0,5.11,.26,3.13,0xe4eeee)
        box(0,-5.22,0,4.99,.34,2.97,0x9b3825)
        for(const z of [-1.44,1.44]){
          for(let i=-2;i<=2;i++)box(i*1.175,-3.6,z,.093,3.02,.11,iron)
          box(0,-4.15,z,4.94,.12,.12,0xb66d38)
        }
        light(-1.78,-4.74,1.52,0xffca77,.26)
      })
    }else{
      const n=Math.ceil(len/(high?.54:.95))
      for(let i=0;i<n;i++){
        const u=(i+.5)/n
        box(dx*u,level(u),dz*u,len/n*.962,.2,2.29,i%2?0xbfaa8b:0xd3b692,4,yaw)
      }
      for(let s of [-1,1]){
        const x=-dz/len*s,z=dx/len*s
        rope(x,h+.14,z,dx+x,h+.14,dz+z,sag,.19,wood)
        rope(x,h+1.56,z,dx+x,h+1.56,dz+z,sag,.084,wood)
        rope(x,h+3.52,z,dx+x,h+3.52,dz+z,2.82,.11,black)
        for(let k=0;k<=16;k++){
          const u=k/16
          bar(dx*u+x,level(u),dz*u+z,dx*u+x,h+3.52-11.28*u*(1-u),dz*u+z,.079,wood)
        }
      }
    }
  }
  let surge=0
  if(theme==='foundry'){
    const lining=region(new T.CylinderGeometry(.39,.5,1,high?24:14),.012,.009,.31,.314)
    const heat=new T.MeshBasicMaterial({color:new T.Color(4.9,1.24,.15),fog:false})
    const clock={value:0}
    heat.onBeforeCompile=shader=>{
      shader.uniforms.flowTime=clock
      shader.vertexShader='uniform float flowTime;varying vec2 flowUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        flowUV=uv;
        transformed.xz*=.92+.08*sin(uv.y*21.+flowTime*13.);
      `)
      shader.fragmentShader='varying vec2 flowUV;uniform float flowTime;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        float f=.5+.5*sin(38.*flowUV.x+4.*sin(flowUV.y*9.+flowTime*6.)+flowTime);
        outgoingLight*=mix(vec3(.71,.28,.1),vec3(1.26,1.18,.87),f);
        #include <opaque_fragment>
      `)
    }
    movements.push(t=>{clock.value=t;heat.color.setRGB(4.9+6*surge,1.24+1.62*surge,.15+.34*surge)})
    tower(0,0,12,1.68,iron)
    part(lining,skin,0xd2b8a4,0,18.4,0,10.2,17.4,10.2)
    for(let y of [10,12.9,16.76,21.3,25.47,27.13]){
      const d=10.63-(y-10)*.124
      part(pole,standard,iron,0,y,0,d,.43,d)
      if(y===16.76||y===25.47){
        part(pole,standard,0x534538,0,y-.32,0,d+2,.24,d+2)
        for(let i=0;i<20;i++){
          const a=i*pi*.1,b=a+pi*.1,r=(d+1.95)*.5,x=r*Math.cos(a),z=r*Math.sin(a)
          bar(x,y-.27,z,x,y+.93,z,.091,oxide)
          bar(x,y+.93,z,r*Math.cos(b),y+.93,r*Math.sin(b),.1,brass)
          if(i%4===1)light(x,y-.61,z,0xff9d47,.28)
        }
      }
    }
    for(const z of [-1.21,1.21]){
      bar(0,26,z,0,29.2,z,1.56,iron,true)
      bar(0,29,z,-9.9,24,z,1.51,0x58392d,true)
      bar(-9.9,24.4,z,-9.9,12.2,z,1.54,iron,true)
      bar(-10,12.34,z,-2.4,12.34,z,1.48,oxide,true)
      for(let i=0;i<5;i++)bar(-9.9,13+i*2.5,z,-9.9,13.32+i*2.5,z,1.76,oxide,true)
      bar(-10.18,10.42,z,0,6.11,z,.52,iron)
    }
    box(-6.08,10.67,0,13.22,.76,5.35,0xbca492,6)
    box(-6.93,17.87,2.75,6.72,.81,1.87,0x8e8274,6)
    bar(-10.08,10.97,2.75,-10.08,12.39,2.75,3.73,iron,true)
    part(pole,heat,0xffb965,-10.08,12.42,2.75,3.26,.19,3.26)
    part(pole,heat,0xffd77d,-10.08,15.08,2.75,.83,5.35,.91)
    const poolGlow=glow.clone();poolGlow.opacity=.59
    part(upright,poolGlow,0xff570f,-10.08,13.04,3.62,17,12,1)
    if(high){
      const fire=new T.PointLight(0xff6d23,132,12,1.72)
      fire.position.set(-10.08,13.47,3.75);fixed.add(fire)
      movements.push(t=>{fire.intensity=140+375*surge+19*Math.sin(t*8.21)+13*Math.sin(t*16.4)})
    }
  }
  if(theme==='tunnel'){
    // The roof, rather than any removable wall, carries the ventilation gantry.
    const rim=new T.TorusGeometry(3.83,.29,8,high?44:25)
    const blade=new T.BoxGeometry(1.04,2.94,.17).translate(0,2.02,0)
    for(let i=0;i<blade.attributes.position.count;i++){
      const p=blade.attributes.position,y=p.getY(i)
      p.setXYZ(i,p.getX(i)*(.38+.27*y)+.057*y*y,y,p.getZ(i)+.38*p.getX(i))
    }
    blade.computeVertexNormals()
    for(let x of [-22,0]){
      box(x,16.17,0,9.49,9.36,2.56,0xc3c8c7,7)
      for(let s of [-1,1]){
        part(rim,standard,0x746552,x,16.17,s*1.52,1,1,1)
        box(x+s*4.47,18.14,0,.48,13.57,3.22,iron)
        bar(x+s*4.47,18.32,1.31,x+s*8.1,23.43,1.31,.31,iron)
        light(x+s*3.48,20.73,1.62,0xffb15c,.49)
        assemble(x,16.17,s*1.53,(g,t)=>{g.rotation.z=t*(x?1.68:-1.44)},()=>{
          for(let i=0;i<7;i++){
            const a=2*pi*i/7
            part(blade,standard,0x85929a,0,0,0,1,1,1,new T.Vector3(-Math.sin(a),Math.cos(a),0))
          }
          bar(0,0,-.44,0,0,.44,1.39,0x97542e,true)
        })
      }
    }
    box(-11,11.52,1.87,36.21,.41,3.76,0xc4baaa,6)
    for(let i=0;i<=18;i++){
      const x=-29+i*2
      box(x,12.27,3.77,.088,1.21,.088,brass)
      if(i%4===0)bar(x,11.45,1.58,x,24.42,1.58,.21,iron)
      if(i%3===0)light(x,11.2,3.61,i%2?0xffb458:0x90d6ff,1.16)
    }
    for(let y of [12.31,12.88])box(-11,y,3.77,36.08,.083,.083,brass)
    for(let z of [-1.57,1.57])bar(-29,21.44,z,7,21.44,z,.72,oxide,true)
    rope(-19,21,1.88,-3,21,1.88,3.22,.106)
  }
  for(const {geo,mat,parent:group,list} of batches.values()){
    const mesh=new T.InstancedMesh(geo,mat,list.length)
    list.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,new T.Color(color))})
    mesh.castShadow=mat!==lamp&&!mat.transparent;mesh.receiveShadow=mesh.castShadow
    group.add(mesh)
  }
  batches.clear()
  let collapse=-1
  return {
    restart(){
      collapse=-1;surge=0
      fixed.visible=true
      fixed.rotation.z=fixed.position.y=0
      fixed.scale.y=1
    },
    event(power){surge=power},
    breakAt(id,live){
      if(collapse>=0||!supports.has(id))return
      collapse=live?0:1
      if(!live)fixed.visible=false
    },
    update(time,dt){
      if(!fixed.visible)return
      if(collapse<0){for(const move of movements)move(time);return}
      collapse=Math.min(1,collapse+dt*1.32)
      fixed.rotation.z=.17*collapse*collapse
      fixed.position.y=-18*collapse*collapse
      fixed.scale.y=1-.72*collapse*collapse
      if(collapse===1)fixed.visible=false
    }
  }
}
