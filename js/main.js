// 게임 진행: 조작, 베기, 썰림 연출, 거치대, 강화, 망치질, 저장
(function () {
  'use strict';
  if (!window.THREE) return;
  const T = THREE, L = Logic, Snd = FX.Sound, $ = (id) => document.getElementById(id);
  const KEY = 'slaythedummy.save.v1';

  let world;
  try { world = World.create($('view')); } catch (e) { $('bootMsg').textContent = '이 브라우저에서는 3D(WebGL)를 쓸 수 없습니다.'; console.error(e); return; }
  const { scene, camera } = world, fx = FX.create(world);
  Sword.init(world.studio);
  let S = L.fresh();

  // ── 저장 ──
  let dirty = 0;
  const save = () => { dirty = 0; if (craft) return; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* 저장이 막힌 환경에서도 놀 수는 있다 */ } };
  const touch = () => { dirty ||= 0.6; };
  function load(hot) { if (hot?.v) return L.revive(hot); try { return L.revive(JSON.parse(localStorage.getItem(KEY))); } catch { return L.fresh(); } }

  // 게임 시간으로 도는 예약 (멈추면 같이 멈춘다)
  const queue = [];
  const after = (t, fn) => queue.push({ t, fn });

  const ui = UI.create(world, { craft: startCraft, enhance: doEnhance, use, leave: leaveBench, strike: craftHit, quit: quitCraft, auto: toggleAuto, mute: toggleMute, pause, inspect: toggleInspect, perks });
  const player = Player.create(world.solid, Snd.step, () => Snd.step(2.4));
  function refresh() { ui.refresh(); hangRack(); mark(); touch(); zone = null; }

  // ── 손에 든 검 ──
  const hand = new T.Group(); world.rig.add(hand);
  // 손에 든 검은 벽이나 용광로보다 앞에 그려 묻히지 않게 한다. 허수아비를 베거나 용광로에 넣을 때는 그대로 파고든다
  const near = (k) => (r) => { r.getContext().depthRange(0, act === 'melt' || (act === 'swing' && aim.foe) ? 1 : k); }, front = near(0.05), back = near(1);
  const ahead = (o) => { if (o.isMesh) { o.castShadow = false; o.onBeforeRender = front; o.onAfterRender = back; } };
  let sword = null, swordKey = '';
  function wield() {
    const sw = L.held(S), k = sw ? Sword.keyOf(sw) : '';
    if (k === swordKey) return; swordKey = k;
    if (sword) { hand.remove(sword); Sword.dispose(sword); sword = null; }
    if (sw) { sword = Sword.build(sw); sword.scale.setScalar(sw.shape === 'great' ? 0.6 : sw.shape === 'dagger' ? 0.78 : 0.66); hand.add(sword); sword.traverse(ahead); }
  }
  // 자세: 손잡이 자리, 칼끝이 향하는 쪽, 날이 향하는 쪽 (x 오른쪽, y 위, -z 앞)
  const X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3(), basisM = new T.Matrix4();
  function aimBlade(q, tip, edge) { Y.copy(tip).normalize(); X.copy(edge).addScaledVector(Y, -edge.dot(Y)).normalize(); return q.setFromRotationMatrix(basisM.makeBasis(X, Y, Z.crossVectors(X, Y))); }
  const V = (a) => new T.Vector3(...a), pose = (p, tip, edge) => ({ p: V(p), q: aimBlade(new T.Quaternion(), V(tip), V(edge)) });
  const POSE = {
    rest: pose([0.4, -0.31, -0.95], [-0.2, 0.86, -0.46], [-0.62, -0.3, -0.72]),
    raise: pose([0.42, -0.14, -0.98], [0.2, 0.95, 0.14], [-0.74, 0.2, -0.62]),
    away: pose([0.5, -1.5, -0.8], [-0.26, 0.86, -0.44], [-0.62, -0.3, -0.72]),
    feed: pose([0.1, -0.2, -1.3], [-0.06, -0.12, -1], [0, -1, 0.1]),
  };
  const mix = (a, b, k) => { hand.position.lerpVectors(a.p, b.p, k); hand.quaternion.slerpQuaternions(a.q, b.q, k); };
  const ease = (k) => 1 - Math.pow(1 - Math.min(1, Math.max(0, k)), 3);
  const from = { p: new T.Vector3().copy(POSE.away.p), q: new T.Quaternion().copy(POSE.away.q) };
  const grab = () => { from.p.copy(hand.position); from.q.copy(hand.quaternion); };

  // 베기: 오른쪽 위에서 왼쪽 아래로, 날을 앞세워 한 평면을 훑는다. 맞든 빗나가든 언제나 이 궤적 그대로다
  const CUT = 0.72, STRIKE = 0.2, ACROSS = V([Math.cos(CUT), Math.sin(CUT), 0]), AHEAD = V([0, 0, -1]), PATH = [POSE.raise.p, V([0.16, 0.1, -1.16]), V([-0.26, -0.27, -0.98])];
  const tipV = new T.Vector3(), edgeV = new T.Vector3(), endQ = new T.Quaternion(), smooth = (k) => k * k * (3 - 2 * k), unit = (k) => Math.min(1, Math.max(0, k));
  function stroke(k) {
    const a = 1.6 - 2.95 * k, u = 1 - k, [p0, p1, p2] = PATH;
    tipV.copy(AHEAD).multiplyScalar(Math.cos(a)).addScaledVector(ACROSS, Math.sin(a)); edgeV.copy(AHEAD).multiplyScalar(Math.sin(a)).addScaledVector(ACROSS, -Math.cos(a));
    hand.position.set(0, 0, 0).addScaledVector(p0, u * u).addScaledVector(p1, 2 * u * k).addScaledVector(p2, k * k);
    aimBlade(endQ, tipV, edgeV); hand.quaternion.slerpQuaternions(POSE.raise.q, endQ, smooth(unit(k / 0.4)));
  }
  function swingPose(t, total) {
    if (t < STRIKE) return stroke(smooth(t / STRIKE));
    const k = smooth(unit((t - STRIKE * 1.15) / (total - STRIKE * 1.15))); stroke(1);
    hand.position.lerp(POSE.rest.p, k); hand.position.y -= 0.12 * Math.sin(k * Math.PI); hand.quaternion.slerp(POSE.rest.q, k);
  }

  // 살펴보기: 앞면을 비춰 보고, 손목을 돌려 뒷면을 보고, 눈앞에 겨눠 날을 훑은 뒤 한 바퀴 돌려 잡는다
  const SHOW = [[0.4, -0.34, -1.3], [-0.8, 0.6, -0.12], [-0.6, -0.8, 0]], DRIFT = [[0.36, -0.3, -1.24], [-0.86, 0.5, -0.06], [-0.5, -0.86, 0.14]], SIGHT = [[0.13, -0.17, -0.5], [-0.07, 0.1, -1], [0, 1, 0.1]];
  const look = (t, [p, tip, edge], roll = 0, spin = 0) => ({ t, ...pose(p, tip, edge), roll, spin });
  const LOOK = [{ t: 0, ...from, roll: 0, spin: 0 }, look(0.5, SHOW), look(1.5, DRIFT, 0.25), look(1.95, SHOW, Math.PI), look(2.95, DRIFT, Math.PI + 0.25), look(3.45, SIGHT, Math.PI), look(4.25, SIGHT, Math.PI + 0.12), look(4.95, SHOW, Math.PI * 2, -Math.PI * 2)];
  const rollQ = new T.Quaternion(), AX_Y = V([0, 1, 0]), AX_Z = V([0, 0, 1]), SIZE = { great: 1.24, dagger: 0.7 };
  function lookPose(t) {
    let i = 0; while (i < LOOK.length - 2 && t >= LOOK[i + 1].t) i++;
    const a = LOOK[i], b = LOOK[i + 1], k = smooth(unit((t - a.t) / (b.t - a.t))), over = Math.max(0, t - b.t), z = SIZE[L.held(S)?.shape] || 1;
    hand.position.lerpVectors(a.p, b.p, k).multiplyScalar(i ? z : 1 + (z - 1) * k); hand.quaternion.slerpQuaternions(a.q, b.q, k);
    if (world.view.w <= 860 && world.view.h > world.view.w) hand.position.y -= hand.position.z * 0.3 * (i ? 1 : k); // 세로 화면은 정보창이 아래에 깔리므로 그 위로 든다
    hand.quaternion.multiply(rollQ.setFromAxisAngle(AX_Z, a.spin + (b.spin - a.spin) * k)).multiply(rollQ.setFromAxisAngle(AX_Y, a.roll + (b.roll - a.roll) * k + 0.4 * Math.sin(over * 0.9)));
  }
  function toggleInspect() {
    if (act === 'inspect') return endInspect();
    if (bench || craft || ui.isOpen() || player.moving) return;
    if (!L.held(S)) return ui.call('손에 검이 없다', '', 900);
    if (auto) stopAuto();
    if (act !== 'idle' && act !== 'return') return;
    grab(); setAct('inspect'); Snd.hang(); for (const t of [1.5, 4.3]) after(t, () => { if (act === 'inspect' && Math.abs(actT - t) < 0.1) Snd.whirl(); });
  }
  function endInspect() { if (act === 'inspect') { grab(); setAct('return'); } }

  let pull = 0;
  // 좁은 화면에서는 손을 가운데로 당겨 검이 화면에 남게 한다
  const reach = () => Math.min(1, Math.max(0.55, (world.view.w - world.view.left) / Math.max(1, world.view.h - world.view.bottom) / 1.15));

  // ── 벽에 걸린 검 ──
  const hung = S.rack.map(() => ({ k: '', m: null }));
  function hangRack() {
    world.slots.forEach(({ g }, i) => {
      const sw = S.rack[i], h = hung[i], k = sw ? Sword.keyOf(sw) : '';
      if (h.k === k) return;
      if (h.m) { g.remove(h.m); Sword.dispose(h.m); }
      h.k = k; h.m = null; if (!sw) return;
      // 칸마다 칼끝을 번갈아 두고, 휜 칼은 칼끝이 위로 가게 건다
      const m = (h.m = Sword.build(sw)), s = 0.8, dir = i % 2 ? -1 : 1, up = sw.shape === 'saber' ? -1 : 1, F = Sword.FORM[sw.shape];
      m.scale.setScalar(s); m.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3(0, up, 0), new T.Vector3(0, 0, dir), new T.Vector3(up * dir, 0, 0)));
      m.position.set(0, F.wide * s * 0.9, -dir * (F.len / 2) * s); g.add(m);
    });
  }

  // ── 허수아비 ──
  const REACH = 4, CS = 0.72; // CS: 모루 위에 놓인 검의 크기
  let dummy = null, pieces = [];
  const heap = new T.Group(); scene.add(heap); // 잘린 조각들. 벤 사람 쪽을 앞으로 삼는다
  const wob = { x: 0, z: 0, vx: 0, vz: 0, y: 0, vy: 0, drop: false, q: new T.Quaternion(), r: new T.Quaternion() };
  function spawn(drop) {
    if (dummy) { scene.remove(dummy.root); Dummy.dispose(dummy.root); }
    dummy = Dummy.make(S.stage); scene.add(dummy.root);
    Object.assign(wob, { x: 0, z: 0, vx: 0, vz: 0, y: drop ? 4.2 : 0, vy: 0, drop });
    dummy.root.position.y = wob.y; ui.foe();
    world.setTier(L.dummyTier(S.stage), !drop);
  }
  function clearPieces() { for (const p of pieces) { heap.remove(p.g); Dummy.dispose(p.g); } pieces = []; }

  // ── 베기 ──
  let act = 'idle', actT = 0, charge = 0, held = false, zone = null, auto = false, autoSwing = false, slow = 1, slowT = 0;
  const shapeNow = () => L.SHAPE[L.held(S)?.shape || 'long'];
  const zoneNow = () => (zone ??= L.zoneOf(shapeNow().id, L.mods(S.perks)));
  const setAct = (a) => { act = a; actT = 0; };
  const idle = () => { setAct('idle'); from.p.copy(hand.position); from.q.copy(hand.quaternion); };

  function press() {
    if (ui.isOpen() || craft || bench) return;
    if (!L.held(S)) return ui.call('손에 검이 없다', '', 900);
    if (auto && act === 'charge') { held = true; autoSwing = false; return; } // 자동 중에도 직접 눌러 완벽 베기를 노릴 수 있다
    if ((act !== 'idle' && act !== 'inspect') || player.moving) return;
    held = true; autoSwing = false; charge = 0; grab(); setAct('charge');
  }
  function release() { if (!held) return; held = false; if (act === 'charge') swing(charge); }
  function swing(c) {
    grab(); setAct('swing');
    const sw = L.held(S), heavy = sw.shape === 'great';
    if (c !== 'auto' && aim.foe && dummy && !wob.drop && L.chargeMult(c, zoneNow(), L.mods(S.perks)).kind === 'perfect') Snd.perfect(); else Snd.swing(heavy);
    after(0.045, () => fx.swoosh(CUT, Sword.glowColor(sw.lv) || L.material(sw.mat).glow || '#fff3d0', heavy ? 1.2 : sw.shape === 'dagger' ? 0.8 : 1));
    after(0.1, () => impact(c));
  }

  // ── 조준: 사거리 안에서 조준점이 닿은 것 ──
  const at = new T.Vector3(), scr = new T.Vector3(), aim = { foe: false, use: null }; // use: 'anvil', 'furnace', 거치대 칸 번호
  const A = world.anvil, FIRE = world.furnace, ANVIL = [A.x - 0.72, 0, A.z - 0.38, A.x + 0.42, 1.2, A.z + 0.38], FURNACE = [FIRE.x - 0.6, 0, FIRE.z - 0.5, FIRE.x + 0.6, 1.5, FIRE.z];
  const slotY = world.slots.map(({ g }) => g.getWorldPosition(new T.Vector3()).y), slotAt = world.slots[0].g.getWorldPosition(new T.Vector3());
  const RACK = [slotAt.x - 0.2, slotY[4] - 0.15, slotAt.z - 0.95, slotAt.x + 0.1, slotY[0] + 0.25, slotAt.z + 0.95];
  function takeAim() {
    const { o, d } = player.ray(), k = 1 + L.dummyRank(ui.shown()) * 0.045;
    const t = Math.min(player.hit([-0.38 * k, 0, -0.38 * k, 0.38 * k, 2.3 * k, 0.38 * k]), player.hit([-0.88 * k, 1.22 * k, -0.16 * k, 0.88 * k, 1.58 * k, 0.16 * k]));
    aim.foe = t <= REACH; if (aim.foe) at.copy(o).addScaledVector(d, t);
    const near = (b, reach) => { const v = player.hit(b); return v < reach ? v : Infinity; }, a = near(ANVIL, 2.7), f = S.hand ? near(FURNACE, 2.6) : Infinity, r = near(RACK, 3), m = Math.min(a, f, r);
    aim.use = m === Infinity ? null : m === a ? 'anvil' : m === f ? 'furnace' : 0;
    if (aim.use === 0) { const y = o.y + d.y * r; aim.use = slotY.reduce((b, v, i) => (Math.abs(v + 0.06 - y) < Math.abs(slotY[b] + 0.06 - y) ? i : b), 0); }
  }
  // 숫자는 허수아비 곁의 한 점에 매달린다. 시점이 돌면 화면에서 따라 움직인다
  const beside = (face, side, y) => new T.Vector3(Math.cos(face) * side, y * (1 + L.dummyRank(ui.shown()) * 0.045), -Math.sin(face) * side);
  function toScreen(v) { if (scr.copy(v).applyMatrix4(camera.matrixWorldInverse).z > -0.1) return null; scr.applyMatrix4(camera.projectionMatrix); return [((scr.x + 1) / 2) * world.view.w, ((1 - scr.y) / 2) * world.view.h]; }
  const JUDGE = { perfect: '완벽!', late: '늦음', early: '', auto: '' };

  function impact(c) {
    takeAim();
    if (!aim.foe || !dummy || wob.drop) { if (dummy && c !== 'auto') { const { o, d } = player.ray(); ui.number('빗나감', '', 'weak', o.clone().addScaledVector(d, 2.5)); } return; }
    const face = Math.atan2(player.P.x, player.P.z), r = L.strike(S, c), ratio = r.dmg / r.hp, k = Math.min(1, Math.max(0, 1 + Math.log10(ratio) / 3));
    fx.setFace(face); wob.q.setFromAxisAngle(camera.up, face);
    const tags = [JUDGE[r.kind], ...r.tags, r.crit ? '치명타' : ''].filter(Boolean).join(' ');
    ui.number(L.fmtLong(r.dmg), tags, r.crit ? 'crit' : r.kind === 'perfect' ? 'perfect' : c !== 'auto' && r.kind !== 'perfect' && c < zoneNow()[0] * 0.7 ? 'weak' : '', beside(face, (Math.random() - 0.5) * 0.3, 1.62));
    ui.hpHit(r.dmg, r.hp);
    fx.chip(at, Math.round(8 + 22 * k), dummy.chip, 1.4 + 1.6 * k, { x: -0.8, y: 0.3 });
    if (dummy.metal || r.crit) fx.sparks(at, 16, r.crit ? '#ff6a3a' : '#ffd08a', 3.4);
    fx.shake(0.16 + 0.34 * k + (r.crit ? 0.2 : 0)); world.kick(-0.03 - 0.05 * k);
    Snd.hit(k, dummy.metal && r.kind !== 'perfect'); if (r.crit) Snd.crit();
    if (r.kill) return cutDown(r, ratio, face);
    wob.vz += 2.2 + 5 * k; wob.vx -= 1.6 + 3 * k;
    slow = 0.05; slowT = 0.035 + 0.05 * k;
    // 맞은 직후 최대 체력만큼 회복
    after(0.3, () => { ui.hpHeal(); Snd.heal(); ui.number(`+${L.fmt(r.hp)}`, '', 'heal', beside(face, 0.72, 1.12)); fx.sparks(new T.Vector3(0, 0.9, 0.1), 10, '#58e0a0', 1.1, { g: -1.6, drag: 2 }); });
    refresh();
  }

  const UP = new T.Vector3(0, 1, 0);
  function cutDown(r, ratio, face) {
    const sc = dummy.root.scale.x, y0 = Math.min(1.6, Math.max(0.95, at.y / sc)), n = ratio >= 100 ? 3 : ratio >= 10 ? 2 : 1, planes = [], own = [];
    for (let i = 0; i < n; i++) {
      const a = i === 0 ? CUT : i === 1 ? -0.5 : 0.06, h = y0 - [0, 0.2, 0.46][i];
      const nn = new T.Vector3(Math.cos(a), Math.sin(a), 0).cross(new T.Vector3(0, 0.22, -1).normalize()).normalize();
      own.push(nn); planes.push({ n: nn.clone().applyAxisAngle(UP, face), d: nn.y * h });
      after(i * 0.07, () => { fx.cutLine(new T.Vector3(0, h * sc, 0.42).applyAxisAngle(UP, face), a, 0.5); if (i) Snd.swing(); });
    }
    dummy.root.quaternion.identity(); dummy.root.position.set(0, 0, 0);
    clearPieces(); heap.rotation.y = face;
    pieces = Dummy.slice(dummy, planes).map((p) => {
      const g = new T.Group(), c = p.c.clone().applyAxisAngle(UP, -face); g.add(p.g); p.g.position.set(0, 0, 0); p.g.rotation.y = -face; g.scale.setScalar(sc); g.position.copy(c).multiplyScalar(sc); heap.add(g);
      return { g, hot: p.hot, base: p.base, v: new T.Vector3(), w: new T.Vector3(), t: 0, n: own[0], side: c.x };
    });
    scene.remove(dummy.root); Dummy.dispose(dummy.root); const chipCol = dummy.chip, metal = dummy.metal; dummy = null;
    Snd.kill(); slow = 0.12; slowT = 0.16; fx.shake(0.55);
    ui.call('썰었다!', `+${L.fmt(r.gold)} 골드`, 1500); refresh();
    after(0.32, () => { const p = new T.Vector3(0, 1.3, 0.2).applyAxisAngle(UP, face); fx.chip(p, 60, chipCol, 2.8, { x: -0.4, y: 0.8 }); fx.sparks(p, 40, metal ? '#ffb35c' : '#ffe9a8', 4.2); fx.shake(0.4); });
    save();
    after(1.75, () => {
      const next = () => { spawn(true); refresh(); ui.call(`체력 ${L.fmt(L.hpOf(S.stage))}`, L.dummyName(S.stage), 1500); news(); };
      if (r.goal) { Snd.fanfare(); freeMouse(); ui.endModal(() => { next(); grabMouse(); }); } else next();
    });
  }
  function news() {
    const s = L.SHAPES.find((x) => x.unlock === S.stage && x.unlock > 1);
    if (s) after(1.6, () => ui.call(`새 도안, ${s.name}`, s.note, 1900));
    else if (S.stage === AUTO_FROM) after(1.6, () => ui.call('자동 베기', '', 2400, 'KeyQ'));
  }

  // ── 자동 베기: 허수아비 앞 정해진 자리로 가서 계속 벤다 ──
  const AUTO_FROM = 3, POST = { x: 0, z: 3.55, yaw: -0.028, pitch: -0.107 };
  function toggleAuto() {
    if (craft || ui.isOpen()) return;
    if (auto) return stopAuto();
    if (S.stage < AUTO_FROM) return ui.call('자동 베기', `${AUTO_FROM}단계부터`, 1000);
    if (!L.held(S)) return ui.call('손에 검이 없다', '', 900);
    if (bench) leaveBench();
    Snd.click(); if (act === 'charge') { held = false; grab(); setAct('return'); }
    auto = true; player.travel(POST, 0.6); ui.auto(true);
  }
  function stopAuto() { auto = autoSwing = false; if (act === 'charge' && !held) { grab(); setAct('return'); } ui.auto(false); }

  // ── 상호작용: 모루, 용광로, 거치대 ──
  let meltSure = 0; // 켜져 있을 때 한 번 더 누르면 녹인다. 누를 때마다 번호가 바뀐다
  function use() {
    if (bench) return leaveBench();
    if (craft || auto || ui.isOpen() || aim.use === null || act === 'swing' || act === 'melt' || act === 'inspect') return;
    if (aim.use === 'anvil') return enterBench();
    if (aim.use === 'furnace') return meltHand();
    if (!S.hand && !S.rack[aim.use]) return;
    held = false; L.swapRack(S, aim.use); meltSure = 0; Snd.hang(); wield(); hand.position.copy(POSE.away.p); hand.quaternion.copy(POSE.away.q); grab(); setAct('return'); refresh(); save();
  }
  let asks = 0;
  function sure() { if (meltSure) { meltSure = 0; return true; } const n = (meltSure = ++asks); Snd.click(); after(2.5, () => { if (meltSure === n) meltSure = 0; }); return false; }
  function meltHand() {
    if (!S.hand || (act !== 'idle' && act !== 'inspect') || !sure()) return;
    grab(); setAct('melt');
    after(0.34, () => {
      const v = L.melt(S); if (auto) stopAuto(); wield(); hand.position.copy(POSE.away.p); idle(); Snd.melt(); if (v) Snd.coin(); world.flare(); fx.shake(0.15);
      fx.sparks(FIRE, 60, '#ffb347', 2.6, { size: 0.8, up: 1.2 }); fx.smoke(FIRE, 5, '#5c5650', 0.5, 0.35); ui.call('녹였다', v ? `+${L.fmt(v)} 골드` : '', 1300); refresh(); save();
    });
  }

  // ── 모루 앞 ──
  let bench = false;
  const BENCH = { x: A.x, z: A.z + 1.32, yaw: 0, pitch: -0.53 };
  function enterBench() {
    if (auto) stopAuto();
    bench = true; held = false; grab(); setAct('return'); blend(0.5); player.place(BENCH); freeMouse(); Snd.click();
    $('panel').hidden = false; ui.show(S.hand ? 'up' : 'make'); layBlade(); mark(); layout();
  }
  function leaveBench() {
    if (!bench || craft || act === 'enhance') return;
    bench = false; blend(0.35); $('panel').hidden = true; ui.panel(); layBlade(); mark(); layout(); grabMouse(); hand.position.copy(POSE.away.p); grab(); setAct('return'); save();
  }
  // 사용한 골드로 레벨이 오르면 비급을 고른다. 창을 그냥 닫으면 골드/레벨 창의 버튼으로 다시 연다
  let seenLv = 1;
  function levelUp(t) { const lv = L.levelOf(S.spent); if (lv > seenLv) { seenLv = lv; after(t, perks); } }
  function perks() {
    if (ui.isOpen() || craft || !L.nextOffer(S)) return;
    if (auto) stopAuto(); Snd.fanfare(); freeMouse(); save();
    const back = () => { if (!bench) grabMouse(); };
    ui.perkModal((id) => { L.takePerk(S, id); Snd.up(6); save(); refresh(); if (L.owed(S)) after(0.25, perks); else back(); }, back);
  }

  // ── 강화 ──
  function doEnhance(safe) {
    if (act !== 'idle' || !bench || craft || ui.isOpen() || !L.held(S)) return;
    const m = L.mods(S.perks), sw = L.held(S);
    if (sw.lv >= L.MAX_LV || S.gold < L.enhCost(sw, m, safe)) return;
    setAct('enhance'); strikeAt(on(laidMid(sw), Sword.FORM[sw.shape].thick * CS * 2));
    after(BLOW, () => {
      const r = L.enhance(S, safe), p = on(laidMid(sw), 0.05);
      Snd.hammer(r.res === 'ok' ? 1 : 0.2); wield(); layBlade();
      if (r.res === 'ok') { Snd.up(r.to); fx.sparks(p, 34, Sword.glowColor(r.to) || '#ffe3a0', 1.9, { size: 0.55, life: 0.8, up: 0.5 }); ui.call('성공', `+${r.from} → +${r.to}`, 900); fx.shake(0.12); } else if (r.res === 'break') { Snd.shatter(); fx.sparks(p, 70, '#dfeaf0', 2.8, { size: 0.6, up: 0.8 }); fx.shake(0.75); ui.call('파괴', `+${r.from} → +0`, 1700); } else if (r.res === 'down') { Snd.down(); fx.shake(0.25); ui.call('실패', `+${r.from} → +${r.to}`, 900); } else { Snd.fail(); fx.shake(0.12); ui.call('실패', `+${r.to} 유지`, 900); }
      refresh(); save();
      levelUp(0.8);
    });
  }

  // ── 검 제작: 모루 위 망치질 ──
  let craft = null;
  // 손에 든 망치. 쥔 자리가 원점, 자루는 +Y, 때리는 면은 +X다. 카메라에 붙어 다닌다
  const hammer = new T.Group(), NECK = 0.44, FACE = 0.088, TAIL = 0.75; // TAIL: 내리친 순간에도 자루 끝이 화면 아래로 나가게 하는 길이
  hammer.visible = false; camera.add(hammer);
  {
    const box = (w, h, d, color, x, y, z = 0) => ({ geo: World.box(w, h, d), color, m: World.M(x, y, z) }), wrap = [];
    wrap.push({ geo: World.cyl(0.0205, 0.0215, TAIL + 0.05, 10), color: '#4d3222', m: World.M(0, (0.05 - TAIL) / 2, 0) });
    for (let i = 0; i < 15; i++) wrap.push({ geo: new T.TorusGeometry(0.0205, 0.0032, 5, 12), color: '#2e1d13', m: World.M(0, 0.045 - i * 0.05, 0, Math.PI / 2 + 0.3) });
    const h = new T.Mesh(World.merge([
      box(0.13, 0.092, 0.092, '#59636a', 0, NECK), box(0.034, 0.104, 0.104, '#a3adb4', FACE - 0.017, NECK), box(0.034, 0.104, 0.104, '#8b969d', 0.017 - FACE, NECK), box(0.03, 0.02, 0.03, '#c8973f', 0, NECK + 0.052),
      { geo: World.cyl(0.015, 0.019, NECK + TAIL, 10), color: '#8a5a30', m: World.M(0, (NECK - TAIL) / 2, 0) }, ...wrap]), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3 }));
    hammer.add(h);
  }
  const spot = new T.Mesh(new T.PlaneGeometry(0.34, 0.34), new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, uniforms: { c: { value: new T.Color('#ffb340') }, k: { value: 1 } }, vertexShader: 'varying vec2 q; void main(){ q = uv*2.-1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 q; uniform vec3 c; uniform float k; void main(){ float r = length(q); float a = pow(max(0.,1.-r),2.)*1.3 + smoothstep(.08,0.,abs(r-.62))*.9; gl_FragColor = vec4(c*1.6, a*k); }' }));
  spot.rotation.x = -Math.PI / 2; spot.visible = false; spot.renderOrder = 7; scene.add(spot);
  const benchLight = new T.PointLight('#ff8a3a', 0, 2.5, 1.6); scene.add(benchLight);
  // 모루에 놓인 검: 칼끝은 왼쪽 앞, 손잡이는 오른손 쪽. 코등이가 모루 밖에 걸리도록 둔다
  const SKEW = 0.38, TIP = V([-Math.cos(SKEW), 0, -Math.sin(SKEW)]), GUARD = 0.4, basis = new T.Matrix4().makeBasis(V([Math.sin(SKEW), 0, -Math.cos(SKEW)]), TIP, V([0, 1, 0])), sm = new T.Matrix4();
  const on = (s, y = 0) => new T.Vector3(A.x, A.y + y, A.z).addScaledVector(TIP, -s); // 칼을 따라 s만큼 손잡이 쪽
  const laidMid = (sw) => GUARD - Math.min(0.36, (Sword.FORM[sw.shape].len * CS) / 2);

  // 망치는 오른손에 가만히 들려 있다가, 때릴 곳이 정해지면 치켜들어 그 자리에 내리꽂고 돌아온다
  const LIFT = 0.09, BLOW = 0.18, BACK = 0.42; // 치켜드는 끝, 닿는 순간, 제자리로 돌아온 때(초)
  const HELD = { rest: pose([0.33, -0.36, -0.95], [-0.16, 0.95, -0.24], [-0.72, -0.2, -0.66]), lift: pose([0.27, -0.22, -0.9], [0.08, 0.93, 0.3], [-0.42, 0.3, -0.85]), away: pose([0.42, -1.0, -0.8], [-0.1, 0.9, 0.3], [-0.72, -0.2, -0.66]) };
  const blow = { t: 9, at: new T.Vector3(), p: new T.Vector3(), q: new T.Quaternion(), up: 0 }, seat = new T.Matrix4(), one = new T.Vector3(1, 1, 1), viewQ = new T.Quaternion();
  const DOWN = V([0, -1, 0]), ELBOW = V([A.x + 0.42, A.y + 0.26, A.z + 0.95]), reachV = new T.Vector3(); // 팔은 늘 이쪽에서 뻗는다
  function strikeAt(p) { blow.at.copy(p); blow.t = 0; Snd.swing(true); }
  function updateHammer(dt) {
    const ready = bench && (!craft || craft.phase === 'beat');
    blow.up = Math.min(1, Math.max(0, blow.up + dt / (ready ? 0.35 : -0.22))); blow.t += dt; hammer.visible = blow.up > 0;
    if (!hammer.visible) return;
    // 화면 폭이 좁으면 안쪽으로 당겨 든다
    const { w, h, left, bottom } = world.view, half = Math.max(Math.tan(0.4), 0.4 * (h - bottom) / (w - left)) * 0.95 * (w - left) / (h - bottom), dx = Math.min(0, half * 0.74 - HELD.rest.p.x);
    const P = hammer.position, Q = hammer.quaternion, k = smooth(blow.up), t = blow.t;
    P.lerpVectors(HELD.away.p, HELD.rest.p, k); Q.slerpQuaternions(HELD.away.q, HELD.rest.q, k); P.x += dx;
    if (t >= BACK) return;
    // 닿는 자세는 세계 좌표로 잡아 카메라 쪽으로 옮긴다: 면이 아래를 보고, 자루는 손 쪽으로 온다
    seat.compose(goP, goQ, one).invert(); viewQ.copy(goQ).invert();
    aimBlade(blow.q, reachV.subVectors(blow.at, ELBOW), DOWN); blow.p.set(FACE, NECK, 0).applyQuaternion(blow.q).negate().add(blow.at).applyMatrix4(seat); blow.q.premultiply(viewQ);
    const L0 = HELD.lift;
    if (t < LIFT) { const u = smooth(t / LIFT); P.lerp(g3.copy(L0.p).setX(L0.p.x + dx), u); Q.slerp(L0.q, u); } else if (t < BLOW) { const u = Math.pow((t - LIFT) / (BLOW - LIFT), 1.7); P.copy(L0.p).setX(L0.p.x + dx).lerp(blow.p, u); Q.copy(L0.q).slerp(blow.q, u); } else {
      // 튕겨 오르며 돌아온다
      const u = smooth(unit((t - BLOW - 0.04) / (BACK - BLOW - 0.04))), hop = Math.sin(unit((t - BLOW) / 0.16) * Math.PI) * 0.03 * (1 - u);
      P.lerpVectors(blow.p, g3.copy(P), u); P.y += hop; Q.slerpQuaternions(blow.q, viewQ.copy(Q), u);
    }
  }

  // 강화할 때는 들고 있던 검을 모루에 눕힌다
  const laid = { k: '', g: null };
  function layBlade() {
    const sw = bench && !craft ? L.held(S) : null, k = sw ? Sword.keyOf(sw) : '';
    if (laid.k === k) return;
    if (laid.g) { scene.remove(laid.g); Sword.dispose(laid.g); }
    laid.k = k; laid.g = null; if (!sw) return;
    const F = Sword.FORM[sw.shape], g = (laid.g = Sword.build(sw));
    g.matrixAutoUpdate = false; g.matrix.setPosition(on(GUARD, F.thick * CS + 0.001)).multiply(basis).multiply(sm.makeScale(CS, CS, CS)).multiply(new T.Matrix4().makeTranslation(0, -(F.grip / 2 + 0.035), 0));
    scene.add(g);
  }

  // 갈 일이 생기면 모루 위에 표시가 뜬다: 첫 검, 또는 살 수 있게 된 새 재료
  const pin = new T.Mesh(new T.ConeGeometry(0.11, 0.24, 4), new T.MeshBasicMaterial({ color: '#ff5a34', toneMapped: false })); pin.rotation.x = Math.PI; pin.visible = false; scene.add(pin);
  let pinned = false; const mark = () => { pinned = !bench && !craft && ui.newMaterial(); };

  const PERFECT = 0.06, GOOD = 0.17;
  function startCraft(mat, shape) {
    if (act !== 'idle' || !bench || craft || ui.isOpen() || !L.hasRoom(S) || S.gold < L.matCost(mat)) return;
    const form = Sword.FORM[shape];
    const base = Sword.bladeMaterial(mat), m = base.clone();
    const cold = m.color.clone(), rough = m.roughness, dark = new T.Color('#2a0d06');
    m.emissiveMap = null; m.emissive.set('#ff3806'); m.color.copy(dark); m.roughness = 0.8;
    const blade = new T.Mesh(Sword.bladeOf(shape), m); blade.castShadow = true;
    const g = new T.Group(); g.add(blade); g.matrixAutoUpdate = false; scene.add(g);
    craft = { cold, rough, dark, mat, shape, g, blade, m, len: form.len * CS, mid: form.grip / 2 + 0.035 + form.len / 2, scores: [], t: 0, pos: 0, target: 0.5, heat: 1, step: 0, stepShown: 0, down: 0, phase: 'beat', paid: false, out: null };
    setAct('craft'); layBlade(); blend(0.4);
    $('panel').hidden = $('hud').hidden = true; layout();
    spot.visible = true; nextBeat();
    ui.forge(true, `${L.material(mat).name} ${L.SHAPE[shape].name}`); ui.pips([]); $('forgeQuit').hidden = false;
    Snd.click();
  }
  function nextBeat() { let n; do n = 0.2 + Math.random() * 0.6; while (Math.abs(n - craft.target) < 0.14); craft.target = n; craft.speed = 0.78 + craft.scores.length * 0.12; }
  function craftHit() {
    const c = craft; if (!c || c.phase !== 'beat' || c.down > 0 || c.t < 0.45) return;
    if (!c.paid) { c.paid = true; L.spend(S, L.matCost(c.mat)); $('forgeQuit').hidden = true; }
    const d = Math.abs(c.pos - c.target), s = d <= PERFECT ? 1 : d <= GOOD ? 0.85 - 0.45 * ((d - PERFECT) / (GOOD - PERFECT)) : 0.1;
    c.scores.push(s); c.down = BACK; const p = on((c.pos - 0.5) * c.len, 0.03); strikeAt(p);
    after(BLOW, () => {
      Snd.hammer(s); fx.shake(0.14 + 0.2 * s); c.step = c.scores.length / L.HITS;
      fx.sparks(p, Math.round(14 + 40 * s), s >= 1 ? '#ffd76a' : '#ff8a3a', 1.6 + 1.9 * s, { size: 0.6, up: 0.6 });
      ui.pips(c.scores);
      if (c.scores.length < L.HITS) nextBeat(); else after(0.45, quench);
    });
  }
  function quench() {
    const c = craft; blend(0.6); c.phase = 'quench'; c.t = 0; spot.visible = false; ui.forge(false);
    Snd.quench(); for (let i = 0; i < 5; i++) after(i * 0.13, () => fx.smoke(A, 7, '#f2f6f4', 0.8, 0.42));
    after(1, () => {
      scene.remove(c.g); c.m.dispose();
      const sw = L.craft(S, c.mat, c.shape, c.scores); c.phase = 'reveal'; c.t = 0;
      c.out = new T.Group(); const nu = Sword.build(sw); nu.position.y = -c.mid + 0.08; c.out.add(nu); scene.add(c.out); Snd.up(sw.grade === '걸작' ? 12 : 3); if (sw.grade === '걸작') Snd.fanfare();
      fx.sparks(new T.Vector3(A.x, A.y + 0.35, A.z), sw.grade === '걸작' ? 70 : 26, '#ffe08a', 1.8, { size: 0.6, g: 2 });
      ui.swordModal(sw, (name) => { if (name) sw.name = name; endCraft(); leaveBench(); });
    });
  }
  function quitCraft() { if (craft && !craft.paid) endCraft(); }
  function endCraft() {
    const c = craft; if (c.out) { scene.remove(c.out); Sword.dispose(c.out.children[0]); } else { scene.remove(c.g); c.m.dispose(); }
    craft = null; spot.visible = false; benchLight.intensity = 0; ui.forge(false); blend(0.4);
    $('panel').hidden = $('hud').hidden = false; layout(); wield(); layBlade(); idle();
    ui.show(S.hand ? 'up' : 'make'); refresh(); save();
    levelUp(0.4);
  }
  function updateCraft(dt) {
    const c = craft; c.t += dt; c.down = Math.max(0, c.down - dt);
    c.stepShown += (c.step - c.stepShown) * (1 - Math.exp(-dt * 18));
    if (c.phase !== 'reveal') {
      const k = c.stepShown, sy = 0.5 + 0.5 * k, sx = 1.75 - 0.75 * k, sz = 3.4 - 2.4 * k; // 짧고 두꺼운 쇳덩이에서 칼날로
      c.g.matrix.makeTranslation(A.x, A.y + 0.013 * sz * CS, A.z).multiply(basis).multiply(sm.makeScale(sx * CS, sy * CS, sz * CS)).multiply(new T.Matrix4().makeTranslation(0, -c.mid, 0));
      c.g.matrixWorldNeedsUpdate = true;
      if (c.phase === 'quench') c.heat = Math.max(0, c.heat - dt * 1.4); c.m.emissiveIntensity = c.heat * (1.0 + 0.16 * Math.sin(c.t * 9)); c.m.color.lerpColors(c.cold, c.dark, c.heat); c.m.roughness = c.rough + (0.8 - c.rough) * c.heat; benchLight.intensity = c.heat * 1.6; benchLight.position.set(A.x, A.y + 0.35, A.z + 0.2);
    }
    if (c.phase === 'beat') {
      if (c.down <= 0) c.pos = (() => { c.phaseT = (c.phaseT || 0) + dt * c.speed; const u = c.phaseT % 2; return u < 1 ? u : 2 - u; })();
      spot.visible = c.down <= 0 || c.down > BACK - BLOW; // 다음 자리는 망치가 돌아온 뒤에 보인다
      spot.position.copy(on((c.target - 0.5) * c.len, 0.045)); spot.material.uniforms.k.value = 0.75 + 0.25 * Math.sin(c.t * 8);
      ui.beat(c.pos, c.target, PERFECT, GOOD);
    }
    if (c.phase === 'reveal') { const g = c.out, k = ease(c.t / 0.6); g.position.set(A.x, A.y + 0.1 + 0.34 * k, A.z + 0.2); g.scale.setScalar(Math.min(1.1, 0.86 / (c.len / CS + 0.2)) * k + 0.001); g.rotation.set(0, c.t * 0.9 + (1 - k) * 5, -1.32, 'ZYX'); }
  }

  // ── 시점 ──
  // 장면이 바뀌면 지금 카메라 자세에서 새 자세로 부드럽게 옮겨 간다
  const cam = { p: new T.Vector3(), q: new T.Quaternion(), t: 1, dur: 0.4 }, goP = new T.Vector3(), goQ = new T.Quaternion(), goL = new T.Vector3(), eul = new T.Euler(0, 0, 0, 'YXZ'), lookM = new T.Matrix4();
  function blend(dur) { cam.p.copy(camera.position); cam.q.copy(camera.quaternion); cam.t = 0; cam.dur = dur; }
  function aimCamera(dt, off) {
    if (bench || craft) {
      const up = craft && craft.phase !== 'beat', far = world.view.w < world.view.h;
      const x = A.x + (craft ? 0 : 0.14); goP.set(x, A.y + (up ? 0.5 : 0.78), A.z + (far ? 1.75 : 1.35)); goL.set(x, A.y + (up ? 0.2 : 0.06), A.z - 0.08);
      goQ.setFromRotationMatrix(lookM.lookAt(goP, goL, camera.up));
    } else {
      const P = player.P; goP.set(P.x, P.y + player.EYE + (FX.calm ? 0 : Math.sin(P.bob * 2) * 0.018), P.z); goQ.setFromEuler(eul.set(P.pitch, P.yaw, 0));
    }
    cam.t = Math.min(1, cam.t + dt / cam.dur); const k = cam.t * cam.t * (3 - 2 * cam.t);
    camera.position.lerpVectors(cam.p, goP, k).add(off); camera.quaternion.slerpQuaternions(cam.q, goQ, k); camera.rotateZ(off.z);
  }
  const ins = { left: 0, bottom: 0, top: 0, fov: 60 }, want = { ...ins };
  function layout() {
    const w = innerWidth, h = innerHeight, p = $('panel'), open = !p.hidden, narrow = matchMedia('(max-width: 860px) and (orientation: portrait)').matches;
    document.body.dataset.mode = craft ? 'craft' : bench ? 'bench' : 'walk';
    want.left = open && !narrow ? p.offsetWidth : 0; want.bottom = open && narrow ? p.offsetHeight : 0; want.top = 0; want.fov = bench ? 46 : 60;
    if (w !== world.view.w || h !== world.view.h) { Object.assign(ins, want); world.resize(w, h); world.frame(ins); }
  }
  addEventListener('resize', layout);

  // ── 매 프레임 ──
  const g3 = new T.Vector3();
  function step(dt, time, rdt) { // rdt: 타격 순간의 느려짐을 뺀 시간. 손은 이 시간으로 움직인다
    // 몸
    const free = !bench && !craft && !ui.isOpen(), fwd = free ? axis('KeyW', 'KeyS') - stick.y : 0, side = free ? axis('KeyD', 'KeyA') + stick.x : 0;
    if (auto && (fwd || side || jump)) stopAuto();
    if (free) { if (axis('ArrowRight', 'ArrowLeft') || axis('ArrowDown', 'ArrowUp') || edge) player.look((axis('ArrowRight', 'ArrowLeft') + edge) * 2.4 * dt, axis('ArrowDown', 'ArrowUp') * 1.6 * dt); }
    if (!bench && !craft) player.update(dt, fwd, side, jump && free); jump = false;
    takeAim();

    // 자세
    actT += rdt; hand.position.x += pull; pull = 0;
    if (act === 'idle' || act === 'return' || act === 'enhance') {
      const k = ease(actT / 0.34); mix(from, bench ? POSE.away : POSE.rest, act === 'enhance' ? 1 : k);
      hand.position.y += Math.sin(time * 1.7) * 0.006 * k; hand.rotation.z += Math.sin(time * 1.3) * 0.008 * k;
    }
    const m = L.mods(S.perks), sh = shapeNow();
    if (act === 'charge') {
      charge = Math.min(1, actT / (sh.charge * m.time)); mix(from, POSE.raise, ease(charge * 1.3));
      const z = zoneNow(), inside = charge >= z[0] && charge <= z[1];
      if (!autoSwing) { hand.position.x += (Math.random() - 0.5) * 0.006 * charge; ui.gauge(charge, z, inside ? 'hit' : 'on'); }
      if (autoSwing) { ui.gauge(charge, z, ''); if (charge >= z[0] * 0.98) swing('auto'); }
    }
    const total = sh.rec * m.time;
    if (act === 'swing') swingPose(Math.min(actT, total), total);
    if (act === 'inspect') lookPose(actT);
    if (act === 'melt') mix(from, POSE.feed, smooth(unit(actT / 0.3)));
    if ((act === 'swing' && actT >= total) || (act === 'return' && actT > 0.35) || (act === 'enhance' && actT > BACK)) idle();
    if (act !== 'charge' && act !== 'swing') ui.gauge(0, zoneNow());
    if (act === 'craft') hand.position.y -= dt * 4;
    else { const v = Math.min(1, Math.hypot(player.P.vx, player.P.vz) / 4); hand.position.x += Math.sin(player.P.bob) * 0.014 * v; hand.position.y += Math.abs(Math.cos(player.P.bob)) * 0.014 * v - player.P.vy * 0.008; }
    updateHammer(dt);

    hand.visible = !bench && !craft;
    pull = hand.position.x * (1 - reach()); hand.position.x -= pull;
    // 자동 베기
    if (act === 'idle' && auto && !player.moving && dummy && !wob.drop && !ui.isOpen() && actT > 0.06 && L.held(S)) { autoSwing = true; charge = 0; grab(); setAct('charge'); }

    // 허수아비 흔들림과 낙하
    if (dummy) {
      for (let i = 0; i < 2; i++) { const h = dt / 2; wob.vx += (-wob.x * 190 - wob.vx * 7) * h; wob.vz += (-wob.z * 170 - wob.vz * 6.5) * h; wob.x += wob.vx * h; wob.z += wob.vz * h; }
      if (wob.drop) { wob.vy -= 26 * dt; wob.y += wob.vy * dt; if (wob.y <= 0) { wob.y = 0; wob.drop = false; wob.vz = 1.2; wob.vx = 1.5; Snd.land(); fx.shake(0.45); fx.smoke(g3.set(0, 0.1, 0.1), 12, '#d9bd92', 1.7, 0.5); } }
      const sq = !wob.drop ? 1 + wob.vx * 0.006 : 1.03;
      dummy.root.position.y = wob.y; dummy.root.quaternion.copy(wob.q).multiply(wob.r.setFromEuler(eul.set(wob.x * 0.6, 0, wob.z * 0.6))).multiply(wob.r.copy(wob.q).invert()); dummy.root.scale.y = dummy.root.scale.x * sq;
    }
    // 잘린 조각: 잠깐 버티다가 단면을 타고 미끄러져 떨어진다
    for (const p of pieces) {
      p.t += dt;
      for (const h of p.hot) h.emissiveIntensity = Math.max(0.06, 1.6 * Math.exp(-p.t * 1.9));
      const t = p.t - 0.3;
      if (p.base) { if (t > 0) { p.g.rotation.x = -0.05 * ease(t / 0.4); if (p.t > 1.5) p.g.position.y -= dt * 2.4; } continue; }
      if (t < 0) continue;
      const n = p.n, gx = n.x * n.y, gz = n.z * n.y;
      if (t < 0.24) { p.v.x += gx * 11 * dt; p.v.y -= (1 - n.y * n.y) * 11 * dt; p.v.z += gz * 11 * dt; p.w.z -= Math.sign(n.x || 1) * 3.2 * dt; } else { p.v.y -= 9.5 * dt; if (!p.kick) { p.kick = 1; p.v.x += Math.sign(n.x || 1) * -0.2 + p.side * 1.5; p.v.z += 0.35; p.w.x += 1.5; p.w.z += (Math.random() - 0.5) * 1.6; } }
      p.g.position.addScaledVector(p.v, dt); p.g.rotation.x += p.w.x * dt; p.g.rotation.z += p.w.z * dt;
      if (p.g.position.y < 0.24 && p.v.y < 0) { p.g.position.y = 0.24; if (p.v.y < -1.2 && !p.thud) { p.thud = 1; Snd.land(); fx.shake(0.2); fx.smoke(heap.localToWorld(g3.copy(p.g.position)), 7, '#d9bd92', 1.1, 0.4); } p.v.y *= -0.28; p.v.x *= 0.6; p.v.z *= 0.6; p.w.multiplyScalar(0.55); }
      if (p.t > 2.6) p.g.position.y -= dt * 0.9;
    }
    if (pieces.length && pieces[0].t > 3.3) clearPieces();

    pin.visible = pinned && Math.hypot(player.P.x - A.x, player.P.z - A.z) > 2.4; pin.position.set(A.x, 1.62 + Math.sin(time * 3.2) * 0.07, A.z); pin.rotation.y = time * 1.6;
    if (craft) updateCraft(dt);
    else if (!document.hidden) S.stats.time += dt;
  }

  let last = performance.now(), time = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const real = Math.min(0.05, Math.max(0, (now - last) / 1000)), go = paused ? 0 : real; last = now;
    if (slowT > 0) { slowT -= go; if (slowT <= 0) slow = 1; }
    const dt = go * slow * Game.speed; time += go;
    for (let i = 0; i < queue.length; i++) queue[i].t -= dt;
    for (let i = 0; i < queue.length; i++) if (queue[i].t <= 0) { const [q] = queue.splice(i--, 1); q.fn(); }
    step(dt, time, go * Game.speed);
    Sword.auraTime.value = time;
    ui.tickGold(real);

    showGrab(); ui.tick({ aim, auto, bench, craft: !!craft, sure: meltSure, held: held || act === 'charge', inspect: act === 'inspect' });
    world.slots.forEach(({ plank }, i) => { plank.material.emissiveIntensity += ((!bench && aim.use === i ? 0.5 : 0) - plank.material.emissiveIntensity) * Math.min(1, real * 14); });
    const k = 1 - Math.exp(-real * 6.5); let far = 0;
    for (const key in want) { const d = want[key] - ins[key]; far += Math.abs(d); ins[key] += Math.abs(d) < 0.3 ? d : d * k; }
    if (far > 0.001) world.frame(ins);
    world.update(real, time);
    aimCamera(real, fx.update(dt, time)); camera.updateMatrixWorld(); ui.place(toScreen);
    world.renderer.render(scene, camera);
    if (dirty > 0 && (dirty -= real) <= 0) save();
  }

  // ── 입력 ──
  const keys = new Set(), stick = { x: 0, y: 0 }, view = $('view'), touchy = matchMedia('(pointer: coarse)').matches;
  let jump = false, edge = 0;
  const axis = (a, b) => (keys.has(a) ? 1 : 0) - (keys.has(b) ? 1 : 0);
  const letGo = () => { keys.clear(); edge = 0; if (held) { held = false; if (act === 'charge') { grab(); setAct('return'); } } };

  // 마우스를 화면에 묶는다. Esc로 풀린 직후에는 브라우저가 잠시 다시 묶어 주지 않으므로,
  // 묶이지 않은 동안에도 마우스 움직임으로 시점을 돌리고(engaged) 다음 입력 때 다시 청한다
  let locked = false, engaged = false, letting = false, fails = 0, lockedAt = 0, waitTill = 0, pausedAt = 0, escDown = false;
  const looking = () => !bench && !craft && !ui.isOpen();
  function grabMouse() {
    engaged = true; const t = performance.now();
    if (touchy || locked || escDown || !looking() || t < waitTill || fails > 5) return;
    try { view.requestPointerLock()?.catch?.(refused); } catch { refused(); }
  }
  function refused() { const t = performance.now(); if (t > waitTill) { fails++; waitTill = t + 1300; } }
  document.addEventListener('pointerlockerror', refused);
  function freeMouse() { letGo(); if (locked) { letting = true; document.exitPointerLock(); } }
  document.addEventListener('pointerlockchange', () => {
    const t = performance.now(); locked = document.pointerLockElement === view;
    if (locked) { fails = 0; lockedAt = t; if (!looking()) freeMouse(); return; }
    letGo(); if (letting) { letting = false; return; }
    // 우리가 풀지 않았다: Esc를 눌렀거나 창을 벗어났다
    waitTill = t + 1300; if (!looking() || t - lockedAt < 150) return;
    if (act === 'inspect' && document.hasFocus()) endInspect(); else { pause(); pausedAt = t; }
  });
  function showGrab() { const h = touchy || engaged || !looking() || auto; if ($('grab').hidden !== h) $('grab').hidden = h; const c = engaged && looking() ? 'none' : ''; if (view.style.cursor !== c) view.style.cursor = c; }

  // ── 일시정지 ──
  let paused = false;
  const resume = () => { paused = false; if (!bench && !craft) grabMouse(); };
  const reset = () => { S = L.fresh(); begin(); save(); resume(); };
  function pause() { if (ui.isOpen()) return; paused = true; freeMouse(); ui.pauseModal(resume, reset); }
  // Tab은 기록 창을 여닫는다. 다른 창이 떠 있으면 그 창에 Tab이 적힌 버튼이 있을 때만 듣는다
  function record() { if (ui.isOpen()) { ui.hotkey('Tab')?.click(); return; } paused = true; freeMouse(); ui.statsModal(resume, reset); }
  // 맨 앞에 열린 것부터 하나씩 닫고, 닫을 것이 없으면 일시정지
  function escape() {
    if (ui.isOpen()) { if (performance.now() - pausedAt > 250) ui.escape(); return; }
    if (craft && !craft.paid) return quitCraft();
    if (bench && !craft) return leaveBench();
    if (act === 'inspect') return endInspect();
    pause();
  }

  view.addEventListener('pointerdown', (e) => {
    if (e.button) return; e.preventDefault(); Snd.wake(); document.activeElement?.blur?.();
    if (craft) return craftHit();
    if (e.pointerType === 'touch') { finger ??= { id: e.pointerId, x: e.clientX, y: e.clientY }; return; }
    if (!locked && !touchy && !bench) { const first = !engaged; grabMouse(); if (first) return; }
    press();
  });
  let finger = null; // 터치: 빈 곳을 끌면 시점이 돈다
  addEventListener('pointermove', (e) => {
    if (finger?.id === e.pointerId) { if (!auto && !bench) player.look((e.clientX - finger.x) * 0.0062, (e.clientY - finger.y) * 0.0052); finger.x = e.clientX; finger.y = e.clientY; return; }
    if (e.pointerType === 'touch' || auto || bench || craft || ui.isOpen() || !engaged) { edge = 0; return; }
    if (Math.abs(e.movementX) < 400) player.look(e.movementX * 0.0023, e.movementY * 0.0021);
    if (!locked && fails > 1) { const u = e.clientX / innerWidth; edge = u < 0.08 ? -1 : u > 0.92 ? 1 : 0; }
  });
  document.addEventListener('pointerleave', () => { edge = 0; });
  addEventListener('pointerup', (e) => { if (finger?.id === e.pointerId) finger = null; else if (e.pointerType !== 'touch') release(); });
  addEventListener('pointercancel', (e) => { if (finger?.id === e.pointerId) finger = null; });
  addEventListener('blur', () => { escDown = false; letGo(); });
  addEventListener('contextmenu', (e) => { if (e.target.id === 'view' || touchy) e.preventDefault(); });

  // Tab이 게임 밖으로 초점을 옮기지 못하게 어디서든 먼저 받는다 (이름 입력칸에서도)
  addEventListener('keydown', (e) => {
    if (e.code !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault(); e.stopPropagation(); if (e.repeat || $('boot')?.classList.contains('off') === false) return;
    Snd.wake(); record();
  }, true);

  // 단축키는 버튼에 적힌 그대로: 지금 보이는 버튼의 data-key를 찾아 누른다
  addEventListener('keydown', (e) => {
    if (e.target.matches?.('input') || e.ctrlKey || e.metaKey || e.altKey) return;
    Snd.wake();
    if (e.code === 'Escape') { e.preventDefault(); escDown = true; if (!e.repeat) escape(); return; }
    if (engaged && !locked) grabMouse();
    const b = ui.hotkey(e.code);
    if (b) { e.preventDefault(); if (!e.repeat) b.click(); return; }
    if (ui.isOpen()) return;
    if (e.code === 'KeyR') { if (!e.repeat) toggleInspect(); return; }
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat && !bench && !craft) jump = true; return; }
    if (e.code.startsWith('Arrow')) e.preventDefault();
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'Escape') { escDown = false; if (engaged) grabMouse(); } if (e.code === 'Space' && !e.target.matches?.('input')) e.preventDefault(); });

  // 터치 조작: 왼쪽 원판으로 걷고 오른쪽 버튼으로 벤다
  {
    const pad = $('stick'), nub = pad.firstElementChild; let id = null;
    const move = (e) => { const r = pad.getBoundingClientRect(), m = r.width / 2; let x = (e.clientX - r.left - m) / m, y = (e.clientY - r.top - m) / m; const d = Math.max(1, Math.hypot(x, y)); x /= d; y /= d; nub.style.transform = `translate(${x * 55}%, ${y * 55}%)`; const on = Math.hypot(x, y) > 0.18; stick.x = on ? x : 0; stick.y = on ? y : 0; };
    const end = (e) => { if (e.pointerId !== id) return; id = null; stick.x = stick.y = 0; nub.style.transform = ''; };
    pad.addEventListener('pointerdown', (e) => { id = e.pointerId; pad.setPointerCapture(id); Snd.wake(); move(e); });
    pad.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); }); pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
    const hit = $('tHit'); hit.addEventListener('pointerdown', (e) => { hit.setPointerCapture(e.pointerId); Snd.wake(); press(); }); hit.addEventListener('pointerup', release); hit.addEventListener('pointercancel', release);
    $('tJump').addEventListener('pointerdown', () => { jump = true; });
    document.body.classList.toggle('touch', touchy);
  }

  function toggleMute() { S.opts.mute = !S.opts.mute; Snd.setMute(S.opts.mute); if (!S.opts.mute) Snd.click(); save(); }
  addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

  function begin() {
    queue.length = 0; clearPieces(); paused = auto = bench = held = false; meltSure = 0; seenLv = L.levelOf(S.spent); keys.clear();
    ui.set(S); spawn(false); player.place(POST); wield(); layBlade(); hand.position.copy(POSE.away.p); hand.quaternion.copy(POSE.away.q); grab(); setAct('return');
    $('hud').hidden = false; $('panel').hidden = true; Snd.setMute(S.opts.mute); ui.auto(false); refresh(); mark(); layout();
    if (!L.swords(S).length) after(0.8, () => ui.call('모루에서 검을 제작하세요.', '', 2600));
    if (L.owed(S)) after(0.8, perks);
  }
  function start(hot) {
    S = load(hot); cam.t = 1; begin();
    requestAnimationFrame((t) => { last = t; frame(t); $('boot').classList.add('off'); setTimeout(() => $('boot').remove(), 600); });
  }
  const hot = window.claude?.hot;
  hot?.snapshot?.(() => S);
  hot?.ready ? hot.ready(start) : start(hot?.data);
  window.Game = { speed: 1, get S() { return S; }, get act() { return act; }, get actT() { return actT; }, get craft() { return craft; }, get bench() { return bench; }, get auto() { return auto; }, get dummy() { return dummy && !wob.drop; }, get charge() { return charge; }, zone: zoneNow, get paused() { return paused; }, get locked() { return locked; }, hand, aim, player, world, refresh, begin, use, press, release, swingPose, lookPose, POSE };
})();
