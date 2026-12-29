// 마당 흉내: 정해진 자리에 선 연습용을 계속 써는 사람이 1초에 몇 번 맞히고 몇 마리를 써는지 잰다. 검마다 실제 공격처럼 맞는 것을 고른다(js/strikes.js를 간추린 것)
//   node tests/field.js  →  검마다 앞의 검과 견준 값
const L = require(process.env.LOGIC || '../js/logic.js');
const { gap, most } = L.FIELD, AGAIN = 1.4; // AGAIN: 모두 썰린 뒤 한꺼번에 다시 설 때까지(초). js/crowd.js의 AGAIN에 떨어지는 시간을 더한 값
// 한 번 공격으로 [허수아비, 타마다의 배율들]들
function blow(id,P,live,kills,turn=0){
  const mv=L.SWORD[id].move,a=mv.turns?mv.areas[turn%2]:mv.area,H=mv.hits.map(h=>h.x),out=new Map(),add=(d,x)=>{const l=out.get(d);l?l.push(x):out.set(d,[x])},dist=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z),by=(p)=>(u,v)=>dist(u,p)-dist(v,p);
  let main=live.filter(d=>L.inArea(a,P,d.x,d.z)).sort(by(P)); if(a.n)main=main.slice(0,a.n);
  const each=mv.turns?[H[turn%2]]:mv.hits.flatMap((h)=>h.alone?[]:Array(h.n).fill(h.x)),all=(d)=>each.forEach((x)=>add(d,x)), union=(r)=>live.filter(d=>main.some(m=>dist(m,d)<=r+.3));
  if(id==='kunai'||id==='thunder'||id==='heaven'){const t=main[0];if(!t)return out;const c=live.filter(d=>dist(d,t)<=a.blast+.3);if(id==='kunai'){add(t,H[0]);c.forEach(d=>add(d,H[1]));{const D=dist(P,t)||1,k=Math.max(0,D-.9)/D;P.x+=(t.x-P.x)*k;P.z+=(t.z-P.z)*k}}else c.forEach(d=>all(d));return out}
  if(id==='gale'){main.forEach(d=>all(d));P.x-=Math.sin(P.yaw)*a.r;P.z-=Math.cos(P.yaw)*a.r;return out}
  if(id==='arc'){main.forEach(d=>add(d,H[0]));let c=main[0];const seen=new Set([c]);for(let i=0;c&&i<20;i++){const nx=live.filter(d=>d!==c&&!seen.has(d)&&dist(d,c)<=6.3).sort(by(c))[0]||live.filter(d=>d!==c&&dist(d,c)<=6.3).sort(by(c))[0]||c;add(nx,H[1]);seen.add(nx);c=nx}return out}
  if(id==='feather'){main.forEach(d=>add(d,H[0]));const l=live.filter(d=>dist(d,P)<=12.3&&!(main.includes(d)&&H[0]>=kills)).sort(by(P));for(let i=0;i<15&&l.length;i++)add(l[i%l.length],H[1]);return out}
  if(id==='curse'){main.forEach(d=>add(d,H[0]));let over=main.reduce((s,d)=>s+Math.max(0,H[0]-(d.hp??kills)),0),k=0;for(const d of live.filter(d=>!main.includes(d)).sort(by(P))){if(k++>=12||over<=0)break;const x=Math.min(over,d.hp??kills);add(d,x);over-=x}return out}
  const spread=(l,r)=>live.filter(d=>l.some(m=>dist(m,d)<=r+.3));
  if(id==='ice'){[0,1].reduce((l)=>spread(l,mv.far),main).forEach(d=>add(d,H[0]));return out}
  if(id==='blood'){main.forEach(d=>add(d,H[0]));let l=main;for(let i=0;i<3;i++){l=spread(l,mv.far);l.forEach(d=>add(d,H[1]))}return out}
  if(id==='crystal'){main.forEach(d=>add(d,H[0]));union(mv.far).forEach(d=>each.slice(1).forEach(x=>add(d,x)));return out}
  if(id==='flying'){const l=main;for(let i=0;i<36&&l.length;i++)add(l[i%l.length],H[0]);for(let i=0;i<Math.min(36,l.length);i++)live.forEach(d=>{const t=l[i],u=l[(i+1)%l.length];const vx=u.x-t.x,vz=u.z-t.z,q=Math.max(0,Math.min(1,((d.x-t.x)*vx+(d.z-t.z)*vz)/(vx*vx+vz*vz||1)));if(d!==t&&d!==u&&Math.hypot(d.x-t.x-vx*q,d.z-t.z-vz*q)<.8)add(d,H[0]*.5)});return out}
  if(id==='moon'){main.forEach(d=>add(d,H[0]));const s=Math.sin(P.yaw),c=Math.cos(P.yaw);live.forEach(d=>{const x=d.x-P.x,z=d.z-P.z,f=-s*x-c*z,w=c*x-s*z;for(let u=0;u<=1;u+=.05)if(Math.hypot(f-10*Math.sin(Math.PI*u),w+2.5*Math.sin(2*Math.PI*u))<2.7){add(d,H[1]);break}});return out}
  if(id==='light'){main.forEach(d=>add(d,H[0]));live.forEach(d=>{if(L.inArea({type:'line',r:27,w:10},P,d.x,d.z))add(d,H[1])});return out}
  const inFront=(r,w)=>live.filter(d=>L.inArea({type:'line',r,w},P,d.x,d.z)),near=(r)=>live.filter(d=>dist(d,P)<=r+.3),first=()=>main.forEach(d=>add(d,H[0]));
  if(id==='scimitar'){first();inFront(mv.far,2.8).forEach(d=>add(d,H[1]));return out}
  if(id==='wave'){first();near(mv.far).forEach(d=>add(d,H[1]));return out}
  if(id==='rings'){first();const l=near(mv.far).filter(d=>!main.includes(d)||H[0]<kills).sort(by(P));for(let i=0;i<18&&l.length;i++)add(l[i%l.length],H[1]);return out}
  if(id==='whip'){main.slice(0,mv.max).forEach(d=>all(d));return out}
  if(id==='seven'){first();inFront(a.r,8.6).forEach(d=>add(d,H[1]));return out}
  if(id==='broken'){live.filter(d=>L.inArea({...a,r:mv.far},P,d.x,d.z)&&dist(d,P)>a.r*.6).forEach(d=>add(d,H[0]));main.forEach(d=>add(d,H[1]));return out}
  main.forEach(d=>all(d));return out;
}
// hp: 연습용의 체력이 공격력의 몇 배인가. 돌려주는 값은 [1초에 맞힌 수, 1초에 써는 수, 일격에 썬 비율]
function rate(id,hp,secs=40,cols=most,rows=most){
  const mv=L.SWORD[id].move,a=mv.area,reach=a.type==='circle'?a.at:a.type==='toss'?a.r*.6:Math.max(1.2,(a.at||0)+a.r*.6),all=[];for(let j=0;j<rows;j++)for(let i=0;i<cols;i++)all.push({x:(i-(cols-1)/2)*gap,z:-j*gap,hp});
  const P={x:0,z:3,yaw:0};let t=0,hits=0,cut=0,clean=0,turn=0,n=0;
  while(t<secs){
    let live=all.filter(d=>d.hp>0);if(!live.length){t+=AGAIN;for(const d of all)d.hp=hp;live=all}
    const d=live.reduce((b,o)=>Math.hypot(o.x-P.x,o.z-P.z)<Math.hypot(b.x-P.x,b.z-P.z)?o:b),D=Math.hypot(d.x-P.x,d.z-P.z)||1e-6,go=Math.max(0,D-reach),was=t;
    P.x+=(d.x-P.x)/D*go;P.z+=(d.z-P.z)/D*go;t+=go/4.2;P.yaw=Math.atan2(-(d.x-P.x),-(d.z-P.z));
    let best=-1,by=P.yaw;if(a.deg!==360)for(let q=-3;q<=3;q++){const y=P.yaw+q*.3,c=live.filter(o=>L.inArea(a,{x:P.x,z:P.z,yaw:y},o.x,o.z)).length;if(c>best+(q?0:.5)){best=c;by=y}}P.yaw=by;
    blow(id,P,live,hp,turn++).forEach((l,o)=>{const whole=o.hp>=hp;for(const x of l){if(o.hp<=0)break;hits++;o.hp-=x;if(o.hp<=0){cut++;if(whole)clean++}}});t+=mv.time;P.x=Math.max(-9,Math.min(9,P.x));P.z=Math.max(-13,Math.min(4,P.z));if(++n>4000||t===was)break}
  return [hits/t,cut/t,clean/Math.max(1,cut)];
}
module.exports = { rate };
// 상점에서 아무것도 사지 않은 골드로 견준다
if (require.main === module) L.SWORDS.forEach((w, i) => {
  const s = L.fresh(), G = i ? L.blowOf(L.SWORDS[i - 1].id) : 1, N = +process.argv[2] || most, f = (id, k) => { const [h, n] = rate(id, G * k, 40, N, N); return `${(h * L.perk(s, 'hit') + n * L.perk(s, 'kill')).toFixed(0)}(${n.toFixed(1)})`; };
  console.log(String(i + 1).padStart(2), w.name, '한 방', f(w.id, 0.9), '단단', f(w.id, 4), i ? `| 앞 검 ${f(L.SWORDS[i - 1].id, 0.9)} ${f(L.SWORDS[i - 1].id, 4)}` : '');
});
