// 규칙 검사 + 자동 플레이로 진행 속도 재기.  실행: node tests/balance.js
const assert = require('node:assert');
const L = require(process.env.LOGIC || '../js/logic.js');
const near = (a, b) => Math.abs(a - b) < 1e-9;

// ── 규칙 ──
{
  // 최대 체력에 1이라도 모자라면 안 베이고, 다음 타격은 다시 최대 체력부터 시작한다
  const s = L.fresh();
  L.craft(s, 0, 'long', [0.5, 0.5, 0.5, 0.5, 0.5]);
  for (let i = 0; i < 200; i++) {
    const r = L.strike(s, 'auto', () => 0.5);
    assert(!r.kill && r.hp === 100 && r.dmg < 100, '누적 데미지로 베이면 안 된다');
  }
  assert.equal(s.stage, 1);
  s.hand.lv = 4;
  const r = L.strike(s, 'auto', () => 0.5);
  assert(r.kill && r.dmg >= r.hp && s.stage === 2);
  for (let n = 1; n < L.LAST; n++) assert.equal(L.hpOf(n + 1), Number('1e' + (n + 2)));
  s.hand.lv = 20;
  L.strike(s, 'auto', () => 0.5);
  assert.equal(s.stage, 3, '아무리 세게 베어도 한 번에 하나');
  assert.equal(s.offer, null, '썰기만 해서는 비급이 나오지 않는다');
}
{
  const cases = [[1, '1'], [9999, '9,999'], [1e4, '1만'], [34200, '3.42만'], [12345678, '1,234만'], [1e8, '1억'], [1e52, '1 항하사'], [1e68, '1 무량대수'], [1e72, '1만 무량대수']];
  for (const [x, t] of cases) assert.equal(L.fmt(x), t);
  const long = [[9999, '9,999'], [34200, '3만 4200'], [1e8, '1억'], [100009999, '1억'], [658213456, '6억 5821만'], [4.67e16, '4경 6700조'], [1.5e68, '1 무량대수 5000 불가사의'], [3.45e76, '3억 4500만 무량대수']];
  for (const [x, t] of long) assert.equal(L.fmtLong(x), t);
  for (let n = 1; n <= 134; n++) assert.equal(L.fmtLong(L.hpOf(n)).replace(/,/g, ''), L.fmt(L.hpOf(n)).replace(/,/g, ''));
  for (let n = 1; n <= 134; n++) assert(/^1(0|00|,000)?( ?\D+)?$/.test(L.fmt(L.hpOf(n))), n + ': ' + L.fmt(L.hpOf(n)));
}
{
  // 강화 확률: +1부터 실패, +7부터 파괴, 합은 언제나 1, 안전 강화는 단계를 잃지 않는다
  const m0 = L.mods({}), m5 = L.mods({ smith: 5 });
  for (let lv = 0; lv < L.MAX_LV; lv++) for (const m of [m0, m5]) {
    const o = L.enhOdds({ lv }, m);
    assert(near(o.ok + o.brk + o.drop + o.stay, 1) && o.ok > 0);
    if (m === m0) { assert.equal(o.ok < 1, lv >= 1); assert.equal(o.brk > 0, lv >= 7); }
  }
  assert(L.BREAKS.every((b, i, a) => !i || b >= a[i - 1]) && L.ODDS.every((b, i, a) => !i || b < a[i - 1]));
  const s = L.fresh(); L.craft(s, 0, 'long', [1, 1, 1, 1, 1]); s.gold = 1e30; s.hand.lv = 12;
  assert.equal(L.enhance(s, true, () => 0.999).to, 12);
  assert.equal(L.enhance(s, false, () => 0.999).to, 11);
  assert.equal(L.enhance(s, false, () => L.ODDS[11] + 0.001).res, 'break');
  assert.equal(s.hand.lv, 0);
  // 안전 강화는 단계가 오를수록 일반 강화보다 점점 더 비싸진다
  const rate = (lv) => L.enhCost({ mat: 3, lv }, m0, true) / L.enhCost({ mat: 3, lv }, m0);
  for (let lv = 8; lv < L.MAX_LV; lv++) assert(rate(lv) > rate(lv - 1) + 0.4, '안전 강화 비율 +' + lv);
}
{
  // 비급: 초살과 펜촉은 +100%씩 최대 +400%, 다른 수치와는 곱해진다
  assert.equal(L.mods({ first: 4, grudge: 9 }).first, 5);
  assert.equal(L.mods({ first: 4, grudge: 9 }).grudge, 5);
  const hit = (perks) => { const s = L.fresh(); L.craft(s, 0, 'long', [1, 1, 1, 1, 1]); s.hand.lv = 0; s.hand.q = 1; s.stage = 50; s.hand.mat = 5; s.perks = perks; s.grudge = 9; return L.strike(s, 'auto', () => 0.5).dmg; };
  assert(Math.abs(hit({ first: 4, grudge: 4, power: 1 }) / hit({}) - 5 * 5 * 1.15) < 1e-6);
  const s = L.fresh(); s.gold = 1e12;
  L.spend(s, 999); assert.equal(L.owed(s), 0); L.spend(s, 1); assert.equal(L.owed(s), 1);
  L.spend(s, 1e7); assert.equal(L.levelOf(s.spent), 4); assert.equal(L.owed(s), 3);
  for (let i = 3; i > 0; i--) { const o = L.nextOffer(s); assert(o.length === 3 && new Set(o).size === 3); L.takePerk(s, o[0]); assert.equal(L.owed(s), i - 1); }
  assert.equal(L.nextOffer(s), null);
}
{
  // 손과 거치대: 들기, 걸기, 바꾸기, 꽉 차면 제작 불가, 손에 든 검 녹이기
  const s = L.fresh(), five = [0.5, 0.5, 0.5, 0.5, 0.5];
  for (let i = 0; i < 6; i++) assert(L.craft(s, 0, 'long', five));
  assert.equal(L.swords(s).length, 6); assert.equal(L.craft(s, 0, 'long', five), null);
  const [a, b] = [s.hand.id, s.rack[2].id]; L.swapRack(s, 2); assert(s.hand.id === b && s.rack[2].id === a);
  for (let i = 0; i < 5; i++) { L.swapRack(s, i); L.melt(s); L.swapRack(s, i); }
  assert.equal(L.swords(s).length, 1); L.swapRack(s, 0); assert(!s.hand && s.rack[0]); L.swapRack(s, 0);
  s.hand.mat = 2; const g = s.gold; assert.equal(L.melt(s), Math.floor(L.matCost(2) * 0.3)); assert(!s.hand && s.gold > g); assert.equal(L.melt(s), 0);
  assert(L.craft(s, 0, 'long', five), '다 녹여도 다시 만들 수 있다');
}
{
  // 첫 버전 저장본도 이어진다
  const old = { v: 1, gold: 5e9, stage: 12, swords: [1, 2, 3, 4, 5, 6].map((id) => ({ id, shape: 'long', mat: 1, q: 1, lv: id })), eq: 3, nextId: 7, perks: { power: 2, first: 1 }, offer: ['power', 'gold', 'crit'], stats: { swings: 9 }, opts: { auto: true, mute: true } };
  const s = L.revive(JSON.parse(JSON.stringify(old)));
  assert(s.v === 2 && s.hand.id === 3 && s.rack.map((w) => w.id).join() === '1,2,4,5,6' && s.gold === 5e9 && s.taken === 3 && L.owed(s) === 0 && s.opts.mute && s.stats.swings === 9);
  assert.deepEqual(L.revive(JSON.parse(JSON.stringify(s))), s);
  const bad = L.revive({ v: 2, gold: 'x', stage: 1e9, hand: { shape: '??' }, rack: 'no', offer: ['nope'] });
  assert(bad.gold === 0 && bad.stage === L.LAST && bad.hand === null && bad.rack.length === 5 && bad.offer === null);
}

// ── 자동 플레이 ──
function rng(seed) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); }

// cap(재료): 이 강화 단계까지만 올리고 그 뒤로는 다음 재료값을 모은다
function play(seed, skill, cap) {
  const R = rng(seed), s = L.fresh();
  let t = 25, near = true; // near: 모루 앞에 있는가
  const at = [], brk = [], tierAt = [];
  const scores = () => Array.from({ length: L.HITS }, () => (R() < skill ? 1 : R() < 0.7 ? 0.6 : 0.2));
  const shapeFor = () => { const ok = L.SHAPES.filter((x) => s.stage >= x.unlock && x.id !== 'dagger'); return ok[Math.floor(R() * ok.length)].id; };
  const perks = () => { while (L.nextOffer(s, R)) { L.takePerk(s, s.offer[Math.floor(R() * s.offer.length)]); t += 5; } };
  const walk = (to) => { if (near !== to) { near = to; t += to ? 3 : 1; } };
  L.craft(s, 0, 'long', scores());
  while (!s.ended && t < 8 * 3600) {
    const m = L.mods(s.perks), sw = s.hand;
    let best = sw.mat; while (L.matCost(best + 1) <= s.gold) best++;
    if (best > sw.mat) {
      walk(true); brk[sw.mat] = s.stats.breaks; tierAt[sw.mat] = t;
      if (!L.hasRoom(s)) { L.swapRack(s, 0); L.melt(s); }
      L.spend(s, L.matCost(best)); L.craft(s, best, shapeFor(), scores()); t += 20; perks(); continue;
    }
    const c = L.enhCost(sw, m, false), o = L.enhOdds(sw, m);
    // 모루까지 걸어가는 값이 있으니 몇 번 두드릴 만큼 모아서 간다
    if (sw.lv < L.MAX_LV && sw.lv < cap(sw.mat) && s.gold >= c * (near ? 1 : 1.5)) {
      walk(true); const safe = o.brk >= 0.03 && s.gold >= c * L.safeRate(sw.lv) * 1.5;
      L.enhance(s, safe, R); t += 1; perks(); continue;
    }
    walk(false);
    const sh = L.SHAPE[sw.shape], z = L.zoneOf(sw.shape, m), stage = s.stage;
    const r = L.strike(s, R() < skill ? (z[0] + z[1]) / 2 : R() < 0.5 ? z[0] * 0.8 : 1, R);
    t += (sh.charge * 0.85 + sh.rec) * m.time + 0.15;
    if (r.kill) { at[stage] = t; t += 2.2; }
  }
  return { t, at, s, brk, tierAt };
}

for (const [skill, a, z] of [[0.6, 11, 11], [0.6, 12, 12], [0.6, 11, 14], [0.6, 14, 16], [0.3, 11, 14], [0.85, 11, 14]]) {
  const runs = Array.from({ length: 30 }, (_, i) => play(i * 7919 + 13, skill, (t) => Math.round(a + ((z - a) * Math.min(t, 16)) / 16)));
  const med = (f, l = runs) => { const a = l.map(f).filter(Number.isFinite).sort((x, y) => x - y); return a[a.length >> 1]; };
  const avg = (f) => { const a = runs.map(f).filter(Number.isFinite); return a.reduce((x, y) => x + y, 0) / a.length; };
  const T = [...Array(16).keys()];
  console.log(`실력 ${skill}, 목표 강화 +${a}→+${z}: 첫 격파 ${med((r) => r.at[1]).toFixed(0)}초, 완주 ${(med((r) => r.t) / 60).toFixed(0)}분 (${runs.filter((r) => r.s.ended).length}/30), 베기 ${med((r) => r.s.stats.swings)}, 강화 ${med((r) => r.s.stats.enh)}, 부러짐 ${med((r) => r.s.stats.breaks)}, 레벨 ${med((r) => L.levelOf(r.s.spent))}`);
  console.log('  재료별 부러짐   :', T.map((i) => avg((r) => r.brk[i] - (r.brk[i - 1] || 0)).toFixed(1)).join(' '));
  console.log('  재료별 걸린 분  :', T.map((i) => (avg((r) => r.tierAt[i] - (r.tierAt[i - 1] || 0)) / 60).toFixed(1)).join(' '));
}
console.log('규칙 검사 통과');
