// 규칙 검사 + 자동 플레이로 진행 속도 재기.  실행: node tests/balance.js (규칙만 보려면 뒤에 rules)
const assert = require('node:assert');
const L = require(process.env.LOGIC || '../js/logic.js');

const near = (a, b, e = 1e-6) => assert(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), `${a} ${b}`);
const M = L.mods, mid = () => 0.5; // mid: 데미지 폭의 가운데, 보너스 없음
const mk = (over = {}) => Object.assign(L.fresh(), over);
const dummies = (s, n) => Array.from({ length: n }, () => ({ hp: L.farmHp(s.farm.p), max: L.farmHp(s.farm.p) }));

// ── 규칙 ──
{
  // 숫자 단위: 앞 세 자리와 알파벳 단위. T 다음은 aa, ab, … az, ba
  const cases = [[0, '0'], [1, '1'], [999, '999'], [1000, '1K'], [1234, '1.23K'], [12345, '12.3K'], [999999, '999K'], [1e6, '1M'], [2.5e9, '2.5B'], [1e12, '1T'], [1e15, '1aa'], [7.378e21, '7.37ac'], [1e90, '1az'], [1e93, '1ba']];
  for (const [x, t] of cases) assert.equal(L.fmt(x), t);
  for (let n = 1; n <= L.LAST; n++) assert(/^\d{1,3}(\.\d{1,2})?([KMBT]|[a-z]{2})?$/.test(L.fmt(L.duelHp(n))), n + ': ' + L.fmt(L.duelHp(n)));
}
{
  // 허수아비: 연습용은 한 번에 2배, 재질마다 네 등급. 도전용은 재질마다 16배이고 첫 도전은 통나무다
  for (let p = 0; p < 60; p++) assert.equal(L.farmHp(p + 1), 2 * L.farmHp(p));
  for (let t = 1; t < L.LAST; t++) assert(Number.isFinite(L.duelHp(t + 1)) && L.duelHp(t + 1) === 16 * L.duelHp(t));
  assert.deepEqual([0, 1, 2, 3, 4].map(L.farmName), ['짚 허수아비', '정예 짚 허수아비', '대장 짚 허수아비', '제왕 짚 허수아비', '통나무 허수아비']);
  assert(L.duelName(1) === '통나무 허수아비' && L.duelName(L.GOAL) === '태양 허수아비' && L.duelName(L.GOAL + 1) === '공허 허수아비');
}
{
  // 연습용: 회복하지 않고 데미지가 쌓인다. 골드는 데미지와 상관없이 한 번 맞을 때마다 2, 썰면 10을 더. 등급마다 2배
  const s = mk(), [d] = dummies(s, 1), m = M({}); let cut = 0, gold = 0;
  for (let i = 0; i < 3; i++) { const h = L.land(s, L.swing(s), 0, [d], false, mid).hits[0]; gold += h.gold; cut += h.kill; assert(h.dmg === 20 && h.bonus === 1 && h.gold === (i === 2 ? 12 : 2) && h.kill === (i === 2) && d.hp === Math.max(0, 50 - 20 * (i + 1))); }
  assert(cut === 1 && s.stats.cut === 1 && s.gold === gold); assert(gold === 16 && L.hitGold(s, m) === 2 && L.killGold(s, m) === 10 && L.fullGold(s, m, 3) === 96);
  const over = mk({ swords: { wood: 200 } }), r = L.land(over, L.swing(over), 0, dummies(over, 3), false, mid); assert(r.hits.length === 3 && r.hits.every((h, i) => h.kill && h.over === h.dmg - 50 && h.gold === 12) && over.gold === 36, '데미지가 넘쳐도 골드는 같다');
  assert(over.stage === 1 && over.dp === 0, '연습용은 DP를 주지 않는다');
  // 데미지 폭은 ±8%뿐이다
  for (const x of [0, 0.999]) { const t = mk({ swords: { wood: 100 } }), a = L.attack(t), h = L.land(t, L.swing(t), 0, dummies(t, 1), false, () => x).hits[0]; assert(h.dmg >= Math.floor(a * 0.92) && h.dmg <= a * 1.08); }
  // 골드 보너스: 확률에 들면 그 타의 골드에만 곱해지고 데미지는 그대로다
  const b = mk({ skills: { gold: 1, vein: 1, bonus: 1 }, farm: { p: 3 } }), h = L.land(b, L.swing(b), 0, dummies(b, 1), false, () => 0.07).hits[0]; assert(h.bonus === 2.5 && h.gold === Math.round(L.hitGold(b, M(b.skills)) * 2.5));
  assert.equal(L.land(b, L.swing(b), 0, dummies(b, 1), false, () => 0.09).hits[0].bonus, 1);
}
{
  // 도전용: 한 번 공격의 합계가 최대 체력 이상이어야 썰린다. 모자라면 아무 보상이 없고, 다음 공격은 처음부터다
  const s = mk({ swords: { twin: 0 }, held: 'twin', stage: 10 }), one = L.duelRatio(s); assert(one < 1);
  for (let n = 0; n < 50; n++) { const b = L.swing(s); for (let i = 0; i < 2; i++) { const { foe } = L.land(s, b, i, [], true, mid); assert(!foe.kill && foe.before === (i ? b.sum - foe.dmg : 0)); } }
  assert(s.stage === 10 && s.gold === 0 && L.pending(s) === L.pending(mk({ stage: 10 })));
  // 첫 타만으로는 모자라고 두 타를 합쳐야 썰리는 공격력. DP는 바로 주지 않고 환생할 때 받을 몫이 는다
  const x = mk({ swords: { twin: 0 }, held: 'twin', stage: 8 }); while (L.duelRatio(x) < 1.05) x.swords.twin++;
  const b = L.swing(x), a1 = L.land(x, b, 0, [], true, mid).foe; assert(!a1.kill && x.stage === 8); const a2 = L.land(x, b, 1, [], true, mid).foe; assert(a2.kill && x.stage === 9 && x.dp === 0 && a2.dp === L.dpOf(8) && x.stats.duel === 1);
  assert.equal(L.land(x, b, 1, [], true, mid).foe, null, '한 번 공격으로 하나만');
  // 넘친 데미지(over)를 그대로 옮긴다: 공격력과 상관없이 정해진 데미지가 들어간다
  const u = mk({ swords: { curse: 0 }, held: 'curse', farm: { p: 4 } }), [d1, d2] = dummies(u, 2), h1 = L.land(u, L.swing(u), 0, [d1], false, mid).hits[0], h2 = L.land(u, L.swing(u), 1, [d2], false, mid, h1.over).hits[0]; assert(h1.kill && h1.over > 0 && h2.dmg === h1.over);
  // 뒤늦게 따로 치는 타(꽃잎)는 한 번 공격에 더해지지 않는다
  const v = mk({ swords: { flower: 0 }, held: 'flower', stage: 42 }), bl = L.swing(v), v1 = L.land(v, bl, 0, [], true, mid).foe, v2 = L.land(v, L.echo(bl), 1, [], true, mid).foe; assert(v1.before === 0 && v2.before === 0 && v2.sum === v2.dmg); near(L.blowOf('flower'), 450);
  // 연습용과 도전용을 한꺼번에 벤다
  const z = mk({ swords: { wood: 100 } }), r = L.land(z, L.swing(z), 0, dummies(z, 2), true, mid); assert(r.hits.length === 2 && r.foe.kill && z.stage === 2);
  const g = mk({ swords: { great: 2500 }, held: 'great', stage: L.GOAL }); assert(L.land(g, L.swing(g), 0, [], true, mid).foe.goal && g.ended); g.stage = L.GOAL; assert(!L.land(g, L.swing(g), 0, [], true, mid).foe.goal);
  const last = mk({ swords: { great: 1e5 }, held: 'great', stage: L.LAST }); L.land(last, L.swing(last), 0, [], true, mid); assert.equal(last.stage, L.LAST);
}
{
  // 검: 공격력은 마지막에 만든 검을 따르고(예전 검을 들어도 같다), 배율은 손에 든 검을 따른다. 나중 검이 언제나 더 세다. 환두대도(ring)만은 레이피어보다 느린 대신 더 멀리 닿게 정했다
  const s = mk({ swords: { wood: 12, dagger: 3 }, held: 'dagger' }); near(L.attack(s), L.atkOf('dagger', 3)); assert(L.swordAtk(s) === L.attack(s)); const a = L.attack(s); L.hold(s, 'wood'); assert.equal(L.attack(s), a);
  L.SWORDS.forEach((w, i) => { const p = L.SWORDS[i - 1]; assert(w.i === i && w.move.hit < w.move.time && w.move.hits.length); if (p) assert(w.atk > L.atkOf(p.id, L.MAX) && w.cost > p.cost && (w.id === 'ring' || L.blowOf(w.id) / w.move.time > L.blowOf(p.id) / p.move.time * 0.999), w.id); });
  // 범위: 검마다 하나씩 정해져 있고, 여러 타의 합이 한 번 공격이다. 떠도는 타는 도전용에게 더 세게 들어간다
  assert.equal(L.SWORDS.length, 43); assert(new Set(L.SWORDS.map((w) => w.name)).size === 43 && new Set(L.DUMMIES).size === L.DUMMIES.length && L.GOAL === L.SWORDS.length);
  for (const { id, move } of L.SWORDS) { assert(L.reachOf(id) >= 2.4 && move.desc && move.hits.every((h) => h.n >= 1 && (h.x > 0 || id === 'curse')), id); }
  assert.deepEqual(['wood', 'arc', 'curse', 'feather', 'flower', 'flying', 'void'].map(L.foeHits), [1, 21, 1, 16, 1, 36, 5]);
  const at = { x: 0, z: 0, yaw: 0 }, on = (a, x, z) => L.inArea(a, at, x, z), A = (id) => L.SWORD[id].move.area; // 앞은 -z
  assert(on(A('long'), 0, -2) && !on(A('long'), 0, 2) && on(A('long'), 0, -4.2) && !on(A('long'), 0, -4.5) && on(A('long'), 0, -0.5) && !on(A('long'), 0.7, 0.2) && on(A('wave'), 0, 2) && !on(A('wave'), 0, 3) && on(A('wave'), 0, -4.8) && on(A('ring'), 0.8, -6) && !on(A('ring'), 1.4, -3) && !on(A('rapier'), 0, -6) && on(A('great'), 0, -5) && !on(A('great'), 0, -6) && on(A('cleaver'), 3, -1));
  // 글라디우스: 찌르기와 베기를 한 번씩 번갈아 한다. 찌르기는 줄지어 선 것을 둘까지만 꿰뚫는다
  const { hits, turns, areas } = L.SWORD.gladius.move, { gap } = L.FIELD; assert(turns && hits.every((h) => h.x === 1.2 && h.n === 1) && JSON.stringify(areas[1]) === JSON.stringify(A('gladius')) && L.blowOf('gladius') === 1.2 && L.foeHits('gladius') === 1);
  for (let d = 0.7; d < 2.8; d += 0.05) { const n = [0, 1, 2, 3].filter((k) => on(areas[0], 0, -d - k * gap)).length; assert(n === (d + gap <= 2.8 ? 2 : 1), d + ': ' + n); }
  assert(L.hitText('gladius') === '찌르기 120%, 베기 120%' && L.hitText('arc') === '7,500% + 전기 3,000% x 20' && L.hitText('wood') === '100%');
  // 목검을 들고 시작한다. 앞의 검이 있으면 다음 검이 보이고, 앞의 검이 +10이면 도전과 상관없이 골드로 제작한다
  const c = L.fresh(); c.gold = 1e9; assert(c.held === 'wood' && L.shown(c, 'wood') && L.shown(c, 'dagger') && !L.shown(c, 'gladius') && !L.known(c, 'dagger') && !L.ready(c, 'dagger') && !L.craft(c, 'dagger'));
  c.swords.wood = 10; c.gold = L.craftCost('dagger', M({})); assert(c.stage === 1 && L.ready(c, 'dagger') && L.known(c, 'dagger') && L.craft(c, 'dagger') && c.held === 'dagger' && c.gold === 0 && c.stats.crafted === 1 && c.seen === 2 && L.shown(c, 'gladius')); assert(!L.hold(c, 'dagger') && !L.hold(c, 'great') && L.hold(c, 'wood'));
}
{
  // 강화: 언제나 성공하고 비용이 계속 오른다. 마지막 +10에서 두 배가 되고, 그 위로는 강화할 수 없다
  const m = M({}); for (const w of L.SWORDS) for (let lv = 0; lv < L.MAX; lv++) { assert(L.enhCost(w.id, lv + 2, m) > L.enhCost(w.id, lv, m) && L.atkOf(w.id, lv + 1) > L.atkOf(w.id, lv)); if (lv % 10 === 9) assert(L.atkOf(w.id, lv + 1) / L.atkOf(w.id, lv) > 2); }
  const s = mk({ gold: L.enhSum('wood', 0, 10, m) }); assert(L.toMax(0) === 10 && L.toMax(7) === 3 && L.toMax(10) === 0 && !L.enhance(s, 'wood', 11) && L.enhance(s, 'wood', 10) && s.gold === 0 && s.swords.wood === 10 && !L.enhance(s, 'wood') && !L.enhance(s, 'dagger')); near(L.atkOf('wood', 10), 20 * 2 * 2); s.gold = 1e9; assert(!L.enhance(s, 'wood') && s.gold === 1e9 && L.revive({ ...s, swords: { wood: 45 } }).swords.wood === 10);
}
{
  // 허수아비 상점: 재질은 도전용을 썬 만큼만, 처음에는 제왕 짚까지
  const s = mk({ gold: 1e200 }); while (L.buy(s, 'grade')); assert(s.farm.p === 3 && L.ware(s, 'grade').shut); s.stage = 3; while (L.buy(s, 'grade')); assert(s.farm.p === 11 && L.tierOf(11) === 2);
  // 나머지 상품: 살수록 비싸지고, 한도까지만 살 수 있다. 모두 레벨 1에서 시작하고, 보물 허수아비도 처음부터 조금은 나온다
  const w = mk({ gold: 1e200 }); assert(L.WARES.every(({ id }) => L.ware(w, id).lv === 1) && L.perk(w, 'odds') === 0.01 && !L.ware(w, 'rich').shut);
  for (const { id, max } of L.WARES) if (max) { let was = 0; for (let k = 0; k < max; k++) { const c = L.ware(w, id).cost, v = L.perk(w, id), g = w.gold; assert(c > was && L.buy(w, id) && L.perk(w, id) > v && w.gold <= g && L.ware(w, id).lv === k + 2, id); was = c; } assert(L.ware(w, id).full && !L.buy(w, id), id); }
  near(L.perk(w, 'odds'), 0.15); assert(L.perk(w, 'hit') === 22 && L.perk(w, 'kill') === 85 && L.countOf(mk()) === 9 && L.countOf(mk({ skills: { wide: 5, deep: 5 } })) === L.FIELD.most ** 2 && L.gridOf(mk({ skills: { wide: 1 } })).cols === 4 && L.gridOf(mk({ skills: { deep: 2 } })).rows === 5); near(L.perk(w, 'rich'), 15); near(L.perk(w, 'combo'), 0.05); near(L.perk(w, 'cap'), 50); near(L.perk(w, 'time'), 5); assert(L.ware(mk({ skills: { straw: 1 } }), 'combo').cost < L.ware(mk(), 'combo').cost);
}
{
  // 보물 허수아비: 번 골드가 rich배. 데미지는 그대로다
  const s = mk({ swords: { wood: 100 }, shop: { rich: 2 } }), [a, b] = dummies(s, 2); b.rich = true; const [x, y] = L.land(s, L.swing(s), 0, [a], false, mid).hits.concat(L.land(Object.assign(s, { combo: { n: 0, left: 0 } }), L.swing(s), 0, [b], false, mid).hits); assert(y.rich === 7 && y.gold === x.gold * 7 && x.dmg === y.dmg && s.stats.rich === 1);
  // 콤보: 일격에 썬 것만 센다. 둘째부터 하나마다 골드가 1%씩, 10콤보까지 는다. 시간 안에 썰지 못하면 끊긴다
  const c = mk({ swords: { wood: 100 } }), g = Array.from({ length: 12 }, () => L.land(c, L.swing(c), 0, dummies(c, 1), false, mid).hits[0].gold); assert(g[0] === 12 && g[1] === Math.round(12 * 1.02) && g[9] === 13 && g[11] === 13 && c.combo.n === 12 && c.stats.combo === 12);
  const [w] = dummies(c, 1); w.hp = 40; const hurt = L.land(c, L.swing(c), 0, [w], false, mid).hits[0]; assert(hurt.kill && c.combo.n === 12 && hurt.gold === 12, '다친 것을 썰면 콤보도 콤보 골드도 없다');
  L.coolCombo(c, 1.9); assert(c.combo.n === 12); c.swords.wood = 0; L.land(c, L.swing(c), 0, dummies(c, 1), false, mid); assert(c.combo.left < 0.2); L.coolCombo(c, 0.2); assert(c.combo.n === 0 && L.comboBonus(c) === 0);
  const t = mk({ swords: { twin: 0 }, held: 'twin', farm: { p: 0 } }); t.swords.twin = 0; const [v] = dummies(t, 1); v.hp = v.max = L.attack(t) * 3; const bl = L.swing(t); L.land(t, bl, 0, [v], false, mid); assert(t.combo.n === 0 && L.land(t, bl, 1, [v], false, mid).hits[0].kill && t.combo.n === 1, '한 공격의 여러 타로 썰어도 일격이다');
}
{
  // 환생: 도전을 하나라도 넘으면 할 수 있다. 골드와 검, 재질, 도전이 처음으로 돌아가고 이번 생에 넘은 도전만큼 DP를 받는다. 상점의 나머지와 스킬, 기록은 남는다
  const s = mk({ swords: { wood: 10, dagger: 10, gladius: 3 }, held: 'gladius', seen: 3, gold: 1e9 }); assert(!L.canRebirth(s) && L.pending(s) === 0 && !L.rebirth(s)); Object.assign(s, { stage: 2 }); assert(L.canRebirth(s) && L.pending(s) === 2);
  Object.assign(s, { stage: 8, farm: { p: 20 }, shop: { odds: 2 }, skills: { power: 3 }, dp: 4 }); const dp = L.pending(s); assert(dp === [1, 2, 3, 4, 5, 6, 7].reduce((a, t) => a + L.dpOf(t), 0) && dp > 15); for (let t = 1; t < L.GOAL; t++) assert(L.dpOf(t + 1) >= L.dpOf(t));
  assert(L.rebirth(s) && s.births === 1 && s.dp === 4 + dp && s.stats.dp === dp && s.gold === 0 && s.stage === 1 && s.seen === 3 && s.farm.p === 0 && s.shop.odds === 2 && s.skills.power === 3 && L.pending(s) === 0 && !L.canRebirth(s)); assert.deepEqual(s.swords, { wood: 0 }); near(L.attack(s), 320); assert(L.dpCost(L.SKILL.wide, 0) === 1 && L.dpCost(L.SKILL.deep, 4) === 256);
  // 환생해도 본 검은 안다: 만들어 본 것과, +10으로 이름이 드러난 다음 검까지
  { const r = mk({ stage: 3, swords: { wood: 10, dagger: 10, gladius: 10 }, held: 'gladius', seen: 3 }); L.rebirth(r); assert(r.seen === 3 && r.met === 4 && L.known(r, 'long') && !L.known(r, 'throwing') && !L.owned(r, 'dagger') && L.revive(JSON.parse(JSON.stringify(r))).met === 4); }
  // 디버그: 모든 검을 얻었다가 되돌리면 전과 같다. 저장해도 이어지고, 빌린 검은 환생 배율과 본 검에 들어가지 않는다
  { const s = mk({ swords: { wood: 10, dagger: 3 }, held: 'dagger', seen: 2, stage: 2 }), was = JSON.stringify(s); assert(L.lend(s) && !L.lend(s) && L.SWORDS.every((w) => L.owned(s, w.id)) && L.lvOf(s, 'dagger') === 3 && L.hold(s, 'sun')); assert.deepEqual(L.revive(JSON.parse(JSON.stringify(s))), s);
    const r = L.revive(JSON.parse(JSON.stringify(s))); assert(L.giveBack(s) && !L.giveBack(s)); assert.equal(JSON.stringify(s), was); assert(L.rebirth(r) && r.loan === null && r.rise === 2 && r.seen === 2 && !L.owned(r, 'dagger')); }
  // 숫자 적기
  for (const [t, x] of [['1500', 1500], ['1,500', 1500], ['2.5M', 2.5e6], [' 3aa ', 3e15], ['1.2ab', 1.2e18], ['2ba', 2e93], ['7t', 7e12]]) near(L.parse(t), x, 1e-9); for (const t of ['', 'abc', '0', '-5', '1x', '1..2', '5 aaa']) assert(L.parse(t) === null, t);
  // 환생 배율: 만들어 본 검마다 1.6배로 골드만 는다. 예전 재질까지는 짚을 썰어도 이미 그만큼 벌고, 재질을 올릴수록 줄지 않으며, 닿은 뒤로는 다시 2배씩이다
  { const r = mk({ stage: 8, swords: { saber: 0 }, held: 'saber' }), a = L.attack(mk()); near(L.riseTo(r), 1.6 ** 8); L.rebirth(r); assert(r.rise === 8 && L.attack(r) === a); near(L.riseOf(r), 1.6 ** 8); near(L.yieldOf(mk(), 5), 32); const q = L.backOf(r); near(L.yieldOf(r, 0), 1.6 ** 8 * 2 ** (q - 2)); for (let p = 0; p < q; p++) assert(L.yieldOf(r, p + 1) > L.yieldOf(r, p)); near(L.yieldOf(r, q + 1), 1.6 ** 8 * 2 ** (q + 1)); r.stage = 2; L.rebirth(r); assert(r.rise === 8, '덜 가고 환생해도 배율은 줄지 않는다'); }
  // 공격력 스킬은 곱하지 않고 더한다: 처음에는 크고, 검이 좋아지면 티가 나지 않는다
  const late = mk({ swords: { saber: 10 } }), late2 = mk({ swords: { saber: 10 }, skills: { power: 5 } }); near(L.attack(late2) - L.attack(late), 500, 1e-3); assert(L.attack(late2) / L.attack(late) < 1.0001 && L.attack(mk({ skills: { power: 1 } })) / L.attack(mk()) === 6);
  // 시작 골드와 대물림: 배우는 즉시, 그리고 환생할 때마다 받는다. 초기화하고 다시 배워도 한 생에 두 번 받지 않는다
  const k = mk({ births: 1, dp: 1e4, skills: { haggle: 1, bargain: 1 } }); assert(L.learn(k, 'seed') && k.gold === 1e4 && L.learn(k, 'seed') && k.gold === 2e4 && L.learn(k, 'keep') && k.swords.wood === 10 && k.swords.dagger === 10 && k.seen === 2 && !L.owned(k, 'gladius')); k.gold = 5e6; L.wipe(k); const g = k.gold; for (const id of ['haggle', 'seed', 'seed']) assert(L.learn(k, id)); assert(k.gold === g && L.learn(k, 'seed') && k.gold === g + 1e4);
  k.skills.keep = 2; k.stage = 3; assert(L.rebirth(k) && k.gold === 3e4 && k.held === 'gladius' && Object.keys(k.swords).length === 3);
}
{
  // 슬롯머신: 건 골드를 내고 돌린다. 셋이 같으면 배율만큼 받는다. 받기 전에는 다시 돌지 않는다
  const s = mk({ gold: 1000 }), from = (...l) => () => l.shift() ?? 0.5; assert(L.spin(s) === null && L.setBet(s, 5000) === 1000 && L.setBet(s, 300) === 300);
  const no = L.spin(s, from(0.99, 0.1, 0.1, 0.1)); assert(no.hit === -1 && s.gold === 700 && s.slot.win === 0 && new Set(no.reels).size === 3, '셋이 모두 다른 꽝');
  { const q = mk({ gold: 1e6 }), n = { near: 0, far: 0 }; L.setBet(q, 1); for (let i = 0; i < 1000; i++) { const { hit, reels: [a, b, c] } = L.spin(q, from((i + 0.5) / 1000, Math.random(), Math.random(), Math.random())); q.slot.win = 0; if (hit < 0) { assert(b !== c && a !== c); n[a === b ? 'near' : 'far']++; } } assert(n.near === 50 && n.far === 50, '꽝 10%의 절반은 앞의 둘이 같다'); }
  const yes = L.spin(s, from(0)); assert(yes.hit === 0 && yes.reels.join() === '0,0,0' && s.gold === 400 && s.slot.win === 150 && L.spin(s) === null && s.gold === 400); assert(L.cash(s) === 150 && s.gold === 550 && s.slot.win === 0 && s.stats.won === 0);
  assert(L.spin(s, from(0.87)).win === 1500 && L.cash(s) === 1500 && s.stats.won === 1500 && s.stats.spins === 3); near(L.REELS.reduce((a, q) => a + q.p, 0), 0.9); assert.deepEqual(L.REELS.map((q) => q.x), [0.5, 1, 5, 20, 100]);
  s.gold = 100; assert(L.spin(s) === null, '건 골드가 모자라면 돌지 않는다');
}
{
  // 스킬: 숫자로 된 스킬은 모두 mods를 바꾸고, 앞 스킬과 DP가 있어야 찍힌다. 초기화하면 쓴 DP를 돌려받는다
  const flat = (id) => JSON.stringify(M(id ? { [id]: 1 } : {})); for (const k of L.SKILLS) assert(flat(k.id) !== flat(), k.id);
  assert(M({ power: 2 }).atk === 200 && M({ power: 5, power2: 1 }).atk === 100500 && M({ power: 99 }).atk === 500); near(M({ gold: 2, gold2: 1 }).gold, 1.4 ** 3); near(M({ vein: 5 }).odds, 0.2); near(M({ bonus: 6 }).bonus, 5); near(M({ haggle: 5 }).enh, 0.94 ** 5);
  near(L.speedOf('wood', M({ speed: 2 })) / L.speedOf('wood', M({})), 1.1); const a = mk({ skills: { duel: 5 } }); near(L.duelRatio(a) / L.duelRatio(mk()), 2);
  const s = mk({ dp: 13 }); assert(!L.learn(s, 'power'), '첫 환생 전에는 잠겨 있다'); s.births = 1; assert(!L.learn(s, 'duel') && L.learn(s, 'power') && L.learn(s, 'power') && L.learn(s, 'power') && L.learn(s, 'duel') && s.dp === 7 && L.learn(s, 'duel') && s.dp === 1 && !L.learn(s, 'speed'));
  assert.equal(L.wipe(s), 0, '골드가 모자라면 안 된다'); s.gold = L.wipeCost(s); assert(L.wipe(s) === 12 && s.dp === 13 && s.gold === 0); assert.deepEqual(s.skills, {});
  const spot = (k) => { const r = (L.BRANCHES.find((b) => b.id === k.branch).dir * Math.PI) / 180, [u, v] = k.at; return [u * Math.cos(r) - v * Math.sin(r), u * Math.sin(r) + v * Math.cos(r)]; };
  for (const k of L.SKILLS) { if (k.from) { const p = L.SKILL[k.from[0]]; assert(p.branch === k.branch && p.at[0] < k.at[0] && k.from[1] <= p.max, k.id); } for (const o of L.SKILLS) if (o !== k) assert(Math.hypot(spot(k)[0] - spot(o)[0], spot(k)[1] - spot(o)[1]) > 0.95, k.id + ' ' + o.id); }
}
{
  // 저장: 그대로 되살아나고, 예전 판은 처음부터 하되 옵션만 남는다. 이상한 값은 걸러 낸다
  const s = mk({ gold: 5e9, stage: 4, swords: { wood: 10, dagger: 7 }, held: 'dagger', seen: 5, births: 1, rise: 4, seeded: 3e4, slot: { bet: 5, win: 50, hit: 1 }, farm: { p: 9 }, shop: { odds: 2, combo: 1 }, skills: { power: 3 }, dp: 2 }), copy = JSON.parse(JSON.stringify(s)); assert.deepEqual(L.revive(copy), s);
  const old = L.revive({ v: 12, gold: 5e9, stage: 40, hand: { id: 1, shape: 'long' }, opts: { mute: true, vol: 0.3, sens: 2 } }); assert(old.gold === 0 && old.stage === 1 && old.held === 'wood' && old.opts.mute && old.opts.vol === 0.3 && old.opts.sens === 2);
  const bad = L.revive({ v: L.VERSION, gold: 'x', stage: 1e9, swords: { wood: -4, nope: 3, dagger: 'a' }, held: 'great', farm: { p: 1e9 }, shop: { odds: 99, rich: 'x', count: 5, nope: 1 }, skills: { power: 99, nope: 1 }, opts: { sens: 99 } }); assert.deepEqual(bad.shop, { odds: 10 }); assert(bad.gold === 0 && bad.stage === L.LAST && bad.held === 'wood' && bad.swords.wood === 0 && !('nope' in bad.swords) && bad.farm.p === L.farmTop(bad) && bad.skills.power === 5 && L.revive({ ...s, skills: { power: 10, power2: 7 } }).dp === 2 + 5 + 8 && bad.opts.sens === 3);
  for (const x of [null, undefined, 3, 'x', {}]) assert.deepEqual(L.revive(x), L.fresh());
}

// ── 자동 플레이 ── 값에 비해 가장 이득인 것부터 사는 플레이어로 검 하나를 넘어가는 데 걸리는 시간을 어림한다. 버는 속도는 field.js로 잰다. 다음 검까지 PATIENCE초보다 오래 걸리면 환생한다. `rules`를 붙이면 여기서 멈춘다
const PATIENCE = 600, TRIP = 7, CLICK = 0.8, seen = new Map(); // TRIP: 벌다가 정비 공간에 다녀오는 시간, CLICK: 하나 사는 시간
function pace(s, b) { const { cols, rows } = L.gridOf(s), q = Math.max(-3, Math.min(8, Math.ceil(Math.log2(b) * 2) / 2)), k = [s.held, q, cols, rows].join(); if (!seen.has(k)) seen.set(k, require('./field.js').rate(s.held, Math.pow(2, q) * 0.999, 20, cols, rows)); return seen.get(k); } // b: 연습용의 체력이 공격력의 몇 배인가
function income(s) { // 1초에 버는 골드
  const m = L.modsOf(s), a = L.attack(s), hp = L.farmHp(s.farm.p), [h, n, clean] = pace(s, Math.max(0.125, hp / a)), gold = (h * L.hitGold(s, m) + n * L.killGold(s, m)) / m.time;
  const chain = clean * L.perk(s, 'combo') * Math.min(L.perk(s, 'cap'), 60) * Math.min(1, n / m.time * L.perk(s, 'time') / 3); return gold * (1 + m.odds * (m.bonus - 1)) * (1 + (L.perk(s, 'odds') + m.flood) * (L.perk(s, 'rich') - 1)) * (1 + chain);
}
// DP를 쓰는 순서: 값에 비해 많이 느는 것부터. 숫자는 한 레벨이 성장을 얼마나 앞당기는가를 어림한 것이다
const WORTH = { gold: Math.log(1 + L.SKILL.gold.per), wide: 0.3, deep: 0.3, speed: 0.05, duel: 0.06, walk: 0.02, loot: 0.12, vein: 0.03, bonus: 0.08, again: 0.05, flood: 0.05, haggle: 0.06, bargain: 0.05, straw: 0.05, seed: 0.03, keep: 0.35 };
function study(s) {
  for (;;) {
    const m = L.modsOf(s), l = L.SKILLS.filter((k) => L.canLearn(s, k)).map((k) => [(k.id.startsWith('power') ? 0.35 * Math.log(1 + k.per / Math.max(50, m.atk)) : WORTH[k.id.replace(/\d$/, '')]) / L.dpCost(k, L.rankOf(s, k.id)), k.id]).sort((a, b) => b[0] - a[0]);
    if (!l.length) return; L.learn(s, l[0][1]);
  }
}
// 환생한 뒤 예전 검까지 되찾는 시간(초). 새 DP를 하나도 쓰지 않고, 벌이는 절반이고, 상점과 도전은 건드리지 않는 서툰 사람이다
function climb(s, slack = 0.5) {
  let t = 15; while (L.SWORD[L.best(s)].i + 1 < s.rise) {
    const m = L.modsOf(s), id = L.best(s), lv = L.lvOf(s, id), nx = L.SWORDS[L.SWORD[id].i + 1], cost = L.enhSum(id, lv, L.MAX - lv, m) + L.craftCost(nx.id, m);
    if (s.gold < cost) { const r = income(s) * slack, w = Math.max(15, (cost - s.gold) / r); s.gold += w * r; t += w + TRIP; }
    L.enhance(s, id, L.MAX - lv); L.craft(s, nx.id); t += 2.5;
  } return t;
}
function play(log) {
  const s = L.fresh(), copy = () => ({ ...s, swords: { ...s.swords }, farm: { ...s.farm }, shop: { ...s.shop }, skills: { ...s.skills }, slot: { ...s.slot }, combo: { n: 0, left: 0 }, stats: { ...s.stats } }); let t = 15, born = 0, last = 0, row = [], away = false, quick = [], climbed = 0;
  const life = () => { log(`${s.births + 1}번째 생 ${((t - born) / 60).toFixed(0)}분, DP +${L.pending(s)}, 도전 ${s.stage}, 검 ${L.SWORD[L.best(s)].i + 1}자루 +${L.lvOf(s, L.best(s))}: ${row.join(' ')} | 1분마다 DP ${quick.join(' ')}`); row = []; quick = []; };
  const end = () => { life(); log(`태양까지 ${(t / 3600).toFixed(1)}시간`); return s; };
  while (t < 60 * 3600) {
    const top0 = L.best(s), full = L.SWORDS[L.SWORD[top0].i + 1], ripe = full && L.enhSum(top0, L.lvOf(s, top0), L.toMax(L.lvOf(s, top0)), L.modsOf(s)) + L.craftCost(full.id, L.modsOf(s)) <= s.gold; // ripe: 다음 검을 바로 만들 수 있으면 도전보다 먼저 만든다
    while (quick.length < Math.min(12, Math.floor((t - born) / 120))) quick.push((L.pending(s) / ((t - born) / 60)).toFixed(0));
    if (!ripe && L.duelRatio(s) * 0.95 >= 1) { t += away ? 3 : 14; away = true; if (s.stage === L.GOAL) return end(); s.stage++; continue; }
    // 목표는 다음 검이다. 그 전에 본전을 뽑고도 남는 것(강화, 상점, 도전을 넘을 만큼의 강화와 그 뒤의 재질)이 있으면 먼저 산다
    away = false; const r = income(s), id = L.best(s), nx = L.SWORDS[L.SWORD[id].i + 1], rest = (s) => { const lv = L.lvOf(s, id), m = L.modsOf(s); return (nx ? L.craftCost(nx.id, m) : 0) + (lv < 10 ? L.enhSum(id, lv, 10 - lv, m) : 0); };
    let top = { time: rest(s) / r, cost: rest(s), f: (c) => { const lv = L.lvOf(c, id); if (lv < 10) L.enhance(c, id, 10 - lv); if (nx) L.craft(c, nx.id); }, clicks: 3 };
    const add = (f, clicks) => { const c = copy(); c.gold = L.CAP; c.spent = 0; f(c); if (!c.spent) return; const time = c.spent / r + rest(c) / income(c) + (clicks + 3) * CLICK; if (time < top.time) top = { time, cost: c.spent, f, clicks }; };
    for (const n of [1, L.toMax(L.lvOf(s, id))]) add((c) => L.enhance(c, id, n), 1);
    for (const { id } of L.WARES) add((c) => L.buy(c, id), 1); for (const n of [2, 3, 4]) add((c) => { for (let k = 0; k < n; k++) L.buy(c, 'grade'); }, n); add((c) => { while (L.farmHp(c.farm.p + 1) < L.attack(c) && L.buy(c, 'grade')); }, 5);
    for (const n of [2, 4]) add((c) => { let k = 0; while (L.duelRatio(c) < 1.05 && k++ < 60) if (!L.enhance(c, id)) return; c.stage++; for (let k = 0; k < n; k++) L.buy(c, 'grade'); }, 6);
    if (L.canRebirth(s) && (top.time - s.gold / r) > PATIENCE && (top.cost - s.gold) / r > 60) { life(); L.rebirth(s); const slow = climb(copy()) / 60; log(`  예전 검까지 서툴게 ${slow.toFixed(1)}분`); assert(slow <= 3); study(s); climbed = 0; if (process.argv[2] === 'dp') log(JSON.stringify(s.skills) + ' 남은 DP ' + s.dp + ' 공격력 ' + L.fmt(L.attack(s))); s.held = L.best(s); born = last = t; continue; }
    const w = (top.cost - s.gold) / r, wait = w > 0 ? Math.max(5, w) : 0, was = s.held, st = s.stage; t += CLICK * top.clicks + (wait ? wait + TRIP : 0); s.gold += wait * r; s.spent = 0; top.f(s); if (s.stage > L.GOAL) return end(); if (s.stage > st) t += 14; if (s.held !== was && !climbed && L.SWORD[s.held].i + 1 >= s.rise && s.rise) { climbed = 1; log(`  예전 검까지 ${((t - born) / 60).toFixed(1)}분 (골드 x${L.fmt(L.riseOf(s))})`); } if (s.held !== was) { row.push(((t - last) / 60).toFixed(1)); last = t; }
  }
  life(); return s;
}
if (process.argv[2] !== 'rules') { const s = play(console.log); console.log(`마친 상태: ${L.farmName(s.farm.p)}, 상점 ${JSON.stringify(s.shop)}`); }
console.log('규칙 검사 통과');
