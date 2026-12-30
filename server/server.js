import http from 'http';
import {readFile} from 'fs/promises';
import {randomBytes,randomInt} from 'crypto';
import {WebSocketServer} from 'ws';
import {MAPS,WEAPONS,PISTOL,spawn,blocked} from '../shared/map.js';
const FILES={'/':['client/index.html','text/html'],'/game.js':['client/game.js','text/javascript'],'/map.js':['shared/map.js','text/javascript'],'/three.js':['node_modules/three/build/three.module.js','text/javascript']};
const server=http.createServer(async(q,s)=>{
  const f=FILES[q.url.split('?')[0]];if(!f){s.writeHead(404);return s.end();}
  s.writeHead(200,{'content-type':f[1]+'; charset=utf-8'});s.end(await readFile(new URL('../'+f[0],import.meta.url)));
});
const rooms=new Map();
const send=(p,m)=>p.ws.readyState===1&&p.ws.send(JSON.stringify(m));
const cast=(r,m)=>r.players.forEach(p=>send(p,m));
const state=r=>({t:'state',code:r.code,map:r.map,phase:r.phase,score:r.score,left:Math.max(0,Math.ceil((r.end-Date.now())/1000)),players:r.players.map(p=>({id:p.id,name:p.name,team:p.team,pos:p.pos,yaw:p.yaw,hp:p.hp,kills:p.kills,deaths:p.deaths,ammo:p.mags[p.slot],crouch:p.crouch,load:p.load,weapon:weapon(p)}))});
const weapon=p=>p.slot?PISTOL:p.load;
function respawn(r,p){p.pos=spawn(p.team,r.players.filter(q=>q.team===p.team).indexOf(p));p.hp=100;p.mags=[WEAPONS[p.load].mag,WEAPONS[PISTOL].mag];p.slot=0;p.reload=0;p.moved=Date.now();send(p,{t:'pos',pos:p.pos});}
function ray(o,d,min,max){ // ışın-kutu mesafesi
  let a=0,b=Infinity;
  for(let i=0;i<3;i++){const k=1/(d[i]||1e-9);let x=(min[i]-o[i])*k,y=(max[i]-o[i])*k;if(x>y)[x,y]=[y,x];a=Math.max(a,x);b=Math.min(b,y);}
  return a<=b?a:Infinity;
}
function shoot(r,p,d){
  const now=Date.now();
  if(r.phase!=='play'||p.hp<=0||p.reload>now||p.mags[p.slot]<=0||now-p.shot<WEAPONS[weapon(p)].delay-10)return;
  if(!Array.isArray(d)||d.length!==3||!d.every(Number.isFinite)||!Math.hypot(...d))return;
  p.shot=now;p.mags[p.slot]--;
  const w=WEAPONS[weapon(p)],len=Math.hypot(...d);
  for(let i=0;i<w.pellets;i++)pellet(r,p,d.map(v=>v/len+(Math.random()-.5)*w.spread*2),w);
}
function pellet(r,p,d,w){
  const n=Math.hypot(...d);d=d.map(v=>v/n);
  const o=[p.pos[0],p.pos[1]+(p.crouch?1.1:1.6),p.pos[2]];
  let best=Math.min(100,...MAPS[r.map].walls.map(([x,z,w,dp,h])=>ray(o,d,[x-w/2,0,z-dp/2],[x+w/2,h,z+dp/2]))),hit;
  for(const q of r.players){
    if(q.team===p.team||q.hp<=0)continue;
    const [x,y,z]=q.pos,t=ray(o,d,[x-.4,y,z-.4],[x+.4,y+(q.crouch?1.3:1.85),z+.4]);
    if(t<best){best=t;hit=q;}
  }
  cast(r,{t:'shot',id:p.id,from:o,to:o.map((v,i)=>v+d[i]*best)});
  if(!hit)return;
  const head=o[1]+d[1]*best>hit.pos[1]+(hit.crouch?1:1.5);
  hit.hp=Math.max(0,hit.hp-Math.round(w.dmg*(head?2.5:1)));send(p,{t:'hit'});
  if(hit.hp)return;
  p.kills++;hit.deaths++;r.score[p.team]++;cast(r,{t:'kill',text:`${p.name} ▸ ${hit.name}${head?' (kafa)':''}`});
  const round=r.round;setTimeout(()=>{if(r.round===round&&r.players.includes(hit))respawn(r,hit);},3000);
}
new WebSocketServer({server,maxPayload:1024}).on('connection',ws=>{
  const p={ws,id:randomBytes(4).toString('hex'),name:'Misafir-'+randomInt(1000,9999),pos:[0,0,0],yaw:0,hp:100,kills:0,deaths:0,ammo:30,shot:0,reload:0,load:0,slot:0,mags:[30,12]};
  let r;send(p,{t:'hello',id:p.id,name:p.name});
  ws.on('error',()=>{});
  ws.on('message',raw=>{
    let m;try{m=JSON.parse(raw);}catch{return;}
    if(!m)return;
    if((m.t==='create'||m.t==='join')&&!r){
      if(m.t==='create'){let code;do code=randomBytes(3).toString('hex').toUpperCase();while(rooms.has(code));rooms.set(code,r={code,map:0,players:[],phase:'lobby',score:[0,0],end:0,round:0});}
      else r=rooms.get(String(m.code).toUpperCase());
      if(!r||r.players.length>=10){r=undefined;return send(p,{t:'error',text:'Oda bulunamadı veya dolu'});}
      p.team=r.players.filter(q=>q.team===0).length<=r.players.length/2?0:1;
      r.players.push(p);respawn(r,p);
    }
    if(!r)return;
    if(m.t==='team'&&r.phase!=='play')p.team^=1;
    if(m.t==='map'&&r.phase!=='play'&&r.players[0]===p&&MAPS[m.v]&&Number.isInteger(m.v)){r.map=m.v;r.players.forEach(q=>respawn(r,q));}
    if(m.t==='load'&&r.phase!=='play'&&Number.isInteger(m.v)&&m.v>=0&&m.v<PISTOL){p.load=m.v;p.mags[0]=WEAPONS[m.v].mag;}
    if(m.t==='slot'&&(m.v===0||m.v===1)&&m.v!==p.slot){p.slot=m.v;p.reload=0;p.shot=Date.now();}
    if(m.t==='start'&&r.players[0]===p&&r.phase!=='play'){
      r.phase='play';r.round++;r.score=[0,0];r.end=Date.now()+300000;
      r.players.forEach(q=>{q.kills=q.deaths=0;respawn(r,q);});
    }
    if(m.t==='move'&&r.phase==='play'&&p.hp>0&&Array.isArray(m.pos)&&m.pos.length===3&&m.pos.every(Number.isFinite)&&Number.isFinite(m.yaw)){
      const [x,y,z]=m.pos,now=Date.now(),dt=Math.min((now-p.moved)/1000,.5);
      if(Math.hypot(x-p.pos[0],z-p.pos[2])<=8*dt+.6&&!blocked(x,z,r.map,.3)){p.pos=[x,Math.min(Math.max(y,0),1.3),z];p.moved=now;}
      else send(p,{t:'pos',pos:p.pos});
      p.yaw=m.yaw;p.crouch=!!m.crouch;
    }
    if(m.t==='shoot')shoot(r,p,m.dir);
    if(m.t==='reload'&&p.reload<Date.now()){
      const w=WEAPONS[weapon(p)],slot=p.slot;if(p.mags[slot]>=w.mag)return;
      const at=p.reload=Date.now()+w.reload;setTimeout(()=>{if(p.reload===at)p.mags[slot]=w.mag;},w.reload);
    }
  });
  ws.on('close',()=>{if(!r)return;r.players=r.players.filter(q=>q!==p);if(!r.players.length)rooms.delete(r.code);});
});
setInterval(()=>rooms.forEach(r=>{if(r.phase==='play'&&Date.now()>=r.end)r.phase='over';cast(r,state(r));}),50);
server.listen(process.env.PORT||3000,()=>console.log('http://localhost:'+(process.env.PORT||3000)));
