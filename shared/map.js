// duvar: [x,z,en,derinlik,yükseklik]
const EDGE=[[0,-21,44,1,6],[0,21,44,1,6],[-22,0,1,43,6],[22,0,1,43,6]];
const M=(name,sky,sun,power,fog,floor,wall,prop,walls)=>({name,sky,sun,power,fog,floor,wall,prop,walls:[...EDGE,...walls]});
export const MAPS=[
M('Sanayi Deposu',0x8796a0,0xffe2b8,2.5,70,[105,98,86],[150,146,136],[128,82,52],[[0,3,2,8,3.5],[-9,5,6,1,3],[9,5,6,1,3],[-6,13,3,3,2],[6,13,3,3,2],[0,-17,8,2,2.5]]),
M('Çöl Karakolu',0xd9c39a,0xfff0c8,3.2,90,[190,156,104],[184,148,104],[96,104,68],[[-10,-1,5,5,4],[10,6,5,5,4],[0,8,10,1,1.4],[0,-6,1,6,1.4],[-7,15,2,2,1.2],[8,-16,2,2,1.2]]),
M('Gece Tesisi',0x070b14,0x7a9cff,.9,48,[58,64,72],[112,122,134],[40,110,120],[[-7,-5,1,12,4],[7,5,1,12,4],[0,0,6,1,4],[0,12,9,1,4],[0,-16,9,1,4],[-13,10,4,3,2],[13,-6,3,4,2]])];
// sunucu ve istemci aynı silah tablosunu kullanır
const W=(name,dmg,delay,mag,reload,pellets,spread,len,color)=>({name,dmg,delay,mag,reload,pellets,spread,len,color});
export const WEAPONS=[
W('Taarruz tüfeği',25,100,30,1800,1,.008,.55,0x30353a),
W('Hafif makineli',18,70,35,1500,1,.022,.38,0x3b4434),
W('Pompalı',12,800,6,2500,8,.06,.6,0x5a3b25),
W('Nişancı tüfeği (DMR)',45,300,15,2000,1,.004,.68,0x6b5d45),
W('Keskin nişancı',90,1200,5,2800,1,0,.85,0x2c3b30),
W('Tabanca',22,250,12,1200,1,.01,.2,0x55595e)];
export const PISTOL=5;
export const spawn=(team,i)=>[team?18:-18,0,-12+i*2];
export const blocked=(x,z,m=0,r=.35)=>MAPS[m].walls.some(([a,b,w,d])=>Math.abs(x-a)<w/2+r&&Math.abs(z-b)<d/2+r);
