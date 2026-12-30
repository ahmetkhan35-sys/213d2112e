// Çalışan sunucuya iki ayrı istemci bağlar
import WebSocket from 'ws';
import assert from 'assert';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function client(){
  const c={ws:new WebSocket('ws://localhost:'+(process.env.PORT||3000))};
  c.ws.on('message',d=>{const m=JSON.parse(d);if(m.t==='state')c.s=m;if(m.t==='hello')c.id=m.id;});
  await new Promise(r=>c.ws.on('open',r));c.send=m=>c.ws.send(JSON.stringify(m));return c;
}
const a=await client(),b=await client(),get=(c,id)=>c.s.players.find(p=>p.id===id);
a.send({t:'create'});await wait(200);b.send({t:'join',code:a.s.code});await wait(200);
assert.equal(b.s.players.length,2);console.log('OK oda ve katılma');
a.send({t:'start'});await wait(200);
const [x,,z]=get(a,a.id).pos;
a.send({t:'move',pos:[x+.3,0,z],yaw:0});await wait(200);assert.equal(get(b,a.id).pos[0],x+.3);console.log('OK hareket senkronu');
a.send({t:'move',pos:[0,0,-10],yaw:0});await wait(200);assert.equal(get(b,a.id).pos[0],x+.3);console.log('OK ışınlanma reddi');
const me=get(a,a.id).pos,en=get(a,b.id).pos;
for(let i=0;i<4;i++){a.send({t:'shoot',dir:[en[0]-me[0],-.5,en[2]-me[2]]});await wait(150);}
assert.equal(get(b,b.id).hp,0);assert.equal(b.s.score[0],1);console.log('OK sunucu hasarı ve skor');
a.ws.send('{"t":"map","v":1}');await wait(200);assert.equal(b.s.map,0);
const c=await client(),d=await client();c.send({t:'create'});await wait(200);d.send({t:'join',code:c.s.code});await wait(200);
c.send({t:'map',v:2});d.send({t:'load',v:4});await wait(200);assert.equal(d.s.map,2);assert.equal(get(c,d.id).weapon,4);assert.equal(get(c,d.id).ammo,5);console.log('OK harita ve silah senkronu');
b.ws.close();await wait(200);assert.equal(a.s.players.length,1);console.log('OK ayrılma');
process.exit(0);
