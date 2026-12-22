import * as THREE from 'three'

const { Vector3: V, Color, Group, Mesh, Object3D, MathUtils } = THREE
const sides = [-1, 1], pi = Math.PI
const steel = 0x626762, edge = 0x92948a, rubber = 0x202423, dark = 0x353b38
const glass = 0x25515b, light = 0xffdeb0, red = 0xc64828, pale = 0xc8c6ae
const cache = new Map()
let finishes,paintReady,atlasReady
export function armorReady(){return Promise.all([paintReady,atlasReady])}
// Cached prototypes can outlive the level that last displayed them. Dispose
// GPU bindings without rebuilding the shared CPU geometry or paint on restore.
export function releaseArmorGPU(){
  if(!finishes)return
  const resources=new Set(finishes)
  for(const group of cache.values())group.traverse(o=>{
    if(o.isMesh)resources.add(o.geometry)
  })
  for(const material of finishes){
    for(const value of Object.values(material))if(value?.isTexture)resources.add(value)
  }
  for(const resource of resources)resource.dispose()
}
const climate=new THREE.Vector4()

// One active battlefield. Share the coating uniforms across the gun, deck
// and exterior without cloning their geometries or switching shader programs.
export function setArmorClimate(theme,stage){
  const exposed=stage===5?1:.87
  climate.set(theme==='snow'?exposed:0,theme==='dunes'?exposed:0,
    ({port:1,tunnel:.62,forest:.43,city:.17,foundry:.23})[theme]||0,
    ({foundry:.86,tunnel:.52,city:.32,forest:.26})[theme]||0)
}

function coatedSteel(shader){
  shader.uniforms.climate={value:climate}
  shader.vertexShader='varying float roof;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\nroof=normal.y*smoothstep(.038,.11,color.r)*(1.-smoothstep(.41,.53,color.r));')
  shader.fragmentShader='uniform vec4 climate; varying float roof;\n'+shader.fragmentShader.replace('#include <metalnessmap_fragment>',`
    #include <metalnessmap_fragment>
    float upFace=smoothstep(.17,.94,roof);
    float grain=texelRoughness.b;
    float fleck=texelRoughness.a;
    float wet=climate.z*(.43+.54*upFace);
    float snow=.86*climate.x*upFace*smoothstep(.50,.73,grain+.17*(fleck-.5));
    float sand=climate.y*(.26+.74*upFace)*(.21+.72*grain);
    float oxide=smoothstep(.84,.985,fleck);
    diffuseColor.rgb*=1.-.14*wet-climate.w*(.09+.27*grain);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.175,.073,.022),oxide*.68);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.51,.343,.169),sand*.78);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.824,.899)*(.79+.33*fleck),snow);
    roughnessFactor=mix(max(.145,roughnessFactor*(1.-.34*wet)),.91,snow+sand);
    metalnessFactor*=1.-max(snow,sand);
  `)
}

// A single tile in object-space metres, shared across all paint colours.
function wetPaint() {
  const n = 1024, pixels = new Uint8Array(n * n * 4)
  let seed = 713
  const grain = new Float32Array(n*n)
  for(let i=0;i<grain.length;i++){
    seed=Math.imul(seed,16807)
    grain[i]=(seed>>>0)/4294967296-.5
  }
  // Cache two horizontal interpolation rows per octave. Keep doubles so
  // rounding follows the original bilinear evaluation right up to the byte write.
  function interpolate(row,k,j){
    const base=j*n,mask=n/k-1
    for(let i=0;i<=mask;i++){
      const a=grain[base+i],b=grain[base+((i+1)&mask)]
      for(let x=0;x<k;x++)row[i*k+x]=MathUtils.lerp(a,b,x/k)
    }
  }
  const line=()=>new Float64Array(n)
  const layers=[4,16,64,128].map(k=>{
    const below=line()
    interpolate(below,k,0)
    return {k,row:line(),below,t:0}
  })
  const [fine,medium,coarse,broad]=layers
  for(let y=0;y<n;y++){
    for(const layer of layers){
      const {k}=layer
      if(y%k===0){
        const spare=layer.row
        layer.row=layer.below
        layer.below=spare
        interpolate(spare,k,(y/k+1)%(n/k))
      }
      layer.t=(y%k)/k
    }
    paintRow(y)
  }
  // Keep the hot pixel loop separate so JavaScriptCore can optimize it on first use.
  function paintRow(y){
    const {row:a0,below:a1,t:ta}=fine,{row:b0,below:b1,t:tb}=medium
    const {row:c0,below:c1,t:tc}=coarse,{row:d0,below:d1,t:td}=broad
    for(let x=0;x<n;x++){
      const a=(1-ta)*a0[x]+ta*a1[x],b=(1-tb)*b0[x]+tb*b1[x]
      const c=(1-tc)*c0[x]+tc*c1[x],d=(1-td)*d0[x]+td*d1[x]
      const v=193+23*grain[y*n+x]+32*a+32*b+32*c
      const deposit=a*.18+b*.28+c*.57+d*.91
      const offset=4*(y*n+x)
      pixels[offset]=pixels[offset+1]=MathUtils.clamp(v,80,255)
      pixels[offset+2]=MathUtils.clamp(128+deposit*230,0,255)
      pixels[offset+3]=MathUtils.clamp(124+(v-193)*3.4,0,255)
    }
  }
  // Vary the micro-surface and roughness independently of the paint.
  const random = () => ((seed = Math.imul(seed, 16807)) >>> 0) / 4294967296
  for(let i=0;i<12700;i++){
    const x=random()*n|0,y=random()*n|0,r=.85+random()**4*3.15
    const span=Math.floor(r)
    for(let a=-span;a<=span;a++)for(let b=-span;b<=span;b++){
      const h=1-(a*a+b*b)/(r*r)
      if(h<=0)continue
      const p=((x+a+n)%n+((y+b+n)%n)*n)*4
      pixels[p]=Math.min(255,pixels[p]+Math.sqrt(h)*75)
      pixels[p+1]=84+Math.round((1-h)*60)
    }
  }
  const tile = new THREE.DataTexture(pixels,n,n)
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping
  tile.generateMipmaps = true
  tile.magFilter = THREE.LinearFilter
  tile.minFilter = THREE.LinearMipmapLinearFilter
  tile.anisotropy = 4
  tile.needsUpdate = true
  return tile
}

// Bake broad stains at the scale of an exterior plate. The first-person
// barrel keeps its own close-range paint, relief and texture density.
function fieldWear(map,stain,relief){
  const ctx=map.image.getContext('2d'),pixels=stain.data
  const out=ctx.createImageData(1024,1024),data=out.data
  for(let i=0;i<pixels.length;i+=4){
    const grain=(relief[i]-193)*1.35
    const value=(pixels[i]+2*pixels[i+1]+pixels[i+2])*.25
    const dust=Math.max(0,156-value+grain*.47)
    const luma=188+(value-128)*3.65+grain
    data[i]=luma+dust*.25
    data[i+1]=luma
    data[i+2]=luma-dust*.24
    data[i+3]=255
  }
  ctx.putImageData(out,0,0)
  let seed=1793
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  for(let i=0;i<245;i++){
    const x=random()*1024,y=random()*1024,span=4+random()**3*94
    const angle=(random()-.5)*.47+(i%5===0?1.55:0)
    const dx=Math.cos(angle),dy=Math.sin(angle)
    for(let j=0;j<span;j+=2+random()*6){
      const u=x+dx*j,v=y+dy*j+random()*1.6
      ctx.fillStyle=i%3?'#432f20a8':'#fff4dbb3'
      ctx.fillRect(u,v,1+3*random(),.65+random()*1.6)
    }
  }
  map.needsUpdate=true
}

async function weathering(map,tile,exterior) {
  const [{default:plate},{default:rust},{default:wear}]=await Promise.all([
    import('../assets/materials/metal_plate.webp'),import('../assets/materials/rusty_metal_02.webp'),
    import('../assets/armor-wear.webp')
  ])
  const images=await Promise.all([plate,rust,wear].map(src=>new THREE.ImageLoader().loadAsync(src)))
  const ctx=map.image.getContext('2d')
  ctx.globalAlpha=.44
  ctx.drawImage(images[0],0,0,1024,1024)
  ctx.globalAlpha=.17
  ctx.drawImage(images[1],0,0,1024,1024)
  ctx.globalAlpha=.77
  ctx.drawImage(images[2],0,0,1024,1024)
  // Preserve worn metal highlights and dark pits in the same UV space as the paint.
  const stain=ctx.getImageData(0,0,1024,1024),rgb=stain.data
  const relief=tile.image.data
  fieldWear(exterior,stain,relief)
  for(let i=0;i<rgb.length;i+=4){
    const value=(rgb[i]+2*rgb[i+1]+rgb[i+2])*.25
    for(let c=i;c<i+3;c++)rgb[c]=199+(rgb[c]-128)*2.1
    relief[i]=MathUtils.clamp(relief[i]+(value-128)*1.31,0,255)
    relief[i+3]=MathUtils.clamp(relief[i+3]+(128-value)*3.37,0,255)
    relief[i+1]=MathUtils.clamp(relief[i+1]-(value-128)*1.82,50,255)
  }
  ctx.putImageData(stain,0,0)
  let seed=4856
  const next=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  for(let i=0;i<320;i++){
    const x=next()*1024,y=next()*1024,angle=(next()-.5)*.54+(i%4===0?1.54:0)
    const length=next()**3*81+3
    ctx.lineWidth=.5+next()*1.8
    ctx.strokeStyle=i%3?'#493e2a9c':'#fffce8c9'
    ctx.beginPath()
    for(let j=0;j<length;j+=2){
      const u=x+j*Math.cos(angle),v=y+j*Math.sin(angle)+next()*.64
      if(!j||next()<.2)ctx.moveTo(u,v)
      else ctx.lineTo(u,v)
    }
    ctx.stroke()
  }
  tile.flipY=true
  tile.needsUpdate=true
  map.needsUpdate=true
}

function materials() {
  if (finishes) return finishes
  const tile = wetPaint()
  let map=null,exterior=null
  if(typeof document!=='undefined'){
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=1024
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='#fff'
    ctx.fillRect(0,0,1024,1024)
    map=new THREE.CanvasTexture(canvas)
    map.wrapS=map.wrapT=THREE.RepeatWrapping
    map.anisotropy=8
    exterior=new THREE.CanvasTexture(canvas.cloneNode())
    exterior.wrapS=exterior.wrapT=THREE.RepeatWrapping
    exterior.anisotropy=8
    exterior.image.getContext('2d').drawImage(canvas,0,0)
    paintReady=weathering(map,tile,exterior)
  }
  finishes = [
    new THREE.MeshStandardMaterial({vertexColors:true, map, roughnessMap:tile, roughness:.5, metalness:.38}),
    new THREE.MeshStandardMaterial({vertexColors:true, roughness:.125, metalness:.67, emissive:0x0d262d}),
    new THREE.MeshBasicMaterial({vertexColors:true}),
    new THREE.MeshStandardMaterial({vertexColors:true, roughness:.79, metalness:.08}),
    new THREE.MeshStandardMaterial({vertexColors:true, map, roughnessMap:tile, roughness:.61,
      metalness:.51, bumpMap:tile, bumpScale:.0022}),
    new THREE.MeshStandardMaterial({vertexColors:true,roughness:.105,metalness:.47}),
    new THREE.MeshStandardMaterial({vertexColors:true,color:0x756f56,roughness:.87,metalness:.02}),
    new THREE.MeshStandardMaterial({vertexColors:true,map:exterior,roughnessMap:tile,roughness:.71,
      metalness:.395,bumpMap:tile,bumpScale:.0038})
  ]
  finishes[4].onBeforeCompile=finishes[7].onBeforeCompile=coatedSteel
  // The unmanned turret sits deep in its own shadow. Lift only the existing
  // bounced light in close views, before scene fog and the common tone curve.
  const heavy=finishes[7].clone()
  finishes.push(heavy)
  heavy.roughness=.59
  heavy.metalness=.23
  heavy.onBeforeCompile=shader=>{
    coatedSteel(shader)
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`
      #include <lights_fragment_end>
      float paintLux=dot(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse,vec3(.2126,.7152,.0722));
      float bounce=(1.-smoothstep(38.,68.,length(vViewPosition)))/(1.+paintLux*48.);
      reflectedLight.indirectDiffuse*=1.+5.6*bounce;
      reflectedLight.indirectSpecular*=1.+.85*bounce;
    `)
  }
  if(typeof document!=='undefined')atlasReady=import('../assets/stowage.webp').then(async({default:src})=>{
    const atlas=await new THREE.TextureLoader().loadAsync(src)
    atlas.colorSpace=THREE.SRGBColorSpace
    atlas.anisotropy=4
    finishes[6].color.setHex(0xffffff)
    finishes[6].map=atlas
    finishes[6].needsUpdate=true
  })
  return finishes
}

// Bake rigid assemblies once. Independent parts retain their own local origins.
function assembly(key, build) {
  if (!cache.has(key)) {
    const bins = materials().map(()=>({position:[],normal:[],color:[],uv:[],index:[]}))
    // Share only within one face, preserving hard edges and atlas seams.
    function quad(bin){
      const i=bin.position.length/3
      bin.index.push(i,i+1,i+2,i,i+2,i+3)
    }
    const heavy=key.endsWith('t14')||key==='tubefalse'+fleet.t14[0]
    const exterior=heavy||key==='bodym1'||key==='towerm1'||key==='wheelsm1'||key==='shoesm1'
    const finish = heavy?8:exterior?7:key==='deck'||key.startsWith('tubetrue')?4:0
    const paint = new Color()
    function face(c,a,b,d,e,startNormal,endNormal,arc) {
      const bin = bins[c===glass ? (key==='deck'?5:1) : c===light || c===red ? 2 : c===rubber ? 3 : finish]
      const n = new V().subVectors(b,a).cross(new V().subVectors(d,a)).normalize()
      const u = Math.abs(n.x) > Math.abs(n.z) ? 'z' : 'x'
      const v = Math.abs(n.y) > .72 ? 'z' : 'y'
      paint.setHex(c)
      if(e)quad(bin)
      else{
        const i=bin.position.length/3
        bin.index.push(i,i+1,i+2)
      }
      for (const p of e ? [a,b,d,e] : [a,b,d]) {
        bin.position.push(p.x,p.y,p.z)
        const normal=startNormal ? (p===a||p===e?startNormal:endNormal) : n
        bin.normal.push(normal.x,normal.y,normal.z)
        const grime=key==='bodym1'?MathUtils.clamp((1.22-p.y)*.41,0,.36):0
        bin.color.push(paint.r*(1-grime*.58),paint.g*(1-grime*.81),paint.b*(1-grime))
        if(arc)bin.uv.push(p===a||p===e?arc[0]:arc[1],p.z*.94)
        else if(exterior)bin.uv.push(p[v==='z'?'x':u]*.386+p.y*.018,p[v]*.41+p.x*.046)
        else bin.uv.push(p[v==='z'?'x':u]*.84,p[v]*.84)
      }
    }
    function shell(c,levels) {
      const rings=levels.map(([y,w,l,cut,x=0,z=0])=>{
        const a=w/2,b=l/2,h=Math.min(cut,a*.97,b*.97)
        return [[-a+h,-b],[-a,-b+h],[-a,b-h],[-a+h,b],[a-h,b],[a,b-h],[a,-b+h],[a-h,-b]].map(([u,v])=>new V(x+u,y,z+v))
      })
      const last=rings.at(-1)
      for(let i=0;i<8;i++) {
        const j=(i+1)%8
        for(let k=1;k<rings.length;k++)
          face(c,rings[k-1][i],rings[k-1][j],rings[k][j],rings[k][i])
        if(i>0 && i<7) {
          face(c,last[0],last[i],last[j])
          face(c,rings[0][0],rings[0][j],rings[0][i])
        }
      }
    }
    function box(c,x,y,z,w,h,l,rx=0,ry=0,rz=0) {
      const rot = new THREE.Euler(rx,ry,rz)
      const p = Array.from({length:8},(_,i)=>new V((i&1?.5:-.5)*w,(i&2?.5:-.5)*h,(i&4?.5:-.5)*l).applyEuler(rot).add(new V(x,y,z)))
      for(const [a,b,d,e] of [[0,2,3,1],[4,5,7,6],[0,4,6,2],[1,3,7,5],[0,1,5,4],[2,6,7,3]]) face(c,p[a],p[b],p[d],p[e])
    }
    function rod(c,from,to,r,t=r,count=12) {
      const a=new V(...from), b=new V(...to), axis=b.clone().sub(a).normalize()
      const u=new V(0,1,0)
      if(Math.abs(axis.y)>.95) u.set(0,0,1)
      u.cross(axis).normalize()
      const v=axis.clone().cross(u)
      let p=a.clone().addScaledVector(u,r),q=b.clone().addScaledVector(u,t)
      // Smooth the curved tube only. End caps, hex heads and armour keep their edges.
      const smooth=finish===4&&count>=24
      const slope=(r-t)/a.distanceTo(b)
      const sideNormal=radial=>radial.clone().addScaledVector(axis,slope).normalize()
      let previous=smooth?sideNormal(u):null
      for(let i=1;i<=count;i++) {
        const theta=2*pi*i/count
        const radial=u.clone().multiplyScalar(Math.cos(theta)).addScaledVector(v,Math.sin(theta))
        const s=a.clone().addScaledVector(radial,r), f=b.clone().addScaledVector(radial,t)
        const normal=smooth?sideNormal(radial):null
        const arc=smooth&&Math.abs(axis.z)>.99 ? [(i-1)/count,i/count] : null
        face(c,p,s,f,q,previous,normal,arc)
        previous=normal
        face(c,a,s,p)
        face(c,b,q,f)
        p=s; q=f
      }
    }
    const disc=(c,x,y,z,r,h,n=16)=>rod(c,[x,y-h/2,z],[x,y+h/2,z],r,r,n)
    // A bevelled optical block. The sloping face reflects the actual sky probe.
    function prism(x,y,z,w,h){
      const ring=(a,b,depth,tilt)=>[[-a,-b],[a,-b],[a,b],[-a,b]].map(([u,v])=>
        new V(x+u,y+v,z+depth-tilt*v))
      const base=ring(w/2,h/2,0,0)
      const front=ring(w/2-.005,h/2-.005,.015,.267)
      const colors=bins[5].color
      for(let i=0;i<4;i++){
        const j=(i+1)%4
        face(glass,base[i],base[j],front[j],front[i])
      }
      const start=colors.length
      face(glass,...front)
      for(const [i,c] of [0x101d22,0x192626,0x617b77,0x3e646b].entries())
        paint.setHex(c).toArray(colors,start+i*3)
    }
    // Rounded, slightly sagging stowage. Each face has local atlas coordinates,
    // so texture scale follows the pack rather than the armour's metre grid.
    function pack(index,x,y,z,w,h,l,roll=0) {
      const bin=bins[6],a=w/2,b=h/2,d=l/2
      const rot=new THREE.Euler(0,0,roll),centre=new V(x,y,z)
      const curve=u=>Math.sign(u)*Math.abs(u)**.42
      const point=(i,j)=>{
        const t=i*pi/8,lat=(j/8-.5)*pi,k=curve(Math.cos(lat))
        const px=curve(Math.cos(t))*k,py=curve(Math.sin(lat)),pz=curve(Math.sin(t))*k
        const sag=.075*Math.cos(4*px+index)+.033*Math.sin(13*pz+index)
        return new V(px*a,(py+sag)*b,pz*d*(1+.035*Math.sin(9*px+py))).applyEuler(rot).add(centre)
      }
      for(let i=0;i<16;i++)for(let j=0;j<8;j++){
        const p=point(i,j),q=point(i,j+1),r=point(i+1,j+1),t=point(i+1,j)
        const n=new V().subVectors(q,p).cross(new V().subVectors(t,p)).normalize()
        const side=Math.abs(n.x)>Math.abs(n.z),top=Math.abs(n.y)>.72
        const panel=top&&index>=3&&index<6?index-3:index
        quad(bin)
        for(const v of [p,q,r,t]){
          const u=side&&!top?(z-v.z)/d:(v.x-x)/a
          const f=top?(z-v.z)/d:(v.y-y)/b
          const shade=.76+.19*f
          bin.position.push(v.x,v.y,v.z)
          bin.normal.push(n.x,n.y,n.z)
          bin.color.push(shade,shade,shade)
          bin.uv.push((panel%3+.5+MathUtils.clamp(u,-1,1)*.457)/3,
            1-(Math.floor(panel/3)+.5-MathUtils.clamp(f,-1,1)*.457)/3)
        }
      }
    }
    function topPanel(index,x,y,z,w,l) {
      const bin=bins[6]
      quad(bin)
      for(const [u,v] of [[-1,-1],[-1,1],[1,1],[1,-1]]){
        bin.position.push(x+u*w/2,y,z+v*l/2)
        bin.normal.push(0,1,0)
        bin.color.push(.82,.82,.82)
        bin.uv.push((index%3+.5+u*.461)/3,1-(Math.floor(index/3)+.5+v*.461)/3)
      }
    }
    build({box,shell,rod,disc,prism,pack,topPanel})
    const group=new Group()
    bins.forEach((bin,i)=>{
      if(!bin.position.length) return
      const geo=new THREE.BufferGeometry()
      geo.setIndex(bin.index)
      for(const name of ['position','normal','color','uv'])
        geo.setAttribute(name,new THREE.Float32BufferAttribute(bin[name],name==='uv'?2:3))
      const mesh=new Mesh(geo,materials()[i])
      mesh.castShadow=mesh.receiveShadow=true
      group.add(mesh)
    })
    cache.set(key,group)
  }
  return cache.get(key).clone()
}

function cannon(near,paint) {
  return assembly('tube'+near+paint,({rod,box})=>{
    const barrel=(a,b,r,t,c)=>rod(c,[0,0,-a],[0,0,-b],r,t,near?48:16)
    barrel(0,3.75,.137,.096,dark)
    barrel(.03,.59,.212,.175,paint)
    barrel(.59,1.78,.164,.14,paint)
    barrel(1.78,1.95,.14,.181,steel)
    barrel(1.95,2.44,.182,.182,paint)
    barrel(2.44,2.55,.182,.13,dark)
    barrel(2.55,3.65,.13,.109,paint)
    barrel(3.65,3.84,.128,.125,dark)
    barrel(3.84,3.85,.084,.084,0x0c1011)
    for(const [z,r] of [[.19,.216],[.54,.196],[.66,.178],[1.31,.165],[1.74,.15],[2,.19],[2.38,.19],[2.62,.141],[3.56,.127],[3.8,.131]]) {
      barrel(z-.028,z+.028,r,r,dark)
      if(near) {
        barrel(z-.012,z+.014,r+.002,r+.002,steel)
        box(steel,.025,r,-z,.068,.027,.048)
        box(edge,.025,r+.014,-z,.034,.003,.012)
      }
    }
    box(dark,0,.143,-3.715,.095,.062,.144)
    box(glass,0,.15,-3.64,.069,.031,.009)
    if(near) {
      box(steel,-.069,.143,-1.16,.014,.016,1.09,.021)
      for(let i=0;i<6;i++) box(pale,-.076,.155,-.81-i*.024,.026,.004,.011,.02,0,.49)
      for(let i=0;i<12;i++) barrel(.04+i*.033,.061+i*.033,.242-i*.004,.231-i*.004,rubber)
    }
  })
}

function mount(root,near,paint,x,y,z) {
  const tube=cannon(near,paint), muzzle=new Object3D()
  tube.position.set(x,y,z)
  muzzle.position.z=-3.85
  tube.add(muzzle)
  root.add(tube)
  return {muzzle,kick(value){ tube.position.z=z+value*.37 }}
}

export function makeCockpit() {
  const paint=0x797e74, trim=0x505757, root=new Group()
  const deck=assembly('deck',({box,rod,disc,shell,prism})=>{
    const pin=(x,y,z,r)=>{
      disc(0x262b29,x,y+.001,z,r*1.52,.004)
      disc(steel,x,y+.004,z,r*1.21,.004)
      disc(edge,x,y+.009,z,r,.009,6)
      disc(dark,x,y+.014,z,r*.46,.002,6)
    }
    function loom(points,r){
      const curve=new THREE.CatmullRomCurve3(points.map(p=>new V(...p)))
      const path=curve.getPoints(14)
      for(let i=0;i<14;i++)
        rod(i===4||i===11?0x73694c:rubber,path[i].toArray(),path[i+1].toArray(),r,r,8)
    }
    shell(trim,[[-1.3,3.75,3.6,.54,0,-.49],[-.78,3.56,3.32,.48,0,-.46],[-.697,3.44,3.16,.5,0,-.42]])
    // Recessed cast mantlet, pleated rubber sleeve and steel retaining hoops.
    shell(dark,[[-1.21,1.03,1.32,.14,0,-1.61],[-.678,.962,1.14,.13,0,-1.57]])
    const collar=(c,z,r,len,t=r)=>rod(c,[0,-.888,-z],[0,-.888,-z-len],r,t,48)
    collar(trim,.76,.381,.59,.351)
    collar(steel,1.27,.361,.067)
    collar(dark,1.33,.358,.059)
    collar(edge,1.347,.361,.011)
    collar(paint,1.389,.347,.304,.318)
    for(let i=0;i<11;i++){
      const z=1.675+i*.059,r=.309-.0078*i
      collar(rubber,z,r,.029,r+.014)
      collar(0x444744,z+.029,r+.014,.03,r-.0078)
    }
    collar(trim,1.649,.339,.051)
    collar(edge,1.686,.34,.006)
    collar(steel,2.314,.247,.046,.234)
    collar(edge,2.32,.251,.006)
    collar(dark,1.017,.374,.135,.368)
    collar(steel,1.026,.375,.111,.371)
    collar(edge,1.03,.376,.006)
    collar(0x948b76,1.126,.373,.009)
    // Flexible seal at the breech. Preserve the measured axis and sight line.
    for(let j=0;j<5;j++){
      const z=.79+j*.042,r=.384-j*.0017
      collar(0x3b3d39,z,r,.019,r+.0065)
      collar(0x353632,z+.019,r+.0065,.023,r-.0017)
    }
    collar(0x716957,.995,.385,.018)
    collar(dark,1.14,.377,.024)
    for(const k of sides){
      const x=k*.145
      box(trim,x,-.549,-1.086,.062,.046,.146,0,0,-k*.42)
      rod(steel,[x,-.517,-1.14],[x,-.517,-1.034],.012,.012,8)
      rod(0xaf8859,[x,-.517,-1.035],[x,-.517,-1.019],.014,.014,8)
      box(0x715444,x,-.565,-1.235,.016,.023,.165,.028,0,-k*.46)
    }
    // Split clamp bridge, locking yoke and recessed fasteners.
    shell(dark,[[-.536,.207,.169,.019,0,-1.083],[-.508,.177,.144,.016,0,-1.083]])
    shell(trim,[[-.51,.172,.138,.019,0,-1.083],[-.493,.162,.127,.013,0,-1.083]])
    for(const s of sides){
      pin(s*.057,-.493,-1.083,.015)
      rod(steel,[s*.099,-.53,-1.125],[s*.167,-.562,-1.126],.01)
    }
    box(rubber,0,-.491,-1.083,.009,.003,.112)
    for(const z of [1.194,1.58]){
      const y=z>1.4?-.557:-.526
      box(0x3f4846,0,y,-z,.075,.021,.062)
      rod(steel,[-.048,y+.013,-z],[.048,y+.013,-z],.013)
    }
    for(const s of sides){
      shell(paint,[[-.685,.306,.968,.081,s*.385,-1.49],[-.584,.25,.913,.07,s*.375,-1.49],[-.556,.21,.878,.052,s*.372,-1.49]])
      const u=s*.357
      shell(rubber,[[-.558,.169,.586,.024,u,-1.391],[-.548,.169,.586,.024,u,-1.391]])
      shell(trim,[[-.549,.158,.569,.021,u,-1.391],[-.54,.158,.569,.021,u,-1.391],[-.532,.145,.556,.018,u,-1.391]])
      box(rubber,u,-.531,-1.531,.118,.004,.208)
      for(let j=0;j<8;j++)box(steel,u,-.523,-1.445-j*.024,.114,.008,.017,-.41)
      box(0x333531,u,-.531,-1.249,.11,.005,.211)
      if(s<0){
        for(let i=0;i<5;i++)box(0xba8d43,u,-.527,-1.326+i*.039,.091,.002,.017,0,.24)
      }else{
        // Stencilled vehicle number on the removable service cover.
        for(const k of sides){
          box(pale,u-.025+k*.016,-.527,-1.249,.008,.001,.112)
          box(pale,u-.025,-.527,-1.249+k*.054,.026,.001,.012)
        }
        box(pale,u+.024,-.527,-1.303,.04,.001,.013)
        box(pale,u+.031,-.527,-1.246,.009,.001,.114,0,-.158)
      }
      for(const z of [-1.388,-1.128])pin(u,-.532,z,.009)
      for(const side of sides){
        const x=u+side*.088
        box(0x3f4740,x,-.547,-1.382,.018,.016,.493)
        for(let j=0;j<6;j++){
          const len=.007+.024*(.5+.5*Math.sin(j*36+x*9))
          box(j%3?0x989481:0x735639,x,-.538,-1.58+j*.076,.005,.003,len,0,j*.092)
        }
      }
      // Retained service latch over a recessed gasket at the near end.
      box(rubber,u,-.558,-1.082,.138,.01,.055)
      box(trim,u,-.548,-1.082,.121,.014,.051)
      rod(steel,[u-.059,-.538,-1.082],[u+.059,-.538,-1.082],.011,.011,10)
      for(const k of sides)box(0x8b8675,u+.043*k,-.538,-1.08,.016,.033,.044)
      box(0x685c42,u,-.532,-1.057,.041,.012,.048,-.26)
      // Sloped cheek plate and a rubber isolation strip between castings.
      shell(dark,[[-.69,.204,.99,.04,s*.55,-1.536],[-.582,.155,.937,.052,s*.551,-1.533]])
      shell(paint,[[-.584,.149,.929,.053,s*.551,-1.533],[-.519,.103,.844,.04,s*.535,-1.536],[-.511,.09,.836,.037,s*.535,-1.536]])
      for(const z of [-1.86,-1.595,-1.32,-1.188])pin(s*.535,-.511,z,.011)
      box(0x707773,s*.503,-.512,-1.52,.004,.005,.65)
      rod(steel,[s*.235,-.577,-1.407],[s*.235,-.593,-1.639],.023)
      for(const z of [1.441,1.608]){
        box(trim,s*.235,-.57,-z,.075,.043,.03)
        disc(edge,s*.235,-.542,-z,.013,.016,6)
      }
    }
    for(const s of sides) {
      const x=s*.443
      for(let j=0;j<6;j++) {
        const z=-1.828+j*.126
        disc(dark,x,-.552,z,.029,.009)
        disc(steel,x,-.545,z,.022,.01)
        disc(edge,x,-.534,z,.016,.014,6)
        disc(trim,x,-.526,z,.007,.003,6)
      }
      for(let j=0;j<3;j++) {
        const u=s*(.76+j*.402)
        box(rubber,u,-.682,-1.26,.394,.042,1.05)
        box(paint,u,-.664,-1.26,.381,.055,1.028)
        for(const sign of sides) for(const end of sides) {
          const a=u+.15*sign,z=-1.26+end*.443
          disc(trim,a,-.632,z,.027,.012)
          disc(edge,a,-.62,z,.019,.02,6)
        }
        box(trim,u,-.643,-1.77,.315,.084,.069)
        rod(steel,[u-.13,-.589,-1.77],[u+.13,-.589,-1.77],.021)
      }
      for(let i=0;i<11;i++) box(trim,s*.787,-.628,-1.09-.043*i,.242,.024,.028,-.25)
      for(let j=0;j<2;j++) {
        const u=s*(1.22+j*.19)
        rod(trim,[u,-.64,-1.61],[u,-.53,-1.74],.019)
        rod(trim,[u,-.53,-1.74],[u,-.53,-1.99],.019)
        rod(trim,[u,-.53,-1.99],[u,-.71,-2.01],.019)
      }
    }
    // Paired safety wires around the mantlet ring and small locking tabs.
    for(const s of sides){
      const x=s*.217
      rod(0x92866e,[x,-.555,-1.446],[x,-.554,-1.605],.003,.003,6)
      for(const z of [-1.448,-1.603]){
        box(steel,x,-.55,z,.022,.009,.022)
        disc(edge,x,-.543,z,.006,.006,6)
      }
    }
    // Armoured sight head, hood, gasket and recessed coated glass.
    const x=.86
    disc(dark,x,-.594,-1.317,.342,.103,32)
    disc(trim,x,-.532,-1.317,.317,.057,32)
    shell(paint,[[-.51,.569,.5,.049,x,-1.31],[-.31,.554,.477,.062,x,-1.31],[-.26,.495,.415,.046,x,-1.31]])
    shell(dark,[[-.261,.491,.412,.042,x,-1.31],[-.253,.489,.411,.041,x,-1.31]])
    shell(0x666c65,[[-.253,.485,.406,.04,x,-1.31],[-.242,.469,.391,.036,x,-1.31]])
    shell(trim,[[-.241,.225,.229,.034,x,-1.31],[-.234,.215,.218,.029,x,-1.31]])
    for(const s of sides)pin(x+s*.075,-.234,-1.31,.014)
    for(const s of sides){
      box(dark,x+s*.159,-.241,-1.295,.053,.006,.234)
      for(let i=0;i<7;i++)
        box(steel,x+s*.159,-.235,-1.393+i*.032,.048,.01,.017,-.19)
    }
    box(steel,x,-.231,-1.31,.067,.01,.155)
    box(rubber,x,-.225,-1.31,.009,.004,.116)
    box(dark,x,-.381,-1.063,.469,.176,.039)
    box(rubber,x,-.381,-1.04,.432,.151,.021)
    prism(x,-.381,-1.029,.391,.111)
    box(trim,x,-.28,-1.085,.531,.042,.247)
    // The inboard side is exposed in the driver's view.
    box(dark,x-.278,-.388,-1.283,.019,.148,.279)
    for(const h of [-.29,-.464]){
      rod(0x514f43,[x-.287,h,-1.438],[x-.296,h,-1.085],.012,.012,8)
      for(const z of [-1.37,-1.164])box(steel,x-.294,h,z,.031,.033,.016)
    }
    box(rubber,x-.181,-.503,-1.064,.074,.065,.092)
    rod(0x766d4f,[x-.179,-.503,-1.047],[x-.179,-.503,-.988],.03,.025,8)
    loom([[x-.179,-.503,-.989],[.658,-.529,-.963],[.584,-.56,-.985],[.542,-.562,-1.131],[.532,-.561,-1.285]],.012)
    for(let i=0;i<8;i++)box(steel,x-.29,-.381,-1.401+i*.034,.023,.144,.013,-.19)
    box(steel,x-.292,-.385,-1.113,.021,.146,.05)
    for(const y of [-.334,-.437]){
      rod(dark,[x-.3,y,-1.113],[x-.307,y,-1.113],.018)
      rod(edge,[x-.307,y,-1.113],[x-.315,y,-1.113],.012,.012,6)
    }
    for(const sign of sides){
      for(let i=0;i<4;i++){
        const u=x+sign*.188,z=-1.439+i*.078
        pin(u,-.242,z,.012)
      }
      box(dark,x+sign*.152,-.381,-1.013,.013,.114,.02)
    }
    for(const s of sides) {
      box(steel,x+s*.252,-.39,-1.065,.04,.229,.124)
      rod(edge,[x+s*.25,-.441,-1.01],[x+s*.25,-.441,-.991],.017,.017,6)
    }
    for(let i=0;i<3;i++) {
      const u=-.826-i*.235,z=-1.47-i*.045
      shell(dark,[[-.649,.228,.249,.014,u,z],[-.456,.219,.228,.021,u,z]])
      box(rubber,u,-.516,z+.114,.201,.102,.016)
      prism(u,-.512,z+.123,.175,.076)
      shell(trim,[[-.466,.229,.288,.015,u,z],[-.446,.229,.288,.015,u,z],[-.434,.21,.258,.013,u,z]])
      for(const k of sides){
        box(steel,u+k*.098,-.515,z+.126,.013,.119,.036)
        pin(u+k*.073,-.434,z+.069,.009)
      }
      box(edge,u,-.448,z+.144,.186,.004,.003)
      box(0x414944,u,-.431,z-.025,.148,.008,.052)
    }
    for(let i=0;i<2;i++){
      const u=-.629-i*.034
      loom([[u,-.549,-1.49],[u,-.539,-1.34],[u,-.533,-1.143],[u-.098,-.57,-1.025],[u-.194,-.604,-.949]],.014)
    }
    loom([[.579,-.491,-1.294],[.527,-.465,-1.237],[.503,-.451,-1.153],[.55,-.465,-1.029],[.65,-.541,-.976]],.013)
    rod(0x596962,[.55,-.491,-1.294],[.604,-.491,-1.294],.028,.03,8)
    rod(steel,[.588,-.491,-1.294],[.63,-.491,-1.294],.037,.037,6)
    box(dark,-.65,-.584,-1.247,.139,.056,.073)
    for(let j=0;j<2;j++) disc(edge,-.69+.08*j,-.548,-1.247,.014,.015,6)
  })
  root.add(deck)
  const gun=mount(root,true,paint,0,-.888,-1.943)
  root.traverse(o=>{o.castShadow=false})
  let phase=0
  return {root,muzzle:gun.muzzle,update(dt,speed,recoil) {
    phase+=dt*(11+Math.abs(speed)*1.6)
    root.position.y=Math.sin(phase)*Math.min(.009,Math.abs(speed)*.0008)-.025*recoil
    gun.kick(recoil)
  }}
}

const fleet={
  m1: [0x86877c,0x5b615e,7,2.19],
  t72:[0x838971,0x616953,6,1.97],
  t80:[0x7b8679,0x535e52,6,2.04],
  t90:[0x918f71,0x5d6354,6,2.09],
  t14:[0x939b85,0x697367,7,2.23]
}

function roadWheels(type,paint,trim,r) {
  return assembly('wheels'+type,({box,rod})=>{
    for(const s of sides) {
      const rim=(c,a,b,radius,n=16)=>rod(c,[s*a,0,0],[s*b,0,0],radius,radius,n)
      rim(rubber,1.288,1.683,r)
      rim(dark,1.678,1.698,r*.89)
      rim(paint,1.695,1.712,r*.82)
      rim(trim,1.71,1.728,r*.641)
      rim(paint,1.72,1.759,r*.337,10)
      rim(steel,1.753,1.772,r*.155,8)
      if(type==='m1'){
        rim(0x474038,1.755,1.781,r*.229,12)
        rim(0x8e8977,1.781,1.802,r*.17,10)
        rim(trim,1.802,1.809,r*.113,8)
      }
      for(let j=0;j<8;j++) {
        const a=j*pi/4
        const y=Math.sin(a)*r*.491,z=Math.cos(a)*r*.491
        box(dark,s*1.732,y,z,.019,.062,.052,-a)
        if(type==='m1'){
          box(edge,s*1.75,y,z,.026,.033,.03,-a)
          box(0x393832,s*1.715,Math.sin(a+.39)*r*.733,Math.cos(a+.39)*r*.733,.02,.051,.087,-a-.39)
        }
      }
      box(pale,s*1.717,-r*.724,0,.015,.055,.032)
    }
  })
}

function chassis(type,paint,trim) {
  return assembly('body'+type,({box,disc,shell,rod})=>{
    shell(trim,[[.32,2.53,5.72,.12],[.96,2.77,7.26,.19],[1.42,2.72,6.22,.17,0,.41]])
    shell(paint,[[1.31,3.43,6.32,.26,0,.21],[1.47,3.31,5.98,.28,0,.34]])
    const slope=type==='m1'||type==='t14'?-.433:.433
    box(trim,0,1.221,-3.093,2.4,.127,1.211,slope)
    box(dark,0,.747,-3.494,2.258,.513,.112,-.59)
    for(let j=0;j<7;j++){
      const x=(j-3)*.31
      box(j%3?trim:paint,x,.749,-3.552,.295,.452,.069,-.59)
      box(steel,x,.907,-3.699,.255,.044,.054)
    }
    box(steel,0,1.024,-3.672,2.293,.042,.06)
    shell(trim,[[1.44,.884,.727,.14,0,-2.055],[1.56,.653,.609,.097,0,-2.027]])
    for(let i=-1;i<=1;i++){
      box(dark,i*.194,1.575,-2.27,.187,.124,.165)
      box(0x4a787d,i*.194,1.586,-2.357,.136,.057,.016)
    }
    for(let i=0;i<8;i++) for(let j=0;j<3;j++)
      box((i+j)%5===0 ? trim:paint,(i-3.5)*.299,1.12+j*.15,-3.45+j*.317,.284,.096,.334,slope)
    for(const s of sides) {
      const x=1.447*s
      if(type==='m1'){
        // Driver's glacis. Offset overlapping tile edges on the inclined plate.
        for(let i=0;i<3;i++){
          const z=-3.45+i*.317,y=1.12+i*.15
          for(let j=0;j<4;j++){
            const u=s*(.1495+j*.299)
            box(0x484942,u,y-.011,z-.142,.249,.022,.025,slope)
            box(steel,u,y+.079,z+.041,.112,.023,.033,slope)
          }
        }
        shell(dark,[[1.463,.462,.668,.068,s*.823,-2.119],[1.496,.432,.651,.053,s*.823,-2.119]])
        shell(paint,[[1.491,.417,.625,.059,s*.823,-2.119],[1.534,.379,.582,.045,s*.823,-2.119]])
        for(const k of sides){
          box(trim,s*.823+k*.127,1.555,-2.292,.061,.049,.161)
          disc(edge,s*.823+k*.127,1.549,-1.927,.026,.029,6)
          box(0x423d35,s*.798+k*.097,.814,-3.73,.052,.13,.072)
          rod(steel,[s*.798+k*.097,.815,-3.742],[s*.798+k*.097,.815,-3.793],.03,.03,8)
        }
        rod(steel,[s*.68,1.59,-2.303],[s*.968,1.59,-2.303],.018,.018,8)
        for(let i=0;i<4;i++)box(trim,x-.183+i*.123,.873,-3.713,.025,.35,.026,.096)
        box(0x534a3a,s*1.708,.169,0,.134,.096,5.364)
      }
      box(dark,x,.963,0,.589,.218,5.99)
      box(rubber,x,.132,0,.591,.151,5.43)
      for(const end of sides) {
        const z=end*2.983
        box(rubber,x,.457,z,.592,.157,.975,-end*.752)
        rod(dark,[x-.262,.71,z],[x+.262,.71,z],.353,.353,14)
        rod(steel,[s*1.706,.71,z],[s*1.743,.71,z],.252,.252,12)
        rod(trim,[s*1.738,.71,z],[s*1.766,.71,z],.163,.163,8)
        for(let i=0;i<6;i++){
          const y=.086+i*.124,u=end*(2.71+i*.131)
          box(steel,x,y,u,.613,.047,.111,-end*.752)
          if(type==='t14'&&end<0){
            // Split grousers and end connectors follow the front idler slope.
            for(const d of sides){
              box(0x41433f,x+d*.127,y-.022,u-.021,.229,.037,.098,.752)
              box(i%3===1?0x848376:0x706f63,x+d*.127,y-.037,u-.035,.208,.018,.033,.752,d*.19)
              box(0x77786c,x+d*.281,y-.016,u-.017,.066,.052,.142,.752)
            }
          }
        }
      }
      box(trim,x,1.204,0,.739,.208,6.946)
      box(paint,x,1.22,-3.41,.749,.128,.62,.36)
      if(type==='t14'){
        // A folded mud flap with a rolled hinge and angled, dirt-streaked ribs.
        shell(0x4e5149,[[.702,.528,.064,.031,x,-3.624],[.751,.616,.073,.029,x,-3.653],
          [1.085,.629,.078,.022,x,-3.665]])
        rod(steel,[x-.281,1.047,-3.716],[x+.281,1.047,-3.716],.025,.025,8)
        for(let i=-2;i<=2;i++){
          const u=x+i*.09
          box(0x64665c,u,.896,-3.699,.026,.244,.021,-.035,0,-s*.105)
          if(i%2===0)rod(trim,[u-.032,1.047,-3.716],[u+.032,1.047,-3.716],.033,.033,8)
        }
        box(0x393a33,x,.756,-3.691,.558,.037,.023,-.3)
      }else box(rubber,x,.873,-3.662,.628,.473,.084,.096)
      box(steel,x,1.094,-3.718,.635,.048,.046)
      for(const d of sides){
        box(trim,x+d*.25,.903,-3.704,.042,.372,.039,.096)
        box(edge,x+d*.25,1.084,-3.75,.06,.052,.026)
        rod(steel,[s*.798+d*.088,.818,-3.714],[s*.798+d*.068,.621,-3.719],.03,.033,7)
      }
      rod(steel,[s*.798-.074,.621,-3.719],[s*.798+.074,.621,-3.719],.034,.034,7)
      rod(edge,[s*.798-.132,.818,-3.714],[s*.798+.132,.818,-3.714],.036,.036,8)
      for(let i=0;i<8;i++){
        const z=(i-3.5)*.824,h=type==='t72'?.478:type==='t14'?.777:.619
        box(i===6?trim:paint,s*1.764,1.31-h/2,z,.137,h,.802)
        box(trim,s*1.837,1.253,z,.033,.062,.75)
        if(type==='t90'||type==='t80') {
          for(const k of sides) box(i%3===0?trim:paint,s*1.859,1.048,z+k*.19,.078,.32,.357,0,0,-s*.199)
        }
        for(const k of sides) box(steel,s*1.847,1.243,z+k*.294,.029,.092,.08)
        if(type==='m1'){
          const tone=[0x706f5f,0x858472,0x696f64,0x73766b][i%4]
          if(i<6){
            shell(tone,[[.722,.088,.728,.029,s*1.854,z],[.808,.133,.782,.035,s*1.862,z],
              [1.127,.126,.782,.03,s*1.861,z],[1.224,.078,.746,.026,s*1.845,z]])
            box(trim,s*1.934,.919,z,.018,.039,.68)
            box(0x514d40,s*1.877,.711,z,.074,.058,.698)
            // Short exposed edges interrupt the rubbing strip.
            for(let k=0;k<3;k++){
              const a=(i*13+k*7)%11
              box(k===1?0x887d65:0x9a9889,s*1.945,.931,z-.288+k*.2+a*.009,.005,.009,.028+a*.006)
            }
            if(i===2){
              // Readable from either side of the vehicle.
              const u=s*1.928
              for(const k of sides){
                box(pale,u,1.032,z+s*(.105+k*.056),.012,.149,.024)
                box(pale,u,1.032+k*.077,z+s*.105,.012,.022,.11)
              }
              box(pale,u,1.106,z-s*.096,.012,.022,.138)
              box(pale,u,1.03,z-s*.116,.012,.16,.025,-s*.391)
            }
          }
          for(const k of sides){
            box(dark,s*1.844,1.288,z+k*.252,.081,.084,.133)
            rod(steel,[s*1.866,1.319,z+k*.252-.071],[s*1.866,1.319,z+k*.252+.071],.028,.028,7)
            if(i<6)rod(edge,[s*1.925,1.056,z+k*.29],[s*1.946,1.056,z+k*.29],.025,.025,6)
          }
          if(i>5)box(dark,s*1.842,.803,z,.015,.064,.688)
        }
        // Fictional unit stripes on the rear skirt.
        if(i===6) {
          const marks={m1:2,t72:1,t80:2,t90:3,t14:4}[type]
          for(let j=0;j<marks;j++)
            box(type==='m1'?pale:0xc49d59,s*1.841,1.047,z-.242+j*.137,.018,.287,.076)
        }
      }
      box(dark,x,1.314,-3.562,.454,.212,.264)
      box(light,x,1.314,-3.702,.262,.104,.022)
      box(paint,x,1.431,-3.591,.489,.041,.346)
      if(type==='t14'){
        // Recessed headlamp, two sacrificial stanchions and a brow rail.
        for(const k of sides){
          const u=x+k*.192
          rod(trim,[u,1.214,-3.67],[u,1.422,-3.794],.025,.018,6)
          rod(edge,[u,1.422,-3.794],[u,1.451,-3.564],.016,.013,6)
        }
        rod(edge,[x-.204,1.422,-3.794],[x+.204,1.422,-3.794],.017,.017,8)
        box(steel,x,1.257,-3.729,.329,.02,.035)
        box(steel,x,1.309,-3.731,.019,.109,.027)
        for(let j=0;j<4;j++){
          const u=s*(.1495+j*.299)
          box(trim,u,1.1,-3.593,.268,.035,.046,slope)
          box(edge,u,1.107,-3.613,.154,.012,.018,slope)
          rod(edge,[u,.9,-3.722],[u,.9,-3.747],.026,.023,6)
        }
        // Outer glacis seam and raised access catches.
        box(trim,s*1.173,1.318,-3.087,.049,.07,1.093,slope)
        for(const k of sides)box(steel,s*.67+k*.081,1.316,-3.179,.049,.056,.143,slope)
      }
      box(dark,x,1.149,3.478,.413,.213,.174)
      for(const k of sides){
        box(steel,x+k*.148,1.309,-3.716,.024,.191,.035)
        box(red,x+k*.089,1.167,3.567,.155,.081,.042)
      }
      box(rubber,x,.811,3.393,.571,.476,.056,-.14)
      box(trim,x,1.436,2.846,.522,.164,.847)
      box(paint,x,1.551,2.846,.558,.069,.877)
      for(const k of sides)box(dark,x,1.534,2.846+k*.258,.568,.129,.061)
      box(dark,s*.649,1.047,3.624,1.126,.47,.145)
      const vents=type==='m1'?11:6
      for(let j=0;j<vents;j++)box(j%3?steel:trim,s*.646,.866+j*.414/vents,3.706,1.063,.17/vents,.089,.36)
      if(type==='m1'){
        for(const k of sides)box(trim,s*.646+k*.374,1.045,3.757,.024,.431,.046)
        box(rubber,s*1.441,.904,3.526,.461,.24,.044)
        box(trim,s*1.444,1.244,3.597,.432,.024,.165)
        for(let i=-2;i<=2;i++)box(steel,s*1.444+i*.075,1.166,3.596,.012,.133,.017)
        box(0xe2944e,s*1.653,1.17,3.578,.045,.064,.021)
        for(const k of sides)box(steel,s*1.45+k*.166,.856,3.478,.044,.39,.056,-.14)
        box(steel,s*1.45,.702,3.456,.434,.049,.044)
      }
      for(let j=0;j<4;j++){
        const u=s*(.224+j*.272)
        box(trim,u,1.364,3.595,.235,.115,.082)
        rod(edge,[u,1.365,3.63],[u,1.365,3.666],.038,.038,6)
      }
      for(let j=0;j<9;j++){
        const cable=i=>[s*(1.222-i*.135),.932-.293*Math.sin(i*pi/18),3.785]
        if(type==='m1'){
          for(let k=0;k<3;k++){
            const strand=i=>{
              const [x,y,z]=cable(i),t=k*2*pi/3+s*i*1.48
              return [x,y+.026*Math.cos(t),z+.026*Math.sin(t)]
            }
            rod(k===1?0x736b59:steel,strand(j),strand(j+1),.022,.022,6)
          }
        }else rod(steel,cable(j),cable(j+1),.033)
      }
      box(trim,s*1.194,.965,3.736,.149,.211,.12)
      rod(edge,[s*1.113,.979,3.808],[s*1.272,.979,3.808],.034)
      rod(trim,[s*.798,.818,-3.473],[s*.798,.818,-3.721],.084)
      box(dark,s*.57,1.487,2.68,.926,.042,1.151)
      const slats=type==='m1'?22:12
      for(let i=0;i<slats;i++)box(i%4?trim:steel,s*.57,1.524,2.177+i*1.092/slats,.943,.047,.588/slats,.38)
      if(type==='m1'){
        for(let j=-2;j<=2;j++)box(steel,s*.57+j*.231,1.561,2.686,.017,.028,1.135)
        for(const k of sides){
          box(trim,s*.57,1.548,2.68+k*.563,.956,.069,.043)
          box(dark,s*1.421,1.596,2.846+k*.279,.482,.038,.037)
        }
        if(s>0)shell(steel,[[1.46,.176,1.12,.025,0,2.702],[1.57,.131,1.051,.026,0,2.702]])
        for(let j=0;j<4;j++){
          const z=2.21+j*.32
          disc(dark,s*1.082,1.483,z,.039,.026,8)
          disc(edge,s*1.082,1.506,z,.025,.019,6)
        }
        for(let j=0;j<3;j++){
          const z=-2.38+j*1.78
          box(trim,s*1.571,1.46,z,.257,.086,1.58)
          for(const k of sides)box(steel,s*1.586,1.506,z+k*.604,.227,.03,.048)
        }
      }
      if(type==='t72'||type==='t80') {
        rod(trim,[s*.128,1.232,3.63],[s*1.2,1.232,3.63],.255)
        for(const k of [.314,1.021]) rod(dark,[s*k,1.232,3.63],[s*(k+.054),1.232,3.63],.264)
      }
    }
    disc(dark,0,1.505,0,1.217,.095,24)
  })
}

function expeditionTurret({shell,box,disc,rod,pack,topPanel},paint,trim) {
  // Asymmetric crew stations. The panoramic head sits ahead of the
  // commander's hatch; the loader has a low oval lid and a pintle mount.
  const lid=(x,z,r)=>{
    disc(dark,x,.408,z,r+.041,.09,24)
    disc(trim,x,.466,z,r+.025,.049,24)
    disc(rubber,x,.498,z,r,.022,24)
    disc(paint,x,.516,z,r-.019,.033,24)
    for(const s of sides){
      box(steel,x+s*.082,.556,z+.077,.029,.052,.027)
      box(trim,x+s*.151,.544,z-.22,.074,.069,.132)
      rod(steel,[x+s*.151-.055,.577,z-.216],[x+s*.151+.055,.577,z-.216],.028,.028,8)
    }
    rod(edge,[x-.102,.58,z+.077],[x+.102,.58,z+.077],.013,.013,8)
  }
  lid(-.615,.316,.321)
  lid(.527,.232,.342)
  for(let i=-3;i<=3;i++){
    const a=i*.442,x=.527+Math.sin(a)*.37,z=.232+Math.cos(a)*.37
    box(trim,x,.514,z,.155,.112,.093,0,a)
    box(glass,x+.049*Math.sin(a),.522,z+.049*Math.cos(a),.115,.045,.014,0,a)
    box(steel,x,.572,z,.154,.016,.115,0,a)
  }
  const x=.748,z=-.556
  disc(dark,x,.437,z,.31,.139,24)
  disc(paint,x,.513,z,.289,.075,24)
  disc(steel,x,.562,z,.242,.033,24)
  disc(rubber,x,.593,z,.211,.039,24)
  shell(trim,[[.61,.462,.414,.098,x,z],[.706,.524,.481,.105,x,z],[.923,.484,.482,.088,x,z-.01],[.982,.382,.411,.058,x,z-.025]])
  box(dark,x,.799,z-.24,.346,.24,.053)
  for(const k of sides){
    rod(steel,[x+k*.079,.802,z-.263],[x+k*.079,.802,z-.292],.077,.075,16)
    rod(glass,[x+k*.079,.802,z-.293],[x+k*.079,.802,z-.298],.056,.056,16)
    box(paint,x+k*.213,.805,z-.093,.042,.274,.466,.08)
  }
  box(paint,x,.948,z-.142,.464,.036,.427,.09)
  box(dark,x,.783,z+.239,.286,.146,.021)
  for(let i=0;i<5;i++)box(steel,x,.73+i*.027,z+.252,.268,.012,.034,.3)
  // Offset weapon shield, cradle, feed box, breech and ventilated shroud.
  disc(trim,-.933,.423,-.147,.24,.123,20)
  disc(dark,-.933,.509,-.147,.19,.067)
  for(const k of sides){
    box(trim,-.933+k*.096,.646,-.178,.034,.264,.199,.21)
    rod(steel,[-.933+k*.099,.717,-.192],[-.933+k*.137,.717,-.192],.055,.055,10)
    box(paint,-.933+k*.158,.768,-.398,.211,.251,.038,.2,-k*.24)
  }
  box(dark,-.933,.744,-.193,.13,.135,.637)
  box(steel,-.933,.821,-.235,.095,.037,.368)
  box(trim,-1.151,.672,-.153,.204,.256,.334)
  box(paint,-1.151,.801,-.153,.228,.031,.357)
  box(0x96815c,-1.044,.779,-.214,.123,.045,.082)
  rod(dark,[-.933,.744,-.494],[-.933,.744,-1.504],.044,.024,12)
  for(let j=0;j<8;j++)rod(steel,[-.933,.744,-.52-j*.044],[-.933,.744,-.543-j*.044],.051,.05,8)
  rod(steel,[-.933,.744,-1.49],[-.933,.744,-1.602],.038,.035,10)
  box(dark,-.124,.393,-.687,.573,.053,.744)
  topPanel(7,-.124,.421,-.687,.514,.689)
  for(const k of sides)box(trim,-.124+k*.145,.43,-.687,.022,.02,.728)
  box(trim,.024,.436,.226,.315,.117,.53)
  topPanel(8,.024,.497,.226,.301,.516)
  // Bustle with clipped corners, shallow blast panels and a tubular rack.
  shell(trim,[[-.314,2.468,.963,.166,0,1.694],[-.112,2.873,1.159,.187,0,1.689],[.333,2.66,1.157,.144,0,1.656]])
  for(let j=-1;j<=1;j++){
    const x=j*.672
    box(dark,x,.391,1.251,.656,.038,.907)
    shell(paint,[[.402,.637,.886,.05,x,1.251],[.441,.591,.84,.044,x,1.251]])
    for(const s of sides){
      box(trim,x+s*.209,.454,1.585,.126,.03,.106)
      disc(edge,x+s*.209,.476,1.585,.025,.022,6)
      box(steel,x+s*.194,.452,.896,.114,.026,.045)
    }
  }
  box(dark,0,-.207,2.332,2.643,.071,.493)
  for(let i=0;i<10;i++)box(steel,(i-4.5)*.273,-.15,2.568,.024,.119,.021)
  for(const y of [-.124,.112,.303])rod(steel,[-1.363,y,2.574],[1.363,y,2.574],.021,.021,8)
  for(let i=-3;i<=3;i++)rod(trim,[i*.441,-.226,2.563],[i*.441,.313,2.563],.019,.019,8)
  pack(3,-.993,.081,2.352,.668,.555,.486,-.067)
  pack(4,-.372,.033,2.367,.558,.466,.45,.024)
  pack(5,.114,.089,2.369,.412,.559,.459,-.05)
  pack(2,.803,.078,2.366,.956,.514,.434,.073)
  pack(0,-.579,.417,2.065,1.226,.255,.397,-.026)
  for(const i of [-1.006,-.224]){
    box(0x463e31,i,.544,2.065,.057,.027,.331)
    box(0x463e31,i,.446,2.237,.057,.199,.029)
    box(0x917f5a,i,.469,2.254,.073,.041,.017)
  }
  for(const s of sides){
    const x=1.625*s
    for(const y of [-.139,.168,.309]){
      rod(steel,[s*1.337,y,2.573],[x,y,1.936],.021,.021,8)
      rod(steel,[x,y,1.936],[x,y,.807],.021,.021,8)
    }
    for(let i=0;i<4;i++)rod(trim,[x,-.165,.832+i*.362],[x,.313,.832+i*.362],.018,.018,7)
    pack(s<0?6:1,s*1.465,.137,1.549,.37,.569,.85,.022*s)
    pack(s<0?4:5,s*1.551,.122,.882,.334,.47,.447,-s*.06)
    for(const z of [1.312,1.771]){
      box(dark,s*1.652,.172,z,.019,.428,.052)
      box(0x4c4839,s*1.461,.416,z,.333,.03,.054)
      box(0x92866a,s*1.668,.233,z,.032,.057,.075)
    }
    const u=s*1.159
    disc(dark,u,.368,1.862,.086,.118)
    disc(steel,u,.44,1.862,.056,.041)
    for(let i=0;i<5;i++)disc(trim,u,.476+i*.021,1.862,.043-i*.003,.015,8)
    rod(dark,[u,.552,1.862],[u+s*.162,s>0?1.941:1.633,2.11],.012,.005,6)
    // Canted cheek modules and individual covers over the smoke dischargers.
    shell(paint,[[-.328,.937,1.313,.208,s*1.089,-1.06],[-.086,1.168,1.569,.224,s*1.076,-1.099],
      [.051,1.151,1.537,.217,s*1.077,-1.091],[.358,.909,1.251,.178,s*1.014,-.955]])
    // Replaceable upper facing and joint under the smoke launcher assembly.
    box(trim,s*1.07,.194,-1.765,.697,.353,.059,.667)
    box(0x807f70,s*1.07,.195,-1.793,.654,.316,.034,.667)
    box(dark,s*1.07,-.032,-1.88,.704,.038,.029)
    for(const k of sides){
      const u=s*1.07+k*.251
      box(steel,u,.094,-1.881,.086,.046,.053,.667)
      rod(edge,[u,.094,-1.886],[u,.105,-1.906],.025,.025,6)
      rod(steel,[u,.297,-1.723],[u,.312,-1.746],.022,.022,6)
    }
    box(trim,s*1.65,-.025,-1.04,.056,.202,.661)
    for(let j=0;j<3;j++){
      const z=-.47+j*.431
      shell(j===1?trim:paint,[[-.294,.275,.416,.046,s*1.571,z],[-.05,.32,.422,.047,s*1.605,z],
        [.189,.264,.412,.038,s*1.571,z],[.318,.195,.392,.039,s*1.488,z]])
      box(steel,s*1.752,-.051,z,.021,.037,.391)
      for(const k of sides)rod(edge,[s*1.698,.133,z+k*.143],[s*1.723,.133,z+k*.143],.021,.021,6)
    }
    for(let i=0;i<5;i++){
      const z=-1.053+i*.127
      rod(dark,[s*1.397,.141,z],[s*1.684,.407,z-.147],.061,.062,10)
      rod(steel,[s*1.68,.405,z-.146],[s*1.7,.427,z-.158],.067,.066,10)
    }
    for(let i=0;i<5;i++){
      const z=.056+i*.341
      disc(steel,s*1.162,.385,z,.033,.029,8)
      disc(edge,s*1.162,.408,z,.018,.017,6)
    }
    box(trim,s*1.216,.382,.375,.097,.056,.826)
    for(const z of [.134,.624]){
      rod(steel,[s*1.207,.389,z],[s*1.207,.485,z],.014,.014,7)
    }
    rod(edge,[s*1.207,.485,.134],[s*1.207,.485,.624],.014,.014,7)
  }
}

function fightingCompartment(type,paint,trim,height) {
  const usa=type==='m1', unmanned=type==='t14', cast=type==='t72'||type==='t80'
  return assembly('tower'+type,tools=>{
    const {shell,box,disc,rod}=tools
    const top=unmanned?.466:usa?.38:.345
    disc(trim,0,1.605-height,0,1.267,.15,24)
    if(cast) {
      rod(trim,[0,1.6-height,0],[0,-.036,0],1.336,1.451,24)
      rod(paint,[0,-.036,0],[0,top,0],1.453,.978,24)
      for(const s of sides) for(let i=0;i<8;i++) {
        const a=.341+i*.224
        for(let j=0;j<(type==='t80'?2:1);j++){
          const r=1.466-j*.112
          box(i%4===2?trim:paint,s*r*Math.sin(a),-.053+j*.226,-r*Math.cos(a),.312,.291,.384,.35,-s*a)
          box(steel,s*(r+.193)*Math.sin(a),-.093+j*.226,-(r+.193)*Math.cos(a),.282,.068,.024,.35,-s*a)
          if(j===0&&i<6)box(trim,s*r*Math.sin(a),.152,-r*Math.cos(a),.302,.086,.306,.54,-s*a)
        }
      }
    } else if(unmanned) {
      shell(dark,[[1.58-height,2.22,2.77,.396],[-.21,2.524,3.165,.556],[.348,1.6,2.793,.36]])
      shell(paint,[[-.29,2.694,3.314,.562],[-.071,2.71,3.358,.576],[top,1.862,2.753,.395,0,.109]])
      for(const s of sides){
        box(dark,s*1.094,.217,-.443,.067,.199,.821,0,0,s*.62)
        // Independent wedge modules on either side of the gun cradle.
        shell(trim,[[-.525,.715,1.011,.151,s*.777,-.971],[-.301,.973,1.35,.214,s*.855,-1.065]])
        shell(paint,[[-.281,.98,1.344,.199,s*.856,-1.081],[-.118,1.054,1.408,.237,s*.894,-1.105],
          [-.067,1.031,1.384,.226,s*.884,-1.103],[.39,.655,.954,.162,s*.717,-.91]])
        box(edge,s*.824,-.093,-1.811,.499,.026,.026,.24)
        box(trim,s*.819,-.209,-1.797,.612,.076,.046,.264)
        for(const k of sides){
          const u=s*(.824+k*.234)
          rod(edge,[u,-.207,-1.815],[u,-.207,-1.844],.022,.022,6)
        }
        // Tilted optical array with a hood and a narrow coated upper lip.
        box(trim,s*.776,.187,-1.6,.489,.221,.112,.728,-s*.104)
        box(dark,s*.776,.202,-1.657,.402,.148,.066,.728,-s*.104)
        box(glass,s*.776,.211,-1.685,.336,.101,.039,.728,-s*.104)
        box(0x84a4a0,s*.776,.25,-1.67,.314,.014,.019,.728,-s*.104)
        box(steel,s*.776,.292,-1.617,.49,.029,.182,.12,-s*.104)
        box(trim,s*.769,.215,-1.709,.027,.144,.032,.728,-s*.104)
        box(steel,s*.367,.016,-1.827,.046,.591,.051,.102)
        for(const k of sides)rod(edge,[s*.366,k*.215,-1.828],[s*.366,k*.215,-1.877],.029,.029,6)
      }
    } else if(usa){
      shell(trim,[[1.559-height,2.531,3.285,.396,0,.125],[-.109,3.343,3.927,.629,0,.184],
        [.021,3.338,3.973,.637,0,.188],[.342,2.885,3.474,.467,0,.239]])
      shell(paint,[[.333,2.837,3.328,.414,0,.228],[.38,2.736,3.18,.372,0,.23]])
    } else {
      const w=3.09
      shell(trim,[[1.551-height,w-.45,3.327,.422,0,.151],[-.094,w,3.949,.712,0,.187],[top,w-.461,3.361,.531,0,.277]])
      for(const s of sides){
        box(paint,s*.994,.017,-1.319,1.317,.628,.841,.314,-s*.397)
        box(trim,s*.974,.313,-1.196,1.262,.066,.737,.314,-s*.397)
        for(let i=0;i<5;i++)
          box(paint,s*(.526+i*.223),.117,-1.814+i*.091,.204,.492,.202,.53,-s*.397)
        box(paint,s*(w/2-.128),-.015,.37,.288,.585,1.836)
        for(let j=0;j<3;j++) box(trim,s*(w/2+.018),.045,-.208+j*.58,.049,.391,.531)
      }
    }
    box(dark,0,-.002,-1.366,.804,.75,.917)
    box(paint,0,-.011,-1.566,.676,.638,.797,.107)
    rod(rubber,[0,0,-1.776],[0,0,-2.073],.33,.246,16)
    if(usa){
      expeditionTurret(tools,paint,trim)
      return
    }
    const rear=cast?1.353:unmanned?1.536:2.004
    box(trim,0,-.017,rear,2.261,.562,.638)
    for(let j=0;j<5;j++) {
      box(paint,(j-2)*.445,.01,rear+.114,.428,.489,.495)
      box(dark,(j-2)*.445,.012,rear+.364,.071,.451,.014)
      box(steel,(j-2)*.445,.174,rear+.39,.134,.066,.038)
    }
    // Protective basket, segmented stowage and spring-loaded lid clamps.
    for(const y of [-.21,.128,.318])box(steel,0,y,rear+.453,2.452,.039,.036)
    for(let j=-3;j<=3;j++)box(trim,j*.398,.056,rear+.439,.038,.573,.058)
    if(!cast){
      for(let j=0;j<3;j++){
        const x=(j-1)*.582
        box(dark,x,top+.012,1.204,.567,.049,.726)
        box(paint,x,top+.044,1.204,.532,.029,.68)
        for(const k of sides)box(steel,x+k*.194,top+.067,1.405,.085,.036,.139)
      }
    }
    for(const s of sides){
      const x=s*(unmanned?1.16:1.45)
      shell(trim,[[.006,.461,.742,.042,x*.907,rear-.45],[.354,.42,.665,.045,x*.907,rear-.45]])
      box(paint,x*.907,.374,rear-.45,.459,.055,.71)
      for(const k of sides)box(dark,x*.907,.209,rear-.45+k*.215,.468,.404,.052)
      rod(steel,[x*.84,.31,rear-.095],[s*1.209,.31,rear+.455],.022,.022,6)
      if(cast){
        box(trim,s*1.244,.25,.447,.411,.289,.864,0,s*.265)
        box(paint,s*1.235,.398,.447,.425,.05,.882,0,s*.265)
      }
      for(let j=0;j<4;j++) {
        const z=-.741+.149*j
        rod(dark,[x*.93,.011,z],[x*1.139,.312,z-.135],.069)
        rod(steel,[x*1.137,.31,z-.134],[x*1.152,.332,z-.143],.074)
      }
      rod(trim,[s*.939,.216,rear],[s*1.003,.561,rear],.042,.025)
      rod(dark,[s*1.003,.555,rear],[s*1.151,s>0?1.888:1.399,rear+.233],.013,.006,5)
      if(!unmanned) {
        disc(dark,s*.565,top,.239,.404,.102)
        disc(paint,s*.565,top+.072,.239,.364,.079)
        box(steel,s*.565,top+.133,.239,.225,.067,.042)
        for(let j=0;j<5;j++){
          const a=(j-2)*.612
          box(dark,s*.565+Math.sin(a)*.333,top+.151,.239+Math.cos(a)*.333,.154,.095,.083,0,a)
          box(glass,s*.565+Math.sin(a)*.378,top+.157,.239+Math.cos(a)*.378,.115,.049,.012,0,a)
        }
      }
    }
    const sightX=unmanned?.369:.611
    disc(trim,sightX,top+.163,-.443,.262,.33,12)
    box(paint,sightX,top+.381,-.443,.456,.32,.422)
    box(dark,sightX,top+.381,-.658,.379,.239,.045)
    box(glass,sightX,top+.383,-.687,.31,.162,.023)
    box(trim,sightX,top+.554,-.461,.487,.048,.512)
    for(const s of sides){
      box(steel,sightX+s*.197,top+.395,-.675,.036,.278,.088)
      box(trim,sightX+s*.233,top+.362,-.442,.029,.153,.242)
    }
    box(steel,sightX,top+.39,-.709,.022,.191,.028)
    box(0x849b9c,sightX,top+.454,-.698,.302,.018,.008)
    if(unmanned){
      for(const s of sides){
        const x=sightX+s*.082,r=s<0?.081:.06
        rod(steel,[x,top+.38,-.698],[x,top+.38,-.737],r,r,12)
        rod(dark,[x,top+.38,-.738],[x,top+.38,-.754],r*.87,r*.87,12)
        rod(glass,[x,top+.38,-.755],[x,top+.38,-.763],r*.7,r*.64,12)
        box(0x9ab5af,x-.012,top+.401,-.766,r*.47,.011,.008)
      }
      box(trim,-.571,top+.382,.214,.149,.21,.188)
    }
    const h=top+(unmanned?.574:.374)
    disc(dark,-.571,top+.193,.237,.125,.348)
    box(trim,-.571,h,.184,.207,.187,.731)
    box(paint,-.782,h-.046,.196,.253,.312,.367)
    box(steel,-.79,h+.119,.196,.274,.042,.392)
    box(dark,-.57,h+.153,.216,.157,.126,.226)
    box(glass,-.57,h+.156,.098,.114,.073,.015)
    rod(dark,[-.571,h,-.171],[-.571,h,-1.235],.046,.029,8)
    rod(steel,[-.571,h,-1.233],[-.571,h,-1.346],.047,.047,8)
  })
}

export function makeTank(type='m1') {
  const [paint,trim,wheels,height]=fleet[type]
  const root=new Group(), turret=new Group()
  turret.position.y=height
  turret.add(fightingCompartment(type,paint,trim,height))
  root.add(chassis(type,paint,trim),turret)
  const radius=wheels===6?.423:.37
  const axles=Array.from({length:wheels},(_,i)=>{
    const axle=roadWheels(type,paint,trim,radius)
    axle.position.set(0,radius+.06,4.65*(i/(wheels-1)-.5))
    root.add(axle)
    return axle
  })
  const gun=mount(turret,false,paint,0,0,-1.928)
  const shoes=assembly(type==='m1'?'shoesm1':'shoes',({box})=>{
    for(const s of sides) for(let i=-14;i<=14;i++){
      box(steel,s*1.447,.039,i*.18,.623,.078,.136)
      if(type==='m1'){
        box(0x4e4b42,s*1.764,.077,i*.18,.052,.099,.157)
        box(0x423f36,s*1.723,.03,i*.18,.119,.06,.165)
        box(edge,s*1.792,.079,i*.18,.016,.049,.056)
      }
    }
  })
  root.add(shoes)
  const lamps=[]
  root.traverse(o=>{if(o.material===materials()[2]) lamps.push(o)})
  return {root,turret,muzzle:gun.muzzle,update(dt,speed,recoil,damage) {
    shoes.position.z=(shoes.position.z+speed*dt)%.18
    for(const axle of axles)axle.rotation.x-=speed*dt/radius
    gun.kick(recoil)
    for(const lamp of lamps) lamp.visible=damage<1
  }}
}
