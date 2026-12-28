/* KEYHUNT 4.0 · «El Gran Llavero»
   Motor WebGL2 propio, sin dependencias: cielo con shader, escenario, anilla dorada gigante,
   llaveros 3D con las fotos reales como textura, física de balanceo, partículas, foco de luz,
   cámara cinemática para las fichas y recompensas animadas. Lee los datos a través de window.KH4API
   (expuesto por app.js) y nunca escribe datos. */
(function(){
'use strict';
const API=()=>window.KH4API;
const RM=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- matemáticas (matrices 4x4 en columna, como espera WebGL) ---------- */
const M={
  S3(x,y,z){const m=M.id();m[0]=x;m[5]=y;m[10]=z;return m},
  id(){return new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1])},
  mul(a,b){const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+r]*b[c*4+k];o[c*4+r]=s}return o},
  T(x,y,z){const m=M.id();m[12]=x;m[13]=y;m[14]=z;return m},
  S(s){const m=M.id();m[0]=m[5]=m[10]=s;return m},
  RX(a){const c=Math.cos(a),s=Math.sin(a),m=M.id();m[5]=c;m[6]=s;m[9]=-s;m[10]=c;return m},
  RY(a){const c=Math.cos(a),s=Math.sin(a),m=M.id();m[0]=c;m[2]=-s;m[8]=s;m[10]=c;return m},
  RZ(a){const c=Math.cos(a),s=Math.sin(a),m=M.id();m[0]=c;m[1]=s;m[4]=-s;m[5]=c;return m},
  chain(...ms){return ms.reduce((a,b)=>M.mul(a,b))},
  persp(f,a,n,fa){const t=1/Math.tan(f/2),m=new Float32Array(16);m[0]=t/a;m[5]=t;m[10]=(fa+n)/(n-fa);m[11]=-1;m[14]=2*fa*n/(n-fa);return m},
  look(e,t,u){const z=nrm([e[0]-t[0],e[1]-t[1],e[2]-t[2]]),x=nrm(crs(u,z)),y=crs(z,x);
    return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,e),-dot(y,e),-dot(z,e),1])},
  xf(m,p){const x=p[0],y=p[1],z=p[2];const w=m[3]*x+m[7]*y+m[11]*z+m[15];return[(m[0]*x+m[4]*y+m[8]*z+m[12])/w,(m[1]*x+m[5]*y+m[9]*z+m[13])/w,(m[2]*x+m[6]*y+m[10]*z+m[14])/w,w]}
};
function nrm(v){const l=Math.hypot(v[0],v[1],v[2])||1;return[v[0]/l,v[1]/l,v[2]/l]}
function crs(a,b){return[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]}
function dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]}
const lerp=(a,b,t)=>a+(b-a)*t,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const ease=t=>1-Math.pow(1-clamp(t,0,1),3),easeIO=t=>{t=clamp(t,0,1);return t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2};
const backOut=t=>{t=clamp(t,0,1);const c=1.7;return 1+(c+1)*Math.pow(t-1,3)+c*Math.pow(t-1,2)};

/* ---------- paleta 4.0 ---------- */
const RARC={'':[1,1,1],comun:[1,1,1],especial:[.66,.83,.9],raro:[.95,.87,.68],epico:[.89,.35,.25],legendario:[.61,.77,.63]};
const RARN={'':'Pieza',comun:'Común',especial:'Especial',raro:'Raro',epico:'Épico',legendario:'Legendario'};

/* ---------- shaders ---------- */
const VS_FULL=`#version 300 es
in vec2 aP;out vec2 vU;void main(){vU=aP*.5+.5;gl_Position=vec4(aP,0.,1.);}`;
const FS_SKY=`#version 300 es
precision highp float;in vec2 vU;out vec4 o;uniform float uT,uDim,uMood,uWall;uniform vec2 uRes;uniform vec2 uPar;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
void main(){vec2 uv=vU+uPar*.01;float y=uv.y;
 vec3 c=mix(vec3(.80,.90,.945),vec3(.663,.827,.902),smoothstep(.15,.9,y));
 c=mix(c,vec3(.984,.957,.894),uWall);o=vec4(c*mix(1.,uDim,.5),1.);}`;
const VS_MESH=`#version 300 es
in vec3 aP;in vec3 aN;in vec2 aU;in float aK;uniform mat4 uM,uV,uP;out vec3 vN,vW;out vec2 vU;out float vK;
void main(){vec4 w=uM*vec4(aP,1.);vW=w.xyz;vN=mat3(uM)*aN;vU=aU;vK=aK;gl_Position=uP*uV*w;}`;
const FS_MESH=`#version 300 es
precision highp float;in vec3 vN,vW;in vec2 vU;in float vK;out vec4 o;
uniform vec3 uCol,uCol2,uEye,uL,uSpot;uniform sampler2D uT0,uT1;uniform float uTex,uMetal,uEm,uDim,uStage,uT,uSel,uAlpha,uCut,uDots,uLed,uInk;uniform vec2 uLedY;
void main(){if(uInk>.5){if(uCut>.5&&texture(uT0,vU).a<.45)discard;o=vec4(vec3(.114,.114,.133),1.);return;}vec3 N=normalize(vN),V=normalize(uEye-vW),L=normalize(uL);if(dot(N,V)<0.)N=-N;
 float d=max(dot(N,L),0.);float rim=pow(1.-max(dot(N,V),0.),2.6);vec3 H=normalize(L+V);
 vec3 c;
 if(uStage>.5){float r=length(vW.xz);vec3 b=vec3(.984,.957,.894);
   b=mix(b,vec3(.114,.114,.133),smoothstep(.035,.0,abs(r-4.24)));if(r>4.24)b=vec3(.95,.87,.68);
   if(N.y<.5)b=vec3(.95,.87,.68)*(d>.3?1.:.9);
   c=b;}
 else if(vK<.5&&uTex>.5){vec4 tx=texture(uT0,vU);if(uCut>.5&&tx.a<.45)discard;vec3 t=tx.rgb;c=t*(.96+.06*d);}
 else if(vK>.5&&vK<1.5&&uTex>.5){vec3 t=texture(uT1,vU).rgb;c=t*(d>.3?.97:.86);}
 else{vec3 b=vK>1.5?uCol2:uCol;
   if(uMetal>.5){vec3 R=reflect(-V,N);float t=R.y*.5+.5;c=b*(t>.62?1.04:(t>.3?.86:.7));}
   else{c=b*(d>.3?1.:.88);
     if(uDots>2.5){vec2 g=abs(fract(vW.xz/vec2(.9,.6))-.5);c=mix(c,vec3(.114,.114,.133),.16*step(.46,max(g.x,g.y)));}
     else if(uDots>1.5){vec2 q=fract(vW.xy/.23)-.5;c=mix(c,vec3(.114,.114,.133),.16*smoothstep(.13,.1,length(q)));}
     else if(uDots>.5){float dz=min(abs(vW.z-.2),abs(vW.z+.2));float dy=abs(fract(vW.y/.17)-.5)*.17;c*=1.-.35*smoothstep(.024,.016,length(vec2(dz,dy)));}}}
 c=mix(c,vec3(1.,.913,.659),uSel*.35);o=vec4(c*uDim,uAlpha);}`;
const VS_PT=`#version 300 es
in vec4 aP;in vec4 aC;uniform mat4 uV,uP;uniform float uPx;out vec4 vC;
void main(){vec4 v=uV*vec4(aP.xyz,1.);gl_Position=uP*v;gl_PointSize=aP.w*uPx/max(.2,-v.z);vC=aC;}`;
const FS_PT=`#version 300 es
precision mediump float;in vec4 vC;out vec4 o;void main(){vec2 p=gl_PointCoord-.5;float d=length(p);float a=smoothstep(.5,.0,d);a=a*a;o=vec4(vC.rgb*a*vC.a,0.);}`;
const FS_BEAM=`#version 300 es
precision mediump float;in vec3 vN,vW;in vec2 vU;in float vK;out vec4 o;uniform vec3 uCol;uniform float uDim,uA;
void main(){float a=(1.-vU.y)*(1.-vU.y)*uA;float e=pow(abs(vU.x*2.-1.),2.);o=vec4(uCol*a*(1.-e*.6)*uDim,0.);}`;
const FS_GLOW=`#version 300 es
precision mediump float;in vec3 vN,vW;in vec2 vU;in float vK;out vec4 o;uniform vec3 uCol,uEye;uniform float uDim,uA;
void main(){vec3 N=normalize(vN),V=normalize(uEye-vW);float f=abs(dot(N,V));float g=pow(f,3.)*uA;o=vec4(uCol*g*uDim,0.);}`;
const FS_AURA=`#version 300 es
precision mediump float;in vec3 vN,vW;in vec2 vU;in float vK;out vec4 o;uniform vec3 uCol;uniform float uDim,uA;
void main(){float d=length(vU-.5)*2.;float g=smoothstep(1.,0.,d);g=g*g*uA;o=vec4(uCol*g*uDim,0.);}`;
const FS_GLASS=`#version 300 es
precision mediump float;in vec3 vN,vW;in vec2 vU;in float vK;out vec4 o;uniform float uDim,uOff;
void main(){float x=vU.x*1.2+vU.y*.5+uOff;float b1=step(.12,fract(x))*step(fract(x),.17);float b2=step(.21,fract(x))*step(fract(x),.235);
 float a=(b1+b2)*.42*step(vU.y,.4)*step(vU.x,.5);o=vec4(vec3(1.)*uDim,a);}`;
const FS_RSHAD=`#version 300 es
precision mediump float;in vec3 vN,vW;in vec2 vU;in float vK;out vec4 o;uniform float uA;
void main(){vec2 q=abs(vU-.5)*2.;float d=length(max(q-vec2(.84,.82),0.))/.16;o=vec4(0.,0.,0.,(1.-smoothstep(0.,1.,d))*uA);}`;
const FS_SHAD=`#version 300 es
precision mediump float;in vec3 vN,vW;in vec2 vU;in float vK;out vec4 o;uniform float uA;
void main(){float d=length(vU-.5)*2.;o=vec4(0.,0.,0.,smoothstep(1.,.0,d)*uA);}`;

/* ---------- estado ---------- */
let cv,gl,ok=false,P={},G={},W=1,H=1,dpr=1,raf=0,last=0,T0=performance.now(),running=false;
let mode='hub',active=false,tags=[],tagIds='',rot=0,vel=0,dragging=false,snapT=null,frontIdx=-1,idle=0,hover=-1;
let par=[0,0],parT=[0,0],dim=1,dimT=1,mood=0,moodT=0;
let insp=null,rew=null,fly=null,parts=null,burst=[];
const texCache=new Map();
const L=[.45,.9,.6];

function sh(t,s){const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(x));return x}
function prog(v,f){const p=gl.createProgram();gl.attachShader(p,sh(gl.VERTEX_SHADER,v));gl.attachShader(p,sh(gl.FRAGMENT_SHADER,f));
  gl.bindAttribLocation(p,0,'aP');gl.bindAttribLocation(p,1,'aN');gl.bindAttribLocation(p,2,'aU');gl.bindAttribLocation(p,3,'aK');gl.bindAttribLocation(p,1,'aC');
  gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));
  const u={},n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);for(let i=0;i<n;i++){const a=gl.getActiveUniform(p,i);u[a.name]=gl.getUniformLocation(p,a.name)}return{p,u}}
function mesh(o){const vao=gl.createVertexArray();gl.bindVertexArray(vao);
  const put=(loc,data,size)=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,0,0)};
  put(0,o.p,3);put(1,o.n,3);put(2,o.u,2);put(3,o.k||new Array(o.p.length/3).fill(3),1);
  const ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(o.i),gl.STATIC_DRAW);gl.bindVertexArray(null);return{vao,n:o.i.length}}

/* ---------- geometría procedural ---------- */
function torus(R,r,S,s){const p=[],n=[],u=[],i=[];for(let a=0;a<=S;a++){const A=a/S*Math.PI*2;for(let b=0;b<=s;b++){const B=b/s*Math.PI*2,cx=Math.cos(A),cz=Math.sin(A);
  const x=(R+r*Math.cos(B))*cx,y=r*Math.sin(B),z=(R+r*Math.cos(B))*cz;p.push(x,y,z);n.push(Math.cos(B)*cx,Math.sin(B),Math.cos(B)*cz);u.push(a/S,b/s)}}
  for(let a=0;a<S;a++)for(let b=0;b<s;b++){const q=a*(s+1)+b,w=q+s+1;i.push(q,w,q+1,w,w+1,q+1)}return{p,n,u,i}}
function slab(w,h,d,rad,seg){const pts=[];const cs=[[w/2-rad,h/2-rad,0],[-w/2+rad,h/2-rad,Math.PI/2],[-w/2+rad,-h/2+rad,Math.PI],[w/2-rad,-h/2+rad,Math.PI*1.5]];
  for(const[cx,cy,a0]of cs)for(let k=0;k<=seg;k++){const a=a0+k/seg*Math.PI/2;pts.push([cx+Math.cos(a)*rad,cy+Math.sin(a)*rad])}
  const p=[],n=[],u=[],k=[],i=[];const N=pts.length;
  const face=(z,nz,kind,flip)=>{const c=p.length/3;p.push(0,0,z);n.push(0,0,nz);u.push(flip?.5:.5,.5);k.push(kind);
    for(const[x,y]of pts){p.push(x,y,z);n.push(0,0,nz);u.push(flip?1-(x/w+.5):x/w+.5,1-(y/h+.5));k.push(kind)}
    for(let j=0;j<N;j++){const a=c+1+j,b=c+1+(j+1)%N;nz>0?i.push(c,a,b):i.push(c,b,a)}};
  face(d/2,1,0,false);face(-d/2,-1,1,true);
  const c0=p.length/3;for(let j=0;j<N;j++){const[x,y]=pts[j],l=Math.hypot(x,y)||1,[px,py]=pts[(j+N-1)%N],[nx,ny]=pts[(j+1)%N];let tx=nx-px,ty=ny-py;const tl=Math.hypot(tx,ty)||1;const ox=ty/tl,oy=-tx/tl;
    p.push(x,y,d/2,x,y,-d/2);n.push(ox,oy,0,ox,oy,0);u.push(0,0,0,1);k.push(2,2)}
  for(let j=0;j<N;j++){const a=c0+j*2,b=c0+((j+1)%N)*2;i.push(a,a+1,b,b,a+1,b+1)}return{p,n,u,k,i}}
function cyl(r,h,s,cap){const p=[],n=[],u=[],i=[];for(let a=0;a<=s;a++){const A=a/s*Math.PI*2,x=Math.cos(A)*r,z=Math.sin(A)*r;p.push(x,0,z,x,h,z);n.push(x/r,0,z/r,x/r,0,z/r);u.push(a/s,0,a/s,1)}
  for(let a=0;a<s;a++){const q=a*2;i.push(q,q+1,q+2,q+1,q+3,q+2)}
  if(cap){const c=p.length/3;p.push(0,h,0);n.push(0,1,0);u.push(.5,.5);for(let a=0;a<=s;a++){const A=a/s*Math.PI*2;p.push(Math.cos(A)*r,h,Math.sin(A)*r);n.push(0,1,0);u.push(.5+Math.cos(A)*.5,.5+Math.sin(A)*.5)}
    for(let a=0;a<s;a++)i.push(c,c+2+a,c+1+a)}return{p,n,u,i}}
function cone(r0,r1,h,s){const p=[],n=[],u=[],i=[];for(let a=0;a<=s;a++){const A=a/s*Math.PI*2,c=Math.cos(A),z=Math.sin(A);p.push(c*r0,0,z*r0,c*r1,-h,z*r1);n.push(c,0,z,c,0,z);u.push(a/s,0,a/s,1)}
  for(let a=0;a<s;a++){const q=a*2;i.push(q,q+1,q+2,q+1,q+3,q+2)}return{p,n,u,i}}
function box(w,h,d){const p=[],n=[],u=[],i=[];const f=(o,a,b,nn)=>{const c=p.length/3;for(const[s,t]of[[-1,-1],[1,-1],[1,1],[-1,1]]){p.push(o[0]+a[0]*s+b[0]*t,o[1]+a[1]*s+b[1]*t,o[2]+a[2]*s+b[2]*t);n.push(...nn);u.push((s+1)/2,(t+1)/2)}i.push(c,c+1,c+2,c,c+2,c+3)};
  const X=w/2,Y=h/2,Z=d/2;f([0,0,Z],[X,0,0],[0,Y,0],[0,0,1]);f([0,0,-Z],[-X,0,0],[0,Y,0],[0,0,-1]);f([X,0,0],[0,0,-Z],[0,Y,0],[1,0,0]);f([-X,0,0],[0,0,Z],[0,Y,0],[-1,0,0]);f([0,Y,0],[X,0,0],[0,0,-Z],[0,1,0]);f([0,-Y,0],[X,0,0],[0,0,Z],[0,-1,0]);return{p,n,u,i}}
function plane(w,h){return{p:[-w/2,-h/2,0,w/2,-h/2,0,w/2,h/2,0,-w/2,h/2,0],n:[0,0,1,0,0,1,0,0,1,0,0,1],u:[0,1,1,1,1,0,0,0],k:[0,0,0,0],i:[0,1,2,0,2,3]}}
function quad(){return{p:[-.5,0,-.5,.5,0,-.5,.5,0,.5,-.5,0,.5],n:[0,1,0,0,1,0,0,1,0,0,1,0],u:[0,0,1,0,1,1,0,1],i:[0,2,1,0,3,2]}}
function coin(r,d,s){const p=[],n=[],u=[],k=[],i=[];const face=(z,nz,kind)=>{const c=p.length/3;p.push(0,0,z);n.push(0,0,nz);u.push(.5,.5);k.push(kind);
  for(let a=0;a<=s;a++){const A=a/s*Math.PI*2,x=Math.cos(A)*r,y=Math.sin(A)*r;p.push(x,y,z);n.push(0,0,nz);u.push(nz>0?.5+x/r*.5:.5-x/r*.5,.5-y/r*.5);k.push(kind)}
  for(let a=0;a<s;a++)nz>0?i.push(c,c+1+a,c+2+a):i.push(c,c+2+a,c+1+a)};face(d/2,1,0);face(-d/2,-1,1);
  const c0=p.length/3;for(let a=0;a<=s;a++){const A=a/s*Math.PI*2,x=Math.cos(A),y=Math.sin(A);p.push(x*r,y*r,d/2,x*r,y*r,-d/2);n.push(x,y,0,x,y,0);u.push(0,0,0,1);k.push(2,2)}
  for(let a=0;a<s;a++){const q=c0+a*2;i.push(q,q+1,q+2,q+1,q+3,q+2)}return{p,n,u,k,i}}

/* ---------- texturas: fotos reales y reversos dibujados ---------- */
function texFromCanvas(c){const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  const an=gl.getExtension('EXT_texture_filter_anisotropic');if(an)gl.texParameterf(gl.TEXTURE_2D,an.TEXTURE_MAX_ANISOTROPY_EXT,4);return t}
const TW=384,TH=480;let texRetry=new Set();
function rgb(c,a){return`rgba(${c.map(x=>Math.round(x*255)).join(',')},${a==null?1:a})`}
function frontCanvas(it,img,cut){const c=document.createElement('canvas');c.width=TW;c.height=TH;const x=c.getContext('2d'),rc=RARC[it.rareza||''];
  const g=x.createRadialGradient(TW/2,TH*.4,20,TW/2,TH/2,TH*.7);g.addColorStop(0,'#FFFDF8');g.addColorStop(1,rgb(rc.map(v=>v*.35+.6)));x.fillStyle=g;x.fillRect(0,0,TW,TH);
  if(img){const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height;
    if(cut){const s=Math.min((TW-40)/iw,(TH-60)/ih);x.shadowColor='rgba(40,10,60,.45)';x.shadowBlur=22;x.shadowOffsetY=10;x.drawImage(img,(TW-iw*s)/2,(TH-ih*s)/2,iw*s,ih*s);x.shadowColor='transparent'}
    else{const s=Math.max(TW/iw,TH/ih);x.drawImage(img,(TW-iw*s)/2,(TH-ih*s)/2,iw*s,ih*s)}}
  else{x.fillStyle=rgb(rc.map(v=>v*.6));x.font='700 170px Unbounded,system-ui,sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText((it.nombre||'?').slice(0,1).toUpperCase(),TW/2,TH/2+8)}
  const v=x.createLinearGradient(0,0,0,TH);v.addColorStop(0,'rgba(255,255,255,.18)');v.addColorStop(.35,'rgba(255,255,255,0)');v.addColorStop(1,'rgba(30,10,50,.18)');x.fillStyle=v;x.fillRect(0,0,TW,TH);
  return c}
function backCanvas(it,no){const c=document.createElement('canvas');c.width=TW;c.height=TH;const x=c.getContext('2d'),rc=it.rareza?RARC[it.rareza]:[.93,.9,.85];
  const g=x.createLinearGradient(0,0,TW,TH);g.addColorStop(0,rgb(rc));g.addColorStop(1,rgb(rc.map(v=>v*.88)));x.fillStyle=g;x.fillRect(0,0,TW,TH);
  x.globalAlpha=.08;x.strokeStyle='#fff';x.lineWidth=10;for(let k=-TH;k<TW+TH;k+=46){x.beginPath();x.moveTo(k,0);x.lineTo(k-TH,TH);x.stroke()}x.globalAlpha=1;
  x.fillStyle='rgba(43,38,34,.82)';x.textAlign='center';x.font='800 28px "Plus Jakarta Sans",system-ui,sans-serif';x.fillText('KEYHUNT',TW/2,78);
  x.font='700 26px system-ui,sans-serif';x.fillText(no||'',TW/2,122);
  const f=API()&&it.p?API().flag(it.p.iso):'';if(f){x.font='120px system-ui,"Apple Color Emoji","Noto Color Emoji",sans-serif';x.fillText(f,TW/2,290)}
  x.font='800 34px system-ui,sans-serif';const nm=(it.nombre||'').slice(0,22);x.fillText(nm,TW/2,f?380:260);
  x.font='700 24px system-ui,sans-serif';x.globalAlpha=.85;x.fillText(RARN[it.rareza||''].toUpperCase(),TW/2,f?422:300);x.globalAlpha=1;return c}
function loadImg(src){return new Promise((res,rej)=>{const i=new Image();i.decoding='async';i.onload=()=>res(i);i.onerror=rej;i.src=src})}
const SW=200,SH=232,TGW=360,TGH=480,TW2=.69,TH2=.92;
function tagShape(x,w,h,k){const n=w*.2,r=w*.09;x.beginPath();x.moveTo(k+n,k);x.lineTo(w-k-n,k);x.lineTo(w-k,k+n);x.lineTo(w-k,h-k-r);x.quadraticCurveTo(w-k,h-k,w-k-r,h-k);x.lineTo(k+r,h-k);x.quadraticCurveTo(k,h-k,k,h-k-r);x.lineTo(k,k+n);x.closePath()}
function charmCanvas(it,img,cut){const rc=RARC[it.rareza||''],INK='#1D1D22';
  if(img&&cut){const c=document.createElement('canvas');c.width=SW;c.height=SH;const x=c.getContext('2d');const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height,s=Math.min(SW/iw,SH/ih);x.drawImage(img,(SW-iw*s)/2,(SH-ih*s)/2,iw*s,ih*s);return c}
  const c=document.createElement('canvas');c.width=TGW;c.height=TGH;const x=c.getContext('2d'),w=TGW,h=TGH,k=7;
  tagShape(x,w,h,k);x.fillStyle=rgb(rc);x.fill();
  x.save();x.lineWidth=5;x.strokeStyle='rgba(255,255,255,.75)';x.beginPath();x.moveTo(30,110);x.lineTo(30,h-60);x.stroke();x.restore();
  const px=46,py=104,pw=w-px*2,ph=h-py-46,pr=22;
  x.save();x.beginPath();x.roundRect(px,py,pw,ph,pr);x.fillStyle='#FFFFFF';x.fill();x.clip();
  if(img){const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height,s=Math.max(pw/iw,ph/ih);x.drawImage(img,px+(pw-iw*s)/2,py+(ph-ih*s)/2,iw*s,ih*s)}
  else{x.fillStyle=rgb(rc.map(v=>v*.35+.6));x.fillRect(px,py,pw,ph);x.fillStyle=INK;x.font='700 150px Fredoka,"Arial Rounded MT Bold",system-ui,sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText((it.nombre||'?').slice(0,1).toUpperCase(),w/2,py+ph/2+8)}
  x.restore();x.lineWidth=9;x.strokeStyle=INK;x.beginPath();x.roundRect(px,py,pw,ph,pr);x.stroke();
  x.beginPath();x.arc(w/2,56,19,0,7);x.fillStyle='#FBF4E4';x.fill();x.lineWidth=8;x.stroke();
  tagShape(x,w,h,k);x.lineWidth=13;x.strokeStyle=INK;x.lineJoin='round';x.stroke();
  return c}
function charmTex(t){if(t.s0||t.sLoading)return;const it=t.it,a=API(),f=it.fotos&&it.fotos[0],key='s|'+it.id+'|'+(f||'');
  if(texCache.has(key)){const c=texCache.get(key);t.s0=c.t;t.cut=c.cut;t.tg=!c.cut;return}
  const cut=!!(f&&a.CUT.has(f));t.cut=cut;t.tg=!cut;
  if(!f){const c={t:texFromCanvas(charmCanvas(it,null,false)),cut:false};texCache.set(key,c);t.s0=c.t;return}
  t.sLoading=true;loadImg(a.url(f)).then(img=>{if(!gl)return;const c={t:texFromCanvas(charmCanvas(it,img,cut)),cut};texCache.set(key,c);for(const x of tags)if(x.it.id===it.id){x.s0=c.t;x.cut=cut;x.tg=!cut;x.sLoading=false}kick()}).catch(()=>{t.sLoading=false;const c={t:texFromCanvas(charmCanvas(it,null,false)),cut:false};texCache.set(key,c);t.s0=c.t;kick()})}
function tagTex(t){const it=t.it,a=API(),f=it.fotos&&it.fotos[0],key=it.id+'|'+(f||'')+'|'+(it.rareza||'')+'|'+it.nombre;
  if(texCache.has(key)){const c=texCache.get(key);t.t0=c.t0;t.t1=c.t1;return}
  const nn=a.no(it.id),no=nn?a.NO(nn):'';const c={t0:texFromCanvas(frontCanvas(it,null,false)),t1:texFromCanvas(backCanvas(it,no))};texCache.set(key,c);t.t0=c.t0;t.t1=c.t1;
  if(f)loadImg(a.url(f)).then(img=>{if(!gl)return;const nt=texFromCanvas(frontCanvas(it,img,a.CUT.has(f)));gl.deleteTexture(c.t0);c.t0=nt;for(const x of tags)if(x.it.id===it.id)x.t0=nt;if(insp&&insp.t.it.id===it.id)insp.t.t0=nt;kick()}).catch(()=>{})}

/* ---------- datos → vitrinas: 4 filas × 9 ganchos; cada llavero en su gancho, por orden de llegada ---------- */
/* Expositor giratorio de souvenirs: 4 caras × 3 filas × 2 ganchos = 24 por expositor.
   Separaciones calculadas para que nunca se toquen: entre ganchos de una cara 2·TUS=1,04 > etiqueta (0,76) + balanceo máx. (2×0,12);
   entre filas TRS=1,55 > cuelgue del llavero (1,29) + anilla; esquinas: √2·(TR+TLP·.72−TUS) ≈ 1,4. */
const COLS=8,ROWS=3,PER=24,TR=1.0,TUS=.52,TLP=.64,TRS=1.55,TY0=4.8,PSIMAX=.1,SX=.92,SY=1.4,FT=.24,OD=.82,OW=2*(TR+TLP)+.45,OH=7.1,CY=3.45,PITCH=OW+3.4;
let rotT=null;
const CHAIN=.42,TAG_W=1.02,TAG_H=1.28,CW=.66,CH=.74;
let pg=0,pgT=0,pgV=0,pages=1,lastPg=-1,pendingHang=null,zoom=1,zoomT=1,pan=[0,0],panT=[0,0];
function pickItems(){const a=API();if(!a)return[];return[...a.items()].sort((x,y)=>String(x.creado||'').localeCompare(String(y.creado||''))||String(x.id).localeCompare(String(y.id)))}
let introDone=false;
function intro(){if(introDone||RM()||!active||mode!=='hub'||performance.now()-T0>6000){introDone=true;return}introDone=true;const c=hubCam();
  camE=[c.e[0],c.e[1]-.6,c.e[2]*.62];camT=c.tg.slice();fov=c.f;fly={t:0,d:1.6,e0:camE.slice(),t0:camT.slice(),f0:fov,e1:c.e,t1:c.tg,f1:c.f,from:'hub',cb:null};kick()}
function sync(){if(!ok)return;const L_=pickItems(),sig=L_.map(i=>i.id+(i.fotos[0]||'')+i.rareza+i.nombre).join('|');if(sig===tagIds)return;const first=!tagIds;tagIds=sig;
  const old=new Map(tags.map(t=>[t.it.id,t]));const now_=performance.now();
  tags=L_.map((it,k)=>{const o=old.get(it.id);const t=o?Object.assign(o,{it,k}):{it,k,psi:0,psiV:0,born:first?now_+((k%PER))*22:0};if(o&&o.key!==(it.fotos[0]||'')+it.nombre){o.s0=null;o.sLoading=false}t.key=(it.fotos[0]||'')+it.nombre;const i=k%PER,j=i%8;t.page=Math.floor(k/PER);t.r=Math.floor(i/8);t.c=j;t.f=j%4;t.s=j<4?0:1;return t});
  pages=Math.floor(tags.length/PER)+1;if(tags.length&&tags.length%PER!==0)pages=Math.ceil(tags.length/PER);
  if(first&&tags.length){pg=pgT=Math.max(0,Math.ceil(tags.length/PER)-1)}
  pgT=clamp(Math.round(pgT),0,pages-1);
  if(pendingHang){const t=tags.find(x=>x.it.id===pendingHang);if(t){pendingHang=null;pgT=t.page;faceFront(t);t.born=performance.now()+700;t.fx=1}}
  lastPg=-1;if(tags.length)intro();kick()}
function hookFrame(t){const th=t.f*Math.PI/2+rot,n=[Math.sin(th),Math.cos(th)],tg=[Math.cos(th),-Math.sin(th)];return{th,n,tg,u:(t.s?1:-1)*TUS,y:TY0-t.r*TRS,ox:t.page*PITCH}}
function slotPos(t){const h=hookFrame(t),d=TR+TLP*.72;return[h.ox+h.n[0]*d+h.tg[0]*h.u,h.y-.02,h.n[1]*d+h.tg[1]*h.u]}
function faceFront(t){const want=-t.f*Math.PI/2,k=Math.round((rot-want)/(Math.PI*2));rotT=want+k*Math.PI*2;vel=0}
function visTags(){const a=Math.floor(pg-.6),b=Math.ceil(pg+.6);return tags.filter(t=>t.page>=a&&t.page<=b)}
function pageInfo(){const p=Math.round(pgT),n=tags.filter(t=>t.page===p).length;return{page:p,pages,inPage:n,per:PER,total:tags.length}}
function hubD(){const a=W/H,f=a<.75?.5:.46,tv=Math.tan(f/2);let d=(OW*.53)/(tv*a);d=Math.max(d,(OH*.5)/tv/(a<.75?.62:.6));return{d,f,tv,a}}
function clampPan(p,z){const{d,tv,a}=hubD(),hw=d/z*tv*a,hh=d/z*tv;return[clamp(p[0],-Math.max(0,OW/2-hw+.2),Math.max(0,OW/2-hw+.2)),clamp(p[1],-Math.max(0,OH/2-hh+.3),Math.max(0,OH/2-hh+.3))]}
function hubCam(){const{d,f,a}=hubD(),x=pg*PITCH+pan[0],y=CY-(a<.75?.55:.35)+pan[1],dz=d/zoom;return{e:[x+par[0]*.35/zoom,y+.3+par[1]*.12/zoom,dz],tg:[x,y,0],f}}
function setZoom(z,keep){zoomT=clamp(z,1,3);if(zoomT<1.02){zoomT=1;panT=[0,0]}else panT=clampPan(keep||panT,zoomT);emit('zoom',zoomT);kick()}

/* ---------- partículas ---------- */
const NP=40;
function initParts(){const p=new Float32Array(NP*4),c=new Float32Array(NP*4),s=[];for(let k=0;k<NP;k++){s.push({x:(Math.random()-.5)*12,y:Math.random()*6,z:(Math.random()-.5)*10-1,v:.05+Math.random()*.12,ph:Math.random()*6.28,sz:.05+Math.random()*.12,warm:Math.random()})}
  const vao=gl.createVertexArray();gl.bindVertexArray(vao);const bp=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,bp);gl.bufferData(gl.ARRAY_BUFFER,p.byteLength+40000,gl.DYNAMIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);
  const bc=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,bc);gl.bufferData(gl.ARRAY_BUFFER,c.byteLength+40000,gl.DYNAMIC_DRAW);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.FLOAT,false,0,0);gl.bindVertexArray(null);
  parts={s,p,c,vao,bp,bc,cap:p.byteLength+40000}}
function spawnBurst(x,y,z,n,cols,spd){for(let k=0;k<n;k++){const a=Math.random()*6.283,b=Math.acos(2*Math.random()-1),v=(spd||2.2)*(.4+Math.random()*.8);
  burst.push({x,y,z,vx:Math.sin(b)*Math.cos(a)*v,vy:Math.cos(b)*v*.8+1.2,vz:Math.sin(b)*Math.sin(a)*v,life:1,dec:.5+Math.random()*.6,sz:.08+Math.random()*.16,c:cols[k%cols.length]})}
  if(burst.length>900)burst.splice(0,burst.length-900)}

/* ---------- arranque ---------- */
function init(canvas){cv=canvas;try{gl=cv.getContext('webgl2',{antialias:true,alpha:false,premultipliedAlpha:false,powerPreference:'high-performance',preserveDrawingBuffer:false})}catch(_){gl=null}
  if(!gl){document.documentElement.classList.add('no3d');return false}
  try{P.sky=prog(VS_FULL,FS_SKY);P.mesh=prog(VS_MESH,FS_MESH);P.pt=prog(VS_PT,FS_PT);P.beam=prog(VS_MESH,FS_BEAM);P.shad=prog(VS_MESH,FS_SHAD);P.glow=prog(VS_MESH,FS_GLOW);P.aura=prog(VS_MESH,FS_AURA);P.glass=prog(VS_MESH,FS_GLASS);P.rshad=prog(VS_MESH,FS_RSHAD)}catch(e){console.warn('KEYHUNT 4.0 · shaders',e);document.documentElement.classList.add('no3d');gl=null;return false}
  const fv=gl.createVertexArray();gl.bindVertexArray(fv);const fb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,fb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);gl.bindVertexArray(null);G.full=fv;
  G.slab=mesh(slab(TAG_W,TAG_H,.07,.16,7));G.ring=mesh(torus(1,.045,120,14));G.ringGlow=mesh(torus(1,.17,120,14));G.link=mesh(torus(.075,.018,24,8));G.hoop=mesh(torus(.06,.016,24,8));
  G.stage=mesh(cyl(4.3,.22,96,true));G.box=mesh(box(1,1,1));G.charm=mesh(plane(1,1));G.tagS=mesh(slab(CW,CH,.035,.07,5));G.ringS=mesh(torus(.11,.013,28,8));G.linkS=mesh(torus(.03,.008,16,6));G.ped=mesh(cyl(.95,.55,64,true));G.pedTop=mesh(cyl(1.08,.08,64,true));G.beam=mesh(cone(.18,1.25,3.6,48));G.shadow=mesh(quad());G.coin=mesh(coin(.62,.12,72));
  initParts();ok=true;resize();window.addEventListener('resize',resize);
  cv.addEventListener('webglcontextlost',e=>{e.preventDefault();ok=false;cancelAnimationFrame(raf);running=false;document.documentElement.classList.add('no3d')});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else kick()});
  return true}
let dprCap=2.6,perfN=0,perfS=0;
function resize(){if(!cv)return;dpr=Math.min(window.devicePixelRatio||1,dprCap);W=Math.max(1,Math.round(innerWidth*dpr));H=Math.max(1,Math.round(innerHeight*dpr));cv.width=W;cv.height=H;cv.style.width=innerWidth+'px';cv.style.height=innerHeight+'px';kick()}

/* ---------- bucle ---------- */
let covered=false;
function needLoop(){return ok&&!document.hidden&&(mode==='reward'||(!covered&&(active||mode==='inspect')))}
function kick(){if(!needLoop()){if(ok&&!running)frame(performance.now(),true);return}if(!running){running=true;last=performance.now();raf=requestAnimationFrame(frame)}}
function stop(){running=false;cancelAnimationFrame(raf)}
function frame(now,once){const raw=(now-last)/1000;const dt=Math.min(.05,raw||.016);last=now;const t=(now-T0)/1000;
  // resolución adaptable: si el dispositivo no llega a ~45 fps, se reduce la resolución interna (nunca por debajo de 1x)
  if(once!==true&&raw>0&&raw<.25){perfS+=raw;perfN++;if(perfN>=90){const avg=perfS/perfN;perfN=0;perfS=0;if(avg>.024&&dprCap>1.5){dprCap=Math.max(1.5,dprCap-.3);resize()}}}
  step(dt,t);draw(t);
  if(once===true)return;
  const still=RM()&&!dragging&&Math.abs(vel)<1e-4&&!fly&&!(insp&&insp.anim<1)&&!rew&&!burst.length&&Math.abs(dim-dimT)<.01;
  if(needLoop()&&!still)raf=requestAnimationFrame(frame);else running=false}

let camE=[0,3.9,8],camT=[0,1.5,0],fov=.78;
function step(dt,t){const rm=RM();
  dim=lerp(dim,dimT,1-Math.exp(-dt*6));mood=lerp(mood,moodT,1-Math.exp(-dt*3));par[0]=lerp(par[0],parT[0],1-Math.exp(-dt*3));par[1]=lerp(par[1],parT[1],1-Math.exp(-dt*3));
  // vitrinas: arrastre lateral con imán a cada vitrina y balanceo de los llaveros
  zoom+= (zoomT-zoom)*(1-Math.exp(-dt*8));if(Math.abs(zoomT-zoom)<.001)zoom=zoomT;pan=pan.map((v,i)=>v+(panT[i]-v)*(1-Math.exp(-dt*9)));
  const ppg=pg;if(!dragging){pg+=(pgT-pg)*(1-Math.exp(-dt*7.5));if(Math.abs(pgT-pg)<.0005)pg=pgT}
  pgV=(pg-ppg)/Math.max(dt,1e-3);idle+=dt;
  if(!dragging){if(rotT!=null){const kr=1-Math.exp(-dt*5.5);rot+=(rotT-rot)*kr;vel=(rotT-rot)*kr/Math.max(dt,1e-3);if(Math.abs(rotT-rot)<.002){rot=rotT;rotT=null;vel=0}}
    else{vel*=Math.exp(-dt*1.9);if(Math.abs(vel)<.002)vel=0;const auto=(!rm&&mode==='hub'&&idle>3&&zoomT<1.02)?.13:0;rot+=(vel+auto)*dt}}
  for(const tg of visTags()){tg.psiV+=(-tg.psi*34-tg.psiV*3.6+clamp(vel,-3,3)*.9+clamp(pgV,-4,4)*.6)*dt;tg.psi=clamp(tg.psi+tg.psiV*dt,-PSIMAX,PSIMAX);if(Math.abs(tg.psi)>=PSIMAX)tg.psiV*=-.3;if(!rm)tg.psi+=Math.sin(t*1.1+tg.k*.7)*.00018}
  const ip=Math.round(pgT);if(ip!==lastPg){const first=lastPg<0;lastPg=ip;if(!first)Snd.tick();emit('page',pageInfo())}
  // cámara
  const por=innerWidth/innerHeight<.75;let hc=hubCam(),e=hc.e,tg=hc.tg,f=hc.f;
  if(mode==='inspect'&&insp){e=[par[0]*.3,1.95+par[1]*.1,por?10.4:innerWidth/innerHeight<1.05?7.8:5.6];tg=[0,1.45,0];f=.56}
  if(mode==='reward'&&rew){e=[0,1.45,3.4];tg=[0,1.35,0];f=.62}
  if(mode==='trophy'){e=[par[0]*.3,2.3,por?13:9];tg=[0,1.1,0];f=.5}
  if(fly){fly.t+=dt/fly.d;const k=easeIO(fly.t);e=fly.e0.map((v,i)=>lerp(v,fly.e1[i],k));tg=fly.t0.map((v,i)=>lerp(v,fly.t1[i],k));f=lerp(fly.f0,fly.f1,k);if(fly.t>=1){const cb=fly.cb;fly=null;cb&&cb()}}
  else{const kk=1-Math.exp(-dt*5);camE=camE.map((v,i)=>lerp(v,e[i],kk));camT=camT.map((v,i)=>lerp(v,tg[i],kk));fov=lerp(fov,f,kk);e=camE;tg=camT;f=fov}
  if(fly){camE=e;camT=tg;fov=f}
  // inspección
  if(insp){insp.anim=Math.min(1,insp.anim+dt/(rm?.01:1.4));if(!insp.drag){insp.yawV*=Math.exp(-dt*2.2);insp.yaw+=insp.yawV*dt;if(!rm&&insp.anim>=1&&Math.abs(insp.yawV)<.25)insp.yaw+=dt*.35}}
  if(rew){rew.t+=dt;if(rew.t>rew.dur&&!rew.hold)endReward()}
  if(show){show.yawV*=Math.exp(-dt*1.6);show.yaw+=(show.yawV+(rm?0:.55))*dt}
  // partículas
  const s=parts.s;for(const q of s){if(!rm){q.y+=q.v*dt*.5;q.x+=Math.sin(t*.4+q.ph)*.05*dt}if(q.y>6.5){q.y=-.2;q.x=(Math.random()-.5)*12}}
  for(const b of burst){b.vy-=2.6*dt;b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;b.vx*=.985;b.vz*=.985;b.life-=dt*b.dec}
  for(let k=burst.length-1;k>=0;k--)if(burst[k].life<=0)burst.splice(k,1);
  step.cam={e,tg,f}}
function uniformsCommon(pr,V,Pm,e){gl.uniformMatrix4fv(pr.u.uV,false,V);gl.uniformMatrix4fv(pr.u.uP,false,Pm);if(pr.u.uEye)gl.uniform3fv(pr.u.uEye,e);if(pr.u.uL)gl.uniform3fv(pr.u.uL,L);if(pr.u.uDim)gl.uniform1f(pr.u.uDim,dim)}
function drawMesh(g,m,o){const u=P.mesh.u;gl.uniformMatrix4fv(u.uM,false,m);gl.uniform3fv(u.uCol,o.col||[1,1,1]);gl.uniform3fv(u.uCol2,o.col2||o.col||[1,1,1]);gl.uniform1f(u.uTex,o.t0?1:0);gl.uniform1f(u.uMetal,o.metal?1:0);gl.uniform1f(u.uEm,o.em||0);gl.uniform1f(u.uStage,o.stage?1:0);gl.uniform1f(u.uSel,o.sel||0);gl.uniform1f(u.uAlpha,o.alpha==null?1:o.alpha);
  if(o.t0){gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,o.t0);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,o.t1||o.t0)}
  gl.bindVertexArray(g.vao);gl.drawElements(gl.TRIANGLES,g.n,gl.UNSIGNED_SHORT,0)}
const GOLD=[.97,.83,.45],CHROME=[.9,.92,.94];

function inkOn(){gl.uniform1f(P.mesh.u.uInk,1);gl.enable(gl.CULL_FACE);gl.cullFace(HULLF())}
function inkOff(){gl.uniform1f(P.mesh.u.uInk,0);gl.disable(gl.CULL_FACE)}
function HULLF(){return window.__khHull==='back'?gl.BACK:gl.FRONT}
function hull(g,m,sx,sy,sz){if(window.__khNoHull)return;inkOn();drawMesh(g,M.chain(m,M.S3(sx,sy,sz)),{});inkOff()}
function charmModel(t){const p=slotPos(t),h=hookFrame(t),b=born(t);let dy=0,sw=t.psi;if(b<1){dy=(1-backOut(b))*2.4;sw+=(1-b)*.5}
  return M.chain(M.T(p[0],p[1]+dy,p[2]),M.RY(h.th),M.RZ(sw))}
function drawTagAt(base,t,o){const col=RARC[t.it.rareza||''];
  drawMesh(G.link,M.chain(base,M.T(0,-.05,0),M.RY(Math.PI/2),M.RX(Math.PI/2)),{col:GOLD,metal:1});
  drawMesh(G.link,M.chain(base,M.T(0,-.17,0),M.RX(Math.PI/2)),{col:GOLD,metal:1});
  drawMesh(G.hoop,M.chain(base,M.T(0,-.29,0),M.RY(Math.PI/2),M.RX(Math.PI/2)),{col:CHROME,metal:1});
  hull(G.slab,M.chain(base,M.T(0,-CHAIN-TAG_H/2,0)),1.045,1.035,1.9);
  drawMesh(G.slab,M.chain(base,M.T(0,-CHAIN-TAG_H/2,0)),{t0:t.t0,t1:t.t1,col:col,col2:col.map(v=>v*.9+.05),sel:o&&o.sel||0,em:t.it.rareza==='legendario'?.08:0})}
function draw(t){gl.viewport(0,0,W,H);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
  gl.useProgram(P.sky.p);gl.uniform1f(P.sky.u.uT,t);gl.uniform1f(P.sky.u.uDim,dim);gl.uniform1f(P.sky.u.uMood,mood);gl.uniform1f(P.sky.u.uWall,mode==='hub'?1:0);gl.uniform2f(P.sky.u.uRes,W,H);gl.uniform2fv(P.sky.u.uPar,par);gl.bindVertexArray(G.full);gl.drawArrays(gl.TRIANGLES,0,3);
  const c=step.cam||{e:camE,tg:camT,f:fov};let Pm=M.persp(c.f,W/H,.1,60);
  if(mode==='inspect'||mode==='reward'||mode==='trophy'){const S_=M.id();if(mode==='trophy'){S_[13]=innerWidth/innerHeight<.75?.3:.22}else if(mode==='inspect'&&innerWidth>=700){S_[12]=-Math.min(.5,(Math.min(440,innerWidth*.46)+40)/innerWidth)}else S_[13]=mode==='inspect'?(innerWidth/innerHeight<.75?.6:.42):.3;Pm=M.mul(S_,Pm)}
  const V=M.look(c.e,c.tg,[0,1,0]);step.VP=M.mul(Pm,V);
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.CULL_FACE);
  gl.useProgram(P.mesh.p);uniformsCommon(P.mesh,V,Pm,c.e);gl.uniform1f(P.mesh.u.uT,t);gl.uniform1i(P.mesh.u.uT0,0);gl.uniform1i(P.mesh.u.uT1,1);
  if(mode==='hub')drawCabinets(t,V,Pm,c.e);
  if(mode==='inspect'&&insp)drawInspect(t,V,Pm,c.e);
  if(mode==='reward'&&rew)drawReward(t,V,Pm,c.e);
  if(mode==='trophy'&&show)drawShow(t,V,Pm,c.e);
  drawParticles(V,Pm,t)}
function born(tg){if(!tg.born)return 1;const b=(performance.now()-tg.born)/(tg.fx?1000:700);if(b>=1){tg.born=0;if(tg.fx){tg.fx=0;tg.psiV+=2.4;const p=slotPos(tg);spawnBurst(p[0],p[1]-.4,p[2]+.3,RM()?0:22,[[.89,.35,.25],[1,.913,.659],[.663,.827,.902]],1.4);Snd.pop()}return 1}return RM()?1:Math.max(0,b)}
const WHITE=[1,1,1],WHITE2=[.97,.975,.98];
function plaqueCanvas(n){const c=document.createElement('canvas');c.width=1024;c.height=200;const x=c.getContext('2d');
  x.fillStyle='#FFE9A8';x.fillRect(0,0,1024,200);x.lineWidth=16;x.strokeStyle='#1D1D22';x.strokeRect(8,8,1008,184);
  x.fillStyle='#1D1D22';x.textAlign='center';x.textBaseline='middle';x.font='700 104px Fredoka,"Arial Rounded MT Bold",system-ui,sans-serif';x.fillText('Vitrina '+n,512,106);return c}
let ghostT=null;function ghost(){if(ghostT)return ghostT;const c=document.createElement('canvas');c.width=TGW;c.height=TGH;const x=c.getContext('2d');
  x.setLineDash([26,20]);x.lineWidth=11;x.strokeStyle='#BDB8AE';x.lineJoin='round';tagShape(x,TGW,TGH,14);x.stroke();
  x.setLineDash([]);x.beginPath();x.arc(TGW/2,56,17,0,7);x.lineWidth=8;x.stroke();
  x.fillStyle='#C9C4BA';x.font='700 120px Fredoka,"Arial Rounded MT Bold",system-ui,sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText('+',TGW/2,TGH*.58);
  ghostT=texFromCanvas(c);return ghostT}
const plaques=new Map();if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>{plaques.clear()});function plaque(p){if(!plaques.has(p))plaques.set(p,texFromCanvas(plaqueCanvas(p+1)));return plaques.get(p)}
const SKY=[.663,.827,.902],SAND=[.95,.87,.68];
function drawCabinet(ox,V,Pm,e,t){const u=P.mesh.u,o=(x,y,z)=>M.T(ox+x,CY+y,z);
  gl.useProgram(P.mesh.p);gl.uniform1f(u.uInk,0);gl.uniform1f(u.uLed,0);
  const K=.055,bx=(x,y,z,w,h,d,col,dots,k)=>{const m=o(x,y,z);if(k!==0)hull(G.box,m,w+(k||K),h+(k||K),d+(k||K));gl.uniform1f(u.uDots,dots||0);drawMesh(G.box,M.chain(m,M.S3(w,h,d)),{col});gl.uniform1f(u.uDots,0)};
  // sombra plana de tebeo sobre la pared
  bx(.2,-.2,-OD/2-.08,OW,OH,.02,[.92,.86,.74],0,0);
  // fondo de tablero perforado y marco azul cielo con contorno grueso
  bx(0,0,-OD/2+.02,OW-.02,OH-.02,.04,[.995,.985,.955],2,0);
  bx(-OW/2+FT/2,0,0,FT,OH,OD,SKY,0,.14);bx(OW/2-FT/2,0,0,FT,OH,OD,SKY,0,.14);bx(0,OH/2-FT/2,0,OW,FT,OD,SKY,0,.14);bx(0,-OH/2+FT/2,0,OW,FT,OD,SKY,0,.14);
  bx(-OW/2+FT+.005,0,0,.01,OH-FT*2,OD-.06,WHITE2,1,0);bx(OW/2-FT-.005,0,0,.01,OH-FT*2,OD-.06,WHITE2,1,0);
  // patas cortas
  bx(-OW/2+.5,-OH/2-.16,0,.32,.3,OD*.7,SKY,0,.09);bx(OW/2-.5,-OH/2-.16,0,.32,.3,OD*.7,SKY,0,.09);
  // listones de madera por fila y clavijas
  const zb=-OD/2+.041,iw=OW-FT*2-.08,pi=Math.round(ox/PITCH),occ=new Set(tags.filter(x=>x.page===pi).map(x=>x.r*COLS+x.c));
  for(let r=0;r<ROWS;r++){const y=OH/2-FT-.36-r*SY;bx(0,y+.13,zb+.05,iw,.11,.1,SAND,0,.05);
    for(let c=0;c<COLS;c++){const x=(c-(COLS-1)/2)*SX;bx(x,y+.03,zb+.13,.055,.09,.12,WHITE,0,.035)}}
  // huecos libres: etiqueta fantasma discontinua
  gl.uniform1f(u.uCut,1);const g=ghost();
  for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++){if(occ.has(r*COLS+c))continue;const x=(c-(COLS-1)/2)*SX,y=OH/2-FT-.36-r*SY;drawMesh(G.charm,M.chain(o(x,y-.33-TH2/2+.04,zb+.01),M.S3(TW2,TH2,1)),{t0:g})}
  gl.uniform1f(u.uCut,0);
  // cartucho amarillo arriba, un poco ladeado
  const pl=plaque(pi);drawMesh(G.charm,M.chain(o(0,OH/2+.02,OD/2+.06),M.RZ(-.025),M.S3(3.2,.62,1)),{t0:pl})}
const INKO=[[.024,0],[-.024,0],[0,.024],[0,-.024],[.017,.017],[-.017,.017],[.017,-.017],[-.017,-.017]];
function drawCharm(t,V,Pm,e){const m=charmModel(t),sel=t===tags[hover]?.5:0;
  drawMesh(G.ringS,M.chain(m,M.T(0,-.085,0),M.RX(Math.PI/2)),{col:CHROME,metal:1});
  drawMesh(G.linkS,M.chain(m,M.T(0,-.25,0),M.RY(Math.PI/2),M.RX(Math.PI/2)),{col:CHROME,metal:1});drawMesh(G.linkS,M.chain(m,M.T(0,-.3,0),M.RX(Math.PI/2)),{col:CHROME,metal:1});
  charmTex(t);if(!t.s0)return;const u=P.mesh.u,top=-.33;
  gl.uniform1f(u.uCut,1);
  if(t.cut){const cm=M.chain(m,M.T(0,top-CH/2,0),M.S3(CW*1.15,CH*1.15,1));gl.uniform1f(u.uInk,1);for(const[dx,dy]of INKO)drawMesh(G.charm,M.mul(M.T(dx,dy,-.012),cm),{t0:t.s0,sel:0});gl.uniform1f(u.uInk,0);drawMesh(G.charm,cm,{t0:t.s0,sel})}
  else{const cm=M.chain(m,M.T(0,top-TH2/2+.04,0),M.S3(TW2,TH2,1));drawMesh(G.charm,cm,{t0:t.s0,sel})}
  gl.uniform1f(u.uCut,0)}
const STEEL=[.93,.94,.96],RED=[.89,.35,.25],SKYB=[.663,.827,.902];
let signT=null,signKey='';
function signCanvas(){const own=(document.getElementById('hOwn')||{}).textContent||'Mis llaveros',lv=(document.getElementById('hLv')||{}).textContent||'1',xi=document.getElementById('hXp'),fr=xi?parseFloat(xi.style.width)||0:0;
  const c=document.createElement('canvas');c.width=1024;c.height=360;const x=c.getContext('2d'),INK='#1D1D22',F='Fredoka,"Arial Rounded MT Bold",system-ui,sans-serif';
  x.fillStyle=INK;x.beginPath();x.roundRect(26,28,990,324,40);x.fill();
  x.fillStyle='#A9D3E6';x.beginPath();x.roundRect(10,10,980,320,40);x.fill();x.lineWidth=14;x.strokeStyle=INK;x.stroke();
  x.fillStyle=INK;x.textAlign='center';x.textBaseline='middle';x.font='700 34px Barlow,system-ui,sans-serif';x.fillText('S O U V E N I R S',500,62);
  let fs=96;x.font='700 '+fs+'px '+F;while(x.measureText(own).width>900&&fs>50){fs-=4;x.font='700 '+fs+'px '+F}x.fillText(own,500,150);
  x.fillStyle='#FFE9A8';x.beginPath();x.roundRect(220,218,560,78,39);x.fill();x.lineWidth=9;x.stroke();
  x.fillStyle=INK;x.font='700 46px '+F;x.textAlign='left';x.fillText('Nivel '+lv,256,258);
  x.fillStyle='#fff';x.beginPath();x.roundRect(470,240,276,36,18);x.fill();x.lineWidth=7;x.stroke();
  x.save();x.beginPath();x.roundRect(474,244,268,28,14);x.clip();x.fillStyle='#E3593F';x.fillRect(474,244,268*Math.max(0,Math.min(1,fr/100)),28);x.restore();
  return c}
function sign(){const own=(document.getElementById('hOwn')||{}).textContent,lv=(document.getElementById('hLv')||{}).textContent,xi=document.getElementById('hXp'),k=own+'|'+lv+'|'+(xi&&xi.style.width)+'|'+(document.fonts&&document.fonts.status);
  if(k!==signKey||!signT){signKey=k;if(signT)gl.deleteTexture(signT);signT=texFromCanvas(signCanvas())}return signT}
const labT=new Map();function labelTex(code){code=(code||'··').toUpperCase().slice(0,3);if(labT.has(code))return labT.get(code);const c=document.createElement('canvas');c.width=192;c.height=96;const x=c.getContext('2d');
  x.fillStyle='#fff';x.fillRect(0,0,192,96);x.fillStyle='#FFE9A8';x.fillRect(0,0,46,96);x.lineWidth=10;x.strokeStyle='#1D1D22';x.strokeRect(5,5,182,86);x.beginPath();x.moveTo(46,5);x.lineTo(46,91);x.stroke();
  x.fillStyle='#1D1D22';x.font='700 54px Fredoka,"Arial Rounded MT Bold",system-ui,sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(code,119,52);const t=texFromCanvas(c);labT.set(code,t);return t}
function drawTower(p,V,Pm,e,t){const u=P.mesh.u,ox=p*PITCH,base=M.chain(M.T(ox,0,0),M.RY(rot));
  const at=(x,y,z)=>M.chain(base,M.T(x,y,z));
  const rod=(m,w,h,d,col,k)=>{hull(G.box,m,w+(k||.035),h+(k||.035),d+(k||.035));drawMesh(G.box,M.chain(m,M.S3(w,h,d)),{col:col||STEEL,metal:1})};
  gl.useProgram(P.mesh.p);gl.uniform1f(u.uInk,0);gl.uniform1f(u.uLed,0);gl.uniform1f(u.uCut,0);gl.uniform1f(u.uDots,0);
  // sombra plana en el suelo, peana redonda y poste
  drawMesh(G.ped,M.chain(M.T(ox,.004,0),M.S3(1.95,.008,1.95)),{col:[.9,.85,.74]});
  hull(G.ped,M.chain(M.T(ox,0,0),M.S3(1.3,.2,1.3)),1.03,1.15,1.03);drawMesh(G.ped,M.chain(M.T(ox,0,0),M.S3(1.3,.2,1.3)),{col:SKYB});
  const top=TY0+.32,bot=TY0-2*TRS-1.05;
  rod(at(0,(top+.85+.1)/2,0),.075,top+.85-.1,.075,STEEL,.04);
  hull(G.ped,M.chain(M.T(ox,top+.5,0),M.S3(.12,.2,.12)),1.25,1.2,1.25);drawMesh(G.ped,M.chain(M.T(ox,top+.5,0),M.S3(.12,.2,.12)),{col:RED});
  hull(G.ped,M.chain(M.T(ox,bot-.02,0),M.S3(.16,.12,.16)),1.2,1.2,1.2);drawMesh(G.ped,M.chain(M.T(ox,bot-.02,0),M.S3(.16,.12,.16)),{col:STEEL,metal:1});
  // marco ligero: 4 esquinas, aro arriba y abajo y una barra por fila
  const h=top-bot,ym=(top+bot)/2;
  for(const[cx,cz]of[[TR,TR],[-TR,TR],[-TR,-TR],[TR,-TR]])rod(at(cx,ym,cz),.032,h,.032);
  for(let f=0;f<4;f++){const th=f*Math.PI/2,fr=M.chain(base,M.RY(th));
    for(const y of[top,bot])rod(M.chain(fr,M.T(0,y,TR)),2*TR,.038,.038);
    for(let r=0;r<ROWS;r++)rod(M.chain(fr,M.T(0,TY0-r*TRS-.03,TR)),2*TR,.03,.03);
    // ganchos: varilla, punta doblada y capuchón rojo
    for(let r=0;r<ROWS;r++)for(const sd of[-1,1]){const y=TY0-r*TRS,hx=sd*TUS,hm=M.chain(fr,M.T(hx,y,TR),M.RX(-.06));
      rod(M.chain(hm,M.T(0,0,TLP/2)),.032,.032,TLP,STEEL,.028);
      rod(M.chain(hm,M.T(0,.06,TLP)),.032,.13,.032,STEEL,.028);
      hull(G.box,M.chain(hm,M.T(0,.15,TLP)),.1,.08,.1);drawMesh(G.box,M.chain(hm,M.T(0,.15,TLP),M.S3(.075,.06,.075)),{col:RED})}}
  // etiqueta de país en la punta de cada gancho ocupado
  gl.uniform1f(u.uCut,0);
  for(const tg of tags){if(tg.page!==p)continue;const fr=M.chain(base,M.RY(tg.f*Math.PI/2)),hm=M.chain(fr,M.T((tg.s?1:-1)*TUS,TY0-tg.r*TRS,TR),M.RX(-.06));
    const lm=M.chain(hm,M.T(0,-.005,TLP+.04),M.S3(.3,.15,1));hull(G.charm,lm,1.0,1.0,1);drawMesh(G.charm,lm,{t0:labelTex(String(tg.it.pais||tg.it.iso||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').slice(0,3))})}
  // cartel de la cabecera, siempre de cara, sobre el remate
  const sm=M.chain(M.T(ox,top+1.35,.02),M.S3(3.5,1.23,1));gl.uniform1f(u.uCut,1);drawMesh(G.charm,sm,{t0:sign()});gl.uniform1f(u.uCut,0)}
function drawCabinets(t,V,Pm,e){gl.useProgram(P.mesh.p);gl.uniform1f(P.mesh.u.uCut,0);gl.uniform1f(P.mesh.u.uDots,0);
  // suelo de baldosas de tienda
  gl.uniform1f(P.mesh.u.uDots,3);hull(G.box,M.T(pg*PITCH,-.1,-2),60,.2,16.1);drawMesh(G.box,M.chain(M.T(pg*PITCH,-.1,-2),M.S3(60,.2,16)),{col:[.965,.93,.86]});gl.uniform1f(P.mesh.u.uDots,0);
  const a=Math.floor(pg-.6),b=Math.ceil(pg+.6);for(let p=Math.max(0,a);p<=Math.min(pages-1,b);p++)drawTower(p,V,Pm,e,t);
  gl.useProgram(P.mesh.p);for(const tg of visTags()){if(born(tg)<=0)continue;drawCharm(tg,V,Pm,e)}
  gl.useProgram(P.mesh.p)}
function drawInspect(t,V,Pm,e){const a=ease(insp.anim),spin=RM()?0:(1-a)*Math.PI*4;
  gl.uniform3fv(P.mesh.u.uSpot,[0,0,0]);gl.useProgram(P.mesh.p);
  hull(G.ped,M.T(0,-.05,0),1.03,1.01,1.03);drawMesh(G.ped,M.T(0,-.05,0),{col:[1,1,1]});hull(G.pedTop,M.T(0,.48,0),1.03,1.3,1.03);drawMesh(G.pedTop,M.T(0,.48,0),{col:[1,.913,.659]});drawMesh(G.ring,M.chain(M.T(0,.56,0),M.S(1.02)),{col:GOLD,metal:1});
  const y=1.25+(RM()?0:Math.sin(t*1.6)*.035)+(1-a)*1.6,base=M.chain(M.T(0,y+CHAIN+TAG_H/2,0),M.RY(insp.yaw+spin),M.RZ(Math.sin(t*1.1)*.03*(RM()?0:1)));
  drawTagAt(base,insp.t,{sel:.15});
  gl.useProgram(P.beam.p);uniformsCommon(P.beam,V,Pm,e);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.depthMask(false);gl.uniform3fv(P.beam.u.uCol,[1,.97,.9]);gl.uniform1f(P.beam.u.uA,.03*a);
  gl.uniformMatrix4fv(P.beam.u.uM,false,M.T(0,4.2,0));gl.bindVertexArray(G.beam.vao);gl.drawElements(gl.TRIANGLES,G.beam.n,gl.UNSIGNED_SHORT,0);
  gl.useProgram(P.glow.p);uniformsCommon(P.glow,V,Pm,e);gl.uniform3fv(P.glow.u.uCol,[1,.95,.85]);gl.uniform1f(P.glow.u.uA,0.);gl.uniformMatrix4fv(P.glow.u.uM,false,M.chain(M.T(0,.56,0),M.S(1.02)));gl.bindVertexArray(G.ringGlow.vao);gl.drawElements(gl.TRIANGLES,G.ringGlow.n,gl.UNSIGNED_SHORT,0);

  gl.depthMask(true);gl.disable(gl.BLEND)}
let coinTex=null;
function drawReward(t,V,Pm,e){const k=rew.t,a=backOut(Math.min(1,k/.9)),sc=RM()?1:lerp(.2,1,a),spin=RM()?0:Math.max(0,1.4-k)*Math.PI*3+Math.sin(k*1.4)*.25;
  gl.useProgram(P.beam.p);uniformsCommon(P.beam,V,Pm,e);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.depthMask(false);
  for(let j=0;j<10;j++){gl.uniform3fv(P.beam.u.uCol,[1,.93,.8]);gl.uniform1f(P.beam.u.uA,.05*Math.min(1,k*2));gl.uniformMatrix4fv(P.beam.u.uM,false,M.chain(M.T(0,1.5,-.6),M.RZ(j/10*Math.PI*2+t*.25),M.S(1.15)));gl.bindVertexArray(G.beam.vao);gl.drawElements(gl.TRIANGLES,G.beam.n,gl.UNSIGNED_SHORT,0)}
  gl.depthMask(true);gl.disable(gl.BLEND);gl.useProgram(P.mesh.p);
  if(rew.kind==='new'&&rew.t0){const base=M.chain(M.T(0,1.5+CHAIN*.5+TAG_H*.3+(1-a)*2,0),M.RY(spin),M.S(sc*.7));drawTagAt(base,rew.t0,{sel:.4})}
  else if(rew.tex){drawMesh(G.coin,M.chain(M.T(0,1.5+(RM()?0:Math.sin(t*2)*.04),0),M.RY(spin),M.S(sc*.62)),{t0:rew.tex,t1:rew.tex,col:GOLD,col2:GOLD,metal:1})}
}
function drawParticles(V,Pm,t){const s=parts.s,p=parts.p,c=parts.c;let n=0;
  const put=(x,y,z,sz,r,g,b,a)=>{if(n>=NP+burst.length)return;const o=n*4;if(o+4>arr.p.length)return;arr.p[o]=x;arr.p[o+1]=y;arr.p[o+2]=z;arr.p[o+3]=sz;arr.c[o]=r;arr.c[o+1]=g;arr.c[o+2]=b;arr.c[o+3]=a;n++};
  const need=(NP+burst.length)*4;if(!arr.p||arr.p.length<need){arr.p=new Float32Array(need+400);arr.c=new Float32Array(need+400)}
  for(const q of s){const tw=.55+.45*Math.sin(t*1.2+q.ph);put(q.x,q.y,q.z,q.sz*.6,1,.97,.9,tw*.18*dim)}
  for(const b of burst)put(b.x,b.y,b.z,b.sz,b.c[0],b.c[1],b.c[2],Math.max(0,b.life)*1.4);
  gl.useProgram(P.pt.p);gl.uniformMatrix4fv(P.pt.u.uV,false,V);gl.uniformMatrix4fv(P.pt.u.uP,false,Pm);gl.uniform1f(P.pt.u.uPx,H*.9);
  gl.bindVertexArray(parts.vao);gl.bindBuffer(gl.ARRAY_BUFFER,parts.bp);if(arr.p.byteLength>parts.cap){gl.bufferData(gl.ARRAY_BUFFER,arr.p.byteLength,gl.DYNAMIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,parts.bc);gl.bufferData(gl.ARRAY_BUFFER,arr.c.byteLength,gl.DYNAMIC_DRAW);parts.cap=arr.p.byteLength;gl.bindBuffer(gl.ARRAY_BUFFER,parts.bp)}
  gl.bufferSubData(gl.ARRAY_BUFFER,0,arr.p,0,n*4);gl.bindBuffer(gl.ARRAY_BUFFER,parts.bc);gl.bufferSubData(gl.ARRAY_BUFFER,0,arr.c,0,n*4);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.depthMask(false);gl.drawArrays(gl.POINTS,0,n);gl.depthMask(true);gl.disable(gl.BLEND);gl.bindVertexArray(null)}
const arr={p:null,c:null};

/* ---------- interacción ---------- */
const ev={};function on(k,f){(ev[k]=ev[k]||[]).push(f)}function emit(k,v){(ev[k]||[]).forEach(f=>{try{f(v)}catch(_){}})}
let pd=null;
function pick(cx,cy){if(!step.VP||!tags.length)return -1;const x=(cx/innerWidth)*2-1,y=1-(cy/innerHeight)*2;let best=-1,bd=9;
  for(const t of visTags()){if(Math.cos(hookFrame(t).th)<-.15)continue;const m=charmModel(t),cs=[[-TW2*.55,-.1,0],[TW2*.55,-.1,0],[TW2*.55,-.36-TH2,0],[-TW2*.55,-.36-TH2,0]].map(p=>M.xf(step.VP,M.xf(m,p)));
    const xs=cs.map(q=>q[0]),ys=cs.map(q=>q[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
    if(x>=x0&&x<=x1&&y>=y0&&y<=y1){const d=Math.hypot(x-(x0+x1)/2,y-(y0+y1)/2);if(d<bd){bd=d;best=tags.indexOf(t)}}}return best}
function bindHub(el){
  const pts=new Map();let pinch=null;
  el.addEventListener('pointerdown',e=>{if(e.button>0||(e.target.closest&&e.target.closest('button,a,input')))return;pts.set(e.pointerId,[e.clientX,e.clientY]);
    if(pts.size===2){const[a,b]=[...pts.values()];pinch={d0:Math.hypot(a[0]-b[0],a[1]-b[1])||1,z0:zoomT};pd=null;dragging=false;return}pd={x:e.clientX,y:e.clientY,t:performance.now(),lx:e.clientX,lt:performance.now(),id:e.pointerId,axis:null,v:0};idle=0;Snd.unlock()});
  el.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'&&!pd){parT=[(e.clientX/innerWidth-.5)*2,(e.clientY/innerHeight-.5)*-2];const h=pick(e.clientX,e.clientY);if(h!==hover){hover=h;el.style.cursor=h>=0?'pointer':'grab';emit('hover',h>=0?tags[h].it:null)}kick();return}
    if(pts.has(e.pointerId))pts.set(e.pointerId,[e.clientX,e.clientY]);
    if(pinch&&pts.size>=2){const[a,b]=[...pts.values()];setZoom(pinch.z0*Math.hypot(a[0]-b[0],a[1]-b[1])/pinch.d0);return}
    if(!pd||e.pointerId!==pd.id)return;const dx=e.clientX-pd.x,dy=e.clientY-pd.y;
    if(zoomT>1.02){if(!pd.axis&&Math.hypot(dx,dy)>6){pd.axis='p';try{el.setPointerCapture(e.pointerId)}catch(_){}}if(pd.axis==='p'){const{d,tv,a}=hubD(),k=2*d/zoomT*tv/innerHeight;panT=clampPan([panT[0]-(e.clientX-pd.lx)*k,panT[1]+(e.clientY-(pd.ly??pd.y))*k],zoomT);pan=panT.slice();pd.lx=e.clientX;pd.ly=e.clientY;kick()}return}
    if(!pd.axis&&Math.hypot(dx,dy)>8){pd.axis=Math.abs(dx)>Math.abs(dy)*1.1?'x':'y';if(pd.axis==='x'){dragging=true;try{el.setPointerCapture(e.pointerId)}catch(_){}}}
    if(pd.axis==='x'){const now=performance.now(),dd=(e.clientX-pd.lx)*.0105;rot+=dd;rotT=null;pd.v=lerp(pd.v,dd/Math.max(.008,(now-pd.lt)/1000),.5);vel=pd.v;pd.lx=e.clientX;pd.lt=now;idle=0;kick()}});
  const up=e=>{pts.delete(e.pointerId);if(pinch){if(pts.size<2)pinch=null;pd=null;return}if(!pd||e.pointerId!==pd.id)return;const tap=!pd.axis&&performance.now()-pd.t<450;dragging=false;
    if(tap){const k=pick(e.clientX,e.clientY);if(k>=0)tapTag(k)}
    else if(pd.axis==='x'){vel=clamp(pd.v,-7,7);idle=0;if(Math.abs(vel)>2.5)Snd.whoosh(1)}
    pd=null;kick()};
  el.addEventListener('pointerup',up);el.addEventListener('pointercancel',e=>{pts.delete(e.pointerId);pinch=null;dragging=false;pd=null;kick()});
  el.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'){parT=[0,0];if(hover>=0){hover=-1;emit('hover',null)}}});
  el.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();spin(e.key==='ArrowLeft'?-1:1)}})}
function tapTag(k){const tg=tags[k];idle=0;vel*=.2;tg.psiV+=3;Snd.pop();const p=slotPos(tg);spawnBurst(p[0],p[1]-.6,p[2]+.3,RM()?0:10,[[.89,.35,.25],[1,.913,.659]],1);emit('open',tg.it)}
function spin(dir){if(zoomT>1.02)setZoom(1);pgT=clamp(Math.round(pgT)+dir,0,pages-1);idle=0;kick()}
function hang(id){zoomT=1;panT=[0,0];pendingHang=id;idle=0;const t=tags.find(x=>x.it.id===id);if(t){pendingHang=null;pgT=t.page;faceFront(t);t.born=performance.now()+700;t.fx=1}kick()}

/* ---------- ficha: inspección cinemática ---------- */
function inspect(it){if(!ok)return false;const t={it,phi:0,phiV:0,psi:0,psiV:0};tagTex(t);
  const fromHub=mode==='hub'&&active;insp={t,anim:RM()?1:0,yaw:0,yawV:0,drag:false};
  if(fromHub&&!RM()){const k=tags.findIndex(x=>x.it.id===it.id);const sp=k>=0?slotPos(tags[k]):[pg*PITCH,CY,0];const target=[sp[0],sp[1]-.65,sp[2]];
    fly={t:0,d:.6,e0:camE.slice(),t0:camT.slice(),f0:fov,e1:[target[0],target[1]+.1,target[2]+3.2],t1:target,f1:.5,from:'hub',cb:()=>{setMode('inspect');Snd.whoosh(3);flash()}};}
  else{setMode('inspect');flash()}
  dimT=1;moodT=.6;document.documentElement.classList.add('cine');kick();return true}
function endInspect(){if(mode!=='inspect'&&!fly)return;fly=null;insp=null;moodT=0;document.documentElement.classList.remove('cine');setMode(show&&document.documentElement.classList.contains('on-trophy')?'trophy':'hub');kick()}
function setMode(m){mode=m;if(m==='inspect'&&insp){camE=[0,2.2,4.6];camT=[0,1.4,0];fov=.62}if(m==='hub'){const c=hubCam();camE=[c.e[0],c.e[1],c.e[2]*.8];camT=c.tg.slice();fov=c.f}kick()}
function bindInspect(el){let p0=null;
  el.addEventListener('pointerdown',e=>{if(!insp)return;p0={x:e.clientX,lx:e.clientX,lt:performance.now(),id:e.pointerId};insp.drag=true;try{el.setPointerCapture(e.pointerId)}catch(_){}});
  el.addEventListener('pointermove',e=>{if(!p0||!insp||e.pointerId!==p0.id)return;const now=performance.now(),d=(e.clientX-p0.lx)*.012;insp.yaw+=d;insp.yawV=lerp(insp.yawV,d/Math.max(.008,(now-p0.lt)/1000),.5);p0.lx=e.clientX;p0.lt=now;kick()});
  const up=e=>{if(!p0)return;if(insp){insp.drag=false;if(Math.abs(e.clientX-p0.x)<6){insp.t.psiV=4;const sp=RM()?0:12;spawnBurst(0,1.6,0,sp,[[.89,.35,.25],[1,.913,.659]],1.2);Snd.pop()}}p0=null;kick()};
  el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up)}
function flash(){const f=document.getElementById('w4flash');if(!f||RM())return;f.classList.remove('go');void f.offsetWidth;f.classList.add('go')}

/* ---------- recompensas ---------- */
function coinCanvas(svg,title){const c=document.createElement('canvas');c.width=c.height=512;const x=c.getContext('2d');
  const g=x.createRadialGradient(200,180,20,256,256,260);g.addColorStop(0,'#FBF1DC');g.addColorStop(.55,'#E3C88F');g.addColorStop(1,'#B8955A');x.fillStyle=g;x.beginPath();x.arc(256,256,256,0,7);x.fill();
  x.strokeStyle='rgba(255,250,220,.75)';x.lineWidth=10;x.beginPath();x.arc(256,256,226,0,7);x.stroke();x.strokeStyle='rgba(120,60,10,.45)';x.lineWidth=4;x.beginPath();x.arc(256,256,212,0,7);x.stroke();
  return new Promise(res=>{if(!svg){res(c);return}const img=new Image();img.onload=()=>{x.drawImage(img,96,96,320,320);res(c)};img.onerror=()=>res(c);img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)})}
async function reward(a){if(!ok)return false;const svg=a&&a.svg?a.svg:null;const c=await coinCanvas(svg,a&&a.t);if(rew&&rew.tex)gl.deleteTexture(rew.tex);
  rew={kind:'ach',t:0,dur:4.2,hold:true,tex:texFromCanvas(c)};startReward();return true}
function drop(it){if(!ok||!it)return false;const t={it,phi:0,phiV:0,psi:0,psiV:0};tagTex(t);rew={kind:'new',t:0,dur:2.6,hold:false,t0:t};startReward();return true}
let prevMode='hub';
function startReward(){prevMode=mode==='reward'?prevMode:mode;mode='reward';moodT=.25;document.documentElement.classList.add('rew');Snd.fanfare();
  if(!RM()){spawnBurst(0,1.4,0,46,[[.89,.35,.25],[1,.913,.659],[.663,.827,.902],[.61,.77,.63]],2.4)}kick()}
function endReward(){if(!rew)return;rew=null;document.documentElement.classList.remove('rew');mode=prevMode==='reward'?'hub':prevMode;if(mode==='trophy'&&!show)mode='hub';moodT=mode==='inspect'?.6:0;emit('rewardEnd');kick()}

/* ---------- sala de trofeos: la última medalla gira sobre su pedestal ---------- */
let show=null;
async function showcase(a){if(!ok)return false;const c=await coinCanvas(a&&a.svg,a&&a.t);if(show&&show.tex)gl.deleteTexture(show.tex);show={tex:texFromCanvas(c),yaw:0,yawV:0,t:0,key:a&&a.t};if(mode!=='reward'&&mode!=='inspect'){mode='trophy';camE=[0,2.4,6.5];camT=[0,1.4,0];fov=.6}kick();return true}
function endShowcase(){if(mode==='trophy'){mode='hub';kick()}}
function tapShow(){if(!show)return;show.yawV+=9;Snd.pop();if(!RM())spawnBurst(0,1.55,0,24,[[.89,.35,.25],[1,.913,.659]],1.8);kick()}
function drawShow(t,V,Pm,e){const k=show;gl.useProgram(P.mesh.p);hull(G.ped,M.T(0,-.05,0),1.03,1.01,1.03);drawMesh(G.ped,M.T(0,-.05,0),{col:[1,1,1]});hull(G.pedTop,M.T(0,.48,0),1.03,1.3,1.03);drawMesh(G.pedTop,M.T(0,.48,0),{col:[1,.913,.659]});drawMesh(G.ring,M.chain(M.T(0,.56,0),M.S(1.02)),{col:GOLD,metal:1});
  if(k.tex)drawMesh(G.coin,M.chain(M.T(0,1.5+(RM()?0:Math.sin(t*1.8)*.05),0),M.RY(k.yaw),M.S(.85)),{t0:k.tex,t1:k.tex,col:GOLD,col2:GOLD,metal:1});
  gl.useProgram(P.beam.p);uniformsCommon(P.beam,V,Pm,e);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.depthMask(false);gl.uniform3fv(P.beam.u.uCol,[1,.97,.9]);gl.uniform1f(P.beam.u.uA,.06);gl.uniformMatrix4fv(P.beam.u.uM,false,M.T(0,4.4,0));gl.bindVertexArray(G.beam.vao);gl.drawElements(gl.TRIANGLES,G.beam.n,gl.UNSIGNED_SHORT,0);
  for(let j=0;j<8;j++){gl.uniform3fv(P.beam.u.uCol,[1,.93,.8]);gl.uniform1f(P.beam.u.uA,.025);gl.uniformMatrix4fv(P.beam.u.uM,false,M.chain(M.T(0,1.5,-.8),M.RZ(j/8*Math.PI*2+t*.12),M.S(1.2)));gl.drawElements(gl.TRIANGLES,G.beam.n,gl.UNSIGNED_SHORT,0)}
  gl.depthMask(true);gl.disable(gl.BLEND)}

/* ---------- sonido opcional (sintetizado, sin archivos) ---------- */
const Snd=(()=>{let ac=null,on=false;try{on=localStorage.getItem('kh4-sound')==='1'}catch(_){}
  const ctx=()=>{if(!on)return null;if(!ac){try{ac=new(window.AudioContext||window.webkitAudioContext)()}catch(_){return null}}if(ac.state==='suspended')ac.resume();return ac};
  function tone(f,d,type,vol,slide,delay){const a=ctx();if(!a)return;const t=a.currentTime+(delay||0),o=a.createOscillator(),g=a.createGain();o.type=type||'sine';o.frequency.setValueAtTime(f,t);if(slide)o.frequency.exponentialRampToValueAtTime(slide,t+d);
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol||.12,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g).connect(a.destination);o.start(t);o.stop(t+d+.05)}
  function noise(d,vol,f0,f1){const a=ctx();if(!a)return;const n=a.createBufferSource(),b=a.createBuffer(1,a.sampleRate*d,a.sampleRate),ch=b.getChannelData(0);for(let i=0;i<ch.length;i++)ch[i]=Math.random()*2-1;n.buffer=b;
    const fl=a.createBiquadFilter();fl.type='bandpass';fl.Q.value=1.2;const t=a.currentTime;fl.frequency.setValueAtTime(f0,t);fl.frequency.exponentialRampToValueAtTime(f1,t+d);const g=a.createGain();g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+d);n.connect(fl).connect(g).connect(a.destination);n.start(t)}
  let lt=0;
  return{get on(){return on},set(v){on=!!v;try{localStorage.setItem('kh4-sound',on?'1':'0')}catch(_){}if(on){ctx();tone(880,.12,'triangle',.08)}},unlock(){if(on)ctx()},
    tick(){const n=performance.now();if(n-lt<45)return;lt=n;tone(1900,.035,'square',.025)},pop(){tone(520,.12,'triangle',.12,980)},
    whoosh(v){noise(.35,.05*Math.min(1,v/4)+.02,300,2400)},
    fanfare(){[523,659,784,1047].forEach((f,i)=>tone(f,.32,'triangle',.09,null,i*.09));tone(1568,.6,'sine',.05,null,.38)}}})();

/* ---------- API pública ---------- */
window.W4={init,bindHub,bindInspect,sync,on,spin,hang,setZoom,get zoom(){return zoomT},inspect,endInspect,reward,drop,endReward,showcase,endShowcase,tapShow,Snd,
  setActive(v){active=!!v;dimT=1;if(active)kick();else if(mode==='hub'||mode==='trophy')stop()},
  setCovered(v){v=!!v;if(v===covered)return;covered=v;if(v&&mode!=='reward')stop();else kick()},
  setPar(x,y){parT=[x,y];kick()},
  get ok(){return ok},get mode(){return mode},get page(){return pageInfo()},get count(){return tags.length},
  _screenOf(id){const t=tags.find(x=>x.it.id===id);if(!t||!step.VP)return null;const q=M.xf(step.VP,M.xf(charmModel(t),[0,-.33-TH2/2,0]));return[(q[0]+1)/2*innerWidth,(1-q[1])/2*innerHeight]},
  get rot(){return rot},_slotOf(id){const t=tags.find(x=>x.it.id===id);return t?{page:t.page,r:t.r,f:t.f,s:t.s}:null},
  _debug(){return{mode,tags:tags.length,page:Math.round(pgT),pages,pg,running,W,H}}};
})();
