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
    const r = L.strike(s, false, () => 0.5);
    assert(!r.kill && r.hp === 100 && r.dmg < 100, '누적 데미지로 베이면 안 된다');
  }
  assert.equal(s.stage, 1);
  s.hand.lv = 8;
  const r = L.strike(s, false, () => 0.5);
  assert(r.kill && r.dmg >= r.hp && s.stage === 2);
  for (let n = 1; n < L.LAST; n++) assert.equal(L.hpOf(n + 1), 2 * L.hpOf(n));
  s.hand.lv = 20;
  L.strike(s, false, () => 0.5);
  assert.equal(s.stage, 3, '아무리 세게 베어도 한 번에 하나');
  assert.equal(s.offer, null, '썰기만 해서는 비급이 나오지 않는다');
}
{
  // 숫자 단위: 앞 세 자리와 알파벳 단위. T 다음은 aa, ab, … az, ba
  const cases = [[0, '0'], [1, '1'], [999, '999'], [1000, '1K'], [1234, '1.23K'], [12345, '12.3K'], [999999, '999K'], [1e6, '1M'], [2.5e9, '2.5B'], [1e12, '1T'], [1e15, '1aa'], [7.378e21, '7.37ac'], [1e90, '1az'], [1e93, '1ba']];
  for (const [x, t] of cases) assert.equal(L.fmt(x), t);
  for (let n = 1; n <= L.LAST; n++) assert(/^\d{1,3}(\.\d{1,2})?([KMBT]|[a-z]{2})?$/.test(L.fmt(L.hpOf(n))), n + ': ' + L.fmt(L.hpOf(n)));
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
  const hit = (perks) => { const s = L.fresh(); L.craft(s, 0, 'long', [1, 1, 1, 1, 1]); s.hand.lv = 0; s.hand.q = 1; s.stage = 50; s.hand.mat = 5; s.perks = perks; s.grudge = 9; return L.strike(s, false, () => 0.5).dmg; };
  assert(Math.abs(hit({ first: 4, grudge: 4, power: 1 }) / hit({}) - 5 * 5 * 1.15) < 1e-6);
  // 레벨: 골드를 써도 오르지 않고, 때린 횟수만큼 경험치 비급을 곱해 오른다
  const s = L.fresh(); L.craft(s, 0, 'long', [1, 1, 1, 1, 1]); s.gold = 1e12; L.spend(s, 1e11); assert.equal(L.owed(s), 0);
  for (let i = 0; i < 7; i++) L.strike(s, false); assert.equal(L.owed(s), 0); L.strike(s, false); assert.equal(L.owed(s), 1);
  s.perks = { xp: 5 }; L.strike(s, false); assert(near(s.xp, 10)); s.perks = {};
  L.gainXp(s, L.needOf(6) - s.xp); assert.equal(L.levelOf(s.xp), 6); assert.equal(L.owed(s), 5);
  const step = (lv) => L.needOf(lv + 1) - L.needOf(lv); // 필요한 경험치는 늘 늘고, 늘어나는 폭도 줄지 않는다
  assert(step(1) === 8 && step(2) === 10 && step(3) === 12 && step(4) === 14); for (let lv = 2; lv < 298; lv++) assert(step(lv) > step(lv - 1) && step(lv + 1) - step(lv) >= step(lv) - step(lv - 1));
  for (let i = 5; i > 0; i--) { const o = L.nextOffer(s); assert(o.length === 3 && new Set(o).size === 3); L.takePerk(s, o[0]); assert.equal(L.owed(s), i - 1); }
  assert.equal(L.nextOffer(s), null);
}
{
  // 골드는 데미지와 상관없이 단계로만 정해지고, 썰면 열 번 때린 값을 더 받는다
  const earn = (sw, stage, special, perks = {}) => { const s = L.fresh(); L.craft(s, 0, 'long', [1, 1, 1, 1, 1]); Object.assign(s.hand, sw); s.stage = stage; s.perks = perks; return L.strike(s, special, () => 0.5); };
  assert.equal(earn({ lv: 0 }, 1).gold, 1); assert.equal(earn({ lv: 0 }, 3).gold, 3); assert.equal(earn({ lv: 20 }, 1).gold, 11);
  for (const x of L.SHAPES) assert.equal(earn({ shape: x.id, lv: 3 }, 30).gold, earn({ mat: 4, lv: 3 }, 30, true).gold);
  assert.equal(earn({ lv: 0 }, 9, false, { gold: 2 }).gold, L.hitGold(9) * 2);
  for (let n = 1; n < L.LAST; n++) assert(L.hitGold(n + 1) > L.hitGold(n));
  // 특수 공격: 장검에는 없고, 세검의 찌르기만 반드시 치명타이며 치명타 데미지는 다른 검과 같다
  const base = L.mods({});
  for (const x of L.SHAPES) {
    assert.equal(!x.sp, x.id === 'long'); assert(x.hit < x.time); if (!x.sp) continue;
    const n = L.hitsOf({ shape: x.id }, base); assert(x.sp.hit < x.sp.time && x.sp.time > x.time && x.sp.x * n > 1);
    assert.equal(earn({ shape: x.id }, 60, true).crit, x.id === 'rapier'); assert.equal(earn({ shape: x.id }, 60, false).crit, false);
    const a = earn({ shape: x.id, mat: 9 }, 60, true).dmg / earn({ shape: x.id, mat: 9 }, 60, false).dmg; assert(Math.abs(a - x.sp.x * n * (x.id === 'rapier' ? L.critXOf(base) : 1)) < 1e-6);
  }
  assert.equal(earn({ shape: 'long' }, 60, true).special, false);
  // 연속 베기: 타마다 일반 공격과 같은 데미지이고 치명타와 비급도 따로 붙는다. 골드와 경험치도 타마다 받고, 합친 데미지로 썬다
  const pair = (seq, perks = {}, over = {}) => { const s = L.fresh(); L.craft(s, 0, 'saber', [1, 1, 1, 1, 1]); Object.assign(s, { stage: 60, perks }, over); s.hand.mat = 9; const g = s.gold; let i = 0; const one = L.attack(s.hand, L.mods(perks)), r = L.strike(s, true, () => seq[i++]); return { s, r, one, g }; };
  { const { s, r, one, g } = pair([0.1, 0.5, 0.9, 0.5]); assert.deepEqual(r.hits.map((h) => h.crit), [true, false]);
    assert(near(r.hits[0].dmg / one, L.critXOf(base)) && near(r.hits[1].dmg / one, 1) && r.dmg === r.hits[0].dmg + r.hits[1].dmg);
    assert(s.gold - g === 2 * L.hitGold(60) && s.xp === 2 && s.stats.swings === 2 && s.stats.specials === 1); }
  { const { r } = pair([0.9, 0.5, 0.9, 0.5], { first: 1, grudge: 1 }, { grudge: 8 }); assert.deepEqual(r.hits.map((h) => h.tags), [['초살'], ['펜촉']]); }
  { const s = L.fresh(); L.craft(s, 0, 'saber', [1, 1, 1, 1, 1]); s.hand.q = 1; s.hand.mat = 0; const a = L.attack(s.hand, base); s.hand.q = (0.6 * L.hpOf(1)) / a; const g = s.gold, r = L.strike(s, true, () => 0.5); assert(r.hits.every((h) => h.dmg < r.hp) && r.kill && s.stage === 2 && s.gold - g === (2 + L.KILL) * L.hitGold(1)); }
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
  // 재료는 순서대로: 앞 재료로 제작해 봐야 다음 재료를 쓸 수 있고, 녹여도 기록은 남는다
  assert(L.canUse(s, 1) && !L.canUse(s, 2) && L.craft(s, 2, 'long', five) === null); assert(L.craft(s, 1, 'long', five)); L.melt(s); assert(L.canUse(s, 2) && !L.canUse(s, 3));
  // 비급의 치명타 데미지는 다른 데미지 비급보다 조금만 높다
  assert(near(L.critXOf(L.mods({ critx: 1 })), 3.25));
}
{
  // 첫 버전 저장본도 이어진다
  const old = { v: 1, gold: 5e9, stage: 12, swords: [1, 2, 3, 4, 5, 6].map((id) => ({ id, shape: 'long', mat: 1, q: 1, lv: id })), eq: 3, nextId: 7, perks: { power: 2, first: 1 }, offer: ['power', 'gold', 'crit'], stats: { swings: 9 }, opts: { auto: true, mute: true } };
  const s = L.revive(JSON.parse(JSON.stringify(old)));
  assert(s.v === 8 && s.hand.id === 3 && s.hand.mat === 3 && s.rack.map((w) => w.id).join() === '1,2,4,5,6' && s.gold === 1 && s.taken === 3 && L.owed(s) === 0 && s.opts.mute && s.stats.swings === 9);
  assert.deepEqual(L.revive(JSON.parse(JSON.stringify(s))), s);
  // 2판 저장본은 재료 이름이 그대로이고 공격력이 줄지 않는다
  const NAMES = ['구리', '청동', '무쇠', '강철', '은'];
  NAMES.forEach((n, i) => { const w = L.revive({ v: 2, hand: { id: 1, shape: 'long', mat: i, q: 1, lv: 0 } }).hand; assert.equal(L.material(w.mat).name, n); });
  assert.equal(L.revive({ v: 2, hand: { id: 1, shape: 'long', mat: 17, q: 1, lv: 0 } }).hand.mat, L.MATERIALS.length);
  // 3판까지의 골드와 레벨은 새 단위로 옮긴다: 레벨은 그대로, 골드는 때린 횟수로, 없어진 비급은 다시 고른다
  const v3 = L.revive({ v: 3, gold: 1e15, spent: 1e8, stage: 14, taken: 6, hand: { id: 1, shape: 'long', mat: 5, q: 1, lv: 3 }, perks: { perfect: 2, zone: 1, power: 3 }, offer: ['zone', 'power', 'gold'], stats: { perfects: 7 } });
  assert(L.levelOf(v3.xp) === 7 && v3.perks.special === 2 && !v3.perks.zone && v3.taken === 5 && L.owed(v3) === 1 && v3.offer === null && v3.gold === L.hitGold(14) && v3.hand.mat === 5);
  // 4판(쓴 골드로 오르던 레벨)도 레벨은 그대로다
  const v4 = L.revive({ v: 4, gold: 500, spent: 1000, stage: 9, taken: 7, hand: { id: 1, shape: 'saber', mat: 3, q: 1, lv: 3 }, perks: { gold: 7 } });
  assert(L.levelOf(v4.xp) === 8 && L.owed(v4) === 0 && v4.gold === 500 && v4.spent === 1000 && v4.hand.mat === 3);
  // 5판과 6판(필요한 경험치가 더 조금씩 늘던 때)도 레벨과 채운 만큼이 그대로다
  for (const [v, xp, part] of [[5, 165, 11 / 14], [6, 360, 30 / 38]]) { const o = L.revive({ v, xp, taken: 15, stage: 9 }); assert(L.levelOf(o.xp) === 16 && L.owed(o) === 0 && near((o.xp - L.needOf(16)) / (L.needOf(17) - L.needOf(16)), part)); }
  // 7판(체력이 10배씩 오르던 때)의 가장 센 한 방은 같은 단계의 값으로 옮긴다
  assert.equal(L.revive({ v: 7, stats: { top: 1e10 } }).stats.top, L.hpOf(9)); assert.equal(L.revive({ v: 8, stats: { top: 1e10 } }).stats.top, 1e10);
  assert(L.revive({ v: 2, gold: 1e30, stage: 5 }).gold <= 300 * L.hitGold(5));
  const bad = L.revive({ v: 2, gold: 'x', stage: 1e9, hand: { shape: '??' }, rack: 'no', offer: ['nope'] });
  assert(bad.gold === 0 && bad.stage === L.LAST && bad.hand === null && bad.rack.length === 5 && bad.offer === null);
}

{
  // 제작 막대: 성공해야만 빨라지고, 처음 30%의 재료까지는 칸이 그대로다가 마지막 재료에서 절반이 된다
  assert(L.beatSpeed([0.1, 0.1]) === L.beatSpeed([])); for (let n = 1; n < 5; n++) assert(L.beatSpeed(Array(n).fill(0.4)) > L.beatSpeed(Array(n - 1).fill(1)));
  const N = L.MATERIALS.length; assert(L.beatZone(0) === 1 && L.beatZone(Math.floor(0.3 * (N - 1))) === 1 && near(L.beatZone(N - 1), 0.5) && near(L.beatZone(N + 9), 0.5));
  for (let t = Math.ceil(0.3 * (N - 1)); t < N - 1; t++) assert(L.beatZone(t + 1) < L.beatZone(t));
}

// ── 자동 플레이 ──
// `node tests/balance.js rules`는 여기서 멈추고 위의 규칙만 본다
function rng(seed) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); }

// cap(재료): 이 강화 단계까지만 올리고 그 뒤로는 다음 재료값을 모은다. farm: 골드는 단검으로 바꿔 들고 번다
function play(seed, skill, cap, farm) {
  const R = rng(seed), s = L.fresh();
  let t = 25, near = true; // near: 모루 앞에 있는가
  const at = [], brk = [], tierAt = [], lvAt = [];
  const scores = () => Array.from({ length: L.HITS }, () => (R() < skill ? 1 : R() < 0.7 ? 0.6 : 0.2));
  const shapeFor = () => { const ok = L.SHAPES.filter((x) => s.stage >= x.unlock && x.id !== 'dagger'); return ok[Math.floor(R() * ok.length)].id; };
  const perks = () => { while (L.nextOffer(s, R)) { L.takePerk(s, s.offer[Math.floor(R() * s.offer.length)]); t += 5; } };
  const walk = (to) => { if (near !== to) { near = to; t += to ? 3 : 1; } };
  L.craft(s, 0, 'long', scores());
  while (!s.ended && t < 8 * 3600) {
    const m = L.mods(s.perks), sw = s.hand;
    const best = L.matCost(s.known + 1) <= s.gold ? s.known + 1 : sw.mat;
    if (best > sw.mat) {
      walk(true); brk[sw.mat] = s.stats.breaks; tierAt[sw.mat] = t; lvAt[sw.mat] = sw.lv;
      if (!L.hasRoom(s)) { L.swapRack(s, 0); L.melt(s); }
      L.spend(s, L.matCost(best)); L.craft(s, best, shapeFor(), scores()); t += 20; perks(); continue;
    }
    const c = L.enhCost(sw, m, false), o = L.enhOdds(sw, m);
    // 모루까지 걸어가는 값이 있으니 몇 번 두드릴 만큼 모아서 간다. 다음 재료가 더 약해질 만큼은 올리지 않는다
    const top = Math.min(cap(sw.mat), Math.floor(Math.log(L.attack({ ...sw, mat: sw.mat + 1 }, m) / L.attack(sw, m)) / Math.log(L.UP) + 1e-9));
    if (sw.lv < L.MAX_LV && sw.lv < top && s.gold >= c * (near ? 1 : 3)) {
      walk(true); const safe = o.brk >= 0.03 && s.gold >= c * L.safeRate(sw.lv) * 1.5;
      L.enhance(s, safe, R); t += 1; perks(); continue;
    }
    walk(false);
    // 일반 공격으로 썰 수 있으면 일반 공격, 특수 공격(치명타 포함)이라야 썰리면 특수 공격, 둘 다 모자라면 골드를 번다
    const x = L.SHAPE[sw.shape], hp = L.hpOf(s.stage), a = L.attack(sw, m), first = s.first ? m.first : 1, sp = x.sp && a * first * L.specialOf(sw, m) * L.hitsOf(sw, m) * L.critXOf(m) >= hp && a * first < hp, stage = s.stage;
    const mv = sp && L.moveOf(sw, m);
    t += (sp ? (mv.steady ? mv.hit + (mv.time - mv.hit) / m.time : mv.time) : farm && a * first * L.critXOf(m) < hp ? L.SHAPE.dagger.time : x.time) * m.time;
    if (R() < 0.05) continue; // 빗나감
    if (L.strike(s, sp, R).kill) { at[stage] = t; t += 2.2; }
    perks();
  }
  return { t, at, s, brk, tierAt, lvAt };
}

const CAPS = [3, 3, 6, 6, 9, 9];
if (process.argv[2] !== 'rules') for (const [skill, a, z, farm] of [[0.6, 10, 11], [0.6, 7, 7], [0.6, 13, 16], [0.3, 10, 11], [0.85, 10, 11], [0.6, 10, 11, true]]) {
  const runs = Array.from({ length: 30 }, (_, i) => play(i * 7919 + 13, skill, (t) => CAPS[t] ?? Math.round(a + ((z - a) * Math.min(Math.max(t - 6, 0), 13)) / 13), farm));
  const med = (f, l = runs) => { const a = l.map(f).filter(Number.isFinite).sort((x, y) => x - y); return a[a.length >> 1]; };
  const avg = (f) => { const a = runs.map(f).filter(Number.isFinite); return a.reduce((x, y) => x + y, 0) / a.length; };
  const T = [...Array(19).keys()];
  console.log(`실력 ${skill}, 목표 강화 +${a}→+${z}${farm ? ', 단검으로 벌기' : ''}: 첫 격파 ${med((r) => r.at[1]).toFixed(0)}초, 완주 ${(med((r) => r.t) / 60).toFixed(0)}분 (${runs.filter((r) => r.s.ended).length}/30), 때린 횟수 ${med((r) => r.s.stats.swings)}, 특수 ${med((r) => r.s.stats.specials)}, 강화 ${med((r) => r.s.stats.enh)}, 부러짐 ${med((r) => r.s.stats.breaks)}, 레벨 ${med((r) => L.levelOf(r.s.xp))}`);
  console.log('  재료별 걸린 분  :', T.map((i) => (avg((r) => r.tierAt[i] - (r.tierAt[i - 1] || 0)) / 60).toFixed(1)).join(' '));
  console.log('  재료별 마친 강화:', T.map((i) => avg((r) => r.lvAt[i]).toFixed(0)).join(' '));
  console.log('  단계별 레벨     :', [2, 3, 5, 9, 13, 21, 33, 45, 57].map((n) => n + ':' + (avg((r) => r.at[n]) / 60).toFixed(1) + '분').join(' '));
}
console.log('규칙 검사 통과');
