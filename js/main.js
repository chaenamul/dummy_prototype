// 게임 진행: 조작, 베기, 썰림 연출, 강화, 제작, 상점, 슬롯머신, 환생, 저장
(function () {
  'use strict';
  if (!window.THREE) return;
  const T = THREE, L = Logic, Snd = FX.Sound, $ = (id) => document.getElementById(id);
  const KEY = 'slaythedummy.save.v1';
  const touchy = matchMedia('(pointer: coarse)').matches; document.body.classList.toggle('touch', touchy); // 모바일 화면인가

  let world;
  try { world = World.create($('view')); } catch (e) { $('bootMsg').textContent = '이 브라우저에서는 3D(WebGL)를 쓸 수 없습니다.'; console.error(e); return; }
  const { scene, camera } = world, fx = FX.create(world);
  Sword.init(world.studio); const spells = Spells.create(world, fx);
  let S = L.fresh();

  // ── 저장 ──
  let dirty = 0;
  const save = () => { dirty = 0; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* 저장이 막힌 환경에서도 놀 수는 있다 */ } };
  const touch = () => { dirty ||= 0.6; };
  function load(hot) { if (hot?.v) return L.revive(hot); try { return L.revive(JSON.parse(localStorage.getItem(KEY))); } catch { return L.fresh(); } }

  // 게임 시간으로 도는 예약 (멈추면 같이 멈춘다)
  const queue = [];
  const after = (t, fn) => queue.push({ t, fn });

  const ui = UI.create(world, { craft: startCraft, enhance: doEnhance, buy, peek: () => layBlade(), use, leave: leaveBench, auto: toggleAuto, mute: toggleMute, option, give, arm, pause, menu: openMenu, inspect: toggleInspect, skills, learn, wipe, go, hold, rebirth, altar: reborn });
  const player = Player.create(world.solid, Snd.step, () => Snd.step(2.4)), crowd = Crowd.create(world, { onLand, onThud, lucky: () => Math.random() < L.perk(S, 'odds'), flood: () => Math.random() < L.modsOf(S).flood, rest: () => L.modsOf(S).again });
  const folk = Folk.create(world, { fx, spells, Snd }); crowd.extra.push(...folk.all); // 상인과 슬롯머신도 맞는다
  function refresh() { ui.refresh(); mark(); kindle(); touch(); }
  const heldSword = (id = S.held) => (id ? { shape: id, lv: L.lvOf(S, id) } : null);

  // ── 손에 든 검 ──
  const hand = new T.Group(), left = new T.Group(); world.rig.add(hand, left); // left: 쌍검의 왼손. 오른손을 거울에 비춘 자세다
  // 손에 든 검은 벽보다 앞에 그려 묻히지 않게 한다. 허수아비를 벨 때는 그대로 파고든다
  const near = (k) => (r) => { r.getContext().depthRange(0, act === 'swing' && aim.foe ? 1 : k); }, front = near(0.05), back = near(1);
  const ahead = (o) => { if (o.isMesh) { o.castShadow = false; o.onBeforeRender = front; o.onAfterRender = back; } };
  let sword = null, twin = null, swordKey = '';
  const scaleOf = (id) => { const f = Sword.FORM[id]; return f.hold || Math.min(0.78, Math.max(0.5, 0.66 - (f.reach - 1) * 0.24)); }; // 긴 검일수록 조금 작게 들어 화면에 담는다
  function wield() {
    const sw = heldSword(), k = sw ? Sword.keyOf(sw) : '';
    if (k === swordKey) return; swordKey = k;
    for (const [g, at] of [[sword, hand], [twin, left]]) if (g) { at.remove(g); Sword.dispose(g); } sword = twin = null; if (!sw) return;
    const make = (at) => { const g = Sword.build(sw); g.scale.setScalar(scaleOf(sw.shape)); g.position.y = -(Sword.FORM[sw.shape].low || 0); at.add(g); g.traverse(ahead); return g; }; sword = make(hand); if (Sword.FORM[sw.shape].pair) twin = make(left);
  }
  const mirror = () => { left.position.set(-hand.position.x, hand.position.y, hand.position.z); left.quaternion.set(hand.quaternion.x, -hand.quaternion.y, -hand.quaternion.z, hand.quaternion.w); };
  // 자세: 손잡이 자리, 칼끝이 향하는 쪽, 날이 향하는 쪽 (x 오른쪽, y 위, -z 앞)
  const X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3(), basisM = new T.Matrix4();
  function aimBlade(q, tip, edge) { Y.copy(tip).normalize(); X.copy(edge).addScaledVector(Y, -edge.dot(Y)).normalize(); return q.setFromRotationMatrix(basisM.makeBasis(X, Y, Z.crossVectors(X, Y))); }
  const V = (a) => new T.Vector3(...a), pose = (p, tip, edge) => ({ p: V(p), q: aimBlade(new T.Quaternion(), V(tip), V(edge)) });
  const POSE = {
    rest: pose([0.4, -0.31, -0.95], [-0.2, 0.86, -0.46], [-0.62, -0.3, -0.72]),
    raise: pose([0.42, -0.14, -0.98], [0.2, 0.95, 0.14], [-0.74, 0.2, -0.62]),
    away: pose([0.5, -1.5, -0.8], [-0.26, 0.86, -0.44], [-0.62, -0.3, -0.72]),
  };
  const mix = (a, b, k) => { hand.position.lerpVectors(a.p, b.p, k); hand.quaternion.slerpQuaternions(a.q, b.q, k); };
  const ease = (k) => 1 - Math.pow(1 - Math.min(1, Math.max(0, k)), 3);
  const from = { p: new T.Vector3().copy(POSE.away.p), q: new T.Quaternion().copy(POSE.away.q) };
  const grab = () => { from.p.copy(hand.position); from.q.copy(hand.quaternion); };

  // ── 공격 동작 ──
  // t는 공격 속도를 뺀 시간(초)이고, 맞는 순간과 전체 길이는 logic.js의 SWORDS를 따른다. 맞든 빗나가든 언제나 같은 동작이다
  const CUT = 0.72, AHEAD = V([0, 0, -1]), tipV = new T.Vector3(), edgeV = new T.Vector3(), side3 = new T.Vector3(), endQ = new T.Quaternion(), smooth = (k) => k * k * (3 - 2 * k), unit = (k) => Math.min(1, Math.max(0, k)), part = (t, a, b) => unit((t - a) / (b - a));
  // 날을 앞세워 한 평면을 훑는 길. 그 평면이 눈을 지나면 칼빛이 실처럼 얇게 보이므로 손을 조금 비켜 둔다. [평면이 기운 쪽, 칼끝이 도는 각도의 처음과 끝, 손이 지나는 세 점]
  const ARC = {
    fall: [[Math.cos(CUT), Math.sin(CUT)], 1.6, -1.35, POSE.raise.p, V([0.32, -0.08, -1.14]), V([-0.12, -0.44, -0.98])], // 오른쪽 위 → 왼쪽 아래
    back: [[-Math.cos(CUT), Math.sin(CUT)], 1.5, -1.3, V([-0.36, -0.02, -1.02]), V([-0.2, -0.12, -1.14]), V([0.24, -0.5, -0.98])], // 왼쪽 위 → 오른쪽 아래
    down: [[0, 1], 2.3, -0.2, V([0.26, 0.2, -0.82]), V([0.26, 0.2, -1.2]), V([0.22, -0.36, -1.05])], // 머리 위 → 땅
    flat: [[0.99, 0.12], 1.95, -1.85, V([0.46, -0.32, -0.8]), V([0.12, -0.34, -1.2]), V([-0.42, -0.4, -0.82])], // 오른쪽 → 왼쪽
    flatBack: [[-0.99, 0.12], 1.85, -1.85, V([-0.38, -0.32, -0.86]), V([0, -0.34, -1.2]), V([0.48, -0.38, -0.8])], // 왼쪽 → 오른쪽
    level: [[0.97, 0.24], 1.25, -1.5, V([0.48, -0.12, -0.92]), V([0.32, -0.2, -1.18]), V([-0.08, -0.42, -0.94])], // 쌍검: 바깥쪽 위 → 안쪽 아래. 거의 가로로 눕힌다
    lift: [[0.97, -0.24], 1.2, -1.5, V([0.5, -0.36, -0.94]), V([0.34, -0.36, -1.18]), V([-0.08, -0.2, -0.96])], // 쌍검: 바깥쪽 아래 → 안쪽 위
    rise: [[0.42, -0.9], 1.25, -1.7, V([0.4, -0.42, -0.86]), V([0.36, -0.28, -1.24]), V([0.14, 0.14, -0.96])], // 땅 → 왼쪽 위
  };
  let cutting = false; // 지금 날을 앞세워 훑는 중인가. 그동안에만 칼이 지나간 자취가 남는다
  function sweep(arc, k) { cutting = k > 0 && k < 1;
    const [[x, y], a0, a1, p0, p1, p2] = ARC[arc], a = a0 + (a1 - a0) * k, u = 1 - k; side3.set(x, y, 0);
    tipV.copy(AHEAD).multiplyScalar(Math.cos(a)).addScaledVector(side3, Math.sin(a)); edgeV.copy(AHEAD).multiplyScalar(Math.sin(a)).addScaledVector(side3, -Math.cos(a));
    hand.position.set(0, 0, 0).addScaledVector(p0, u * u).addScaledVector(p1, 2 * u * k).addScaledVector(p2, k * k); aimBlade(hand.quaternion, tipV, edgeV);
  }
  const topOf = (arc) => { sweep(arc, 0); return { p: hand.position.clone(), q: hand.quaternion.clone() }; };
  const TOP = Object.fromEntries(Object.keys(ARC).map((a) => [a, topOf(a)])); TOP.fall = POSE.raise; POSE.left = TOP.back; POSE.over = TOP.down;
  Object.assign(POSE, {
    aim: pose([0.44, -0.2, -0.62], [-0.2, 0.09, -0.98], [0, -1, -0.09]), thrust: pose([0.2, -0.2, -0.92], [-0.17, 0.16, -1], [0, -1, -0.16]), thrustIn: pose([0.17, -0.17, -1.08], [-0.15, 0.13, -1], [0, -1, -0.13]),
    cocked: pose([0.44, 0.06, -0.62], [0.3, 0.86, 0.42], [-0.6, 0.3, -0.74]), flung: pose([0.06, -0.12, -1.12], [-0.12, 0.05, -1], [0, -1, -0.05]), // 던지기
    sky: pose([0.13, 0.2, -1.02], [-0.02, 1, -0.1], [-0.9, 0, -0.4]), high: pose([0.17, 0.05, -0.98], [0.02, 1, -0.06], [-0.9, 0, -0.4]), point: pose([0.24, -0.16, -0.98], [-0.1, 0.52, -0.86], [0, -0.86, -0.52]), offRight: pose([0.95, -0.36, -0.7], [0.9, 0.3, -0.2], [0, 0.3, -0.9]), // 하늘로 든다, 하늘을 가리킨다, 화면 오른쪽 밖
  });
  const toward = (b, k) => { hand.position.lerp(b.p, k); hand.quaternion.slerp(b.q, k); };
  let chain = 0; // 이어서 때리는 중이면 1: 거둘 때 쉬는 자세가 아니라 다음 칼을 시작할 자세로 간다
  function recover(k, dip = 0.12, next = POSE.raise) { const m = smooth(k); toward(POSE.rest, m * (1 - chain)); if (chain) toward(next, m * chain); hand.position.y -= dip * (1 - chain) * Math.sin(m * Math.PI); }
  // 여러 번 이어 벤다. list: [[날이 지나는 길, 앞을 지나는 순간, 훑는 시간], …]. stay: 다 베고 그대로 버티는 시간
  function flow(t, time, list, { stay = 0.03, dip = 0.1, next } = {}) {
    const i = list.findIndex(([, at, d]) => t < at + d / 2); if (i < 0) { const [arc, at, d] = list[list.length - 1], end = at + d / 2 + stay; sweep(arc, 1); return recover(part(t, end, Math.max(end + 0.12, time)), dip, next); }
    const [arc, at, d] = list[i], a = at - d / 2;
    if (t < a) { if (!i) return mix(from, TOP[arc], smooth(unit(t / Math.max(0.05, a)))); const [was, w, e] = list[i - 1]; sweep(was, 1); return toward(TOP[arc], smooth(part(t, w + e / 2, a))); }
    const k = smooth(part(t, a, a + d)); sweep(arc, k); if (arc === 'fall' && k < 0.4) { endQ.copy(hand.quaternion); hand.quaternion.slerpQuaternions(POSE.raise.q, endQ, smooth(k / 0.4)); }
  }
  const beats = ({ hit, step, count }, arcs, d) => Array.from({ length: count }, (_, i) => [arcs[i % arcs.length], hit + i * step, d]);
  const MOVE = {
    // 베기: 오른쪽 위에서 왼쪽 아래로 벤다. 이어서 때리면 다음 칼은 왼쪽 위에서 오른쪽 아래로, 좌우로 오간다(back)
    slash(t, { time, hit }, back) { const D = Math.min(0.24, hit * 1.1); flow(t, time, [[back ? 'back' : 'fall', hit, D]], { stay: D * 0.1, dip: 0.12, next: back ? POSE.raise : POSE.left }); },
    wide(t, { time, hit }, back) { flow(t, time, [[back ? 'flatBack' : 'flat', hit, Math.min(0.3, hit * 0.9)]], { next: back ? TOP.flat : TOP.flatBack }); }, // 옆으로 크게 쓸어 벤다. 이어서 때리면 좌우로 오간다
    wides(t, mv) { flow(t, mv.time, beats(mv, ['flat', 'flatBack'], Math.min(0.24, mv.step * 0.7))); },
    chop(t, { time, hit }) { flow(t, time, [['down', hit, 0.16]], { stay: 0.06 }); },
    cross(t, { time, hit }, back) { flow(t, time, [[back ? 'lift' : 'level', hit, 0.2]], { stay: 0.03, dip: 0.08, next: back ? TOP.level : TOP.lift }); }, // 이어서 때리면 내려 베기와 올려 베기를 오간다
    scoop(t, { time, hit }) { flow(t, time, [['rise', hit, 0.24]], { stay: 0.12 }); }, // 땅을 긁어 올린다
    spin(t, { time, hit }) { const D = 0.2; if (t < hit + D / 2) return flow(t, time, [['flat', hit, D]]); mix(POSE.offRight, POSE.rest, smooth(part(t, hit + D / 2 + 0.06, time))); }, // 왼쪽으로 사라진 날이 한 바퀴 돌아 오른쪽에서 돌아온다
    mill(t, mv) { const D = mv.step * 0.62, i = Math.min(mv.count - 1, Math.max(0, Math.floor((t - mv.hit + mv.step / 2) / mv.step))), at = mv.hit + i * mv.step; if (t > at + D / 2 && i === mv.count - 1) return mix(POSE.offRight, POSE.rest, smooth(part(t, at + D / 2 + 0.04, mv.time))); if (!i && t < at - D / 2) return mix(from, TOP.flat, smooth(part(t, 0, at - D / 2))); sweep('flat', smooth(part(t, at - D / 2, at + D / 2))); }, // 풍차: 같은 쪽으로 거듭 돈다
    jab(t, { time, hit }) { if (t < hit - 0.04) return mix(from, POSE.aim, smooth(part(t, 0, hit - 0.05))); if (t < hit + 0.07) return mix(POSE.aim, POSE.thrust, ease((t - hit + 0.04) / 0.07)); mix(POSE.thrust, POSE.thrust, 1); recover(part(t, hit + 0.07, time), 0.05, TOP.flat); }, // 짧게 찌른다. 이어서 때리면 옆으로 벨 자세로 간다
    saw(t, { time, hit, step, count }) { if (t < hit - 0.06) return mix(from, POSE.aim, smooth(part(t, 0, hit - 0.07))); const end = hit + (count - 1) * step + 0.05; mix(POSE.aim, POSE.thrustIn, ease((t - hit + 0.06) / 0.07)); if (t < end) hand.position.z += 0.17 * Math.sin(((t - hit) / step) * Math.PI) ** 2; else recover(part(t, end, time), 0.05); }, // 박아 넣고 밀고 당긴다. 끝까지 밀어 넣는 순간마다 맞는다
    throw(t, { time, hit }) { if (t < hit - 0.07) return mix(from, POSE.cocked, smooth(part(t, 0, hit - 0.08))); if (t < hit + 0.12) return mix(POSE.cocked, POSE.flung, ease((t - hit + 0.07) / 0.1)); if (hit_().gone && t > hit + 0.2) { hit_().gone = false; if (sword) sword.visible = true; } mix(POSE.away, POSE.rest, smooth(part(t, hit + 0.2, Math.min(time, hit + 0.55)))); }, // 던지고 새 검을 꺼내 든다
    raise(t, { time, hit }) { if (t < hit) { mix(from, POSE.high, smooth(part(t, 0, Math.max(0.2, hit * 0.6)))); hand.position.x += Math.sin(t * 52) * 0.004 * part(t, hit * 0.6, hit); return; } mix(POSE.high, POSE.thrust, ease((t - hit) / 0.1)); if (t > hit + 0.24) recover(part(t, hit + 0.24, time), 0.05); }, // 하늘로 들었다가 앞으로 뻗는다
    point(t, { time, hit }) { mix(from, POSE.point, ease(t / 0.2)); if (t > hit) { hand.position.y -= 0.12 * ease((t - hit) / 0.12); if (t > hit + 0.3) recover(part(t, hit + 0.3, time), 0.05); } }, // 가리킨다
    cast(t, { time, hit }) { mix(from, POSE.high, ease(t / Math.max(0.1, hit - 0.06))); if (t > hit - 0.04) mix(POSE.high, POSE.flung, ease((t - hit + 0.04) / 0.12)); const end = time - 0.24; if (t > end) recover(part(t, end, time), 0.05); }, // 비수를 풀어 놓고 가리키고 있는다
    trace(t, { time, hit }) { const e = hit - 0.18, n = [['fall', e * 0.28, 0.2], ['back', e * 0.62, 0.2], ['fall', e, 0.22]]; flow(t, time, n, { stay: 0.3 }); }, // 별자리를 긋는다
    rend(t, { time, hit, step }) { const at = hit - 0.16; if (t < at + 0.12) return flow(t, 9, [['fall', at, 0.18]], { stay: 1 }); const end = hit + step * 4; mix({ p: LOWP, q: LOWQ }, POSE.point, smooth(part(t, at + 0.12, at + 0.32))); hand.position.x += Math.sin(t * 46) * 0.004; if (t > end) recover(part(t, end, time), 0.05); }, // 긋고, 열린 틈을 겨누고 버틴다
    hook(t, { time, hit }) { flow(t, time, [['flatBack', 0.15, 0.18], ['flat', hit, 0.22]]); }, // 갈고리를 걸듯 밖으로 휘둘렀다가 되돌아 벤다
    fan(t, { time, hit }) { flow(t, time, [['rise', 0.24, 0.22], ['flatBack', hit, 0.2]]); }, // 아래에서 위로 부친 뒤 되받아 부친다
    gather(t, { time, hit }) { flow(t, time, [['flat', hit, 0.3]]); if (t < hit - 0.15) hand.position.x += Math.sin(t * 58) * 0.004 * part(t, 0.15, hit - 0.15); }, // 칼을 젖혀 들고 조각이 모이기를 기다린다
    // 하늘 높이 치켜든다: 아래에서 천천히 끝까지 올려 버티다가 땅까지 내리친다
    call(t, { time, hit }) { const go = hit - 0.17; if (t < go) { mix(from, POSE.sky, smooth(part(t, 0, go * 0.62))); const hold = part(t, go * 0.62, go); hand.position.y += 0.05 * hold; hand.position.x += Math.sin(t * 57) * 0.004 * hold; return; } if (t < go + 0.06) return mix(POSE.sky, TOP.down, part(t, go, go + 0.06)); sweep('down', Math.pow(part(t, go + 0.06, go + 0.2), 1.5)); const up = hit + (time - hit) * 0.55; if (t > up) recover(part(t, up, time), 0.05); },
    // 연속 베기: 눈 깜짝할 새 좌우로 번갈아 긋고, 칼을 멈춘 채 기다렸다가 거둔다
    saber(t, { time, hit, count: hits, step }) {
      if (t < 0.06) return mix(from, POSE.raise, ease(t / 0.06));
      const i = Math.min(hits - 1, Math.floor((t - 0.06) / step)), u = t - 0.06 - i * step, last = i === hits - 1, cut = step * 0.7; // cut: 한 번 긋는 시간. 나머지는 다음 칼로 넘어가는 시간
      sweep(i % 2 ? 'back' : 'fall', smooth(part(u, 0, cut)));
      if (!last && u > cut) toward(i % 2 ? POSE.raise : POSE.left, smooth(part(u, cut, step)));
      if (last && t > hit + 0.06) recover(part(t, hit + 0.06, time), 0.05);
    },
    // 내려찍기: 머리 위로 천천히 들어 올려 버티다가 땅까지 내리꽂고, 한참 뒤에야 뽑아 든다
    slam(t, { time, hit }) {
      const go = hit - 0.15, up = hit + (time - hit) * 0.8;
      if (t < go) { mix(from, POSE.over, smooth(part(t, 0, go * 0.72))); const hold = part(t, go * 0.72, go); hand.position.y += 0.03 * hold; hand.position.x += Math.sin(t * 60) * 0.003 * hold; return; }
      sweep('down', Math.pow(part(t, go, go + 0.17), 1.6)); const s = t - go - 0.17;
      if (s > 0) hand.position.y += 0.02 * Math.exp(-s * 9) * Math.sin(s * 40); if (t > up) recover(part(t, up, time), 0.04);
    },
    // 찌르기: 허리 옆에 겨눴다가 팔을 끝까지 뻗는다
    thrust(t, { time, hit }) {
      if (t < hit - 0.07) return mix(from, POSE.aim, smooth(part(t, 0, hit - 0.13)));
      if (t < hit) return mix(POSE.aim, POSE.thrust, Math.pow(part(t, hit - 0.07, hit), 1.4));
      mix(POSE.thrust, POSE.thrustIn, ease((t - hit) / 0.08)); if (t > hit + 0.2) recover(part(t, hit + 0.2, time), 0.05);
    },
  };
  sweep('fall', 1); const LOWP = hand.position.clone(), LOWQ = hand.quaternion.clone(), hit_ = () => hit || {};

  // 살펴보기: 앞면을 비춰 보고, 손목을 돌려 뒷면을 보고, 눈앞에 겨눠 날을 훑은 뒤 한 바퀴 돌려 잡는다
  const SHOW = [[0.4, -0.34, -1.3], [-0.8, 0.6, -0.12], [-0.6, -0.8, 0]], DRIFT = [[0.36, -0.3, -1.24], [-0.86, 0.5, -0.06], [-0.5, -0.86, 0.14]], SIGHT = [[0.13, -0.17, -0.5], [-0.07, 0.1, -1], [0, 1, 0.1]];
  const look = (t, [p, tip, edge], roll = 0, spin = 0) => ({ t, ...pose(p, tip, edge), roll, spin });
  const LOOK = [{ t: 0, ...from, roll: 0, spin: 0 }, look(0.5, SHOW), look(1.5, DRIFT, 0.25), look(1.95, SHOW, Math.PI), look(2.95, DRIFT, Math.PI + 0.25), look(3.45, SIGHT, Math.PI), look(4.25, SIGHT, Math.PI + 0.12), look(4.95, SHOW, Math.PI * 2, -Math.PI * 2)];
  const rollQ = new T.Quaternion(), AX_Y = V([0, 1, 0]), AX_Z = V([0, 0, 1]), sizeOf = (id) => { const f = Sword.FORM[id]; return Math.max(0.7, ((f.reach + f.grip * 0.5) * scaleOf(id)) / 0.74); }; // 긴 검은 멀리 두고 본다
  function lookPose(t) {
    let i = 0; while (i < LOOK.length - 2 && t >= LOOK[i + 1].t) i++;
    const a = LOOK[i], b = LOOK[i + 1], k = smooth(unit((t - a.t) / (b.t - a.t))), over = Math.max(0, t - b.t), z = sizeOf(S.held);
    hand.position.lerpVectors(a.p, b.p, k).multiplyScalar(i ? z : 1 + (z - 1) * k); hand.quaternion.slerpQuaternions(a.q, b.q, k);
    if (world.view.w <= 860 && world.view.h > world.view.w) hand.position.y -= hand.position.z * 0.3 * (i ? 1 : k); // 세로 화면은 정보창이 아래에 깔리므로 그 위로 든다
    hand.quaternion.multiply(rollQ.setFromAxisAngle(AX_Z, a.spin + (b.spin - a.spin) * k)).multiply(rollQ.setFromAxisAngle(AX_Y, a.roll + (b.roll - a.roll) * k + 0.4 * Math.sin(over * 0.9)));
  }
  function toggleInspect() {
    if (act === 'inspect') return endInspect();
    if (bench || craft || ui.isOpen()) return;
    if (!S.held) return ui.call('검이 필요합니다.', '', 900);
    if (auto) stopAuto();
    if (act !== 'idle' && act !== 'return') return;
    grab(); setAct('inspect'); Snd.hang(); for (const t of [1.5, 4.3]) after(t, () => { if (act === 'inspect' && Math.abs(actT - t) < 0.1) Snd.whirl(); });
  }
  function endInspect() { if (act === 'inspect') { grab(); setAct('return'); } }

  let pull = 0;
  // 좁은 화면에서는 손을 가운데로 당겨 검이 화면에 남게 한다
  const reach = () => Math.min(1, Math.max(0.55, (world.view.w - world.view.left) / Math.max(1, world.view.h - world.view.bottom) / 1.15));

  // ── 허수아비 ── 도전용은 원점에 하나, 연습용은 crowd가 마당에 여럿 세운다
  const CS = 0.72; // 모루 위에 놓인 검의 크기
  let dummy = null, pieces = []; // dummy: 도전용, pieces: 도전용과 슬롯머신의 잘린 조각들
  const wob = { x: 0, z: 0, vx: 0, vz: 0, y: 0, vy: 0, drop: false, q: new T.Quaternion(), r: new T.Quaternion() };

  function spawn(drop) {
    if (dummy) { scene.remove(dummy.root); Dummy.dispose(dummy.root); }
    dummy = Dummy.make(Dummy.model(S.stage, 2, true)); scene.add(dummy.root);
    Object.assign(wob, { x: 0, z: 0, vx: 0, vz: 0, y: drop ? 4.2 : 0, vy: 0, drop });
    dummy.root.position.y = wob.y; ui.foe();
    world.setTier(S.stage - 1, !drop); world.tie(!drop);
  }
  function clearPieces(all) { pieces = pieces.filter((p) => { if (!all && p.t <= Crowd.LIFE) return true; const heap = p.g.parent; heap.remove(p.g); Dummy.dispose(p.g); if (!heap.children.length) scene.remove(heap); return false; }); }
  const felt = (k, x = 0, z = 0) => k * Math.max(0.12, 1 - Math.hypot(player.P.x - x, player.P.z - z) / 11); // 먼 데서 떨어진 것은 약하게 울린다
  // 연습용이 떨어져 선다. 한꺼번에 여럿이면 가까운 것 몇만 소리와 먼지를 낸다
  const crowdT = {}; const few = (kind, max) => { const c = (crowdT[kind] ||= { t: -9, n: 0 }); if (time - c.t > 0.25) c.n = 0; c.t = time; return c.n++ < max; };
  function onLand(d) { if (!few('land', 9)) return; const k = felt(1, d.x, d.z); Snd.thump((0.45 + 0.55 * k) / Math.pow(crowdT.land.n, 0.4), Math.random() * 0.03); fx.shake(0.12 * k); fx.smoke(g3.set(d.x, 0.08, d.z), 3, '#d9bd92', 1.1, 0.34); }
  let thudT = -9;
  function onThud(at, k) { if (time - thudT < 0.07) return; thudT = time; Snd.land(felt(0.45, at.x, at.z)); fx.shake(felt(k * 0.5, at.x, at.z)); fx.smoke(at, 3, '#d9bd92', 0.9, 0.35); }

  // ── 공격 ──
  let act = 'idle', actT = 0, auto = false, slow = 1, slowT = 0;
  const moveOf = (id) => { const mv = L.SWORD[id].move; return { ...mv, count: mv.hits.reduce((n, h) => n + h.n, 0) }; };
  const setAct = (a) => { act = a; actT = 0; if (sword && a !== 'swing') sword.visible = true; };
  const idle = () => { setAct('idle'); grab(); };

  // 누르고 있으면 계속 공격한다. 동작 중에 누른 것은 잠깐 기억했다가 끝나자마자 이어 간다
  let down = false, queued = false, queuedT = 0, hit = null, stroke = { t: -9, back: true }; // hit: 지금 하고 있는 공격, stroke: 막 끝난 베기
  // 동작이 어디까지 갔는가. 공격 속도만큼 빨리 흐르고, steady인 공격은 맞은 뒤부터 원래 빠르기로 흐른다
  const progress = (h) => (h.mv.steady && actT > h.mv.hit * h.k ? h.mv.hit + actT - h.mv.hit * h.k : actT / h.k);
  // 연속 베기: 다 긋고 조금 지날 때까지 걷지도 돌아보지도 떨어지지도 않는다. 검흔이 터지기 전에 풀린다
  const rooted = () => act === 'swing' && (hit.stuck || (hit.root && progress(hit) < hit.mv.hit - hit.mv.free)); // stuck: 돌진하거나 순간이동하는 동안
  function press() {
    if (ui.isOpen() || craft || bench) return;
    if (!S.held) return ui.call('검이 필요합니다.', '', 900);
    down = queued = true; queuedT = touchy ? 2.5 : 0.3; // 모바일은 걸어가서 때릴 때까지 기억한다
  }
  function release() { down = false; }
  const letDown = () => { down = queued = false; };
  function nextAttack(dt) {
    if (queued && (queuedT -= dt) <= 0) queued = false;
    if (!(act === 'idle' || act === 'return' || (act === 'inspect' && queued)) || bench || craft || ui.isOpen() || !S.held) return;
    if (touchy && !aim.foe) return; // 모바일은 범위 안에 허수아비가 들어올 때까지 다가간다
    if (queued || down || auto) swing();
  }
  const blows = []; // 아직 끝나지 않은 공격들. 날아간 검기처럼 뒤늦게 닿는 것이 있어 여럿일 수 있다
  function swing() {
    const id = S.held, m = L.modsOf(S), mv = moveOf(id), plan = strikes.PLAN[id], again = stroke.id === id, turn = mv.turns && again && time - stroke.t < 1.2 ? 1 - stroke.turn : 0, style = plan.moves ? plan.moves[turn] : plan.move, color = Sword.glowColor(L.lvOf(S, id)) || plan.hue || Forms.LOOKS[Sword.FORM[id].look]?.glow || '#fff3d0';
    queued = false; grab(); setAct('swing'); if (mv.turns) { mv.area = mv.areas[turn]; mv.count = 1; }
    // turn: 번갈아 하는 공격의 몇 번째 차례인가, on: [초, 할 일]들, at: 휘두른 자리, back: 이어서 때려 반대쪽으로 벨 차례, open: 아직 닿지 않은 것의 수, nth: 도전용에 몇 번 맞혔는가, look: 칼이 닿을 때의 시선(이걸로 어디가 썰릴지 정한다)
    hit = { was: 0, id, style, turn, plan, mv, beats: mv.count, k: m.time, color, sound: plan.sound || id, on: [], at: { ...player.P }, blow: L.swing(S), root: plan.move === 'saber', born: time, back: !mv.turns && OFTEN[plan.move] && again && time - stroke.t < 0.3 && !stroke.back, seen: 0, open: 0, nth: 0, touched: false, lock: null, look: gaze() };
    if (hit.root) player.stop();
    if (hit.root) saberCut(hit); else plan.run(hit);
    hit.on.sort((a, b) => a[0] - b[0]); blows.push(hit);
  }
  const OFTEN = { slash: 1, wide: 1, jab: 1, cross: 1 }; // 이어서 때리면 좌우나 위아래로 오가는 동작
  // 칼이 지나간 자취. 날의 끝과 그 아래 한 점의 자리를 적는다. 0은 오른손, 1은 쌍검의 왼손
  const SWEEPS = new Set(['slash', 'wide', 'wides', 'chop', 'cross', 'scoop', 'spin', 'mill', 'saber', 'slam', 'trace', 'rend', 'hook', 'fan', 'gather', 'call']), trails = [fx.trail(), fx.trail()], tips = {}, tipA = new T.Vector3(), tipB = new T.Vector3();
  for (const { mesh } of trails) { mesh.onBeforeRender = (r) => r.getContext().depthRange(0, 0.05); mesh.onAfterRender = back; }
  function tipOf(id) { // 칼날에서 가장 높은 점과, 거기서 칼날 길이의 8할을 내려온 가운데 점
    if (tips[id]) return tips[id]; const a = Sword.bladeOf(id).attributes.position, b = new T.Vector3(), v = new T.Vector3(); let low = Infinity; b.y = -Infinity; for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); low = Math.min(low, v.y); if (v.y > b.y) b.copy(v); }
    const y = b.y - (b.y - low) * 0.8; let x = 0, n = 0; for (let i = 0; i < a.count; i++) if (Math.abs(a.getY(i) - y) < (b.y - low) * 0.12) { x += a.getX(i); n++; } return (tips[id] = [new T.Vector3(n ? x / n : 0, y, 0), b]);
  }
  function trace(i, hold, color, ago) {
    if (!cutting) return trails[i].lift(); const g = i ? twin : sword, [a, b] = tipOf(S.held), dx = -hold.position.x * (1 - reach());
    for (const [p, out] of [[a, tipA], [b, tipB]]) { out.copy(p).multiplyScalar(g.scale.x); out.y += g.position.y; out.applyQuaternion(hold.quaternion).add(hold.position); out.x += dx; } trails[i].push(tipA, tipB, color, ago);
  }
  // 하고 있는 공격의 자세를 잡고, 때가 된 일을 차례로 한다
  const gaze = () => Crowd.gaze(player.P, player.EYE);
  function playSwing(dt) {
    const h = hit, t = progress(h), u = Math.min(t, h.mv.time); chain += ((OFTEN[h.style] && (down || auto || queued) ? 1 : 0) - chain) * (1 - Math.exp(-dt * 20));
    if (!h.lock && h.seen <= h.mv.hit + (h.beats - 1) * (h.mv.step || 0)) h.look = gaze(); h.seen = t; // 마지막 타가 닿을 때까지 시선을 따른다. 뒤늦게 닿는 것은 그때 겨눈 높이를 쓴다
    // 한 프레임에 칼이 크게 움직이므로 그 사이를 잘게 나눠 자취를 남긴다
    if (SWEEPS.has(h.style) && sword?.visible) { const n = Math.min(14, Math.ceil((u - h.was) / 0.007)); for (let i = 1; i <= n; i++) { const w = h.was + ((u - h.was) * i) / n, ago = ((n - i) / n) * dt; if (twin) { cutting = false; MOVE[h.style](Math.max(0, w - h.mv.step), h.mv, h.back); mirror(); trace(1, left, h.color, ago); } cutting = false; MOVE[h.style](w, h.mv, h.back); trace(0, hand, h.color, ago); } h.was = u; }
    if (twin) { MOVE[h.style](Math.max(0, u - h.mv.step), h.mv, h.back); mirror(); } MOVE[h.style](u, h.mv, h.back); while (h.on.length && t >= h.on[0][0]) h.on.shift()[1]();
    if (t >= h.mv.time) { if (OFTEN[h.style]) stroke = { id: h.id, t: time, back: h.back, turn: h.turn }; if (sword) sword.visible = true; idle(); }
  }
  // 모든 타가 끝난 공격을 거둔다. 썰지 못한 도전용은 이때 전부 회복한다
  function closeBlows() {
    for (let i = blows.length - 1; i >= 0; i--) { const h = blows[i]; if (h.open || (h.on.length && h === hit && act === 'swing')) continue; blows.splice(i, 1); if (h.touched && !h.blow.over) after(0.1, healFoe); }
  }
  // 연속 베기: 그은 자리에 검흔이 남고, 다 그은 뒤 하나씩 연달아 터진다
  function saberCut(h) {
    const { mv, color } = h, last = mv.count - 1; for (let i = 0; i <= last; i++) { const s = i % 2 ? -1 : 1; h.on.push([0.07 + i * mv.step, () => Snd.swing('saber')], [0.1 + i * mv.step, () => scar(i, color)]); }
    for (let i = 0; i <= last; i++) h.on.push([mv.hit + i * 0.08, () => { const t = h.lock; if (!t.farm.length && !t.foe) return i ? 0 : miss(); deal(h, i, { farm: t.farm.filter((d) => d.up), foe: t.foe && !!dummy }, { way: i % 2 ? -1 : 1 }); t.marks.forEach((_, k) => fx.scarBurst(k * 4 + i)); }]);
  }
  // 연속 베기의 검흔: 처음 그을 때 범위 안에 있던 것들에 먼저 남고, 데미지는 나중에 하나씩 연달아 들어간다. 여럿이면 모두를 지나는 긴 검흔이 남는다
  const scarAngle = (i, tilt = CUT) => (i % 2 ? Math.PI - tilt : tilt) + [0, -0.35, 0.3][(i >> 1) % 3] * (i % 2 ? -1 : 1) * (tilt / CUT);
  const faceOf = (x, z) => Math.atan2(player.P.x - x, player.P.z - z), front3 = (x, y, z, face, u = 0) => new T.Vector3(x + Math.sin(face) * 0.3 + Math.cos(face) * u, y, z + Math.cos(face) * 0.3 - Math.sin(face) * u); // 벤 사람 쪽 겉면의 한 점. u: 오른쪽으로
  // x, z에 선 것의 어디가 맞았는가. at: 던진 것이 박힌 자리, 또는 그것을 지나간 높이와 기울기를 돌려주는 함수. 없으면 시선이 닿은 곳이다. 등 뒤에서 본 자리는 좌우가 뒤집힌다
  function spotOn(h, x, z, size, at) { const face = faceOf(x, z), s = Crowd.aimAt(h.look, x, z, size); if (typeof at === 'function') { const p = at(x, z, size); return { ...s, u: 0, a: p.a, y: Math.min(1.85 * size, Math.max(0.3 * size, p.y)), direct: true, ride: true }; } if (at) return { ...s, y: at.y, u: Math.max(-0.4, Math.min(0.4, (at.x - x) * Math.cos(face) - (at.z - z) * Math.sin(face))), direct: true }; s.u *= Math.cos(h.look.yaw - face); return s; }
  function scar(i, color) {
    if (!hit.lock) { const t = strikes.targets(hit.mv.area); hit.lock = t; hit.look = gaze(); const l = [...(t.foe ? [{ x: 0, z: 0 }] : []), ...t.farm], P = player.P, c = Math.cos(P.yaw), s = Math.sin(P.yaw);
      if (l.length < 2) t.marks = l.map((d) => { const face = faceOf(d.x, d.z); const s = spotOn(hit, d.x, d.z, d.x || d.z ? crowd.size : dummy.size); return { at: front3(d.x, s.y, d.z, face, s.u), face }; });
      else { const us = l.map((d) => (d.x - P.x) * c - (d.z - P.z) * s), lo = Math.min(...us), hi = Math.max(...us), u = (lo + hi) / 2, w = Math.max(0.9, Math.min(...l.map((d) => -(d.x - P.x) * s - (d.z - P.z) * c)) - 0.3); const y = l.map((d) => spotOn(hit, d.x, d.z, crowd.size)).reduce((a, b) => (b.off < a.off ? b : a)).y; t.marks = [{ at: new T.Vector3(P.x + u * c - w * s, y, P.z - u * s - w * c), face: P.yaw, tilt: Math.atan(0.36 / Math.max(0.42, (hi - lo) / 2)), wide: hi - lo + 1.75 }]; } }
    hit.lock.marks.forEach(({ at, face, tilt, wide }, k) => { fx.setFace(face); fx.scar(at, scarAngle(i, tilt), color, k * 4 + i, wide); }); if (hit.lock.marks.length) Snd.scar();
  }

  // ── 조준과 범위 ──
  // foe: 지금 휘두르면 맞는 허수아비가 있는가, duel: 도전용을 마주 보고 있는가, use: F로 쓸 수 있는 것('anvil', 'shop', 'altar'), key: 가리키는 키패드 버튼(판의 빈 곳이면 ''), look: 화면 위에 이름과 체력을 띄울 허수아비('duel' 도전용)
  const scr = new T.Vector3(), aim = { foe: false, duel: false, use: null, key: null, look: null };
  const A = world.anvil, { anvil: ANVIL, merchant: STALL, altar: ALTAR } = world.reachable;
  // 모루 쪽 시선: 대장간 안쪽 좌표로 옮긴다. 방향도 같은 비율로 줄어서 닿는 거리는 그대로 나온다
  const inner = { o: new T.Vector3(), d: new T.Vector3() }, lookIn = ({ o, d }) => { world.forge.worldToLocal(inner.d.copy(o).add(d)); world.forge.worldToLocal(inner.o.copy(o)); inner.d.sub(inner.o); };
  // 모루 앞에 선 사람 기준의 자리: 오른쪽 x, 위 y, 몸 쪽 z
  const UP = new T.Vector3(0, 1, 0), turned = (v) => v.applyAxisAngle(UP, world.turn), by = (x, y, z, out = new T.Vector3()) => turned(out.set(x, y, z)).add(A);
  const FACING = { type: 'arc', r: 5, deg: 60 }, foeUp = () => !!dummy && !wob.drop;
  // 시선에 가장 먼저 닿는 허수아비. 시선이 잠깐 벗어나거나 보던 것이 막 썰렸으면 조금 더 붙들어서 체력바가 깜빡이지 않게 한다
  const SEE = 5.5; let seenAt = -9;
  function lookedAt() {
    if (aim.duel) return 'duel'; let best = null, near = SEE;
    for (const d of crowd.all()) { if (!crowd.standing(d)) continue; const w = d.npc ? 0.75 : 0.42, r = player.hit([d.x - w, 0, d.z - w, d.x + w, 2.5, d.z + w]); if (r < near) { near = r; best = d; } }
    const was = aim.look, fell = was && was !== 'duel' && !was.up;
    if (was && was !== 'duel' && (fell ? time - seenAt < 0.4 : !best && time - seenAt < 0.25)) return was;
    seenAt = time; return best;
  }
  function takeAim() {
    aim.foe = !!S.held && strikes.reaches(S.held); aim.duel = !!dummy && L.inArea(FACING, player.P, 0, 0);
    const ray = player.ray(); lookIn(ray); aim.key = touchy ? null : folk.keyAt(ray); if (!touchy) folk.point(aim.key || null);
    aim.use = aim.key !== null ? null : player.hit(ANVIL, inner) < 2.7 ? 'anvil' : player.hit(STALL) < 3.2 ? 'shop' : player.hit(ALTAR) < 2.8 ? 'altar' : null;
    aim.look = lookedAt();
  }
  function toScreen(v) { if (scr.copy(v).applyMatrix4(camera.matrixWorldInverse).z > -0.1) return null; scr.applyMatrix4(camera.projectionMatrix); return [((scr.x + 1) / 2) * world.view.w, ((1 - scr.y) / 2) * world.view.h]; }
  // 숫자는 허수아비 곁의 한 점에 매달린다. 시점이 돌면 화면에서 따라 움직인다
  const beside = (x, z, face, side, y) => new T.Vector3(x + Math.cos(face) * side, y, z - Math.sin(face) * side);
  const coinsFor = (gold) => Math.round(Math.min(20, gold <= 4 ? gold : 4 + Math.log(gold / 4) / Math.log(1.8)));
  const SHOW_MAX = touchy ? 6 : 14; // 한 번에 숫자를 띄울 허수아비의 수
  const miss = () => { if (auto) return; const { o, d } = player.ray(); ui.number('빗나감', '', 'weak', o.clone().addScaledVector(d, 2.5)); };
  let healT = -9, soundT = -9, stale = false; // stale: 이번 프레임이 끝날 때 화면의 숫자를 고친다. 한 번에 수십 타가 들어가도 한 번만 한다

  // 한 타가 들어간다. i: hits의 몇 번째 데미지인가, farm: 맞은 연습용들, foe: 도전용도 맞았는가
  // o.cut: 썰리는 모양, o.way: 베는 쪽, o.light: 잇달아 들어가는 가벼운 타, o.raw: 정해진 데미지, o.alone: 도전용에게 따로 치는 타, o.up: 차례로 베는 것 가운데 몇째인가(소리가 점점 높아진다), o.spot: 숫자를 띄울 자리(옆으로, 높이), o.at: 던진 것이 박힌 자리나 지나간 높이, o.apart: 저마다 따로 터지는가
  function deal(h, i, { farm, foe }, o = {}) {
    if (o.alone) { h.blow = L.echo(h.blow); h.on = []; h.open = 0; h.touched = false; h.nth = 0; blows.push(h); }
    const got = farm; if (farm.some((d) => d.npc)) { farm = farm.filter((d) => !d.npc); got.forEach((d) => d.npc && poke(h, d, o)); }
    const r = L.land(S, h.blow, i, farm, foe && foeUp(), Math.random, o.raw), n = farm.length, way = o.way || (h.back ? -1 : 1), cutAs = o.cut || h.plan.cut || (way < 0 ? 'back' : 'slash'), weigh = (h.plan.weigh || 1) * (o.light ? 0.5 : 1), hue = crowd.kind.chip, power = (dmg, hp) => Math.min(1, Math.max(0, 1 + Math.log2(dmg / hp) / 4)); // power: 0 약함 ~ 1 한 방
    let top = 0, luck = 0, rain = 0; const dead = []; const few = (o.light ? 0.6 : 1) / Math.sqrt(1 + n / 3), P = player.P, nth = h.nth;
    r.hits.forEach(({ dmg, kill, gold, bonus, rich }, j) => {
      const d = farm[j], face = faceOf(d.x, d.z), spot = o.spot || ((u, y) => beside(d.x, d.z, face, u, y)), k = power(dmg, d.max), hurt = spotOn(h, d.x, d.z, crowd.size, o.at), at = front3(d.x, (hurt.direct ? hurt.y : 1.3) + (d.y || 0), d.z, face, hurt.u); top = Math.max(top, k); fx.setFace(face);
      if (j < SHOW_MAX || bonus > 1 || rich > 1) {
        const y = 1.7 + ((i + nth) % 3) * 0.28 + Math.random() * 0.12;
        if (j < SHOW_MAX) ui.number(L.fmt(dmg), '', n > 5 || o.light ? 'small' : '', spot(-0.34, y));
        ui.number(`+${L.fmt(gold)}`, bonus > 1 ? `보너스! x${bonus}` : rich > 1 ? `보물 x${rich}` : '', bonus > 1 ? 'gold crit' : rich > 1 ? 'gold rich' : n > 5 || o.light ? 'gold small' : 'gold', spot(0.42, y - 0.42));
      }
      if (j < 40) { fx.chip(at, Math.ceil((kill ? 34 : 6 + 14 * k) * few), rich > 1 ? '#ffe27a' : hue, 1.4 + 1.6 * k, { x: -0.8 * way, y: 0.3 }); const c = Math.ceil(coinsFor(gold) * few * (kill ? 1 : 0.6) * (rich > 1 ? 1.8 : 1)); rain += c; fx.coin(at, c, kill ? 1.1 : 0.9); }
      if (bonus > 1) { luck++; fx.sparks(at, 18, '#ff6a3a', 3.6); } else if (crowd.kind.metal && j < 6) fx.sparks(at, o.light ? 4 : 10, '#ffd08a', 3.2);
      if (h.style === 'saber' && j < 3) fx.sparks(at, 12, '#fff1c4', 4.2);
      if (kill) dead.push(d); else crowd.knock(d, face, way, o.light ? k * 0.3 : k);
    });
    const cuts = dead.length, legs = o.leg ? dead.filter((d) => !o.leg.direct(d)) : [], main = legs.length ? dead.filter((d) => !legs.includes(d)) : dead; if (legs.length) crowd.topple(legs, o.leg.from, P); if (main.length) for (const { d, face, path, a, y, u } of crowd.fell(main, cutAs, way, P, o.apart ?? (!!o.cut && o.cut !== h.plan.cut), (d) => spotOn(h, d.x, d.z, crowd.size, o.at))) if (path) { if (h.style !== 'saber') fx.sweep(path, way); } else fx.cutLine(front3(d.x, y, d.z, face, u), a, 0.32, face); // 한 번에 여럿을 베면 모두를 지나는 한 줄이 남는다. 연속 베기는 먼저 그은 검흔이 그 줄이다
    if (n) {
      if (!o.light || time - soundT > 0.05) { soundT = time; Snd.jingle(Math.min(20, rain)); Snd.hit(top * (o.light ? 0.5 : 1), crowd.kind.metal && !o.light); } if (cuts) { crowd.walls(); Snd.slice(o.light ? 1 : cuts, o.up); } if (luck) Snd.crit();
      if (!o.still || luck) fx.shake((0.1 + 0.22 * top) * weigh + (luck ? 0.18 : 0) + (o.light ? 0 : Math.min(0.2, cuts * 0.04)));
    }
    if (h.mv.count === 1 && !r.foe && n && o.up === undefined && !o.flow) { slow = 0.05; slowT = (weigh > 1.4 || h.style === 'thrust' ? 0.07 : 0.02 + 0.03 * top) * Math.min(1, (h.mv.time * h.k) / 0.5); } // 한 타짜리는 맞는 순간 잠깐 멈칫한다
    if (r.foe) { h.touched = true; h.nth++; strikeFoe(h, r.foe, way, weigh, o.leg && !o.leg.direct({ x: 0, z: 0 }) ? 'leg' : cutAs, o); }
    stale = true; return got === farm ? r : { ...r, hits: got.map((d) => (d.npc ? NOTHING : r.hits[farm.indexOf(d)])) };
  }
  // 상인과 슬롯머신은 무적이라 흔들리기만 한다. 슬롯머신은 건 골드가 있으면 돌고, 당첨되어 있으면 썰리면서 당첨금을 쏟는다
  const NOTHING = { dmg: 0, kill: false, gold: 0, bonus: 1, rich: 1, over: 0 }, PLAY = { type: 'arc', r: 4.6, deg: 130 }; // PLAY: 이만큼 가까이에서 마주 보고 때려야 돈다
  let wonAt = -9;
  function poke(h, n, o) {
    const face = faceOf(n.x, n.z), way = o.way || (h.back ? -1 : 1), slot = n === folk.slot, near = L.inArea(PLAY, player.P, n.x, n.z);
    if (slot && S.slot.win && !folk.spinning && near && h.born > wonAt + 0.5) return payout(face, o.cut || h.plan.cut || (way < 0 ? 'back' : 'slash'), spotOn(h, n.x, n.z, 1, o.at));
    folk.shake(n, face, way, o.light ? 0.15 : 0.5); if (time - (n.hitT ?? -9) > 0.06) { n.hitT = time; Snd.block(); const at = front3(n.x, 1.35, n.z, face); fx.setFace(face); fx.sparks(at, 8, '#ffffff', 2.6); ui.number('0', '', '', beside(n.x, n.z, face, (Math.random() - 0.5) * 0.7, 1.7 + Math.random() * 0.3)); }
    if (slot && near && !S.slot.win && !folk.spinning && h !== n.by) { n.by = h; play(); }
  }
  function play() {
    const r = L.spin(S); if (!r) { folk.warn(); Snd.lose(); return ui.call(S.slot.bet ? '골드가 부족합니다.' : '베팅할 금액을 입력하세요.', '', 1300); }
    stale = true; save(); folk.spin(r, () => {
      if (r.hit < 0) { Snd.lose(); return ui.number('꽝', '', 'weak', beside(folk.slot.x, folk.slot.z, faceOf(folk.slot.x, folk.slot.z), 0, 2.2)); }
      const { x } = L.REELS[r.hit]; if (x <= 1) { const at = beside(folk.slot.x, folk.slot.z, faceOf(folk.slot.x, folk.slot.z), 0, 2.2); L.cash(S); Snd.jingle(5); fx.coin(new T.Vector3(folk.slot.x + Math.sin(folk.slot.yaw) * 0.5, 1.2, folk.slot.z + Math.cos(folk.slot.yaw) * 0.5), x < 1 ? 5 : 10, 1); ui.number(`+${L.fmt(r.win)}`, `x${x}`, 'gold', at); stale = true; return save(); } // 건 만큼까지는 썰지 않아도 바로 돌려받는다
      wonAt = time; folk.celebrate(r.hit); ui.call(`당첨! x${L.REELS[r.hit].x}`, `${L.fmt(r.win)} 골드. 슬롯머신을 썰어 꺼내세요.`, 2600 + r.hit * 300);
    });
  }
  function payout(face, id, spot) {
    const { x, z, yaw } = folk.slot, k = Math.max(0, S.slot.hit), win = L.cash(S), at = new T.Vector3(x, 1.4, z), d = folk.cut(); sunder(d, { x, z, yaw }, face, id, Math.max(0.7, spot.y), spot.u, 2);
    fx.setFace(face); fx.sparks(at, 60, '#ffe27a', 4.6); fx.chip(at, 60, '#ffd84d', 2.6, { x: 0, y: 0.9 }); fx.coin(at, 40, 1.6); for (let i = 1; i <= k + 1; i++) after(i * 0.12, () => fx.coin(at, 26, 1.5)); Snd.shing(); Snd.slice(3); Snd.pour(20); fx.shake(0.45); slow = 0.12; slowT = 0.1;
    ui.number(`+${L.fmt(win)}`, '당첨금', 'gold crit', beside(x, z, face, 0, 2)); stale = true; save();
  }
  // 도전용에 맞은 한 타
  function strikeFoe(h, r, way, weigh, cutAs, o) {
    const face = faceOf(0, 0), i = h.nth - 1, ratio = r.sum / r.hp, k = Math.min(1, Math.max(0, 1 + Math.log2(r.dmg / r.hp) / 4)), sc = dummy.size, spot = spotOn(h, 0, 0, sc, o.at), at = front3(0, spot.y, 0, face, spot.u); fx.setFace(face); wob.q.setFromAxisAngle(UP, face);
    ui.number(L.fmt(r.dmg), '', o.light ? 'small' : 'big', beside(0, 0, face, h.mv.count > 1 ? (i % 2 ? 0.44 : -0.44) + (Math.random() - 0.5) * 0.2 : (Math.random() - 0.5) * 0.4, (1.55 + (i % 3) * 0.28) * sc));
    ui.hpHit(r.sum, r.hp, r.before); world.measure(ratio, r.kill ? 1.1 : 0.5, i > 0);
    fx.chip(at, Math.round((8 + 22 * k) * (o.light ? 0.4 : 1)), dummy.chip, 1.4 + 1.6 * k, { x: -0.8 * way, y: 0.3 }); if (dummy.metal) fx.sparks(at, o.light ? 5 : 16, '#ffd08a', 3.4);
    fx.shake((0.14 + 0.3 * k) * weigh * (o.still ? 0.35 : 1)); if (!o.light || time - soundT > 0.05) { soundT = time; Snd.hit(k * (o.light ? 0.5 : 1), dummy.metal && !o.light); }
    if (r.kill) { Snd.shing(); return cutDown(r, face, cutAs, spot.y / sc, spot.u / sc, spot.a); }
    wob.vz += (2.2 + 5 * k) * way * (o.light ? 0.4 : 1); wob.vx -= (1.6 + 3 * k) * (o.light ? 0.4 : 1);
  }
  // 한 번 공격으로 썰지 못했으면 전부 회복한다
  function healFoe() {
    if (!dummy) return; const face = faceOf(0, 0); ui.hpHeal(); ui.number(`+${L.fmt(L.duelHp(S.stage))}`, '', 'heal', beside(0, 0, face, 0.8, 1.2 * dummy.size));
    if (time - healT < 0.6) return; healT = time; Snd.heal(); fx.sparks(new T.Vector3(0, 0.9, 0.1), 10, '#58e0a0', 1.1, { g: -1.6, drag: 2 });
  }
  const strikes = Strikes.create({ world, fx, spells, crowd, Snd, player, deal, after, foeUp, miss, touchy, held: () => sword, blend: (d) => blend(d), settle: () => (spot === 'duel' ? () => { if (spot === 'duel' && !bench) { blend(0.4); player.place(standAt()); } } : null) }); // settle: 모바일에서 도전용 앞에 서 있었으면 그 자리로 돌려보낸다

  // 도전용이 썰리는 순간: 게임 전체가 HUSH초 동안 느리게 흐르다가 금세 돌아온다. split은 썰린 뒤 실제로 지난 시간, 평소에는 -1. 데미지가 넘칠수록 여러 면으로 갈라진다
  const HUSH = 0.5, HUSH_PACE = 0.3, HUSH_OUT = 0.15;
  let split = -1;
  const splitPace = () => (split < 0 ? 1 : split < HUSH ? HUSH_PACE : HUSH_PACE + (1 - HUSH_PACE) * smooth(Math.min(1, (split - HUSH) / HUSH_OUT)));
  // 하나만 선 허수아비를 자른다. spot: 선 자리와 그 허수아비가 보는 쪽, face: 벤 사람이 있는 쪽, y0와 u: 겨눈 높이와 옆으로 벗어난 만큼, n: 가르는 면의 수, tilt: 날아온 검기가 기운 만큼
  function sunder(d, { x, z, yaw }, face, id, y0, u, n, tilt) {
    const sc = d.size, rel = face - yaw, planes = [], own = [], heap = new T.Group(); heap.position.set(x, 0, z); heap.rotation.y = face; scene.add(heap);
    Crowd.CUTS[id].slice(0, id === 'cross' ? Math.max(2, n) : n).forEach(([a, low], i) => {
      const leg = id === 'leg', y = leg ? Crowd.LEG : y0 - low, c = Crowd.through(i ? a : tilt ?? a, u, y), p = leg ? { n: UP.clone(), d: y } : Crowd.planeOf(c); own.push(p.n); planes.push({ n: p.n.clone().applyAxisAngle(UP, rel), d: p.d });
      after(i * 0.07, () => { fx.cutLine(new T.Vector3(leg ? 0 : u * sc, y * sc, 0.42).applyAxisAngle(UP, face).add(heap.position), leg ? 0 : c[0], 0.5, face); if (i) Snd.swing(); });
    });
    pieces.push(...Dummy.slice(d, planes).map((p) => {
      const g = new T.Group(), c = p.c.clone().applyAxisAngle(UP, -rel); g.add(p.g); p.g.position.set(0, 0, 0); p.g.rotation.y = -rel; g.scale.setScalar(sc); g.position.copy(c).multiplyScalar(sc); heap.add(g);
      return Crowd.shard({ g, pos: g.position, rot: g.rotation, hot: p.hot, base: p.base, n: own[0], side: c.x, half: id === 'split' ? Math.sign(c.x) || 1 : 0, tip: id === 'leg' && !p.base ? Crowd.LEG * sc : 0, roll: 0.15, foot: g.position.clone() });
    }));
    scene.remove(d.root); Dummy.dispose(d.root);
  }
  function cutDown(r, face, id, y, u, tilt) {
    dummy.root.quaternion.identity(); dummy.root.position.set(0, 0, 0); sunder(dummy, { x: 0, z: 0, yaw: 0 }, face, id, y, u, 1, tilt);
    const chipCol = dummy.chip, metal = dummy.metal; dummy = null; world.tie(false);
    Snd.kill(); split = 0; slow = 1; slowT = 0; fx.shake(0.55);
    ui.call('썰었다!', r.dp ? `환생하면 DP +${L.fmt(r.dp)}` : '', 2000); refresh();
    after(0.05, () => { const p = new T.Vector3(0, 1.4, 0.2).applyAxisAngle(UP, face); fx.setFace(face); fx.chip(p, 90, chipCol, 2.8, { x: -0.4, y: 0.8 }); fx.sparks(p, 60, metal ? '#ffb35c' : '#ffe9a8', 4.4); fx.shake(0.4); });
    save();
    after(1.5, () => {
      const next = () => {
        spawn(true); refresh(); ui.call(`다음 도전: ${L.duelName(S.stage)}`, `체력 ${L.fmt(L.duelHp(S.stage))}`, 1900); if (news) { news = false; after(2.3, tellRebirth); } // 앞의 알림이 사라진 뒤에 이어서 알린다
      };
      if (r.goal) { Snd.fanfare(); freeMouse(); ui.endModal(() => { next(); grabMouse(); }); } else next();
    });
  }

  // ── 모바일: 걸어 다니지 않는다 ── 공격하면 가장 가까운 연습용에게 저절로 다가간다. 도전용과 슬롯머신은 내비게이션 바로 마주 선다. 슬롯머신은 칠 때만 다가갔다가 키패드가 보이는 자리로 돌아온다
  let spot = 'yard'; // 'yard' 연습 공간, 'duel' 도전용 앞, 'slot' 슬롯머신 앞
  const facing = (o, fwd, side = 0, pitch = -0.08) => ({ x: o.x + Math.sin(o.yaw) * fwd + Math.cos(o.yaw) * side, z: o.z + Math.cos(o.yaw) * fwd - Math.sin(o.yaw) * side, yaw: o.yaw, pitch }); // o의 앞에서 o를 마주 보는 자리
  const START = { x: world.center[0], z: world.center[1] - 1.5, yaw: Math.PI, pitch: -0.06 }, YARD = { x: 0, z: 26, yaw: Math.PI, pitch: -0.12 }, TABLES = [facing(world.slot, 2.7, -0.3, -0.14), facing(world.slot, 3.4, -0.42, -0.14)]; // TABLES: 가로 화면, 세로 화면
  const standAt = () => (spot === 'duel' ? { x: 0, z: Math.min(3.6, L.reachOf(S.held) - 0.3), yaw: 0, pitch: -0.02 } : spot === 'slot' ? TABLES[+(world.view.w < world.view.h)] : YARD);
  function steer(dt) { // 앞으로 걸을 만큼을 돌려준다
    if (spot === 'slot' && touchy && !bench && act === 'idle' && actT > 0.5 && !(down || queued || auto)) { const to = standAt(); if (Math.hypot(player.P.x - to.x, player.P.z - to.z) > 0.3) { blend(0.4); player.place(to); } }
    if (!touchy || spot === 'duel' || bench || craft || ui.isOpen() || !S.held || !(down || queued || auto) || rooted()) return 0;
    const P = player.P, d = spot === 'slot' ? folk.slot : crowd.nearest(P); if (!d?.up) return 0;
    const want = Math.atan2(P.x - d.x, P.z - d.z), a = L.SWORD[S.held].move.area, off = Crowd.turn(want - P.yaw); P.yaw = Crowd.turn(P.yaw + off * (1 - Math.exp(-dt * 9)));
    return Math.hypot(P.x - d.x, P.z - d.z) > Math.max(1.2, Math.min(6, a.at || a.r * (a.deg >= 360 ? 0.5 : 0.72))) && Math.abs(off) < 1.2 ? 1 : 0;
  }
  function toggleAuto() {
    if (!touchy || craft || ui.isOpen()) return; // PC에는 자동 베기가 없다
    if (auto) return stopAuto();
    if (!S.held) return ui.call('검이 필요합니다.', '', 900);
    if (bench) leaveBench();
    Snd.click(); auto = true; ui.auto(true);
  }
  function stopAuto() { auto = false; ui.auto(false); }

  // 옵션의 디버그 메뉴: 적은 만큼 골드나 DP를 받는다(k: 'gold', 'dp'), 모든 검을 얻거나 되돌린다
  function give(k, x) { if (k === 'dp') S.dp = Math.min(1e9, S.dp + Math.floor(x)); else S.gold = Math.min(L.CAP, S.gold + x); Snd.pour(8); refresh(); save(); }
  function arm() {
    if (tied() || craft) return; const was = S.held; if (!L.giveBack(S)) L.lend(S); Snd.hang(); wield(); layBlade(); if (S.held !== was && !bench) { hand.position.copy(POSE.away.p); hand.quaternion.copy(POSE.away.q); grab(); setAct('return'); } refresh(); save();
  }

  // ── 모루 앞과 상점 앞 ──
  let bench = false; // 'anvil' 모루 메뉴를 연 동안, 'shop' 상점 메뉴를 연 동안
  const BENCH = { x: by(0, 0, 1.32).x, z: by(0, 0, 1.32).z, yaw: world.turn, pitch: -0.53 }, COUNTER = facing(world.merchant, 2.15);
  function use() { if (bench) return leaveBench(); if (craft || ui.isOpen() || !aim.use || act === 'swing' || act === 'inspect') return; if (aim.use === 'altar') return reborn(); enterBench(aim.use); }
  function enterBench(place) {
    if (auto) stopAuto();
    bench = place; letDown(); grab(); setAct('return'); blend(0.5); player.place(place === 'shop' ? COUNTER : BENCH); freeMouse(); Snd.click();
    $('panel').hidden = false; ui.show(place); layBlade(); mark(); layout();
  }
  const tied = () => act === 'enhance' || (act === 'swing' && (hit.stuck || (hit.root && progress(hit) < hit.mv.hit))); // 자리를 뜰 수 없는 동안: 두드리는 중, 터지지 않은 검흔이 남은 동안
  // 어디에 있든 모루 앞으로 가서 메뉴를 연다. 자리를 뜰 수 없으면 끝나자마자 간다
  function toAnvil() {
    if (bench || craft || ui.isOpen()) return;
    if (tied()) return after(0.05, toAnvil);
    enterBench('anvil');
  }
  function leaveBench() {
    if (!bench || craft || act === 'enhance') return;
    bench = false; blend(0.35); if (touchy) player.place(standAt()); $('panel').hidden = true; ui.panel(); layBlade(); mark(); layout(); grabMouse(); hand.position.copy(POSE.away.p); grab(); setAct('return'); save();
  }
  // 모바일 내비게이션 바: 모루, 상점, 연습, 도전, 슬롯머신, 스킬트리
  function go(where) {
    if (craft) return; if (ui.isOpen()) { const leaf = ui.leafOpen(); if (!leaf) return; ui.escape(); if (where === leaf) return; } // 검 목록이나 스킬트리가 열려 있으면 그것을 닫고 바로 넘어간다
    if (where === 'skill') return skills();
    if (where === 'list') { Snd.click(); freeMouse(); return ui.bag(() => {}); }
    if (tied()) return after(0.05, () => go(where));
    if (act === 'inspect') endInspect();
    if (where === 'anvil' || where === 'shop') { if (bench !== where) enterBench(where); return; }
    if (auto && where !== spot) stopAuto(); const moved = where !== spot; spot = where; if (bench) return leaveBench();
    if (moved || where !== 'yard') { blend(0.4); player.place(standAt()); }
  }
  // 검 목록에서 바꿔 든다
  function hold(id) { if (tied() || craft || !L.hold(S, id)) return; Snd.hang(); wield(); layBlade(); if (!bench) { hand.position.copy(POSE.away.p); hand.quaternion.copy(POSE.away.q); grab(); setAct('return'); } refresh(); save(); }
  const skipCraft = () => { if (craft?.phase === 'reveal' && craft.t > 0.4) endCraft(); };

  // ── 스킬트리 ──
  function skills(id) { // id: 이 스킬을 골라 둔 채로 연다
    if (ui.isOpen() || craft) return;
    if (!touchy) return openMenu('skill', id);
    Snd.click(); freeMouse(); ui.skillModal(() => { if (!bench) grabMouse(); }, id);
  }
  function wipe() { if (!L.wipe(S)) return; Snd.up(2); muster(); refresh(); save(); }
  function learn(id) { if (!L.learn(S, id)) return; Snd.up(4 + L.rankOf(S, id)); muster(); wield(); layBlade(); refresh(); save(); }

  // ── 강화: 언제나 성공한다. 누르고 있으면 이어서 두드린다 ──
  function doEnhance(id, n) {
    if (!(act === 'idle' || (act === 'enhance' && actT > BLOW + 0.07)) || bench !== 'anvil' || craft || ui.isOpen() || !L.owned(S, id) || n > L.toMax(L.lvOf(S, id)) || S.gold < L.enhSum(id, L.lvOf(S, id), n, L.modsOf(S))) return;
    setAct('enhance'); strikeAt(on(laidMid(id), Sword.FORM[id].thick * CS * 2));
    after(BLOW, () => {
      const was = L.attack(S); if (!L.enhance(S, id, n)) return; const lv = L.lvOf(S, id), top = lv === L.MAX, p = on(laidMid(id), 0.05), color = Sword.glowColor(lv) || '#ffe3a0';
      Snd.hammer(top ? 1 : 0.35); wield(); layBlade(); fx.sparks(p, top ? 70 : 24, color, top ? 2.6 : 1.7, { size: 0.55, life: 0.8, up: 0.5 }); fx.shake(top ? 0.35 : 0.1); if (top) Snd.up(8);
      const next = L.SWORDS[L.SWORD[id].i + 1], open = top && next && L.ready(S, next.id); // 다음 검을 제작할 수 있게 되었다
      ui.call(open ? '새 검을 제작할 수 있습니다.' : top ? `${L.SWORD[id].name} 최대 강화` : `${L.SWORD[id].name} +${lv}`, `공격력 +${L.fmt(L.attack(S) - was)}`, open ? 2200 : top ? 1600 : 700); refresh(); save();
    });
  }
  // ── 상점 ──
  const muster = (still) => { const { cols, rows } = L.gridOf(S); crowd.set(S.farm.p, cols, rows, still); }; // 지금 등급과 줄 수에 맞게 연습용을 세운다
  function buy(id) {
    if (bench !== 'shop' || craft || !L.buy(S, id)) return; Snd.pour(6); Snd.up(id === 'grade' ? (S.farm.p % 4) * 3 : 4); folk.shake(folk.merchant, folk.merchant.yaw, 0, -1.1); // 상인이 꾸벅 인사한다
    muster(); refresh(); save();
  }

  // ── 환생 ── 대장간과 도전 공간 사이의 제단이나 B 키로 한다. 넘은 도전만큼 DP를 받고 검과 골드를 내려놓는다
  function reborn() { if (craft || ui.isOpen() || tied()) return; if (!L.canRebirth(S)) { Snd.lose(); return ui.toast('최소 하나의 도전을 통과해야 합니다.'); } if (auto) stopAuto(); letDown(); Snd.click(); freeMouse(); ui.rebirthModal(() => { if (looking()) grabMouse(); }); }
  let lit = null, news = false; // lit: 환생할 수 있는가, news: 방금 할 수 있게 되었는데 아직 알리지 않았는가
  function kindle() { const can = L.canRebirth(S); if (can === lit) return; world.kindle(can); news = can && lit === false; lit = can; }
  function tellRebirth() { if (!L.canRebirth(S)) return; Snd.gong(); ui.call('환생할 수 있습니다.', touchy ? '화면 위의 환생 버튼을 누르세요.' : '대장간과 도전 공간 사이의 제단이나 B 키를 쓰세요.', 3400); }
  function rebirth() {
    if (!L.canRebirth(S)) return; const got = L.pending(S); Snd.reborn(); ui.veil(true); spells.beam(...world.altar, 1.4, 24, '#7fe3ff', 1.2); fx.shake(0.4);
    after(1.1, () => { L.rebirth(S); begin(); save(); after(0.5, () => { ui.veil(false); if (looking()) grabMouse(); ui.call(`환생 ${S.births}회`, `DP +${L.fmt(got)}`, 3000); }); });
  }

  // ── 검 제작: 저절로 세 번 두드리면 완성된다 ──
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
  const benchLight = new T.PointLight('#ff8a3a', 0, 2.5, 1.6); scene.add(benchLight);
  // 모루에 놓인 검: 칼끝은 왼쪽 앞, 손잡이는 오른손 쪽. 코등이가 모루 밖에 걸리도록 둔다
  const SKEW = 0.38, TIP = turned(V([-Math.cos(SKEW), 0, -Math.sin(SKEW)])), GUARD = 0.4, basis = new T.Matrix4().makeBasis(turned(V([Math.sin(SKEW), 0, -Math.cos(SKEW)])), TIP, V([0, 1, 0])), sm = new T.Matrix4();
  const on = (s, y = 0) => new T.Vector3(A.x, A.y + y, A.z).addScaledVector(TIP, -s); // 칼을 따라 s만큼 손잡이 쪽
  const laidMid = (id) => GUARD - Math.min(0.36, (Sword.FORM[id].len * CS) / 2);

  // 망치는 오른손에 가만히 들려 있다가, 때릴 곳이 정해지면 치켜들어 그 자리에 내리꽂고 돌아온다
  const LIFT = 0.09, BLOW = 0.18, BACK = 0.42; // 치켜드는 끝, 닿는 순간, 제자리로 돌아온 때(초)
  const HELD = { rest: pose([0.33, -0.36, -0.95], [-0.16, 0.95, -0.24], [-0.72, -0.2, -0.66]), lift: pose([0.27, -0.22, -0.9], [0.08, 0.93, 0.3], [-0.42, 0.3, -0.85]), away: pose([0.42, -1.0, -0.8], [-0.1, 0.9, 0.3], [-0.72, -0.2, -0.66]) };
  const blow = { t: 9, at: new T.Vector3(), p: new T.Vector3(), q: new T.Quaternion(), up: 0 }, seat = new T.Matrix4(), one = new T.Vector3(1, 1, 1), viewQ = new T.Quaternion();
  const DOWN = V([0, -1, 0]), ELBOW = by(0.42, 0.26, 0.95), reachV = new T.Vector3(); // 팔은 늘 이쪽에서 뻗는다
  function strikeAt(p) { blow.at.copy(p); blow.t = 0; Snd.swing('hammer'); }
  function updateHammer(dt) {
    const ready = bench === 'anvil' && (!craft || craft.phase === 'beat') && (craft || laid.g || act === 'enhance');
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

  // 메뉴에서 고른 검을 모루에 눕힌다
  const laid = { k: '', g: null };
  function layBlade() {
    const id = bench === 'anvil' && !craft ? ui.sword() : null, sw = id && L.owned(S, id) ? heldSword(id) : null, k = sw ? Sword.keyOf(sw) : '';
    if (laid.k === k) return;
    if (laid.g) { scene.remove(laid.g); Sword.dispose(laid.g); }
    laid.k = k; laid.g = null; if (!sw) return;
    const F = Sword.FORM[sw.shape], g = (laid.g = Sword.build(sw));
    g.matrixAutoUpdate = false; g.matrix.setPosition(on(GUARD, F.thick * CS + 0.001)).multiply(basis).multiply(sm.makeScale(CS, CS, CS)).multiply(new T.Matrix4().makeTranslation(0, -(F.grip / 2 + 0.035), 0));
    scene.add(g);
  }

  // 갈 일이 생기면 모루 위에 표시가 뜬다: 새 검을 제작할 수 있을 때
  const pin = new T.Mesh(new T.ConeGeometry(0.11, 0.24, 4), new T.MeshBasicMaterial({ color: '#ff5a34', toneMapped: false })); pin.rotation.x = Math.PI; pin.visible = false; scene.add(pin);
  let pinned = false; const mark = () => { pinned = !touchy && !bench && !craft && !!ui.newSword(); };

  // 모루가 화면 밖에 있으면 어느 쪽으로 돌아야 하는지: 왼쪽 1, 오른쪽 -1, 화면 안이거나 갈 일이 없으면 0
  function pinSide() {
    if (!pin.visible || auto) return 0;
    const P = player.P, a = Math.atan2(P.x - A.x, P.z - A.z) - P.yaw, t = Math.atan2(Math.sin(a), Math.cos(a)), half = Math.atan(Math.tan((world.view.fov * Math.PI) / 360) * (world.view.w / world.view.h));
    return Math.abs(t) < half ? 0 : Math.sign(t);
  }

  const BEATS = [0.5, 1.0, 1.5], SHOWN = 1.7; // 두드리는 때, 완성한 검을 보여 주는 시간(초)
  // 전에 만들어 본 검은 한 번만 두드리면 완성된다
  function remake(id) {
    const p = on(0, 0.05); setAct('enhance'); strikeAt(p);
    after(BLOW, () => { if (!L.craft(S, id)) return; Snd.hammer(0.8); Snd.up(4); fx.sparks(p, 40, '#ffb46a', 2.2, { size: 0.6, up: 0.6 }); fx.shake(0.2); wield(); ui.show('anvil'); layBlade(); ui.call(`${L.SWORD[id].name} 완성`, `공격력 ${L.fmt(L.atkOf(id, 0))}`, 900); refresh(); save(); });
  }
  function startCraft(id) {
    if (act !== 'idle' || bench !== 'anvil' || craft || ui.isOpen() || !L.craftable(S, id)) return; if (L.SWORD[id].i < S.seen) return remake(id); L.craft(S, id);
    const f = Sword.FORM[id], m = Sword.bladeMaterial(f.look).clone(), cold = m.color.clone(), rough = m.roughness, dark = new T.Color('#2a0d06');
    m.emissiveMap = null; m.emissive.set('#ff3806'); m.color.copy(dark); m.roughness = 0.8;
    const blade = new T.Mesh(Sword.bladeOf(id), m), g = new T.Group(); blade.castShadow = true; g.add(blade); g.matrixAutoUpdate = false; scene.add(g);
    craft = { id, g, m, cold, rough, dark, len: f.reach, mid: f.grip / 2 + 0.035 + f.reach / 2, t: 0, step: 0, stepShown: 0, heat: 1, phase: 'beat', out: null };
    setAct('craft'); layBlade(); blend(0.4); $('panel').hidden = true; ui.panel(); layout(); Snd.click(); save();
    BEATS.forEach((t, i) => after(t, () => { const p = on([0.24, -0.26, 0][i] * Math.min(0.9, f.len) * CS, 0.03); strikeAt(p); after(BLOW, () => { Snd.hammer(0.5 + 0.25 * i); fx.shake(0.2 + 0.08 * i); craft.step = (i + 1) / BEATS.length; fx.sparks(p, 30 + 14 * i, '#ff9a4a', 2.2 + 0.6 * i, { size: 0.6, up: 0.6 }); }); }));
    after(BEATS[2] + BLOW + 0.3, () => { blend(0.6); craft.phase = 'quench'; craft.t = 0; Snd.quench(); for (let i = 0; i < 4; i++) after(i * 0.12, () => fx.smoke(A, 7, '#f2f6f4', 0.8, 0.42)); });
    after(BEATS[2] + BLOW + 1.0, () => {
      const c = craft; scene.remove(c.g); c.m.dispose(); c.phase = 'reveal'; c.t = 0; c.out = new T.Group(); const nu = Sword.build(heldSword(id)); nu.position.y = -c.mid + 0.08; c.out.add(nu); scene.add(c.out);
      Snd.up(8); Snd.fanfare(); fx.sparks(by(0, 0.35, 0), 60, '#ffe08a', 1.8, { size: 0.6, g: 2 }); ui.call(`${L.SWORD[id].name} 완성`, `공격력 ${L.fmt(L.atkOf(id, 0))}`, 1900);
    });
  }
  function endCraft() {
    scene.remove(craft.out); Sword.dispose(craft.out.children[0]); craft = null; benchLight.intensity = 0; blend(0.4);
    $('panel').hidden = false; wield(); idle(); ui.show('anvil'); layBlade(); layout(); refresh(); save();
  }
  const turnQ = new T.Quaternion().setFromAxisAngle(UP, world.turn);
  function updateCraft(dt) {
    const c = craft; c.t += dt; c.stepShown += (c.step - c.stepShown) * (1 - Math.exp(-dt * 18));
    if (c.phase !== 'reveal') {
      const k = c.stepShown, sy = 0.5 + 0.5 * k, sx = 1.75 - 0.75 * k, sz = 3.4 - 2.4 * k; // 짧고 두꺼운 쇳덩이에서 칼날로
      c.g.matrix.makeTranslation(A.x, A.y + 0.013 * sz * CS, A.z).multiply(basis).multiply(sm.makeScale(sx * CS, sy * CS, sz * CS)).multiply(new T.Matrix4().makeTranslation(0, -c.mid, 0));
      c.g.matrixWorldNeedsUpdate = true;
      if (c.phase === 'quench') c.heat = Math.max(0, c.heat - dt * 2); c.m.emissiveIntensity = c.heat * (1.0 + 0.16 * Math.sin(c.t * 9)); c.m.color.lerpColors(c.cold, c.dark, c.heat); c.m.roughness = c.rough + (0.8 - c.rough) * c.heat; benchLight.intensity = c.heat * 1.6; by(0, 0.35, 0.2, benchLight.position); return;
    }
    const g = c.out, k = ease(c.t / 0.5); by(0, 0.1 + 0.34 * k, 0.2, g.position); g.scale.setScalar(Math.min(1.1, 0.86 / (c.len + 0.2)) * k + 0.001); g.rotation.set(0, c.t * 1.1 + (1 - k) * 5, -1.32, 'ZYX'); g.quaternion.premultiply(turnQ); Sword.tick(g.children[0], time);
    if (c.t > SHOWN) endCraft();
  }

  // ── 시점 ──
  // 장면이 바뀌면 지금 카메라 자세에서 새 자세로 부드럽게 옮겨 간다
  const cam = { p: new T.Vector3(), q: new T.Quaternion(), t: 1, dur: 0.4 }, goP = new T.Vector3(), goQ = new T.Quaternion(), goL = new T.Vector3(), eul = new T.Euler(0, 0, 0, 'YXZ'), lookM = new T.Matrix4();
  function blend(dur) { cam.p.copy(camera.position); cam.q.copy(camera.quaternion); cam.t = 0; cam.dur = dur; }
  function aimCamera(dt, off) {
    if (bench === 'shop') { const far = world.view.w < world.view.h, { x, z, yaw } = world.merchant, d = far ? 3.6 : 3; goP.set(x + Math.sin(yaw) * d, 1.62, z + Math.cos(yaw) * d); goL.set(x, 1.42, z); goQ.setFromRotationMatrix(lookM.lookAt(goP, goL, camera.up)); } else if (bench || craft) {
      const up = craft && craft.phase !== 'beat', far = world.view.w < world.view.h;
      const x = craft ? 0 : 0.14; by(x, up ? 0.5 : 0.78, far ? 1.75 : 1.35, goP); by(x, up ? 0.2 : 0.06, -0.08, goL);
      goQ.setFromRotationMatrix(lookM.lookAt(goP, goL, camera.up));
    } else {
      const P = player.P; goP.set(P.x, P.y + player.EYE + (FX.calm ? 0 : Math.sin(P.bob * 2) * 0.018), P.z); goQ.setFromEuler(eul.set(P.pitch, P.yaw, 0));
    }
    cam.t = Math.min(1, cam.t + dt / cam.dur); const k = cam.t * cam.t * (3 - 2 * cam.t);
    camera.position.lerpVectors(cam.p, goP, k).add(off); camera.quaternion.slerpQuaternions(cam.q, goQ, k); camera.rotateZ(off.z);
  }
  const ins = { left: 0, bottom: 0, top: 0, fov: 60 }, want = { ...ins };
  function layout() {
    const w = innerWidth, h = innerHeight, p = $('panel'), open = !p.hidden;
    document.body.dataset.mode = craft ? 'craft' : bench ? 'bench' : 'walk'; const bar = touchy && !craft ? $('nav').offsetHeight : 0;
    want.bottom = open ? h - p.getBoundingClientRect().top : bar; document.body.style.setProperty('--dock', want.bottom + 'px'); want.top = 0; want.fov = bench ? 46 : 60;
    if (w !== world.view.w || h !== world.view.h) { Object.assign(ins, want); world.resize(w, h); world.frame(ins); }
  }
  addEventListener('resize', layout); new ResizeObserver(layout).observe($('panel')); // 창의 내용이 바뀌어 높이가 달라져도 골드 창과 화면이 따라간다

  // ── 매 프레임 ──
  const g3 = new T.Vector3(); let glintT = 0;
  function step(dt, time, rdt) { // rdt: 타격 순간의 느려짐을 뺀 시간. 손과 몸은 이 시간으로 움직인다
    // 몸
    const free = !touchy && !bench && !craft && !ui.isOpen() && !rooted(), fwd = free ? axis('KeyW', 'KeyS') : steer(rdt), side = free ? axis('KeyD', 'KeyA') : 0;
    if (free) { if (axis('ArrowRight', 'ArrowLeft') || axis('ArrowDown', 'ArrowUp') || edge) player.look((axis('ArrowRight', 'ArrowLeft') + edge) * 2.4 * rdt, axis('ArrowDown', 'ArrowUp') * 1.6 * rdt); }
    if (!bench && !craft) if (!rooted()) player.update(rdt, fwd, side, jump && free, L.modsOf(S).walk); jump = false;
    takeAim();

    // 자세
    actT += rdt; hand.position.x += pull; pull = 0;
    if (act === 'idle' || act === 'return' || act === 'enhance') {
      const k = ease(actT / 0.34); mix(from, bench ? POSE.away : POSE.rest, act === 'enhance' ? 1 : k);
      hand.position.y += Math.sin(time * 1.7) * 0.006 * k; hand.rotation.z += Math.sin(time * 1.3) * 0.008 * k;
    }
    if (act === 'swing') playSwing(rdt); closeBlows();
    if (act === 'inspect') lookPose(actT);
    if ((act === 'return' && actT > 0.35) || (act === 'enhance' && actT > BACK)) idle();
    nextAttack(rdt);
    if (act === 'craft') hand.position.y -= dt * 4;
    else { const v = Math.min(1, Math.hypot(player.P.vx, player.P.vz) / 4); hand.position.x += Math.sin(player.P.bob) * 0.014 * v; hand.position.y += Math.abs(Math.cos(player.P.bob)) * 0.014 * v - player.P.vy * 0.008; }
    updateHammer(dt); for (const t of trails) t.update(rdt);

    hand.visible = !bench && !craft; left.visible = hand.visible && act !== 'inspect'; if (twin && act !== 'swing') mirror(); for (const g of [sword, twin]) if (g) Sword.tick(g, time); if (laid.g) Sword.tick(laid.g, time);
    pull = hand.position.x * (1 - reach()); hand.position.x -= pull;
    // 허수아비 흔들림과 낙하
    if (dummy) {
      for (let i = 0; i < 2; i++) { const h = dt / 2; wob.vx += (-wob.x * 190 - wob.vx * 7) * h; wob.vz += (-wob.z * 170 - wob.vz * 6.5) * h; wob.x += wob.vx * h; wob.z += wob.vz * h; }
      if (wob.drop) { wob.vy -= 26 * dt; wob.y += wob.vy * dt; if (wob.y <= 0) { wob.y = 0; wob.drop = false; world.tie(true); wob.vz = 1.2; wob.vx = 1.5; Snd.land(); Snd.thump(1.1); fx.shake(felt(0.45)); fx.smoke(g3.set(0, 0.1, 0.1), 12, '#d9bd92', 1.7, 0.5); } }
      const sq = !wob.drop ? 1 + wob.vx * 0.006 : 1.03;
      dummy.root.position.y = wob.y; dummy.root.quaternion.copy(wob.q).multiply(wob.r.setFromEuler(eul.set(wob.x * 0.6, 0, wob.z * 0.6))).multiply(wob.r.copy(wob.q).invert()); dummy.root.scale.y = dummy.root.scale.x * sq;
    }
    for (const p of pieces) { for (const h of p.hot) h.emissiveIntensity = Math.max(0.06, 1.6 * Math.exp(-(p.t + dt) * 1.9)); Crowd.fall(p, dt, (o, k) => { Snd.land(); fx.shake(k); fx.smoke(o.g.parent.localToWorld(g3.copy(o.pos)), 7, '#d9bd92', 1.1, 0.4); }); }
    if (pieces.length) clearPieces();
    crowd.update(dt, player.P); folk.update(dt, player.P, S); if (crowd.list.some(crowd.standing)) L.coolCombo(S, dt); // 모두 썰려서 다시 서기를 기다리는 동안에는 콤보가 끊기지 않는다
    if ((glintT -= dt) < 0) { glintT = 0.16; const l = crowd.list.filter((d) => d.rich && d.up && !d.falling), d = l[Math.floor(Math.random() * l.length)]; if (d) fx.sparks(g3.set(d.x + Math.random() * 0.9 - 0.45, 0.8 + Math.random() * 1.3, d.z + Math.random() * 0.6 - 0.3), 2, '#ffe27a', 0.5, { g: -0.6, drag: 2 }); } // 보물 허수아비의 반짝임

    pin.visible = pinned && Math.hypot(player.P.x - A.x, player.P.z - A.z) > 2.4; pin.position.set(A.x, 1.62 + Math.sin(time * 3.2) * 0.07, A.z); pin.rotation.y = time * 1.6;
    if (craft) updateCraft(dt);
    if (!document.hidden) S.stats.time += dt;
  }

  // 도전 공간에 들어서면 징이 울린다
  let inside = null; function hush() { const d = Math.hypot(player.P.x, player.P.z); if (inside === null) inside = d < 8; else if (!inside && d < 7.6) { inside = true; Snd.gong(); } else if (inside && d > 10.5) inside = false; }

  let last = performance.now(), time = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const real = Math.min(0.05, Math.max(0, (now - last) / 1000)), go = paused ? 0 : real; last = now;
    if (slowT > 0) { slowT -= go; if (slowT <= 0) slow = 1; }
    const pace = splitPace(), all = go * pace, dt = all * slow * Game.speed; time += all; // all: 썰리는 순간에는 손, 몸, 배경까지 함께 느려진다
    if (split >= 0 && (split += go) > HUSH + HUSH_OUT) split = -1;
    for (let i = 0; i < queue.length; i++) queue[i].t -= dt;
    for (let i = 0; i < queue.length; i++) if (queue[i].t <= 0) { const [q] = queue.splice(i--, 1); q.fn(); }
    spells.update(dt, time); step(dt, time, all * Game.speed); if (stale) { stale = false; refresh(); }
    Sword.auraTime.value = time;
    ui.tickGold(real);

    showGrab(); ui.tick({ aim, auto, bench, place: ui.leafOpen() || bench || spot, craft: !!craft, combo: S.combo, inspect: act === 'inspect', attack: act === 'swing', way: pinSide() });
    const k = 1 - Math.exp(-real * 6.5); let far = 0;
    for (const key in want) { const d = want[key] - ins[key]; far += Math.abs(d); ins[key] += Math.abs(d) < 0.3 ? d : d * k; }
    if (far > 0.001) world.frame(ins);
    world.update(real * pace, time, player.P, crowd.busy || folk.busy || pieces.length > 0 || act === 'swing' || (dummy && Math.abs(wob.vx) + Math.abs(wob.vz) + wob.y > 0.02)); hush();
    aimCamera(real, fx.update(dt, time)); camera.updateMatrixWorld(); ui.place(toScreen);
    world.renderer.render(scene, camera);
    if (dirty > 0 && (dirty -= real) <= 0) save();
  }

  // ── 입력 ──
  const keys = new Set(), view = $('view');
  let jump = false, edge = 0;
  const axis = (a, b) => (keys.has(a) ? 1 : 0) - (keys.has(b) ? 1 : 0);
  const letGo = () => { keys.clear(); edge = 0; letDown(); };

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
  const resume = () => { paused = false; if (looking()) grabMouse(); };
  const reset = () => { S = Object.assign(L.fresh(), { opts: S.opts }); begin(); save(); resume(); }; // 옵션은 남긴다
  function pause() { if (ui.isOpen()) return; if (!touchy) return openMenu(); paused = true; freeMouse(); ui.pauseModal(resume, reset); }
  // PC의 메뉴. page를 안 주면 마지막에 보던 탭이 열린다. 열려 있는 동안 게임은 멈춘다
  function openMenu(page, id) { if (ui.isOpen()) return; Snd.click(); paused = true; freeMouse(); ui.menuModal(resume, reset, page, id); }
  function option(k, v) { S.opts[k] = v; Snd.setVolume(S.opts.vol); touch(); }
  // 맨 앞에 열린 것부터 하나씩 닫고, 닫을 것이 없으면 메뉴를 연다 (모바일은 일시정지)
  function escape() {
    if (ui.isOpen()) { if (performance.now() - pausedAt > 250) ui.escape(); return; }
    if (craft) return skipCraft();
    if (bench) return leaveBench();
    if (act === 'inspect') return endInspect();
    pause();
  }

  // 키패드 버튼을 누른다
  function typeKey(k) { if (k) { folk.type(S, k); touch(); } }
  // 모바일에서 누른 곳에 키패드가 있으면 그것을 쓴다
  const tapRay = { o: new T.Vector3(), d: new T.Vector3() };
  function tap(e) {
    tapRay.o.copy(camera.position); tapRay.d.set((e.clientX / world.view.w) * 2 - 1, 1 - (e.clientY / world.view.h) * 2, 0.5).unproject(camera).sub(tapRay.o).normalize();
    const k = folk.keyAt(tapRay); if (k !== null) { typeKey(k); return true; } return false;
  }
  view.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return; e.preventDefault(); Snd.wake(); document.activeElement?.blur?.();
    if (craft) return skipCraft();
    if (bench) return leaveBench(); // 메뉴 밖을 누르면 닫힌다
    if (!ui.isOpen() && tap(e)) return;
    if (finger === null) { finger = e.pointerId; press(); } // 화면을 눌러도 공격한다
  });
  view.addEventListener('mousedown', (e) => {
    if (e.button || touchy) return; e.preventDefault(); Snd.wake(); document.activeElement?.blur?.();
    if (craft) return skipCraft();
    if (bench) return leaveBench(); // 메뉴 밖을 누르면 닫힌다
    if (!locked && !bench) { const first = !engaged; grabMouse(); if (first) return; }
    if (aim.key !== null && looking()) return typeKey(aim.key);
    press();
  });
  addEventListener('mouseup', (e) => { if (!e.button) release(); });
  let finger = null; // 화면을 누르고 있는 손가락
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || bench || craft || ui.isOpen() || !engaged || rooted()) { edge = 0; return; }
    if (Math.abs(e.movementX) < 400) player.look(e.movementX * 0.0023 * S.opts.sens, e.movementY * 0.0021 * S.opts.sens);
    if (!locked && fails > 1) { const u = e.clientX / innerWidth; edge = u < 0.08 ? -1 : u > 0.92 ? 1 : 0; }
  });
  document.addEventListener('pointerleave', () => { edge = 0; });
  for (const up of ['pointerup', 'pointercancel']) addEventListener(up, (e) => { if (finger === e.pointerId) { finger = null; release(); } });
  addEventListener('blur', () => { escDown = false; letGo(); });
  addEventListener('contextmenu', (e) => e.preventDefault()); // 메뉴 위에서도 브라우저의 우클릭 메뉴를 띄우지 않는다

  // Tab이 게임 밖으로 초점을 옮기지 못하게 어디서든 먼저 받는다 (이름 입력칸에서도)
  addEventListener('keydown', (e) => {
    if (e.code !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat || $('boot')?.classList.contains('off') === false) return;
    Snd.wake(); const b = ui.hotkey('Tab'); if (ui.isOpen()) { if (b) b.click(); else ui.escape(); } else if (!touchy) openMenu();
  }, true);

  // 단축키는 버튼에 적힌 그대로: 지금 보이는 버튼의 data-key를 찾아 누른다
  addEventListener('keydown', (e) => {
    if (e.target.matches?.('input') || e.ctrlKey || e.metaKey || e.altKey) return;
    Snd.wake();
    if (e.code === 'Escape') { e.preventDefault(); escDown = true; if (!e.repeat) escape(); return; }
    if (engaged && !locked) grabMouse();
    const n = { KeyQ: -1, KeyE: 1 }[e.code]; if (n && (e.repeat || ui.turn(n))) return; // 메뉴의 탭 넘기기
    if (ui.menuOpen() && { KeyK: 1, KeyG: 1 }[e.code]) { if (!e.repeat) ui.toPage(e.code === 'KeyK' ? 'skill' : 'swords'); return; }
    const b = ui.hotkey(e.code);
    if (b) { e.preventDefault(); if (!e.repeat || 'hold' in b.dataset) b.click(); return; }
    if (craft && e.code === 'KeyF') { if (!e.repeat) skipCraft(); return; }
    if (ui.isOpen()) return;
    if (bench && !craft && ui.slide(e.code)) { e.preventDefault(); return; }
    const digit = /^(?:Digit|Numpad)(\d)$/.exec(e.code); if ((digit || e.code === 'Backspace') && !bench && !craft && Math.hypot(player.P.x - world.pad.x, player.P.z - world.pad.z) < 2.4) { e.preventDefault(); if (!e.repeat) typeKey(digit ? digit[1] : '초기화'); return; } // 키패드 앞에서는 숫자 키로도 입력한다
    if (e.code === 'KeyR') { if (!e.repeat) toggleInspect(); return; }
    if (e.code === 'KeyK') { if (!e.repeat) skills(); return; }
    if (e.code === 'KeyB') { if (!e.repeat) reborn(); return; } // 화면에 버튼은 없다
    if (e.code === 'KeyG') { if (!e.repeat && !bench) openMenu('swords'); return; }
    if (e.code === 'KeyT') { if (!e.repeat) toAnvil(); return; }
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat && !bench && !craft) jump = true; return; }
    if (e.code.startsWith('Arrow')) e.preventDefault();
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'Escape') { escDown = false; if (engaged) grabMouse(); } if (e.code === 'Space' && !e.target.matches?.('input')) e.preventDefault(); });

  // 화면의 공격 버튼은 누르고 있는 동안 계속 공격한다
  {
    for (const id of ['tHit', 'bHit']) { const b = $(id); b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); Snd.wake(); press(); }); for (const up of ['pointerup', 'pointercancel']) b.addEventListener(up, release); }
  }

  function toggleMute() { S.opts.mute = !S.opts.mute; Snd.setMute(S.opts.mute); if (!S.opts.mute) Snd.click(); save(); }
  addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

  function begin() {
    queue.length = 0; clearPieces(true); crowd.clear(); paused = auto = bench = false; spot = 'yard'; letDown(); fx.clear(); for (const t of trails) t.clear(); spells.clear(); strikes.clear(); blows.length = 0; healT = -9; keys.clear();
    lit = inside = null; stroke.t = wonAt = -9; ui.set(S); spawn(false); player.place(touchy ? YARD : START); muster(true); crowd.wave(true); folk.reset(S); wield(); layBlade(); hand.position.copy(POSE.away.p); hand.quaternion.copy(POSE.away.q); grab(); setAct('return');
    $('hud').hidden = false; $('panel').hidden = true; Snd.setMute(S.opts.mute); Snd.setVolume(S.opts.vol); ui.auto(false); refresh(); mark(); layout();
  }
  function start(hot) {
    S = load(hot); cam.t = 1; begin(); camera.updateMatrixWorld(); spells.warm(world.rehearse);
    requestAnimationFrame((t) => { last = t; frame(t); $('boot').classList.add('off'); setTimeout(() => $('boot').remove(), 600); });
  }
  const hot = window.claude?.hot;
  hot?.snapshot?.(() => S);
  hot?.ready ? hot.ready(start) : start(hot?.data);
  window.Game = { speed: 1, get S() { return S; }, get act() { return act; }, get actT() { return actT; }, get craft() { return craft; }, get bench() { return bench; }, get auto() { return auto; }, get dummy() { return dummy && !wob.drop; }, get spot() { return spot; }, crowd, folk, get paused() { return paused; }, get locked() { return locked; }, hand, aim, player, world, refresh, begin, use, go, learn, hold, press, release, pose: (id, t, back) => { const mv = moveOf(id), move = MOVE[(strikes.PLAN[id].moves || [])[back ? 1 : 0] || strikes.PLAN[id].move]; if (twin) { move(Math.max(0, t - mv.step), mv, back); mirror(); } move(t, mv, back); }, lookPose, POSE, strikes, spells, blows };
})();
