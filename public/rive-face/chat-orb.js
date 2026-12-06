/* The optical body of the chat avatar. Rive draws its face on the upper canvas. */
(() => {
 const vertexSource = `
  attribute vec2 position;
  varying vec2 uv;
  void main(){
   uv = position * .5 + .5;
   gl_Position = vec4(position, 0., 1.);
  }
 `;
 const fragmentSource = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
   precision highp float;
  #else
   precision mediump float;
  #endif
  varying vec2 uv;
  uniform float flowTime;
  uniform float radius;
  uniform float emphasis;
  uniform float focus;
  uniform sampler2D folds;

  float band(float x, float width){
   float d = x/width;
   return exp(-d*d);
  }

  mat2 turn(float a){
   return mat2(cos(a),sin(a),-sin(a),cos(a));
  }

  vec3 interference(float phase){
   vec3 hue = .5+.5*cos(phase+vec3(0.,2.094,4.189));
   return mix(vec3(.87,.83,.95),hue,.22);
  }

  // Each layer has its own depth and curved profile inside the optical sphere.
  // Resolve the curved section twice along the refracted ray.
  vec3 crossSheet(vec3 entrance, vec3 ray, float height, float bend){
   float t = (height-entrance.z)/ray.z;
   vec3 hit = entrance+ray*t;
   float slopedDepth = height+bend*(hit.x*hit.x-hit.y*hit.y)+.13*hit.x;
   return entrance+ray*((slopedDepth-entrance.z)/ray.z);
  }

  // Advect the fold coordinates rather than rotating a finished image. The
  // tip of each fold bends locally while the roots travel much less.
  vec2 flowSheet(vec2 point, float phase, vec2 pivot, float amount){
   float falloff = 1.-smoothstep(.21,.84,length(point));
   vec2 tip = point-pivot;
   float influence = exp(-3.2*dot(tip,tip));
   float curl = .89*sin(phase+2.18*point.y)*influence*amount;
   vec2 moved = pivot+turn(curl)*tip;
   float lateral = sin(phase+3.24*point.y-1.20*point.x);
   float vertical = cos(.83*phase+3.65*point.x+point.y);
   moved += vec2(.29*lateral,.151*vertical)*falloff*amount;
   moved.y *= 1.+.14*sin(phase-2.05*point.x)*influence*amount;
   return moved;
  }

  void main(){
   vec2 p = (uv-vec2(.484,.496))/radius;
   float r = length(p);
   if(r>1.01){gl_FragColor=vec4(0.);return;}

   float z = sqrt(max(0.,1.-dot(p,p)));
   vec3 normal = vec3(p,z);
   vec3 ray = refract(vec3(0.,0.,-1.),normal,1./1.34);
   float phase = flowTime*.96;
   float lensBreath = .052*sin(phase*.71);
   vec3 back = crossSheet(normal,ray,-.20+lensBreath,-.32);
   vec3 front = crossSheet(normal,ray,.24-lensBreath,.25);
   vec2 a = flowSheet(turn(-.085)*back.xy,phase*.68+.72,vec2(-.31,-.13),.72);
   vec2 b = flowSheet(turn(.022)*front.xy,phase,vec2(-.26,-.12),1.+emphasis*.15);
   vec3 shell = vec3(.970,.946,.979);
   vec3 pearl = vec3(1.,.983,.979);
   vec3 rose = vec3(.963,.625,.746);
   vec3 lilac = vec3(.754,.639,.909);

   // Body tint changes with depth. The glass folds occupy distinct surfaces
   // along the refracted ray, so the shadow on the far fold does not sit on
   // the same plane as the near fold.
   vec2 pigment = (b-vec2(.10,.015))*vec2(1.58,1.72);
   float pinkCore = exp(-dot(pigment,pigment)*1.26);
   vec2 bluePigment = (a-vec2(.35,-.19))*vec2(2.42,1.79);
   float lavenderCore = exp(-dot(bluePigment,bluePigment));
   float warmScatter = band(b.y+.19+.28*b.x,.34)
    * smoothstep(-.66,.10,b.x)*.22;
   vec3 color = mix(shell,rose,pinkCore*.78+warmScatter);
   color = mix(color,lilac,lavenderCore*.47);
   color = mix(color,vec3(.991,.853,.784),
    band(b.x+.32,.36)*band(b.y+.03,.43)*.37);
   float innerRipples = length((a-vec2(.056,-.05))*vec2(.96,1.18));
   float underCurl = band(innerRipples-(.511+.041*sin(phase*.77)),.086)
    * smoothstep(-.04,.51,-a.y-a.x*.37);
   color = mix(color,interference(4.2*innerRipples+1.2*phase+2.3),underCurl*.62);

   vec2 frontUv = b*.5+.5;
   vec2 rearUv = a*.5+.5;
   vec3 nearFolds = texture2D(folds,frontUv).rgb*.45;
   vec3 farFolds = texture2D(folds,rearUv).rgb*.45;
   vec3 displacedNear = texture2D(folds,frontUv+vec2(-.011,.009)).rgb*.45;
   vec3 displacedFar = texture2D(folds,rearUv+vec2(-.014,-.008)).rgb*.45;
   float frontRidge = band(nearFolds.r,.022);
   float frontGlint = band(displacedNear.r,.017);
   float travelingGlint = .72+.28*sin(phase*.64+3.15*b.y+.68*b.x);
   float glassLight = .74+.26*cos(phase*.48-2.16*a.y+1.3*a.x);
   float rearRidge = band(farFolds.g,.018);
   float rearGlint = band(displacedFar.g,.020);
   float innerEdge = band(farFolds.b,.022);
   float inside = 1.-smoothstep(.87,1.0,r);
   float curledLight = band(farFolds.g,.106)*inside;
   color = mix(color,vec3(.981,.884,.850),curledLight*.55);
   color = mix(color,vec3(.978,.929,.977),band(nearFolds.r,.105)*inside*.28);
   color = mix(color,vec3(.60,.505,.632),rearRidge*inside*.31);
   color = mix(color,pearl,rearGlint*inside*.70*glassLight);
   color = mix(color,vec3(.565,.487,.618),frontRidge*inside*.56);
   color = mix(color,pearl,frontGlint*inside*.82*travelingGlint);
   color = mix(color,vec3(.688,.619,.809),innerEdge*.32);
   color = mix(color,pearl,band(displacedFar.b,.020)*.49);

   vec2 direction = normalize(p+vec2(.0001));
   float fresnel = pow(1.-z,3.);
   float lowLeft = max(0.,dot(direction,normalize(vec2(-.67,-.74))));
   float highRight = max(0.,dot(direction,normalize(vec2(.82,.57))));
   float sideLeft = max(0.,dot(direction,normalize(vec2(-.97,.24))));
   float bottom = max(0.,-direction.y);
   float opticalPhase = 12.2*z+3.20*direction.y+2.3*direction.x+.34*sin(phase*.63+direction.x);
   float glassReturn = band(r-(.737+.104*direction.x),.061)*pow(lowLeft,1.15)
    +band(r-.804,.054)*pow(highRight,3.2)*.72
    +band(r-.873,.047)*pow(sideLeft,2.0)*.55;
   color = mix(color,interference(opticalPhase),glassReturn*.74);
   float amberPocket = band(r-.710,.090)*pow(lowLeft,8.0);
   float bluePocket = band(r-.767,.070)*pow(max(0.,direction.x*.64-direction.y*.76),5.0);
   color = mix(color,vec3(.999,.904,.738),amberPocket*.69);
   color = mix(color,vec3(.664,.865,.990),bluePocket*.63);
   color = mix(color,pearl,band(r-.892,.038)*pow(bottom,2.1)*.40);
   color = mix(color,vec3(.741,.710,.753),fresnel*(.26+.20*highRight));
   color = mix(color,vec3(.995,.988,1.),band(r-.965,.027)*(.48+.32*bottom));
   color = mix(color,vec3(.71,.70,.732),band(r-.993,.012)*(.22+.30*highRight));

   float upperKey = max(0.,dot(normal,normalize(vec3(-.44,.77,.46))));
   float lowFill = max(0.,dot(normal,normalize(vec3(.56,-.62,.55))));
   float edgeReflectedShade = max(0.,dot(normal,normalize(vec3(.83,.46,.30))));
   color = mix(color,vec3(.65,.576,.665),pow(edgeReflectedShade,19.)*.43);
   color = mix(color,vec3(1.),pow(upperKey,15.)*.62+pow(lowFill,30.)*.38);
   color = mix(color,vec3(.921,.66,.819),focus*glassReturn*.25);
   color = mix(color,pearl,emphasis*.12);

   float coverage = 1.-smoothstep(.990,1.009,r);
   float opacity = (.93-.080*band(r-.93,.071))*coverage;
   gl_FragColor = vec4(color,opacity);
  }
 `;

 // Rasterize distances to the three 3D sheet cross-sections once. The
 // shader samples this atlas after refraction at the distinct sheet depths.
 function makeFoldAtlas(size){
  const sections = [
   [[.29,.73],[-.15,.80],[-.44,.52],[-.34,.26],
    [-.31,.12],[-.18,-.06],[-.26,-.14],[-.34,-.21],[-.59,-.13],[-.66,.12]],
   [[.12,.64],[-.41,.69],[-.56,.38],[-.49,.19],
    [-.42,.04],[-.15,-.10],[-.28,-.23],[-.41,-.33],[-.61,-.22],[-.69,.04]],
   [[.56,.56],[.46,.50],[.51,.42],[.63,.25],
    [.85,-.06],[.63,-.62],[.13,-.68],[-.11,-.72],[-.47,-.68],[-.60,-.48]]
  ];
  function segments(section){
   const lines=[];
   for(let i=0;i+3<section.length;i+=3){
    const [a,b,c,d]=section.slice(i,i+4);
    let [x,y]=a;
    for(let j=1;j<=12;j++){
     const t=j/12,u=1-t;
     const nx=u*u*u*a[0]+3*u*u*t*b[0]+3*u*t*t*c[0]+t*t*t*d[0];
     const ny=u*u*u*a[1]+3*u*u*t*b[1]+3*u*t*t*c[1]+t*t*t*d[1];
     const dx=nx-x,dy=ny-y;
     lines.push([x,y,dx,dy,1/(dx*dx+dy*dy)]);
     x=nx;y=ny;
    }
   }
   return lines;
  }
  const layers=sections.map(segments);
  const pixels=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++){
   for(let x=0;x<size;x++){
    const offset=(y*size+x)*4;
    const sx=2*(x+.5)/size-1,sy=2*(y+.5)/size-1;
    for(let layer=0;layer<layers.length;layer++){
     let distance=.45*.45;
     for(const [ax,ay,dx,dy,inverseLength] of layers[layer]){
      const rx=sx-ax,ry=sy-ay;
      const t=Math.max(0,Math.min(1,(rx*dx+ry*dy)*inverseLength));
      distance=Math.min(distance,(rx-t*dx)**2+(ry-t*dy)**2);
     }
     pixels[offset+layer]=Math.round(Math.sqrt(distance)*255/.45);
    }
    pixels[offset+3]=255;
   }
  }
  return pixels;
 }

 function createSurface(){
  const surface = document.createElement("canvas");
  const gl = surface.getContext("webgl", {
   alpha:true,premultipliedAlpha:false,antialias:false,preserveDrawingBuffer:true
  });
  if(!gl)return null;

  function shader(kind, source){
   const stage = gl.createShader(kind);
   gl.shaderSource(stage,source);
   gl.compileShader(stage);
   if(gl.getShaderParameter(stage,gl.COMPILE_STATUS))return stage;
   gl.deleteShader(stage);
   return null;
  }

  const vertex = shader(gl.VERTEX_SHADER,vertexSource);
  const fragment = shader(gl.FRAGMENT_SHADER,fragmentSource);
  if(!vertex||!fragment)return null;
  const program = gl.createProgram();
  gl.attachShader(program,vertex);
  gl.attachShader(program,fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null;

  const positions = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,positions);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  gl.useProgram(program);
  const texture=gl.createTexture();
  const atlasSize=192;
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,atlasSize,atlasSize,0,gl.RGBA,
   gl.UNSIGNED_BYTE,makeFoldAtlas(atlasSize));
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.uniform1i(gl.getUniformLocation(program,"folds"),0);
  const position = gl.getAttribLocation(program,"position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
  const uniforms = Object.fromEntries(
   ["flowTime","radius","emphasis","focus"].map(name=>[name,gl.getUniformLocation(program,name)])
  );

  return {
   draw(context,size,time,radius,emphasis,focus){
    if(gl.isContextLost())return false;
    const resolution = Math.min(size,380);
    if(surface.width!==resolution||surface.height!==resolution){
     surface.width=resolution;
     surface.height=resolution;
     gl.viewport(0,0,resolution,resolution);
    }
    gl.uniform1f(uniforms.flowTime,time);
    gl.uniform1f(uniforms.radius,radius/64);
    gl.uniform1f(uniforms.emphasis,emphasis);
    gl.uniform1f(uniforms.focus,focus);
    gl.drawArrays(gl.TRIANGLES,0,3);
    context.drawImage(surface,0,0,64,64);
    return true;
   }
  };
 }

 function drawFallback(context,radius,flow){
  const x = 31,y = 32.25;
  const body = context.createRadialGradient(x-9,y-9,2,x,y,radius);
  body.addColorStop(0,"#fffbfe");
  body.addColorStop(.48,"#f1c8de");
  body.addColorStop(.79,"#dacafa");
  body.addColorStop(.91,"#e5edf4");
  body.addColorStop(.97,"#f8f5fc");
  body.addColorStop(1,"#d6ccdf");
  context.fillStyle = body;
  context.beginPath();
  context.arc(x,y,radius,0,Math.PI*2);
  context.fill();

  context.save();
  context.clip();
  context.translate(x,y);
  context.rotate(.10*Math.sin(flow*.42));
  const pane = context.createLinearGradient(-15,-13,10,12);
  pane.addColorStop(0,"#fff8fbab");
  pane.addColorStop(.6,"#f7d5e4a3");
  pane.addColorStop(1,"#bcacf1ae");
  context.fillStyle = pane;
  context.strokeStyle = "#fdf7fff0";
  context.lineWidth = .65;
  context.beginPath();
  context.moveTo(4,-21);
  context.bezierCurveTo(-16,-19,-19,-7,-9,-2);
  context.bezierCurveTo(0,2,1,12,-9,17);
  context.bezierCurveTo(3,23,19,11,18,-1);
  context.bezierCurveTo(18,-11,13,-18,4,-21);
  context.fill();
  context.stroke();
  context.restore();
 }

 function drawPulse(context,radius,strength){
  const angles = [-2.86,-2.41,-1.83,-.48,.13,.68,1.01,2.6];
  context.lineCap = "round";
  for(const [index,angle] of angles.entries()){
   const start = radius + 1.6 + strength*(.7+(index%3)*.42);
   const end = start + strength*(1.35+(index%4)*.52);
   const dx = Math.cos(angle),dy = Math.sin(angle);
   context.strokeStyle = "rgba(123,91,187,"+strength*.56+")";
   context.lineWidth = index%3===0?.83:.56;
   context.beginPath();
   context.moveTo(31+dx*start,32.25+dy*start);
   context.lineTo(31+dx*end,32.25+dy*end);
   context.stroke();
  }
 }

 window.createTwinChatOrb = function(){
  const surface = createSurface();
  let flow = .10,lastFrame;
  return function paint(context,size,time,mode,modeStarted,reduced){
   const dt = lastFrame===undefined ? 0 : Math.min((time-lastFrame)/1000,.05);
   lastFrame = time;
   if(!reduced)flow += dt*(mode==="reading"?1.16:mode==="typing"?.95:.82);
   const age = Math.max(0,time-modeStarted)/1000;
   const reply = mode==="reply"&&!reduced ? Math.sin(Math.PI*Math.min(1,age/.83)) : 0;
   const pulse = mode==="revised"&&!reduced ? Math.sin(Math.PI*Math.min(1,age/.68))**2 : 0;
   const radius = 26+reply*.42+pulse*.32;
   const rendered = surface?.draw(context,size,flow,radius,reply,pulse);
   if(!rendered)drawFallback(context,radius,flow);
   if(pulse>.05)drawPulse(context,radius,pulse);
   return rendered ? "webgl" : "canvas";
  };
 };
})();
