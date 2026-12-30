import * as THREE from '/three.js';
import {MAPS,WEAPONS,blocked} from '/map.js';
const $=id=>document.getElementById(id);
const R=new THREE.WebGLRenderer({antialias:true});R.setSize(innerWidth,innerHeight);R.shadowMap.enabled=true;R.toneMapping=THREE.ACESFilmicToneMapping;document.body.prepend(R.domElement);
const scene=new THREE.Scene();scene.background=new THREE.Color(0x8796a0);scene.fog=new THREE.Fog(0x8796a0,25,70);
const cam=new THREE.PerspectiveCamera(75,innerWidth/innerHeight,.05,100);cam.rotation.order='YXZ';scene.add(cam);
onresize=()=>{cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();R.setSize(innerWidth,innerHeight);};
scene.add(new THREE.HemisphereLight(0xcfe0ff,0x4a3f30,1.2));
const sun=new THREE.DirectionalLight(0xffe2b8,2.5);sun.position.set(15,30,10);sun.castShadow=true;Object.assign(sun.shadow.camera,{left:-30,right:30,top:30,bottom:-30});sun.shadow.mapSize.set(2048,2048);scene.add(sun);
function canvasTex(n,px,srgb){
  const c=document.createElement('canvas');c.width=c.height=n;c.getContext('2d').putImageData(new ImageData(px,n,n),0,0);
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;if(srgb)t.colorSpace=THREE.SRGBColorSpace;return t;
}
// yükseklik haritasından renk + normal + pürüzlülük dokusu üretir
function surface(rgb,{seam=0,rough=.9,metal=0,grain=1}={}){
  const n=512,H=new Float32Array(n*n);
  for(const [cell,amp] of [[64,.5],[16,.25],[4,.15],[1,.1]]){
    const k=n/cell,v=Array.from({length:k*k},Math.random),at=(x,y)=>v[(y%k)*k+x%k];
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const i=x/cell|0,j=y/cell|0,u=x/cell-i,w=y/cell-j;
      H[y*n+x]+=amp*grain*((at(i,j)*(1-u)+at(i+1,j)*u)*(1-w)+(at(i,j+1)*(1-u)+at(i+1,j+1)*u)*w);
    }
  }
  if(seam)for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(x%seam<4||y%seam<4)H[y*n+x]-=.35;
  const col=new Uint8ClampedArray(n*n*4),nor=new Uint8ClampedArray(n*n*4),h=(x,y)=>H[((y+n)%n)*n+(x+n)%n];
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=(y*n+x)*4,l=.55+h(x,y)*.9,dx=(h(x-1,y)-h(x+1,y))*6,dy=(h(x,y+1)-h(x,y-1))*-6,len=Math.hypot(dx,dy,1);
    col.set([rgb[0]*l,rgb[1]*l,rgb[2]*l,255],i);
    nor.set([(dx/len+1)*127.5,(-dy/len+1)*127.5,(1/len+1)*127.5,255],i);
  }
  return new THREE.MeshStandardMaterial({map:canvasTex(n,col,true),normalMap:canvasTex(n,nor),roughness:rough,metalness:metal});
}
const std=o=>new THREE.MeshStandardMaterial(o);
function box(w,h,d,mat,x,y,z,parent=scene){const geo=new THREE.BoxGeometry(w,h,d),uv=geo.attributes.uv,size=[[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]];
  for(let i=0;i<24;i++){const [a,b]=size[i/4|0];uv.setXY(i,uv.getX(i)*a/3,uv.getY(i)*b/3);}
  const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;parent.add(m);}
const steel=std({color:0x22262a,metalness:.8,roughness:.4});
const level=new THREE.Group();scene.add(level);let mapId=-1,gunId=-1;
function loadMap(id){
  if(id===mapId)return;mapId=id;const M=MAPS[id];
  level.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.map.dispose();o.material.normalMap.dispose();o.material.dispose();}});level.clear();
  scene.background.set(M.sky);scene.fog.color.set(M.sky);scene.fog.far=M.fog;sun.color.set(M.sun);sun.intensity=M.power;
  const wall=surface(M.wall,{seam:256}),prop=surface(M.prop,{seam:128,rough:.55,metal:.4});
  box(44,.2,43,surface(M.floor,{grain:1.4,rough:1}),0,-.1,0,level);
  M.walls.forEach(([x,z,w,d,h])=>box(w,h,d,h<=2.5?prop:wall,x,h/2,z,level));
}
const gun=new THREE.Group();gun.position.set(.22,-.2,-.5);cam.add(gun);
function model(g,id){
  const w=WEAPONS[id],body=std({color:w.color,metalness:.5,roughness:.45});g.clear();
  box(.08,.11,w.len*.65,body,0,0,0,g);box(.03,.03,w.len*.5,steel,0,.02,-w.len*.55,g);box(.05,.17,.08,steel,0,-.12,.05,g);
  if(w.len>.3)box(.07,.09,.16,body,0,-.02,w.len*.42,g);
  if(id===3||id===4)box(.045,.045,.22,steel,0,.1,0,g);
}
loadMap(0);
const others=new Map(),keys={};
let me,S,pos=[0,0,0],yaw=0,pitch=0,vy=0,fire=false,last=performance.now(),sent=0,shot=0,audio;
const ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host);
const send=m=>ws.readyState===1&&ws.send(JSON.stringify(m));
function bang(v,len=.12){if(!audio)return;const n=Math.floor(audio.sampleRate*len),b=audio.createBuffer(1,n,audio.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*(1-i/n)**4*v;const s=audio.createBufferSource();s.buffer=b;s.connect(audio.destination);s.start();}
ws.onclose=()=>{$('info').textContent='Bağlantı koptu, sayfayı yenile';document.exitPointerLock();};
ws.onmessage=e=>{
  const m=JSON.parse(e.data);
  if(m.t==='hello'){me=m.id;$('info').textContent=m.name;}
  if(m.t==='error')$('info').textContent=m.text;
  if(m.t==='pos'){pos=[...m.pos];vy=0;if(Math.abs(pos[0])>17)yaw=pos[0]<0?-Math.PI/2:Math.PI/2;}
  if(m.t==='kill'){$('feed').textContent=m.text;setTimeout(()=>$('feed').textContent='',4000);}
  if(m.t==='hit'){$('x').textContent='✕';setTimeout(()=>$('x').textContent='+',120);}
  if(m.t==='shot'){
    const a=new THREE.Vector3(...m.from);if(m.id===me){a.y-=.15;pitch+=.008;gun.position.z=-.44;}
    const l=new THREE.Line(new THREE.BufferGeometry().setFromPoints([a,new THREE.Vector3(...m.to)]),new THREE.LineBasicMaterial({color:0xffd27a}));
    scene.add(l);const id=S?.players.find(p=>p.id===m.id)?.weapon??0;bang(m.id===me?.3:.1,[.12,.07,.3,.2,.45,.09][id]);setTimeout(()=>{scene.remove(l);l.geometry.dispose();l.material.dispose();},50);
  }
  if(m.t!=='state')return;
  S=m;loadMap(m.map);$('map').value=m.map;
  const mine=m.players.find(p=>p.id===me);if(mine){$('load').value=mine.load;if(mine.weapon!==gunId)model(gun,gunId=mine.weapon);}
  $('info').textContent=`Oda: ${m.code}\nDavet: ${location.origin}/?oda=${m.code}\n`+m.players.map(p=>`${p.team?'KIRMIZI':'MAVİ'} ${p.name}${p.id===me?' (sen)':''} ${p.kills}/${p.deaths}`).join('\n');
  $('top').textContent=`MAVİ ${m.score[0]} — ${m.score[1]} KIRMIZI\n${m.phase==='play'?m.left+' sn':m.phase==='over'?'MAÇ BİTTİ':'LOBİ'}`;
  const seen=new Set();
  for(const p of m.players){
    if(p.id===me){$('hp').textContent=`CAN ${p.hp} · ${WEAPONS[p.weapon].name} ${p.ammo}/${WEAPONS[p.weapon].mag}`;continue;}
    const key=p.id+p.team+'-'+p.weapon;seen.add(key);let o=others.get(key);
    if(!o){
      o=new THREE.Group();const skin=std({color:0xb98a68}),cloth=surface(p.team?[138,59,50]:[53,87,122],{grain:.6});
      box(.55,.7,.3,cloth,0,1.15,0,o);box(.3,.3,.3,skin,0,1.68,0,o);box(.2,.8,.22,cloth,-.15,.4,0,o);box(.2,.8,.22,cloth,.15,.4,0,o);const held=new THREE.Group();model(held,p.weapon);held.position.set(.2,1.2,-.3);o.add(held);
      o.position.set(...p.pos);scene.add(o);others.set(key,o);
    }
    o.goal=new THREE.Vector3(...p.pos);o.rotation.y=p.yaw;o.scale.y=p.crouch?.7:1;o.visible=p.hp>0;
  }
  others.forEach((o,k)=>{if(!seen.has(k)){scene.remove(o);others.delete(k);}});
};
$('create').onclick=()=>send({t:'create'});
$('join').onclick=()=>send({t:'join',code:$('code').value.replace(/[^0-9a-f]/gi,'').slice(-6)});
$('code').onkeydown=e=>{e.stopPropagation();if(e.key==='Enter')$('join').click();};
const invite=new URLSearchParams(location.search).get('oda');
if(invite){$('code').value=invite;ws.onopen=()=>send({t:'join',code:invite});}
MAPS.forEach((m,i)=>$('map').add(new Option(m.name,i)));WEAPONS.slice(0,5).forEach((w,i)=>$('load').add(new Option(w.name,i)));
$('map').onchange=()=>send({t:'map',v:+$('map').value});$('load').onchange=()=>send({t:'load',v:+$('load').value});
$('team').onclick=()=>send({t:'team'});
$('start').onclick=()=>send({t:'start'});
$('play').onclick=()=>{audio??=new AudioContext();R.domElement.requestPointerLock();};
document.addEventListener('pointerlockchange',()=>{const on=!!document.pointerLockElement;$('menu').style.display=on?'none':'grid';if(!on){fire=false;for(const k in keys)keys[k]=false;}});
onmousemove=e=>{if(document.pointerLockElement){yaw-=e.movementX*.002;pitch=Math.max(-1.5,Math.min(1.5,pitch-e.movementY*.002));}};
onmousedown=()=>{fire=!!document.pointerLockElement;};onmouseup=()=>{fire=false;};
onkeydown=e=>{if(!document.pointerLockElement)return;keys[e.code]=true;if(e.code==='KeyR')send({t:'reload'});if(e.code==='Digit1'||e.code==='Digit2')send({t:'slot',v:e.code==='Digit1'?0:1});};
onkeyup=e=>{keys[e.code]=false;};
R.setAnimationLoop(now=>{
  const dt=Math.min((now-last)/1000,.05);last=now;
  const hp=S?.players.find(p=>p.id===me)?.hp,crouch=!!keys.KeyC;
  if(S?.phase==='play'&&hp>0){
    const f=!!keys.KeyW-!!keys.KeyS,s=!!keys.KeyD-!!keys.KeyA,v=(crouch?2.5:keys.ShiftLeft?7:4.5)*dt/(Math.hypot(f,s)||1);
    const x=pos[0]+(-Math.sin(yaw)*f+Math.cos(yaw)*s)*v,z=pos[2]+(-Math.cos(yaw)*f-Math.sin(yaw)*s)*v;
    if(!blocked(x,pos[2],mapId))pos[0]=x;if(!blocked(pos[0],z,mapId))pos[2]=z;
    if(keys.Space&&pos[1]===0)vy=4.5;
    vy-=12*dt;pos[1]=Math.max(0,pos[1]+vy*dt);if(!pos[1])vy=0;
    if(now-sent>50){sent=now;send({t:'move',pos,yaw,crouch});}
    if(fire&&now-shot>WEAPONS[Math.max(gunId,0)].delay+5){shot=now;send({t:'shoot',dir:cam.getWorldDirection(new THREE.Vector3()).toArray()});}
  }
  cam.position.set(pos[0],pos[1]+(crouch?1.1:1.6),pos[2]);cam.rotation.set(pitch,yaw,0);
  gun.position.z+=(-.5-gun.position.z)*.2;
  others.forEach(o=>o.position.lerp(o.goal,Math.min(1,dt*15)));
  R.render(scene,cam);
});
