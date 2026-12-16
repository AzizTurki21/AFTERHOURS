(() => {
'use strict';
const app = document.getElementById('app');
const DEFAULT_BINDS = {forward:'KeyW',back:'KeyS',left:'KeyA',right:'KeyD',jump:'Space',crouch:'ControlLeft',run:'ShiftLeft',interact:'KeyE',flash:'KeyF',settings:'Escape'};
const saved = (k,d) => { try { const v=localStorage.getItem(k); return v===null?d:JSON.parse(v); } catch { return d; } };
let binds={...DEFAULT_BINDS,...saved('ah_binds',{})};
let sensitivity=Number(saved('ah_sens',0.85));
let invertX=!!saved('ah_invertX',false), invertY=!!saved('ah_invertY',false);
let volume=Number(saved('ah_vol',68)), quality=saved('ah_quality','high');
let gl,program,worldBuffer,viewBuffer,uniforms={},vertexData=[],colliders=[],objects=[],hideSpots=[],lights=[],ambientGain=null,heartbeatTimer=0;
let gameOn=false,last=0,keys={},roundTime=360,footTimer=0,ambient=null,monster={x:0,z:0,active:false},secretOpen=false;
const player={x:0,y:0,z:0,yaw:0,pitch:0,vy:0,ground:true,hidden:false,hideSpot:null,previous:null,flash:true,battery:100,alive:true,role:'HIDER',moving:false};
const MAP=[
'#########################',
'#.....#...........#.....#',
'#.....#...........#.....#',
'#.....#..####.....#.....#',
'#.....#..#..#.....#.....#',
'#######..#..#######.....#',
'#........#..............#',
'#..#######..............#',
'#..#.....#..#########...##',
'#..#.....#..#.......#....#',
'#..#.....#..#.......#....#',
'#..#######..#.......#....#',
'#...........#.......#....#',
'#########...#########....#',
'#.......................#',
'#....####...........######',
'#....#..#...........#....#',
'#....#..#...........#....#',
'#....####...........#....#',
'#.......................#',
'#########################'
];
const CELL=2,OX=-25,OZ=-21,WALL_H=4.25;
const world=(gx,gz)=>[OX+gx*CELL,OZ+gz*CELL];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const vec=(x=0,y=0,z=0)=>[x,y,z];
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const muls=(a,s)=>a.map(v=>v*s);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>muls(a,1/(Math.hypot(...a)||1));
function rand(seed){let x=seed>>>0;return()=>{x=(x*1664525+1013904223)>>>0;return x/4294967296;};}
function textureCanvas(kind){
  const c=document.createElement('canvas');c.width=512;c.height=512;const g=c.getContext('2d'),r=rand(kind.length*917+kind.charCodeAt(0)*31);
  const noise=(n,alpha)=>{g.globalAlpha=alpha;for(let i=0;i<n;i++){const x=r()*512,y=r()*512,s=1+r()*4;g.fillStyle=r()>.5?'#000':'#fff';g.fillRect(x,y,s,s);}g.globalAlpha=1;};
  if(kind==='floor'){
    g.fillStyle='#252725';g.fillRect(0,0,512,512);
    for(let y=0;y<2;y++)for(let x=0;x<2;x++){g.fillStyle=(x+y)%2?'#b8b2a1':'#303230';g.fillRect(x*256+3,y*256+3,250,250);}
    g.strokeStyle='#171a19';g.lineWidth=7;for(let i=0;i<=2;i++){g.beginPath();g.moveTo(i*256,0);g.lineTo(i*256,512);g.stroke();g.beginPath();g.moveTo(0,i*256);g.lineTo(512,i*256);g.stroke();}
    for(let i=0;i<38;i++){const x=r()*512,y=r()*512;g.fillStyle=`rgba(24,22,18,${.04+r()*.13})`;g.beginPath();g.ellipse(x,y,5+r()*34,2+r()*13,r()*3,0,Math.PI*2);g.fill();}
    noise(6000,.10);
  } else if(kind==='wall'){
    g.fillStyle='#5e625c';g.fillRect(0,0,512,512);
    const tw=128,th=128;for(let y=0;y<4;y++)for(let x=0;x<4;x++){const v=90+Math.floor(r()*30);g.fillStyle=`rgb(${v},${v+5},${v-3})`;g.fillRect(x*tw+3,y*th+3,tw-6,th-6);g.fillStyle='rgba(220,218,196,.08)';g.fillRect(x*tw+7,y*th+8,tw-14,4);}
    g.strokeStyle='#292e2b';g.lineWidth=7;for(let i=0;i<=4;i++){g.beginPath();g.moveTo(i*tw,0);g.lineTo(i*tw,512);g.stroke();g.beginPath();g.moveTo(0,i*th);g.lineTo(512,i*th);g.stroke();}
    for(let i=0;i<110;i++){g.fillStyle=`rgba(20,18,15,${.04+r()*.25})`;g.beginPath();g.ellipse(r()*512,r()*512,3+r()*20,2+r()*14,r()*3,0,7);g.fill();}noise(4500,.09);
  } else if(kind==='plaster'){
    g.fillStyle='#6b6b5d';g.fillRect(0,0,512,512);for(let i=0;i<40;i++){g.fillStyle=`rgba(30,28,23,${.05+r()*.2})`;g.fillRect(r()*512,r()*512,20+r()*100,4+r()*25);}g.strokeStyle='rgba(20,20,17,.4)';for(let i=0;i<18;i++){let x=r()*512,y=r()*512;g.beginPath();g.moveTo(x,y);for(let k=0;k<5;k++){x+=(r()-.5)*60;y+=r()*35;g.lineTo(x,y);}g.stroke();}noise(6500,.12);
  } else if(kind==='metal'){
    g.fillStyle='#39403e';g.fillRect(0,0,512,512);for(let y=20;y<512;y+=112){g.fillStyle='#4b514d';g.fillRect(8,y,496,98);g.fillStyle='#252a28';g.fillRect(8,y+94,496,5);}g.strokeStyle='#777b70';g.lineWidth=2;g.strokeRect(12,12,488,488);for(let i=0;i<180;i++){g.strokeStyle=`rgba(8,10,9,${r()*.4})`;g.beginPath();let x=r()*512,y=r()*512;g.moveTo(x,y);g.lineTo(x+(r()-.5)*45,y+(r()-.5)*8);g.stroke();}noise(4000,.10);
  } else if(kind==='fabric'){
    g.fillStyle='#77766b';g.fillRect(0,0,512,512);for(let i=0;i<512;i+=5){g.strokeStyle=i%10?'rgba(20,20,18,.09)':'rgba(240,235,215,.07)';g.beginPath();g.moveTo(i,0);g.lineTo(i,512);g.stroke();}noise(6500,.09);
  } else if(kind==='wood'){
    g.fillStyle='#49382a';g.fillRect(0,0,512,512);for(let i=0;i<30;i++){g.strokeStyle=`rgba(${r()>0.5?160:10},${r()>0.5?120:5},${r()>0.5?80:0},${.08+r()*.13})`;g.lineWidth=1+r()*7;let y=r()*512;g.beginPath();g.moveTo(0,y);for(let x=0;x<=512;x+=20)g.lineTo(x,y+Math.sin(x*.025+i)*7);g.stroke();}noise(2500,.08);
  } else if(kind==='bulb'){
    g.fillStyle='#c9bc93';g.fillRect(0,0,512,512);g.fillStyle='rgba(255,244,206,.65)';g.fillRect(18,18,476,476);noise(700,.025);
  } else {
    g.fillStyle='#232827';g.fillRect(0,0,512,512);g.strokeStyle='#505753';g.lineWidth=4;for(let x=0;x<=512;x+=128){g.beginPath();g.moveTo(x,0);g.lineTo(x,512);g.stroke();}for(let y=0;y<=512;y+=128){g.beginPath();g.moveTo(0,y);g.lineTo(512,y);g.stroke();}noise(2500,.07);
  }
  return c;
}
function createTextures(){return ['floor','wall','plaster','metal','fabric','wood','ceiling','bulb'].map(k=>{const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,textureCanvas(k));gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);return tex;});}
function addBox(x,y,z,sx,sy,sz,mat=1,solid=true,tag='',topMat=mat){
  const h=[[-.5,-.5,-.5],[.5,-.5,-.5],[.5,.5,-.5],[-.5,.5,-.5],[-.5,-.5,.5],[.5,-.5,.5],[.5,.5,.5],[-.5,.5,.5]];
  const faces=[{q:[0,1,2,0,2,3],n:[0,0,-1],u:sx,v:sy,m:mat,ax:0,ay:1},{q:[5,4,7,5,7,6],n:[0,0,1],u:sx,v:sy,m:mat,ax:0,ay:1},{q:[4,0,3,4,3,7],n:[-1,0,0],u:sz,v:sy,m:mat,ax:2,ay:1},{q:[1,5,6,1,6,2],n:[1,0,0],u:sz,v:sy,m:mat,ax:2,ay:1},{q:[3,2,6,3,6,7],n:[0,1,0],u:sx,v:sz,m:topMat,ax:0,ay:2},{q:[4,5,1,4,1,0],n:[0,-1,0],u:sx,v:sz,m:mat,ax:0,ay:2}];
  for(const f of faces){for(const id of f.q){const p=h[id],u=(p[f.ax]+.5)*f.u,v=(p[f.ay]+.5)*f.v;vertexData.push(x+p[0]*sx,y+p[1]*sy,z+p[2]*sz,...f.n,u,v,f.m);}}
  if(solid)colliders.push({x,z,hx:sx/2,hz:sz/2,tag});
  if(tag)objects.push({x,y,z,tag,sx,sy,sz});
}
function addLight(gx,gz,power=1){const [x,z]=world(gx,gz);lights.push([x,3.65,z,power]);addBox(x,4.0,z,1.25,.1,.42,6,false,'fixture');addBox(x,3.9,z,.95,.05,.22,7,false,'bulb');}
function buildWorld(){vertexData=[];colliders=[];objects=[];hideSpots=[];lights=[];secretOpen=false;
 for(let gz=0;gz<MAP.length;gz++)for(let gx=0;gx<MAP[gz].length;gx++){
   const [x,z]=world(gx,gz);addBox(x,-.12,z,CELL,.24,CELL,0,false,'',0);
   if(MAP[gz][gx]==='#')addBox(x,WALL_H/2,z,CELL,WALL_H,CELL,1,true,'wall');
   else addBox(x,WALL_H+.08,z,CELL,.16,CELL,6,false,'',6);
 }
 for(let gz=1;gz<MAP.length-1;gz+=3)for(let gx=1;gx<MAP[gz].length-1;gx+=4)if(MAP[gz][gx]!== '#')addLight(gx,gz,.85);
 // corridor services and hospital room trim
 for(let gz=1;gz<20;gz+=2){const [x,z]=world(12,gz);if(MAP[gz][12]!== '#')addBox(x,.12,z,1.8,.12,.08,3,false);}
 // Reception and nurses' station
 let [x,z]=world(3,8);addBox(x,.72,z,4.1,1.35,1.15,5,true,'desk');addBox(x,1.42,z,4.18,.12,1.22,5,false);addBox(x,1.65,z-.48,.55,.42,.12,3,false);addBox(x,1.6,z+.38,.25,.35,.08,3,false);
 // Hospital beds with frames, mattresses, pillows and wheels; tag base for hide interaction
 const bedCells=[[3,2],[4,2],[3,3],[15,9],[17,9],[15,10]];
 bedCells.forEach(([gx,gz],i)=>{const [bx,bz]=world(gx,gz);addBox(bx,.11,bz,1.38,.18,2.15,3,true,'bed-frame');addBox(bx,.49,bz,1.28,.22,2.02,4,false,'bed');addBox(bx,.63,bz-.72,.88,.12,.48,4,false);addBox(bx,.76,bz-1.08,1.36,.1,.08,3,false);addBox(bx-.78,.4,bz-.9,.08,.72,.08,3,false);addBox(bx+.78,.4,bz-.9,.08,.72,.08,3,false);addBox(bx-.78,.4,bz+.9,.08,.72,.08,3,false);addBox(bx+.78,.4,bz+.9,.08,.72,.08,3,false);for(const dx of [-.56,.56])for(const dz of [-.82,.82])addBox(bx+dx,.1,bz+dz,.12,.18,.12,3,false);hideSpots.push({x:bx,z:bz,kind:'bed',label:'UNDER THE BED',approach:2.05});});
 // Lockers with individual doors and handles
 const lockCells=[[20,3],[21,3],[20,4],[2,16],[3,16]];
 lockCells.forEach(([gx,gz])=>{const [lx,lz]=world(gx,gz);addBox(lx,1.25,lz,.92,2.5,1.0,3,true,'locker-body');addBox(lx,1.27,lz-.515,.83,2.36,.055,3,false,'locker');addBox(lx+.28,1.28,lz-.56,.035,.16,.045,5,false);addBox(lx,2.15,lz-.57,.2,.04,.05,5,false);hideSpots.push({x:lx,z:lz,kind:'locker',label:'INSIDE THE LOCKER',approach:1.55});});
 // Treatment-room desks, exam bench, chairs and curtain rails
 for(const [gx,gz] of [[18,16],[20,16]]){const [a,b]=world(gx,gz);addBox(a,.95,b,2.2,.12,1.2,5,true,'desk');addBox(a-.9,.48,b,.1,.95,1.0,3,true);addBox(a+.9,.48,b,.1,.95,1.0,3,true);addBox(a,.42,b+1.15,.62,.85,.62,3,true,'chair');}
 const [tx,tz]=world(7,6);addBox(tx,.72,tz,2.1,1.15,.9,3,true,'cabinet');addBox(tx,.72,tz-.48,1.85,1.02,.04,3,false);
 // A deep hidden service route behind the movable-looking bookshelf
 const [sx,sz]=world(10,6);if(!secretOpen){addBox(sx,1.85,sz,1.8,3.7,.16,2,true,'secret-door');addBox(sx,1.5,sz-.24,1.55,2.65,.08,5,false,'bookshelf');}else{addBox(sx+1.35,1.5,sz-.24,1.55,2.65,.08,5,false,'bookshelf');}
 // crawlspace mouth; crouched players can reach the opening
 const [vx,vz]=world(8,14);addBox(vx,2.55,vz,1.8,.14,.8,3,false,'vent-frame');addBox(vx,2.15,vz-.42,1.8,.08,.08,3,false);
 // pipework, wall-mounted signs and emergency exit
 for(let gx=2;gx<23;gx+=4){const [px,pz]=world(gx,1);addBox(px,3.6,pz,.16,.16,2,3,false);}
 const [ex,ez]=world(22,19);addBox(ex,3.45,ez,1.15,.24,.1,2,false);addBox(ex,3.45,ez-.07, .8,.1,.05,6,false);
}
const VS=`attribute vec3 aPos;attribute vec3 aNormal;attribute vec2 aUv;attribute float aMat;uniform mat4 uVP;varying vec3 vPos;varying vec3 vNormal;varying vec2 vUv;varying float vMat;void main(){vPos=aPos;vNormal=aNormal;vUv=aUv;vMat=aMat;gl_Position=uVP*vec4(aPos,1.0);}`;
const FS=`precision mediump float;varying vec3 vPos;varying vec3 vNormal;varying vec2 vUv;varying float vMat;uniform sampler2D t0;uniform sampler2D t1;uniform sampler2D t2;uniform sampler2D t3;uniform sampler2D t4;uniform sampler2D t5;uniform sampler2D t6;uniform sampler2D t7;uniform vec3 uEye;uniform vec3 uDir;uniform float uFlash;uniform float uTime;uniform vec4 uL0;uniform vec4 uL1;uniform vec4 uL2;uniform vec4 uL3;void main(){vec3 base;if(vMat<0.5)base=texture2D(t0,vUv).rgb;else if(vMat<1.5)base=texture2D(t1,vUv).rgb;else if(vMat<2.5)base=texture2D(t2,vUv).rgb;else if(vMat<3.5)base=texture2D(t3,vUv).rgb;else if(vMat<4.5)base=texture2D(t4,vUv).rgb;else if(vMat<5.5)base=texture2D(t5,vUv).rgb;else if(vMat<6.5)base=texture2D(t6,vUv).rgb;else base=texture2D(t7,vUv).rgb;vec3 N=normalize(vNormal);vec3 toP=vPos-uEye;float dist=length(toP);float cone=dot(normalize(toP),normalize(uDir));float spot=smoothstep(.78,.93,cone)*uFlash*max(0.0,1.0-dist/19.0);float ambient=.12;vec3 d0=uL0.xyz-vPos;float r0=length(d0);vec3 d1=uL1.xyz-vPos;float r1=length(d1);vec3 d2=uL2.xyz-vPos;float r2=length(d2);vec3 d3=uL3.xyz-vPos;float r3=length(d3);float pLights=max(dot(N,normalize(d0)),0.0)*uL0.w/(1.0+.12*r0+.035*r0*r0)+max(dot(N,normalize(d1)),0.0)*uL1.w/(1.0+.12*r1+.035*r1*r1)+max(dot(N,normalize(d2)),0.0)*uL2.w/(1.0+.12*r2+.035*r2*r2)+max(dot(N,normalize(d3)),0.0)*uL3.w/(1.0+.12*r3+.035*r3*r3);vec3 L=normalize(uEye+uDir*2.0-vPos);float diffuse=max(dot(N,L),0.0);float flicker=.94+.06*sin(uTime*7.0+vPos.x*1.7);float illum=ambient+pLights*.35+spot*(.32+.88*diffuse)*flicker;if(vMat>6.5)illum=max(illum,.9);vec3 col=base*illum;float fog=smoothstep(13.0,33.0,dist);col=mix(col,vec3(.008,.010,.011),fog*.96);float grain=fract(sin(dot(gl_FragCoord.xy+uTime,vec2(12.9898,78.233)))*43758.5453);col*=.97+grain*.035;gl_FragColor=vec4(col,1.0);}`;
function compile(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s;}
let textures=[];
function initGL(){const canvas=document.getElementById('world');gl=canvas.getContext('webgl',{antialias:true,alpha:false,powerPreference:'high-performance'});if(!gl)throw new Error('Your browser does not support WebGL. Please enable hardware acceleration.');program=gl.createProgram();gl.attachShader(program,compile(gl.VERTEX_SHADER,VS));gl.attachShader(program,compile(gl.FRAGMENT_SHADER,FS));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));gl.useProgram(program);const names=['aPos','aNormal','aUv','aMat'];uniforms={};for(const n of names)uniforms[n]=gl.getAttribLocation(program,n);for(const n of ['uVP','uEye','uDir','uFlash','uTime','uL0','uL1','uL2','uL3'])uniforms[n]=gl.getUniformLocation(program,n);for(let i=0;i<8;i++){const loc=gl.getUniformLocation(program,'t'+i);gl.uniform1i(loc,i);}textures=createTextures();worldBuffer=gl.createBuffer();viewBuffer=gl.createBuffer();gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);resize();window.addEventListener('resize',resize);}
function resize(){if(!gl)return;const d=quality==='low'?1:quality==='medium'?Math.min(devicePixelRatio||1,1.2):Math.min(devicePixelRatio||1,1.7);gl.canvas.width=Math.floor(innerWidth*d);gl.canvas.height=Math.floor(innerHeight*d);gl.viewport(0,0,gl.canvas.width,gl.canvas.height);}
function perspective(fov,aspect,near,far){const f=1/Math.tan(fov/2),nf=1/(near-far);return new Float32Array([f/aspect,0,0,0,0,f,0,0,0,0,(far+near)*nf,-1,0,0,2*far*near*nf,0]);}
function lookAt(eye,center,up){const z=norm(sub(eye,center)),x=norm(cross(up,z)),y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]);}
function multiply(a,b){const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o;}
function bindTextures(){for(let i=0;i<textures.length;i++){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,textures[i]);}}
function uploadWorld(){gl.bindBuffer(gl.ARRAY_BUFFER,worldBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertexData),gl.STATIC_DRAW);const stride=9*4;gl.enableVertexAttribArray(uniforms.aPos);gl.vertexAttribPointer(uniforms.aPos,3,gl.FLOAT,false,stride,0);gl.enableVertexAttribArray(uniforms.aNormal);gl.vertexAttribPointer(uniforms.aNormal,3,gl.FLOAT,false,stride,12);gl.enableVertexAttribArray(uniforms.aUv);gl.vertexAttribPointer(uniforms.aUv,2,gl.FLOAT,false,stride,24);gl.enableVertexAttribArray(uniforms.aMat);gl.vertexAttribPointer(uniforms.aMat,1,gl.FLOAT,false,stride,32);}
function direction(){return [Math.sin(player.yaw)*Math.cos(player.pitch),Math.sin(player.pitch),-Math.cos(player.yaw)*Math.cos(player.pitch)];}
function draw(t){const eye=[player.x,player.y+(player.hidden?(player.hideSpot?.kind==='bed'?0.28:1.25):(player.crouching ? 0.96 : 1.66)),player.z],dir=direction(),center=add(eye,dir),vp=multiply(perspective(1.05,gl.canvas.width/gl.canvas.height,.08,90),lookAt(eye,center,[0,1,0]));gl.clearColor(.005,.007,.008,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(program);bindTextures();gl.uniformMatrix4fv(uniforms.uVP,false,vp);gl.uniform3fv(uniforms.uEye,eye);gl.uniform3fv(uniforms.uDir,dir);gl.uniform1f(uniforms.uFlash,player.flash?1:0);gl.uniform1f(uniforms.uTime,t*.001);const L=[...lights].sort((a,b)=>Math.hypot(a[0]-player.x,a[2]-player.z)-Math.hypot(b[0]-player.x,b[2]-player.z)).slice(0,4);for(let i=0;i<4;i++){const l=L[i]||[0,0,0,0];gl.uniform4fv(uniforms['uL'+i],l);}uploadWorld();gl.drawArrays(gl.TRIANGLES,0,vertexData.length/9);drawViewModel(eye,dir);if(monster.active&&Math.hypot(monster.x-player.x,monster.z-player.z)<28)drawMonster(vp);}
function drawMonster(vp){const saved=vertexData;vertexData=[];const x=monster.x,z=monster.z;addBox(x,1.08,z,.48,1.8,.38,3,false);addBox(x,2.1,z,.42,.42,.4,3,false);addBox(x-.32,1.08,z,.14,1.35,.15,3,false);addBox(x+.32,1.08,z,.14,1.35,.15,3,false);addBox(x-.14,.22,z,.16,.48,.18,3,false);addBox(x+.14,.22,z,.16,.48,.18,3,false);const data=new Float32Array(vertexData);vertexData=saved;gl.bindBuffer(gl.ARRAY_BUFFER,viewBuffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);const stride=36;gl.vertexAttribPointer(uniforms.aPos,3,gl.FLOAT,false,stride,0);gl.vertexAttribPointer(uniforms.aNormal,3,gl.FLOAT,false,stride,12);gl.vertexAttribPointer(uniforms.aUv,2,gl.FLOAT,false,stride,24);gl.vertexAttribPointer(uniforms.aMat,1,gl.FLOAT,false,stride,32);gl.uniformMatrix4fv(uniforms.uVP,false,vp);gl.drawArrays(gl.TRIANGLES,0,data.length/9);}
function drawViewModel(eye,dir){const right=norm(cross(dir,[0,1,0])),up=norm(cross(right,dir));const base=add(add(eye,muls(dir,.65)),add(muls(right,.28),muls(up,-.28)));const hand=add(base,muls(right,-.08));const blade=add(base,muls(right,.22));const data=[];function tri(a,b,c,n,col){for(const p of [a,b,c])data.push(...p,...n,0,0,0);}
 // Small first-person gloved hand and knife silhouette, deliberately understated.
 const cube=(center,size,color)=>{const [x,y,z]=center,[sx,sy,sz]=size;const p=[[-.5,-.5,-.5],[.5,-.5,-.5],[.5,.5,-.5],[-.5,.5,-.5],[-.5,-.5,.5],[.5,-.5,.5],[.5,.5,.5],[-.5,.5,.5]],faces=[[0,1,2,0,2,3,0,0,-1],[5,4,7,5,7,6,0,0,1],[4,0,3,4,3,7,-1,0,0],[1,5,6,1,6,2,1,0,0],[3,2,6,3,6,7,0,1,0],[4,5,1,4,1,0,0,-1,0]];for(const f of faces)for(let i=0;i<6;i++){const v=p[f[i]];data.push(x+v[0]*sx,y+v[1]*sy,z+v[2]*sz,f[6],f[7],f[8],0,0,5);}};
 cube(hand,[.15,.16,.32],4);cube(add(hand,muls(dir,.18)),[.12,.13,.26],4);cube(add(blade,muls(dir,.25)),[.045,.04,.52],3);
 gl.bindBuffer(gl.ARRAY_BUFFER,viewBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.DYNAMIC_DRAW);const stride=36;gl.vertexAttribPointer(uniforms.aPos,3,gl.FLOAT,false,stride,0);gl.vertexAttribPointer(uniforms.aNormal,3,gl.FLOAT,false,stride,12);gl.vertexAttribPointer(uniforms.aUv,2,gl.FLOAT,false,stride,24);gl.vertexAttribPointer(uniforms.aMat,1,gl.FLOAT,false,stride,32);gl.drawArrays(gl.TRIANGLES,0,data.length/9);}
function blocked(x,z){const r=.32;return colliders.some(o=>o.tag!=='secret-door'&&Math.abs(x-o.x)<o.hx+r&&Math.abs(z-o.z)<o.hz+r)||(!secretOpen&&Math.abs(x-world(10,6)[0])<1.08&&Math.abs(z-world(10,6)[1])<.56);}
function distance(a,b){return Math.hypot(a.x-b.x,a.z-b.z);}
function nearHideSpot(){let best=null,bd=Infinity;for(const s of hideSpots){const d=Math.hypot(player.x-s.x,player.z-s.z);if(d<s.approach&&d<bd){bd=d;best=s;}}return best;}
function findSecret(){const [x,z]=world(10,6);return Math.hypot(player.x-x,player.z-z)<2.1;}
function say(text){const el=document.getElementById('prompt');if(el){el.textContent=text;el.classList.add('show');clearTimeout(say.timer);say.timer=setTimeout(()=>el.classList.remove('show'),2100);}}
function startAtmosphere(){try{ambient=ambient||new (window.AudioContext||window.webkitAudioContext)();if(ambient.state==='suspended')ambient.resume();if(ambientGain)return;ambientGain=ambient.createGain();ambientGain.gain.value=(volume/100)*.009;ambientGain.connect(ambient.destination);for(const [hz,g] of [[43,.42],[57,.2],[86,.08]]){const o=ambient.createOscillator(),v=ambient.createGain();o.type='sine';o.frequency.value=hz;v.gain.value=g;o.connect(v);v.connect(ambientGain);o.start();}}catch{}}
function playTone(freq=95,dur=.08,wave='sine',gain=.035){try{ambient=ambient||new (window.AudioContext||window.webkitAudioContext)();const o=ambient.createOscillator(),g=ambient.createGain();o.type=wave;o.frequency.value=freq;g.gain.value=volume/100*gain;o.connect(g);g.connect(ambient.destination);o.start();g.gain.exponentialRampToValueAtTime(.0001,ambient.currentTime+dur);o.stop(ambient.currentTime+dur);}catch{}}
function enterHide(spot){player.previous={x:player.x,z:player.z,yaw:player.yaw,pitch:player.pitch};player.hidden=true;player.hideSpot=spot;player.x=spot.x;player.z=spot.z;document.exitPointerLock?.();const mask=document.getElementById('hide-mask');if(mask){mask.classList.add('active');mask.querySelector('b').textContent=spot.kind==='bed'?'UNDER THE BED':'INSIDE THE LOCKER';}say('HIDDEN — PRESS E TO LEAVE');playTone(60,.2,'triangle',.05);}
function leaveHide(){player.hidden=false;if(player.previous){player.x=player.previous.x;player.z=player.previous.z;player.yaw=player.previous.yaw;player.pitch=player.previous.pitch;}player.previous=null;player.hideSpot=null;document.getElementById('hide-mask')?.classList.remove('active');say('YOU LEFT YOUR HIDING PLACE');}
function interact(){if(player.hidden){leaveHide();return;}const spot=nearHideSpot();if(spot){enterHide(spot);return;}if(findSecret()){secretOpen=!secretOpen;buildWorld();uploadWorld();say(secretOpen?'THE BOOKSHELF SLIDES OPEN — SECRET PASSAGE':'THE PASSAGE CLOSES');playTone(125,.2,'square',.04);return;}say('NO HIDING PLACE NEARBY');}
function showSettings(inGame=false){if(document.pointerLockElement)document.exitPointerLock();const wrap=document.createElement('div');wrap.className='overlay';wrap.innerHTML=`<div class="dialog"><div class="eyebrow">CONFIGURATION / CONTROLS</div><h2>PERSONAL SETTINGS</h2><p class="muted">Choose a binding, then press the key you want to use. Mouse X is normal by default.</p><div id="binds"></div><div class="field"><span>MOUSE SENSITIVITY</span><input id="sens" type="range" min="0.15" max="2.5" step="0.05" value="${sensitivity}"></div><div class="field"><span>INVERT MOUSE X</span><input id="ix" type="checkbox" ${invertX?'checked':''}></div><div class="field"><span>INVERT MOUSE Y</span><input id="iy" type="checkbox" ${invertY?'checked':''}></div><div class="field"><span>MASTER VOLUME</span><input id="vol" type="range" min="0" max="100" value="${volume}"></div><div class="field"><span>GRAPHICS QUALITY</span><select id="quality"><option value="low" ${quality==='low'?'selected':''}>LOW</option><option value="medium" ${quality==='medium'?'selected':''}>MEDIUM</option><option value="high" ${quality==='high'?'selected':''}>HIGH</option></select></div><button class="btn primary" id="save">SAVE & CLOSE</button> <button class="btn" id="close">CLOSE</button></div>`;app.appendChild(wrap);
 const labels={forward:'Move forward',back:'Move backward',left:'Move left',right:'Move right',jump:'Jump',crouch:'Crouch',run:'Sprint',interact:'Interact / hide',flash:'Flashlight',settings:'Pause / settings'};let waiting=null;
 function list(){wrap.querySelector('#binds').innerHTML=Object.keys(labels).map(k=>`<div class="bind"><span>${labels[k]}</span><button data-k="${k}">${binds[k].replace('Key','').replace('ControlLeft','L-CTRL').replace('ShiftLeft','L-SHIFT').replace('Space','SPACE')}</button></div>`).join('');wrap.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{waiting=b.dataset.k;b.classList.add('wait');b.textContent='PRESS KEY…';});}list();
 const keyHandler=e=>{if(!waiting)return;e.preventDefault();binds[waiting]=e.code;waiting=null;list();};window.addEventListener('keydown',keyHandler);
 wrap.querySelector('#sens').oninput=e=>sensitivity=+e.target.value;wrap.querySelector('#ix').onchange=e=>invertX=e.target.checked;wrap.querySelector('#iy').onchange=e=>invertY=e.target.checked;wrap.querySelector('#vol').oninput=e=>volume=+e.target.value;wrap.querySelector('#quality').onchange=e=>{quality=e.target.value;resize();};
 const close=()=>{window.removeEventListener('keydown',keyHandler);localStorage.setItem('ah_binds',JSON.stringify(binds));for(const [k,v] of [['ah_sens',sensitivity],['ah_invertX',invertX],['ah_invertY',invertY],['ah_vol',volume],['ah_quality',quality]])localStorage.setItem(k,JSON.stringify(v));wrap.remove();if(resumeGame){gameOn=true;last=performance.now();requestAnimationFrame(loop);if(!player.hidden)document.getElementById('world')?.requestPointerLock?.();}};wrap.querySelector('#save').onclick=close;wrap.querySelector('#close').onclick=close;}
function menu(){gameOn=false;document.exitPointerLock?.();app.innerHTML=`<section class="menu"><div class="brand"><b>A</b> AFTERHOURS <span>/</span> ST. AGNES</div><div class="hero"><div class="eyebrow">FIRST-PERSON HORROR HIDE & SEEK</div><h1>AFTER<em>HOURS</em></h1><div class="tag">THE NIGHT SHIFT NEVER ENDS.</div><div class="actions"><button class="btn primary" id="play">ENTER THE HOSPITAL ↗</button><button class="btn" id="settings">SETTINGS ⚙</button></div><p class="muted" style="margin-top:24px;max-width:470px">A dark, tiled hospital. Narrow halls, locked wards, hiding places and a thing that listens for your footsteps.</p></div><aside class="panel"><h2>ST. AGNES / HOSPITAL</h2><p>CHECKERED CORRIDORS · PATIENT WARDS · NURSES' STATION · SERVICE PASSAGES</p><div class="field"><span>MODE</span><strong>HIDE & SEEK / SOLO TEST</strong></div><div class="field"><span>CAMERA</span><strong>FIRST PERSON 3D</strong></div><div class="field"><span>HIDING PLACES</span><strong>BEDS / LOCKERS</strong></div><div class="field"><span>CONTROLS</span><strong>FULLY REBINDABLE</strong></div><button class="btn" style="width:100%;margin-top:16px" id="start">START AS HIDER</button></aside></section>`;document.getElementById('play').onclick=start;document.getElementById('start').onclick=start;document.getElementById('settings').onclick=()=>showSettings(false);}
function start(){try{startAtmosphere();keys={};player.role='HIDER';player.x=world(2,14)[0];player.z=world(2,14)[1];player.y=0;player.yaw=0;player.pitch=0;player.vy=0;player.ground=true;player.hidden=false;player.flash=true;player.battery=100;player.alive=true;roundTime=360;gameOn=true;app.innerHTML=`<canvas id="world"></canvas><div class="hud"><div class="hudtop"><span>AFTERHOURS / ST. AGNES</span><span id="objective">HIDE UNTIL THE SHIFT ENDS</span><span id="timer">06:00</span></div><div class="crosshair"></div><div class="prompt" id="prompt"></div><div class="hudbottom"><span id="status">HIDER · ALIVE</span><span id="hint">WASD MOVE · SHIFT SPRINT · CTRL CROUCH · E HIDE · F LIGHT</span><span id="battery">BATTERY 100%</span></div></div><div class="hide-mask" id="hide-mask"><div><b>HIDDEN</b><span>STAY QUIET · PRESS E TO LEAVE</span></div></div><div class="flash" id="flash"></div>`;initGL();buildWorld();uploadWorld();const p=world(2,14);player.x=p[0];player.z=p[1];const m=world(19,5);monster={x:m[0],z:m[1],active:true};last=performance.now();const canvas=document.getElementById('world');canvas.addEventListener('click',()=>{if(!player.hidden)canvas.requestPointerLock?.();});document.addEventListener('mousemove',onMouse);document.addEventListener('keydown',onDown);document.addEventListener('keyup',onUp);document.addEventListener('pointerlockchange',onLock);requestAnimationFrame(loop);}catch(err){gameOn=false;app.innerHTML=`<section class="menu"><div class="panel"><h2>COULD NOT START 3D MODE</h2><p>${String(err.message||err)}</p><button class="btn" id="back">BACK TO MENU</button></div></section>`;document.getElementById('back').onclick=menu;}}
function cleanup(){document.removeEventListener('mousemove',onMouse);document.removeEventListener('keydown',onDown);document.removeEventListener('keyup',onUp);document.removeEventListener('pointerlockchange',onLock);}
function onLock(){if(!document.pointerLockElement&&gameOn&&!player.hidden){const p=document.getElementById('prompt');if(p){p.textContent='CLICK THE GAME TO CAPTURE MOUSE';p.classList.add('show');}}}
function onMouse(e){if(document.pointerLockElement!==document.getElementById('world')||!gameOn||player.hidden)return;const sx=.0022*sensitivity*(invertX?-1:1),sy=.0022*sensitivity*(invertY?1:-1);player.yaw+=e.movementX*sx;player.pitch+=e.movementY*sy;player.pitch=clamp(player.pitch,-1.28,1.28);}
function onDown(e){if(!gameOn)return;if(e.code===binds.settings){e.preventDefault();showSettings(true);return;}if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();keys[e.code]=true;if(e.code===binds.interact&&!e.repeat)interact();if(e.code===binds.flash&&!e.repeat){player.flash=!player.flash;playTone(280,.045,'square');}if(e.code===binds.jump&&player.ground&&!player.hidden){player.vy=4.5;player.ground=false;}}
function onUp(e){keys[e.code]=false;}
function canHearPlayer(){return keys[binds.run]||keys[binds.forward]||keys[binds.back]||keys[binds.left]||keys[binds.right];}
function update(dt){if(!player.hidden){const f=(keys[binds.forward]?1:0)-(keys[binds.back]?1:0),s=(keys[binds.right]?1:0)-(keys[binds.left]?1:0),len=Math.hypot(f,s)||1;const crouched=!!keys[binds.crouch],running=!!keys[binds.run]&&!crouched;player.crouching=crouched;const speed=running?5.0:crouched?1.35:2.85;const dx=(Math.sin(player.yaw)*f+Math.cos(player.yaw)*s)*speed*dt/len,dz=(-Math.cos(player.yaw)*f+Math.sin(player.yaw)*s)*speed*dt/len;if(!blocked(player.x+dx,player.z))player.x+=dx;if(!blocked(player.x,player.z+dz))player.z+=dz;player.moving=Math.abs(f)+Math.abs(s)>0;if(player.moving){footTimer-=dt;if(footTimer<=0){playTone(crouched?48:running?92:68,.045,'triangle',.025);footTimer=running ? 0.28 : crouched ? 0.78 : 0.49;}}
 player.y+=player.vy*dt;player.vy-=12*dt;if(player.y<=0){player.y=0;player.vy=0;player.ground=true;}if(player.flash){player.battery=Math.max(0,player.battery-dt*.17);if(player.battery===0)player.flash=false;}}
 if(monster.active){const d=Math.hypot(player.x-monster.x,player.z-monster.z);heartbeatTimer-=dt;if(!player.hidden&&d<8&&heartbeatTimer<=0){playTone(48,.13,'sine',.065);setTimeout(()=>playTone(39,.13,'sine',.06),150);heartbeatTimer=clamp(d/10,.35,.9);}const hear=canHearPlayer()?19:12;if(!player.hidden&&d<hear){const sp=1.22+(d<5?.45:0);const mx=monster.x+(player.x-monster.x)/Math.max(d,.01)*sp*dt,mz=monster.z+(player.z-monster.z)/Math.max(d,.01)*sp*dt;if(!blocked(mx,monster.z))monster.x=mx;if(!blocked(monster.x,mz))monster.z=mz;}else if(player.hidden){monster.x+=Math.sin(tickTime*.00045)*.34*dt;monster.z+=Math.cos(tickTime*.00038)*.34*dt;}if(!player.hidden&&d<.8){player.alive=false;gameOn=false;cleanup();document.exitPointerLock?.();const fl=document.getElementById('flash');if(fl)fl.classList.add('hurt');setTimeout(()=>endRound(false),700);}}
 roundTime-=dt;if(roundTime<=0){gameOn=false;cleanup();document.exitPointerLock?.();endRound(true);}const timer=document.getElementById('timer');if(timer)timer.textContent=`${String(Math.floor(roundTime/60)).padStart(2,'0')}:${String(Math.floor(roundTime%60)).padStart(2,'0')}`;const bat=document.getElementById('battery');if(bat)bat.textContent=`BATTERY ${Math.round(player.battery)}%`;const status=document.getElementById('status');if(status)status.textContent=player.hidden?'HIDER · HIDDEN':'HIDER · ALIVE';const prompt=document.getElementById('prompt');if(prompt&&!player.hidden){const s=nearHideSpot();if(s){prompt.textContent=`E — HIDE ${s.label}`;prompt.classList.add('show');}else if(findSecret()){prompt.textContent='E — SEARCH BOOKSHELF';prompt.classList.add('show');}else prompt.classList.remove('show');}}
let tickTime=0;
function loop(t){if(!gameOn)return;tickTime=t;const dt=Math.min((t-last)/1000,.04);last=t;update(dt);draw(t);requestAnimationFrame(loop);}
function endRound(win){const o=document.createElement('div');o.className='overlay';o.innerHTML=`<div class="dialog"><div class="eyebrow">ST. AGNES / ROUND REPORT</div><h2>${win?'YOU SURVIVED':'THE SEEKER FOUND YOU'}</h2><p class="muted">${win?'The shift is over. You made it through the hospital.':'Your footsteps gave you away. The ward falls silent.'}</p><button class="btn primary" id="again">PLAY AGAIN</button> <button class="btn" id="home">MAIN MENU</button></div>`;app.appendChild(o);o.querySelector('#again').onclick=()=>{o.remove();start()};o.querySelector('#home').onclick=()=>{cleanup();menu();};}
menu();
})();