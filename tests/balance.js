// 규칙 검사 + 자동 플레이로 진행 속도 재기.  실행: node tests/balance.js
const assert = require('node:assert');
const L = require(process.env.LOGIC || '../js/logic.js');
const start = L.fresh; L.fresh = () => ({ ...start(), seed: 0 }); // 특성 검사 말고는 특성 없이 잰다 (씨앗이 0이면 특성이 없다)
const near = (a, b) => Math.abs(a - b) < 1e-9;

// ── 규칙 ──
{
  // 최대 체력에 1이라도 모자라면 안 베이고, 다음 타격은 다시 최대 체력부터 시작한다
  const s = L.fresh();
  L.craft(s, 0, 'long', [0.5, 0.5, 0.5, 0.5, 0.5]);
  for (let i = 0; i < 200; i++) {
    const r = L.strike(s, () => 0.5);
    assert(!r.kill && r.hp === 100 && r.dmg < 100, '누적 데미지로 베이면 안 된다');
  }
  assert.equal(s.stage, 1);
  s.hand.lv = 8;
  const r = L.strike(s, () => 0.5);
  assert(r.kill && r.dmg >= r.hp && s.stage === 2);
  for (let n = 1; n < L.LAST; n++) assert.equal(L.hpOf(n + 1), 2 * L.hpOf(n));
  s.hand.lv = 20;
  L.strike(s, () => 0.5);
  assert.equal(s.stage, 3, '아무리 세게 베어도 한 번에 하나');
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
  // 스킬: 초살과 펜촉은 +100%씩 최대 +400%, 다른 수치와는 곱해진다
  assert.equal(L.mods({ first: 4, grudge: 9 }).first, 5);
  assert.equal(L.mods({ first: 4, grudge: 9 }).grudge, 5);
  const hit = (perks) => { const s = L.fresh(); L.craft(s, 0, 'long', [1, 1, 1, 1, 1]); s.hand.lv = 0; s.hand.q = 1; s.stage = 50; s.hand.mat = 5; s.skills = perks; s.grudge = 9; return L.strike(s, () => 0.5).dmg; };
  assert(Math.abs(hit({ first: 4, grudge: 4, power: 1 }) / hit({}) - 5 * 5 * 1.15) < 1e-6);
  // DP: 때리거나 골드를 써서는 들어오지 않고, 허수아비를 썰 때만 들어온다. 대장은 3이다
  const s = L.fresh(); L.craft(s, 0, 'long', [1, 1, 1, 1, 1]); s.gold = 1e12; L.spend(s, 1e11); s.hand.q = 0.01; for (let i = 0; i < 99; i++) L.strike(s); assert(s.dp === 0 && s.stage === 1);
  s.hand.q = 1e9; for (const [stage, dp] of [[2, 1], [3, 2], [4, 3], [5, 6]]) { const r = L.strike(s); assert(s.stage === stage && s.dp === dp && s.stats.dp === dp && L.dpBy(stage) === dp && r.dp === L.dpOf(stage - 1)); }
  { const t = L.fresh(); L.craft(t, 0, 'long', [1]); t.hand.q = 1e9; t.stage = 4; t.skills = { trophy: 2, spare: 5 }; assert(L.strike(t, () => 0.39).dp === 6); t.stage = 5; assert(L.strike(t, () => 0.41).dp === 1); }
  // 스킬트리: 앞 스킬을 필요한 만큼 찍어야 열리고, DP가 모자라거나 끝까지 배웠으면 못 찍는다
  s.dp = 5; assert(!L.learn(s, 'crit') && L.learn(s, 'power') && !L.learn(s, 'crit') && L.learn(s, 'power') && L.learn(s, 'crit') && s.dp === 2 && L.mods(s.skills).crit === 0.05);
  // 형태는 장검에서 시작해 하나씩 차례로 열린다
  s.dp = 99; assert(!L.learn(s, 'long') && L.shapeOpen(s, 'long')); L.SHAPES.slice(1).forEach((x, i, all) => { for (const y of all.slice(i + 1)) assert(!L.learn(s, y.id)); assert(!L.shapeOpen(s, x.id) && L.learn(s, x.id) && L.shapeOpen(s, x.id)); });
  assert(L.learn(s, 'saber3') && !L.learn(s, 'saber2') && L.learn(s, 'saber3')); const c = L.SKILL.saber2.cost; s.dp = c - 1; assert(!L.learn(s, 'saber2')); s.dp = 2 * c; assert(L.learn(s, 'saber2') && L.learn(s, 'saber2') && s.dp === 0 && L.hitsOf({ shape: 'saber' }, L.mods(s.skills)) === 4);
  // 마디는 앞 스킬과 같은 갈래에 있고, 가운데서 더 멀고, 서로 겹치지 않는다
  const spot = (k) => { const a = (L.BRANCHES.find((b) => b.id === k.branch).dir * Math.PI) / 180, [u, v] = k.at; return [u * Math.cos(a) - v * Math.sin(a), u * Math.sin(a) + v * Math.cos(a)]; };
  for (const k of L.SKILLS) { if (k.from) { const p = L.SKILL[k.from[0]]; assert(p.branch === k.branch && p.at[0] < k.at[0] && k.from[1] <= p.max, k.id); } for (const q of L.SKILLS) if (q !== k) assert(Math.hypot(spot(k)[0] - spot(q)[0], spot(k)[1] - spot(q)[1]) > 0.97, k.id + ' ' + q.id); }
  // 스킬 초기화: 골드를 내고 쓴 DP를 돌려받는다. 만들어 본 재료와 가진 검의 형태는 남는다
  { const t = L.fresh(), all = 50; t.dp = all; for (const id of ['m1', 'm2', 'dagger', 'saber', 'power', 'power', 'crit']) assert(L.learn(t, id)); t.known = 1; t.hand = { id: 1, shape: 'dagger', mat: 1, q: 1, lv: 0 };
    assert(L.wipe(t) === 0, '골드가 모자라면 안 된다'); t.gold = L.wipeCost(t); const back = L.wipeGain(t); assert(L.wipe(t) === back && t.gold === 0 && t.dp === all - L.SKILL.m1.cost - L.SKILL.dagger.cost); assert.deepEqual(t.skills, { m1: 1, dagger: 1 }); t.gold = 1e9; assert(L.wipe(t) === 0 && t.gold === 1e9); }
  for (let t = 1; t < 40; t++) assert(L.matSkill(t)); assert.equal(L.matSkill(0), undefined);
}
{
  // 스킬마다 정말 무언가가 달라진다: 숫자로 된 스킬은 모두 mods의 값을 바꾼다
  const flat = (id) => JSON.stringify(L.mods(id ? { [id]: 1 } : {})); for (const k of L.SKILLS) if (k.stat) assert(flat(k.id) !== flat(), k.id);
}
{
  // 새 스킬의 효과
  const mk = (sw, skills, over = {}) => { const s = L.fresh(); Object.assign(s, { stage: 61, skills }, over); s.hand = { id: 1, name: '', grade: '', mat: 9, shape: 'long', q: 1, lv: 0, ...sw }; return s; };
  const ratio = (sw, skills, over, rnd = 0.5) => { const go = (k) => L.strike(mk(sw, k, over), () => rnd); return go(skills).dmg / go({}).dmg; }, is = (a, b) => assert(Math.abs(a - b) < 1e-6, `${a} ${b}`);
  is(ratio({}, { long2: 2 }), 1.2); is(ratio({ shape: 'dagger' }, { long2: 2 }), 1); is(ratio({ shape: 'dagger' }, { dagger2: 2 }), 1.5); is(ratio({ shape: 'great' }, { great2: 1 }), 1.25); is(ratio({ shape: 'great' }, { great4: 1 }, {}, 0.01), 3.3 / 3);
  is(ratio({}, { plain: 1 }), 1.1); is(ratio({}, { plain: 5 }, {}, 0.01), 1); is(ratio({}, { brave: 5 }), 1); { let seed = 1; while (!L.traitsOf({ seed, stage: 61 }).length) seed++; is(ratio({}, { brave: 1 }, { seed }), 1.1); }
  is(ratio({}, { gem: 1 }), 1.1); is(ratio({ mat: 6 }, { iron: 1, gem: 3 }), 1.1); is(ratio({ mat: 13 }, { star: 1 }), 1.1); is(ratio({}, { hunt: 1 }, { stage: 60 }), 1.2); is(ratio({}, { hunt: 1 }), 1);
  is(ratio({}, { grit: 5 }, { tries: 10 }), 1.5); is(ratio({}, { grit: 5 }, { tries: 99 }), 2); is(ratio({}, { long4: 1 }, { combo: 2 }), 1.5); is(ratio({}, { long4: 1 }, { combo: 1 }), 1);
  is(ratio({ shape: 'saber' }, { saber3: 1, saber4: 1 }), 1.2 * 1.05); is(ratio({ shape: 'rapier' }, { rapier5: 1 }), 1.5); is(ratio({ shape: 'rapier' }, { rapier5: 1 }, { first: false }), 1); is(ratio({ shape: 'rapier' }, { rapier3: 1 }), 3.3 / 3);
  assert(L.critOf({ shape: 'dagger' }, L.mods({ dagger3: 2 })) === 0.25 && L.critOf({ shape: 'rapier' }, L.mods({})) === 1); is(L.speedOf({ shape: 'great' }, L.mods({ great3: 1, speed: 1 })) / L.speedOf({ shape: 'great' }, L.mods({})), 1.08 * 1.05);
  const pay = (sw, skills, over, rnd = 0.5) => { const s = mk(sw, skills, over), r = L.strike(s, () => rnd); return [r.gold / L.hitGold(r.stage), s.dp]; }, kill = { stage: 4, first: false };
  is(pay({ shape: 'dagger' }, { dagger5: 1 })[0], 1.2); is(pay({}, { hazard: 1 })[0], 1); { let seed = 1; while (!L.traitsOf({ seed, stage: 61 }).length) seed++; is(pay({}, { hazard: 1 }, { seed })[0], 1.3); } is(pay({}, { critgold: 1 }, {}, 0.01)[0], 1.5); is(pay({}, { vein: 5 }, {}, 0.09)[0], 10);
  assert.deepEqual(pay({}, { bounty: 1, trophy: 2 }, kill), [21, 5]); is(pay({ shape: 'great' }, { great5: 2 }, kill)[0], 21); is(pay({}, { great5: 2 }, kill)[0], 11);
  const M = L.mods, sw = { mat: 3, lv: 12 }, o0 = L.enhOdds(sw, M({})), o1 = L.enhOdds(sw, M({ guard: 5, brace: 4 })); is(o1.brk, o0.brk / 2); is(o1.stay / (o1.stay + o1.drop), 0.4); is(o1.ok + o1.brk + o1.drop + o1.stay, 1);
  is(L.enhCost(sw, M({ safe: 4 }), true) / L.enhCost(sw, M({}), true) > 0.67 && 1, 1); assert.equal(L.matCost(3, M({ bargain: 2 })), Math.ceil(L.matCost(3) * 0.9));
  { const s = mk({ mat: 2, lv: 12 }, { refund: 4 }, { gold: 1e9 }), r = L.enhance(s, true, () => 0.99); assert(r.res === 'stay' && r.back === Math.floor(r.cost * 0.4) && s.gold === 1e9 - r.cost + r.back); }
  { const s = mk({ lv: 3 }, { twice: 1 }, { gold: 1e30 }); assert.equal(L.enhance(s, false, () => 0.01).to, 5); assert.equal(L.enhance(mk({ lv: 19 }, { twice: 3 }, { gold: 1e30 }), false, () => 0.01).to, 20); }
  { const s = mk({ mat: 5 }, { salvage: 4 }), g = s.gold; assert.equal(L.melt(s) + g, Math.floor(L.matCost(5) * 0.7 + 1e-6)); assert(0.7 <= M({ bargain: 4 }).mat, '사서 녹여도 남지 않는다'); }
  { const s = L.fresh(); s.skills = { head: 2, master: 1 }; const w = L.craft(s, 0, 'long', [1, 1, 1, 1, 1]); assert(w.lv === 2 && near(w.q, 3)); assert(near(L.beatSpeed([], M({ pace: 1 })) / L.beatSpeed([]), 0.94) && near(L.beatZone(0, M({ zone: 1 })), 1.1)); }
}
{
  // 골드는 데미지와 상관없이 단계로만 정해지고, 썰면 열 번 때린 값을 더 받는다
  const earn = (sw, stage, perks = {}, rnd = 0.5) => { const s = L.fresh(); L.craft(s, 0, 'long', [1, 1, 1, 1, 1]); Object.assign(s.hand, sw); s.stage = stage; s.skills = perks; return L.strike(s, () => rnd); };
  assert.equal(earn({ lv: 0 }, 1).gold, 1); assert.equal(earn({ lv: 0 }, 3).gold, 3); assert.equal(earn({ lv: 20 }, 1).gold, 11);
  for (const x of L.SHAPES) assert.equal(earn({ shape: x.id, lv: 3 }, 30).gold, earn({ mat: 4, lv: 3 }, 30).gold * (x.move.hits || 1));
  assert.equal(earn({ lv: 0 }, 9, { gold: 2 }).gold, L.hitGold(9) * 2);
  for (let n = 1; n < L.LAST; n++) assert(L.hitGold(n + 1) > L.hitGold(n));
  // 형태마다 공격은 하나다. 한 번 때린 데미지는 공격력 × 배율 × 타수이고, 세검의 찌르기만 반드시 치명타이며 치명타 데미지는 다른 검과 같다
  const base = L.mods({}); assert.equal(L.SHAPE.great.move.x, 4, '내려찍기는 400%');
  for (const x of L.SHAPES) {
    const sw = { shape: x.id, mat: 9 }, mv = L.moveOf(sw, base), r = earn(sw, 60), long = earn({ mat: 9 }, 60); assert(mv.hit < mv.time && r.crit === !!x.move.sure && r.hits.length === mv.hits);
    assert(Math.abs(r.dmg / long.dmg - x.atk * x.move.x * mv.hits * (x.move.sure ? L.critXOf(base) : 1)) < 1e-6);
  }
  // 연속 베기: 타마다 일반 공격과 같은 데미지이고 치명타와 스킬도 따로 붙는다. 골드도 타마다 받고, 합친 데미지로 썬다
  const pair = (seq, perks = {}, over = {}) => { const s = L.fresh(); s.skills = { saber: 1, ...perks }; L.craft(s, 0, 'saber', [1, 1, 1, 1, 1]); Object.assign(s, { stage: 60 }, over); s.hand.mat = 9; const g = s.gold; let i = 0; const one = L.attack(s.hand, L.mods(perks)), r = L.strike(s, () => seq[i++]); return { s, r, one, g }; };
  { const { s, r, one, g } = pair([0.1, 0.5, 0.9, 0.5]); assert.deepEqual(r.hits.map((h) => h.crit), [true, false]);
    assert(near(r.hits[0].dmg / one, L.critXOf(base)) && near(r.hits[1].dmg / one, 1) && r.dmg === r.hits[0].dmg + r.hits[1].dmg);
    assert(s.gold - g === 2 * L.hitGold(60) && s.stats.swings === 2); }
  { const { r } = pair([0.9, 0.5, 0.9, 0.5], { first: 1, grudge: 1 }, { grudge: 8 }); assert.deepEqual(r.hits.map((h) => h.tags), [['초살'], ['펜촉']]); }
  { const s = L.fresh(); s.skills.saber = 1; L.craft(s, 0, 'saber', [1, 1, 1, 1, 1]); s.hand.q = 1; s.hand.mat = 0; const a = L.attack(s.hand, base); s.hand.q = (0.6 * L.hpOf(1)) / a; const g = s.gold, r = L.strike(s, () => 0.5); assert(r.hits.every((h) => h.dmg < r.hp) && r.kill && s.stage === 2 && s.gold - g === (2 + L.KILL) * L.hitGold(1)); }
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
  s.hand = { ...s.hand, mat: 2 }; L.swapRack(s, 1); s.hand = { ...s.rack[1], mat: 0, id: 99 }; assert(L.melt(s, 1) === Math.floor(L.matCost(2) * 0.3) && !s.rack[1] && s.hand.id === 99); assert.equal(L.melt(s, 1), 0);
  // 재료는 스킬트리에서 열면 앞 재료로 제작해 보지 않아도 바로 쓸 수 있다
  assert(L.matOpen(s, 0) && !L.matOpen(s, 1) && L.craft(s, 1, 'long', five) === null); s.skills = { m1: 1, m2: 1 }; assert(L.matOpen(s, 1) && L.matOpen(s, 4) && !L.matOpen(s, 5)); assert.equal(L.craft(s, 0, 'dagger', five), null, '형태도 스킬트리로 연다');
  assert(L.craft(s, 5, 'long', five) === null && L.craft(s, 4, 'long', five) && s.known === 4);
  // 치명타 데미지 스킬은 다른 데미지 스킬보다 조금만 높다
  assert(near(L.critXOf(L.mods({ critx: 1 })), 3.25));
}
{
  // 첫 버전 저장본도 이어진다
  const old = { v: 1, gold: 5e9, stage: 12, swords: [1, 2, 3, 4, 5, 6].map((id) => ({ id, shape: 'long', mat: 1, q: 1, lv: id })), eq: 3, nextId: 7, perks: { power: 2, first: 1 }, offer: ['power', 'gold', 'crit'], stats: { swings: 9 }, opts: { auto: true, mute: true } };
  const s = L.revive(JSON.parse(JSON.stringify(old)));
  assert(s.v === 12 && s.hand.id === 3 && s.hand.mat === 3 && s.rack.map((w) => w.id).join() === '1,2,4,5,6' && s.gold === 1 && s.skills.m1 === 1 && s.skills.m2 === 1 && !s.skills.m3 && s.dp === L.dpBy(12) - 2 && s.opts.mute && s.stats.swings === 9);
  assert.deepEqual(L.revive(JSON.parse(JSON.stringify(s))), s);
  // 2판 저장본은 재료 이름이 그대로이고 공격력이 줄지 않는다
  const NAMES = ['구리', '청동', '무쇠', '강철', '은'];
  NAMES.forEach((n, i) => { const w = L.revive({ v: 2, hand: { id: 1, shape: 'long', mat: i, q: 1, lv: 0 } }).hand; assert.equal(L.material(w.mat).name, n); });
  assert.equal(L.revive({ v: 2, hand: { id: 1, shape: 'long', mat: 17, q: 1, lv: 0 } }).hand.mat, L.MATERIALS.length);
  // 3판까지의 골드는 때린 횟수로 옮긴다
  const v3 = L.revive({ v: 3, gold: 1e15, spent: 1e8, stage: 14, taken: 6, hand: { id: 1, shape: 'long', mat: 5, q: 1, lv: 3 }, perks: { perfect: 2, zone: 1, power: 3 }, offer: ['zone', 'power', 'gold'], stats: { perfects: 7 } });
  assert(v3.skills.m3 === 1 && v3.dp === L.dpBy(14) - 4 && v3.gold === L.hitGold(14) && v3.hand.mat === 5);
  // 10판까지의 레벨과 SP는 없어지고, 썬 만큼 DP를 다시 받는다
  const v4 = L.revive({ v: 4, gold: 500, spent: 1000, stage: 9, taken: 7, hand: { id: 1, shape: 'saber', mat: 3, q: 1, lv: 3 }, perks: { gold: 7 } });
  assert(v4.skills.saber === 1 && v4.skills.dagger === 1 && v4.skills.m2 === 1 && v4.dp === L.dpBy(9) - 4 && v4.gold === 500 && v4.spent === 1000 && v4.hand.mat === 3);
  // 7판(체력이 10배씩 오르던 때)의 가장 센 한 방은 같은 단계의 값으로 옮긴다
  assert.equal(L.revive({ v: 7, stats: { top: 1e10 } }).stats.top, L.hpOf(9)); assert.equal(L.revive({ v: 8, stats: { top: 1e10 } }).stats.top, 1e10);
  assert(L.revive({ v: 2, gold: 1e30, stage: 5 }).gold <= 300 * L.hitGold(5));
  const bad = L.revive({ v: 2, gold: 'x', stage: 1e9, hand: { shape: '??' }, rack: 'no', offer: ['nope'] });
  assert(bad.gold === 0 && bad.stage === L.LAST && bad.hand === null && bad.rack.length === 5 && bad.dp >= 0);
  const v10 = L.revive({ v: 10, stage: 20, xp: 300, taken: 9, sp: 4, known: 1, hand: { id: 1, shape: 'great', mat: 1, q: 1, lv: 0 }, skills: { m1: 1, dagger: 1, saber: 1, great: 1, luck: 3, power: 5 } }); assert(v10.dp === L.dpBy(20) - 4 && v10.seed > 0); assert.deepEqual(v10.skills, { m1: 1, dagger: 1, saber: 1, great: 1 });
  // 11판의 특수 공격 스킬은 그 자리의 새 스킬이 된다
  assert.deepEqual(L.revive({ v: 11, seed: 5, skills: { normal: 2, special: 3, spgold: 1, great4: 1 } }).skills, { great4: 1, plain: 2, brave: 3, hazard: 1 });
  // 12판은 찍은 스킬, 남은 DP, 특성의 씨앗을 그대로 읽고, 없는 스킬과 넘치는 레벨은 버린다
  const v11 = L.revive({ v: 12, seed: 77, dp: 1, skills: { power: 2, crit: 99, nope: 3 }, opts: { vol: 0.3, sens: 99 } }); assert(v11.seed === 77 && v11.dp === 1 && v11.skills.power === 2 && v11.skills.crit === 5 && !('nope' in v11.skills) && v11.opts.vol === 0.3 && v11.opts.sens === 3);
}
{
  // 특성: 9단계부터 붙고, 갈수록 많아지고, 대장은 하나 더 붙을 수 있다. 같은 무리끼리는 함께 나오지 않는다
  const of = Object.fromEntries(L.TRAITS.map((t) => [t.id, t.of])), most = {}, seen = new Set();
  for (let seed = 1; seed <= 300; seed++) for (let stage = 1; stage <= 90; stage++) {
    const t = L.traitsOf({ seed, stage }), max = L.traitMax(stage); assert(t.length <= max && t.length >= max - 2 && new Set(t.map((x) => of[x.id])).size === t.length); most[stage] = Math.max(most[stage] || 0, t.length); for (const x of t) seen.add(x.id);
    if (stage % 30 === 0) assert.deepEqual(t, L.traitsOf({ seed, stage }), '다시 열어도 같다');
  }
  assert(seen.size === L.TRAITS.length && L.traitsOf({ seed: 0, stage: 60 }).length === 0); for (let n = 1; n <= 90; n++) { assert(most[n] === L.traitMax(n)); if (n > 9 && n % 4 === 0) assert.equal(most[n], most[n - 1] + 1); else if (n > 9 && n % 4 !== 1) assert.equal(most[n], most[n - 1]); }
  // 그 특성 하나만 붙은 허수아비를 찾아 효과를 잰다
  const only = (id, from = 9) => { for (let stage = from; stage < 60; stage++) for (let seed = 1; seed < 3000; seed++) { const t = L.traitsOf({ seed, stage }); if (t.length === 1 && t[0].id === id) return { seed, stage, t: t[0] }; } };
  const mk = (sw, over) => Object.assign(L.fresh(), { stage: 20, first: false, hand: { id: 1, name: '', grade: '', mat: 1, shape: 'long', q: 1, lv: 0, ...sw } }, over), one = (sw, over, rnd) => L.strike(mk(sw, over), () => rnd);
  const cut = (id, sw, over = {}, rnd = 0.5) => { const { seed, stage, t } = only(id), a = one({ mat: 9, ...sw }, { stage, ...over, seed }, rnd), b = one({ mat: 9, ...sw }, { stage, ...over, seed: 0 }, rnd); return [a.dmg / b.dmg, t, a, b]; };
  const less = (id, sw, over, rnd) => { const [k, t, a] = cut(id, sw, over, rnd); assert(Math.abs(k - (1 - t.x)) < 1e-3 && a.by.includes(id), `${id} ${k}`); }, same = (id, sw, over, rnd) => { const [k, , a] = cut(id, sw, over, rnd); assert(k === 1 && !a.by.length, `${id} ${k}`); };
  { const [, t, a, b] = cut('big', {}); assert(Math.abs(a.hp / b.hp - 1 - t.x) < 1e-9 && a.dmg === b.dmg); }
  less('critx', {}, {}, 0.01); same('critx', {}); { const [, , a, b] = cut('critp', {}, {}, 0.03); assert(!a.crit && b.crit); } { const [, , a] = cut('critp', { shape: 'rapier' }, {}, 0.99); assert(a.crit, '반드시 치명타인 찌르기에는 통하지 않는다'); }
  for (const shape of ['long', 'dagger', 'saber', 'great']) { less('slash', { shape }); same('pierce', { shape }); } same('slash', { shape: 'rapier' }); less('pierce', { shape: 'rapier' });
  { const n = only('weak').t.n; less('weak', { lv: n - 1 }); same('weak', { lv: n }); assert(only('weak', 40).t.n > n); } { const n = only('taste').t.n; less('taste', { q: n - 0.01 }); same('taste', { q: n }); }
  { const { n } = only('wary').t; less('wary', {}, { tries: n - 1 }); same('wary', {}, { tries: n }); } { const { x } = only('adapt').t, k = (tries) => cut('adapt', {}, { tries })[0]; assert(k(0) === 1 && Math.abs(k(4) - (1 - 4 * x)) < 1e-3 && Math.abs(k(50) - (1 - 10 * x)) < 1e-3); }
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
  const R = rng(seed), s = { ...L.fresh(), seed };
  let t = 25, near = true; // near: 모루 앞에 있는가
  const at = [], brk = [], tierAt = [], lvAt = [];
  const scores = () => Array.from({ length: L.HITS }, () => (R() < skill ? 1 : R() < 0.7 ? 0.6 : 0.2));
  const shapeFor = () => { const ok = L.SHAPES.filter((x) => L.shapeOpen(s, x.id) && x.id !== 'dagger'); return ok[Math.floor(R() * ok.length)].id; };
  // DP는 다음 재료를 여는 데 먼저 쓰고, 나머지는 찍을 수 있는 것 중 아무거나 찍는다
  const perks = () => { for (;;) { const mk = L.matSkill(s.known + 1), ok = mk && !L.rankOf(s, mk.id) ? [mk].filter((k) => L.canLearn(s, k)) : L.SKILLS.filter((k) => !k.mats && L.canLearn(s, k)); if (!ok.length) return; L.learn(s, ok[Math.floor(R() * ok.length)].id); t += 5; } };
  const walk = (to) => { if (near !== to) { near = to; t += to ? 3 : 1; } };
  L.craft(s, 0, 'long', scores());
  while (!s.ended && t < 8 * 3600) {
    const m = L.mods(s.skills), sw = s.hand;
    const best = L.matOpen(s, s.known + 1) && L.matCost(s.known + 1, m) <= s.gold ? s.known + 1 : sw.mat;
    if (best > sw.mat) {
      walk(true); brk[sw.mat] = s.stats.breaks; tierAt[sw.mat] = t; lvAt[sw.mat] = sw.lv;
      if (!L.hasRoom(s)) { L.swapRack(s, 0); L.melt(s); }
      L.spend(s, L.matCost(best, m)); L.craft(s, best, shapeFor(), scores()); t += 20; perks(); continue;
    }
    const c = L.enhCost(sw, m, false), o = L.enhOdds(sw, m);
    // 모루까지 걸어가는 값이 있으니 몇 번 두드릴 만큼 모아서 간다. 다음 재료가 더 약해질 만큼은 올리지 않는다
    const top = Math.min(cap(sw.mat), Math.floor(Math.log(L.attack({ ...sw, mat: sw.mat + 1 }, m) / L.attack(sw, m)) / Math.log(L.UP) + 1e-9));
    if (sw.lv < L.MAX_LV && sw.lv < top && s.gold >= c * (near ? 1 : 3)) {
      walk(true); const safe = o.brk >= 0.03 && s.gold >= c * L.safeRate(sw.lv) * 1.5;
      L.enhance(s, safe, R); t += 1; perks(); continue;
    }
    walk(false);
    const x = L.SHAPE[sw.shape], a = L.attack(sw, m) * L.foil(s, sw).x * L.blowOf(sw, m) * L.hitsOf(sw, m) * (s.first ? m.first : 1), stage = s.stage;
    t += farm && a * (x.move.sure ? 1 : L.critXOf(m, sw)) < L.foeHp(s) ? L.SHAPE.dagger.move.time * m.time : L.paceOf(sw, m);
    if (R() < 0.05) continue; // 빗나감
    if (L.strike(s, R).kill) { at[stage] = t; t += 2.2; }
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
  console.log(`실력 ${skill}, 목표 강화 +${a}→+${z}${farm ? ', 단검으로 벌기' : ''}: 첫 격파 ${med((r) => r.at[1]).toFixed(0)}초, 완주 ${(med((r) => r.t) / 60).toFixed(0)}분 (${runs.filter((r) => r.s.ended).length}/30), 때린 횟수 ${med((r) => r.s.stats.swings)}, 강화 ${med((r) => r.s.stats.enh)}, 부러짐 ${med((r) => r.s.stats.breaks)}, DP ${med((r) => r.s.stats.dp)}`);
  console.log('  재료별 걸린 분  :', T.map((i) => (avg((r) => r.tierAt[i] - (r.tierAt[i - 1] || 0)) / 60).toFixed(1)).join(' '));
  console.log('  재료별 마친 강화:', T.map((i) => avg((r) => r.lvAt[i]).toFixed(0)).join(' '));
  console.log('  단계별 도달     :', [2, 3, 5, 9, 13, 21, 33, 45, 57].map((n) => n + ':' + (avg((r) => r.at[n]) / 60).toFixed(1) + '분').join(' '));
}
console.log('규칙 검사 통과');
