import * as T from 'three'

// Only the final pass applies ACES and the display transfer function.
const vertexShader=`
  varying vec2 st;
  void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}
`
const scatter=`
  varying vec2 st;
  uniform sampler2D imageMap,depthMap;
  #include <packing>
  uniform sampler2D sunDepth;
  uniform mat4 viewToShadow;
  uniform vec3 sunDir,lightTint;
  uniform vec2 pixel,frustum;
  uniform float strength,nearClip,farClip,focal;
  float metres(float raw){
    float d=raw<.5 ? raw*2. : raw;
    return nearClip*farClip/(farClip+(nearClip-farClip)*d);
  }
  // Opposing samples cancel on sloping pavement. Reject depth discontinuities
  // beyond the local radius and samples from the other projection interval.
  float horizon(vec2 at,float raw,float z,float radius){
    float d=texture2D(depthMap,at).r;
    if((d<.5)!=(raw<.5))return 0.;
    float delta=(z-metres(d))/radius;
    return clamp(delta*4.,-1.,1.)*(1.-smoothstep(.5,1.65,abs(delta)));
  }
  void main(){
    float raw=texture2D(depthMap,st).r;
    float z=metres(raw);
    float ao=0.;
    if(z<94.){
      float radius=clamp(z*.047,.065,1.48);
      vec2 stride=pixel*clamp(focal*radius/z,3.,42.);
      vec2 ray=vec2(.971,.239);
      for(int i=0;i<6;++i){
        vec2 shift=ray*stride*(.15+.14*float(i));
        float pair=horizon(st+shift,raw,z,radius)+horizon(st-shift,raw,z,radius);
        ao+=clamp(pair-.075,0.,1.);
        ray=mat2(.362,.932,-.932,.362)*ray;
      }
      ao*=.071*(1.-smoothstep(55.,94.,z));
    }
    vec3 c=texture2D(imageMap,st).rgb;
    float brightness=max(c.r,max(c.g,c.b));
    vec3 glow=min(c,vec3(9.))*smoothstep(.69,1.72,brightness);
    // Integrate direct illumination along the visible ray, in metres.
    // Orthographic light projection makes shadow coordinates affine.
    if(strength>0. && raw>=.5 && z>2.){
      vec3 ray=vec3((st*2.-1.)*frustum,-1.);
      float len=length(ray);
      ray/=len;
      float mu=dot(ray,sunDir);
      if(mu>.18){
        float reach=min(z*len,78.);
        vec3 stride=(mat3(viewToShadow)*ray)*(reach/12.);
        float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        vec3 pos=viewToShadow[3].xyz+stride*jitter;
        float lit=0.;
        for(int i=0;i<12;i++){
          vec3 edge=min(pos,1.-pos);
          float bounds=smoothstep(0.,.035,min(edge.x,min(edge.y,edge.z)));
          float blocker=unpackRGBAToDepth(texture2D(sunDepth,pos.xy));
          lit+=bounds*step(pos.z-.00012,blocker);
          pos+=stride;
        }
        float phase=smoothstep(.18,.74,mu)*(.15+.85*pow(mu,8.));
        float density=lit/12.*(1.-exp(-.021*reach));
        glow+=lightTint*(strength*phase*density)*(1.-smoothstep(.42,1.9,brightness));
      }
    }
    gl_FragColor=vec4(glow,ao);
  }`
const blur=`
  varying vec2 st;
  uniform sampler2D inputMap;
  uniform vec2 stepUV;
  void main(){
    vec3 light=texture2D(inputMap,st).rgb*.227027;
    vec2 d=stepUV*1.384615;
    light+=(texture2D(inputMap,st+d).rgb+texture2D(inputMap,st-d).rgb)*.316216;
    d=stepUV*3.230769;
    light+=(texture2D(inputMap,st+d).rgb+texture2D(inputMap,st-d).rgb)*.070270;
    gl_FragColor=vec4(light,1.);
  }`
const finish=`
  varying vec2 st;
  uniform sampler2D imageMap,localMap,bloom,depthMap;
  uniform vec4 shock;
  uniform float pulse,lensTravel,focus,aperture,nearClip,farClip;
  uniform vec2 pixel;
  uniform float rain,clock,exposure;
  vec3 hash(vec2 p){
    vec3 q=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
    q+=dot(q,q.yzx+19.19);
    return fract((q.xxy+q.yzz)*q.zyx);
  }
  // Separate irregular droplets on the edges of the observation glass.
  vec3 bead(vec2 p,float scale){
    vec2 cell=p*scale;
    vec3 seed=hash(floor(cell));
    vec2 v=fract(cell)-.5;
    float t=fract(clock*(.065+seed.y*.064)+seed.x);
    v.x+=.63*(seed.y-.5)+.014*sin(29.*t);
    v.y+=.34*(t*t-.49)+.19*(seed.z-.5);
    v.y*=.96-.27*t;
    v/=.025+seed.z*seed.z*.078;
    float r=length(v);
    float a=smoothstep(.81,.94,seed.x)*smoothstep(0.,.12,t)*(1.-smoothstep(.74,1.,t));
    float lens=a*(1.-smoothstep(.55,1.,r));
    float rim=a*smoothstep(.55,.85,r)*(1.-smoothstep(.87,1.,r));
    return vec3(v*lens,rim*max(0.,dot(v,vec2(-.6,.8))));
  }
  // Detect contrast on a compressed luminance scale, then sample along the
  // edge. Leave flat material detail and the neighbouring depth field intact.
  float lumaOf(vec3 c){
    float l=dot(max(c,vec3(0.)),vec3(.2126,.7152,.0722));
    return sqrt(l/(1.+l));
  }
  vec3 antialias(vec2 uv){
    vec3 centre=texture2D(imageMap,uv).rgb;
    float mid=lumaOf(centre);
    float nw=lumaOf(texture2D(imageMap,uv+pixel*vec2(-1.,1.)).rgb);
    float ne=lumaOf(texture2D(imageMap,uv+pixel).rgb);
    float sw=lumaOf(texture2D(imageMap,uv-pixel).rgb);
    float se=lumaOf(texture2D(imageMap,uv+pixel*vec2(1.,-1.)).rgb);
    float lo=min(mid,min(min(nw,ne),min(sw,se)));
    float hi=max(mid,max(max(nw,ne),max(sw,se)));
    float span=hi-lo;
    if(span<max(.038,hi*.115))return centre;
    vec2 axis=vec2(nw+ne-sw-se,nw+sw-ne-se);
    float balance=min(abs(axis.x),abs(axis.y))+.055*(hi+lo)+.015;
    vec2 dir=clamp(axis/balance,vec2(-5.),vec2(5.))*pixel;
    vec3 inner=.5*(texture2D(imageMap,uv-dir/6.).rgb+texture2D(imageMap,uv+dir/6.).rgb);
    vec3 wide=.5*inner+.25*(texture2D(imageMap,uv-dir*.5).rgb+texture2D(imageMap,uv+dir*.5).rgb);
    float l=lumaOf(wide);
    return mix(centre,(l<lo||l>hi)?inner:wide,.82);
  }
  void main(){
    vec2 coord=st;
    float edge=length(st-.5);
    float rim=0.;
    if(rain>.0 && edge>.32){
      vec2 p=st*vec2(pixel.y/pixel.x,1.);
      vec3 drop=(bead(p,9.8)+bead(p+1.57,18.3))*smoothstep(.32,.5,edge);
      coord-=drop.xy*vec2(pixel.x/pixel.y,1.)*.023;
      rim=drop.z*.72;
    }
    // Only displace exposed background behind the pressure front.
    if(pulse>0.){
      vec2 delta=(coord-shock.xy)*vec2(pixel.y/pixel.x,1.);
      float radius=length(delta);
      float band=1.-smoothstep(.0,.22,abs(radius/shock.z-1.));
      if(band>0. && texture2D(depthMap,shock.xy).r>=shock.w){
        vec2 warped=coord+delta/max(radius,.001)*vec2(pixel.x/pixel.y,1.)*.0037*pulse*band;
        float nearest=min(texture2D(depthMap,coord).r,texture2D(depthMap,warped).r);
        if(nearest>=shock.w)coord=warped;
      }
    }
    vec4 local=texture2D(localMap,coord);
    vec3 c=antialias(coord);
    // Use the same HDR image and depth; the HUD is outside this pass.
    float radius=lensTravel*smoothstep(.18,.52,edge)*1.9;
    if(aperture>0.){
      float raw=texture2D(depthMap,coord).r;
      float z=nearClip*farClip/(farClip+(nearClip-farClip)*raw);
      float coc=smoothstep(.14,1.12,abs(1.-focus/z));
      radius=coc*aperture*min(17.,.0075/pixel.y);
    }
    if(radius>.28){
      vec3 blurred=c;
      vec2 disk=vec2(.96,.28);
      for(int i=1;i<=12;i++){
        vec2 uv=coord+pixel*radius*disk*sqrt(float(i)/12.);
        blurred+=texture2D(imageMap,uv).rgb;
        disk=mat2(-.737,.675,-.675,-.737)*disk;
      }
      c=mix(c,blurred/13.,smoothstep(.28,1.2,radius));
    }
    c*=1.-local.a;
    c+=texture2D(bloom,coord).rgb*.102+local.rgb*.018;
    c+=rim*vec3(.19,.24,.26);
    // Gentle silver-blue shadow separation, preserving white snow and hot metal.
    float luma=dot(c,vec3(.2126,.7152,.0722));
    c=mix(c*vec3(.93,1.,1.055),c,smoothstep(.018,.32,luma));
    c=mix(vec3(luma),c,1.045);
    c*=exposure*(1.-.16*smoothstep(.28,.74,edge));
    gl_FragColor=vec4(max(c,vec3(0.)),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

export function makeOptics(renderer,theme){
  if(!renderer.extensions.has('EXT_color_buffer_float')&&!renderer.extensions.has('EXT_color_buffer_half_float'))return null
  const makeTarget=()=>new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false})
  const hdr=new T.WebGLRenderTarget(1,1,{
    type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)
  })
  const gl=renderer.getContext()
  const previous=renderer.getRenderTarget()
  renderer.setRenderTarget(hdr)
  const supported=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE
  renderer.setRenderTarget(previous)
  if(!supported){hdr.dispose();return null}
  const local=makeTarget(),scratch=makeTarget(),bloom=makeTarget()
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2),null)
  mesh.frustumCulled=false
  const screen=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,1)
  screen.add(mesh)
  const pixel=new T.Vector2(),sunDir=new T.Vector3(),frustum=new T.Vector2(),stride=new T.Vector2()
  const viewToShadow=new T.Matrix4(),lightTint=new T.Color()
  const shafts={port:.69,city:.62,forest:.74,snow:.24,dunes:.29}[theme]||0
  const material=(fragmentShader,values)=>new T.ShaderMaterial({
    vertexShader,fragmentShader,depthTest:false,depthWrite:false,
    uniforms:Object.fromEntries(Object.entries(values).map(([name,value])=>[name,{value}]))
  })
  const first=material(scatter,{imageMap:hdr.texture,depthMap:hdr.depthTexture,pixel,frustum,sunDir,lightTint,viewToShadow,sunDepth:null,strength:0,nearClip:0,farClip:0,focal:0})
  const filter=material(blur,{inputMap:local.texture,stepUV:stride})
  const explosion=new T.Vector3(),eye=new T.Vector3(),shock=new T.Vector4()
  let hitTime=-1
  const grade=material(finish,{shock,pulse:0,lensTravel:0,focus:0,aperture:0,nearClip:0,farClip:0,depthMap:hdr.depthTexture,imageMap:hdr.texture,localMap:local.texture,bloom:bloom.texture,pixel,rain:0,clock:0,exposure:1})
  function pass(mat,out){
    mesh.material=mat
    renderer.setRenderTarget(out)
    renderer.render(screen,lens)
  }
  return {
    restart(){hitTime=-1},
    begin(){
      const {width:w,height:h}=renderer.domElement
      hdr.setSize(w,h)
      local.setSize(Math.ceil(w/2),Math.ceil(h/2))
      scratch.setSize(Math.ceil(w/4),Math.ceil(h/4))
      bloom.setSize(scratch.width,scratch.height)
      pixel.set(1/w,1/h)
      renderer.setRenderTarget(hdr)
    },
    impact(x,z,time){
      explosion.set(x,2.56,z)
      hitTime=time
    },
    finish(camera,world,clock,rain,exposure,time,lensTravel=0,focus=0,aperture=0){
      grade.uniforms.lensTravel.value=lensTravel
      grade.uniforms.focus.value=focus
      grade.uniforms.aperture.value=aperture
      grade.uniforms.nearClip.value=camera.near
      grade.uniforms.farClip.value=camera.far
      const phase=(time-hitTime)/.32
      grade.uniforms.pulse.value=0
      if(phase<1){
        eye.copy(explosion).applyMatrix4(camera.matrixWorldInverse)
        const depth=-eye.z
        if(depth>6){
          eye.applyMatrix4(camera.projectionMatrix)
          if(Math.max(Math.abs(eye.x),Math.abs(eye.y))<1){
            const radius=(1.35+phase*7.1)*.5*camera.projectionMatrix.elements[5]/depth
            const nearZ=depth-2.4
            shock.set(.5+.5*eye.x,.5+.5*eye.y,radius,
              camera.far*(nearZ-camera.near)/(nearZ*(camera.far-camera.near)))
            grade.uniforms.pulse.value=Math.sin(phase*Math.PI)*(1-phase)
          }
        }
      }
      const uniforms=first.uniforms
      uniforms.nearClip.value=camera.near;uniforms.farClip.value=camera.far
      uniforms.focal.value=hdr.height*.5*camera.projectionMatrix.elements[5]
      uniforms.strength.value=0
      const key=world.key,shadow=key?.shadow
      uniforms.sunDepth.value=null
      if(shafts&&renderer.shadowMap.type===T.PCFShadowMap&&shadow?.map?.texture){
        const p=camera.projectionMatrix.elements
        frustum.set(1/p[0],1/p[5])
        sunDir.subVectors(key.position,key.target.position).transformDirection(camera.matrixWorldInverse)
        lightTint.copy(key.color)
        viewToShadow.multiplyMatrices(shadow.matrix,camera.matrixWorld)
        uniforms.sunDepth.value=shadow.map.texture
        // Follow the direct component as clouds or a change of hour dim the key.
        uniforms.strength.value=shafts*T.MathUtils.clamp(key.intensity/(theme==='city'?1.94:2.65),0,1.38)
      }
      pass(first,local)
      filter.uniforms.inputMap.value=local.texture
      stride.set(1.5/scratch.width,0);pass(filter,scratch)
      filter.uniforms.inputMap.value=scratch.texture
      stride.set(0,1.5/scratch.height);pass(filter,bloom)
      grade.uniforms.clock.value=clock
      grade.uniforms.rain.value=rain?1:0
      grade.uniforms.exposure.value=exposure
      pass(grade,null)
    },
    dispose(){
      for(const resource of [hdr,local,scratch,bloom,first,filter,grade,mesh.geometry])resource.dispose()
    }
  }
}
