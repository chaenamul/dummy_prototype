// 연습용 허수아비 무리: 정해진 자리, 한꺼번에 그리기, 흔들리기, 썰린 조각, 한꺼번에 다시 서기. 규칙은 logic.js, 언제 맞는가는 main.js가 정한다.
// 모두 같은 재질과 등급이라 InstancedMesh로 그린다. 64마리여도 그리는 횟수는 한 마리 때와 같고, 멀리 있는 것과 그림자는 간단한 모양으로 그린다
window.Crowd = (function () {
  'use strict';
  const T = THREE, UP = new T.Vector3(0, 1, 0), rnd = (a, b) => a + Math.random() * (b - a), turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  // 썰린 조각 하나의 움직임. 잠깐 버티다가 단면을 타고 미끄러져 떨어진다. p.pos와 p.rot은 벤 사람 쪽을 앞(+z)으로 삼은 좌표다
  // half: 세로로 갈라진 반쪽(왼쪽 -1, 오른쪽 1), base: 발치에 남는 조각, push: 칼이 지나간 쪽으로 함께 밀리는 빠르기, onThud: 땅에 닿은 순간
  function fall(p, dt, onThud) {
    p.t += dt; const t = p.t - 0.03;
    if (p.half) { // 발치를 축으로 바깥으로 넘어간다
      const a = Math.min(1.42, 2.4 * Math.max(0, t) ** 2 + 1.4 * Math.max(0, t)), x = p.half * 0.3, dx = p.foot.x - x, c = Math.cos(a), s = -p.half * Math.sin(a);
      p.rot.z = -p.half * a; p.pos.set(x + dx * c - p.foot.y * s + p.half * 0.05 * Math.min(1, p.t * 8), dx * s + p.foot.y * c - Math.max(0, p.t - 2.4) * 0.9, p.foot.z);
      if (a >= 1.42 && !p.thud) { p.thud = 1; onThud?.(p, 0.25); } return;
    }
    if (p.tip) { // 다리가 썰려 통째로 넘어진다. tip: 썰린 높이. 앞(+z)이 밀려온 쪽이라 그 반대로 넘어간다
      if (t < 0) return; const a = Math.min(1.5, 0.9 * t + 3 * t * t), k = a / 1.5, l = p.foot.y - p.tip;
      p.rot.x = -a; p.rot.z = p.roll * k; p.pos.set(p.foot.x, p.tip * (1 - k) + 0.26 * k + l * Math.cos(a) - Math.max(0, p.t - 2.4) * 0.9, p.foot.z - l * Math.sin(a) - 0.3 * k);
      if (a >= 1.5 && !p.thud) { p.thud = 1; onThud?.(p, 0.25); } return;
    }
    if (p.base) { if (t > 0) { p.rot.x = -0.05 * (1 - (1 - Math.min(1, t / 0.4)) ** 3); if (p.t > 1.25) p.pos.y -= dt * 2.4; } return; }
    if (t < 0) return;
    const n = p.n, gx = n.x * n.y, gz = n.z * n.y;
    if (!p.go) { p.go = 1; p.v.set(gx, n.y * n.y - 1, gz).multiplyScalar(2.6); p.v.x += p.push || 0; p.w.z -= Math.sign(n.x || 1) * 0.9; } // 느린 동안에도 틈이 벌어지는 게 보이게 처음부터 빠르게 미끄러진다
    if (t < 0.24) { p.v.x += gx * 11 * dt; p.v.y -= (1 - n.y * n.y) * 11 * dt; p.v.z += gz * 11 * dt; p.w.z -= Math.sign(n.x || 1) * 3.2 * dt; } else { p.v.y -= 9.5 * dt; if (!p.kick) { p.kick = 1; p.v.x += Math.sign(n.x || 1) * -0.2 + p.side * 1.5; p.v.z += 0.35; p.w.x += 1.5; p.w.z += (Math.random() - 0.5) * 1.6; } }
    p.pos.addScaledVector(p.v, dt); p.rot.x += p.w.x * dt; p.rot.z += p.w.z * dt;
    if (p.pos.y < 0.24 && p.v.y < 0) { p.pos.y = 0.24; if (p.v.y < -1.2 && !p.thud) { p.thud = 1; onThud?.(p, 0.2); } p.v.y *= -0.28; p.v.x *= 0.6; p.v.z *= 0.6; p.w.multiplyScalar(0.55); }
    if (p.t > 2.6) p.pos.y -= dt * 0.9;
  }
  const LIFE = 3.3; // 조각이 땅속으로 사라질 때까지(초)
  // 어떻게 베었는가에 따라 갈라지는 면: [기운 각도, 겨눈 곳에서 얼마나 아래인가]. 그 면의 법선은 벤 사람 쪽을 앞으로 삼은 좌표로 돌려준다
  const CUT = 0.72, CUTS = { slash: [[CUT, 0], [-0.5, 0.2], [0.06, 0.46]], back: [[-CUT, 0], [0.5, 0.2], [-0.06, 0.46]], flat: [[0.06, 0], [CUT, 0.16], [-0.5, 0.4]], cross: [[CUT, 0], [Math.PI - CUT, 0], [0.06, 0.4]], level: [[0.16, 0], [-0.16, 0.2], [0.06, 0.46]], rise: [[-0.16, 0], [0.16, 0.2], [0.06, 0.46]], split: [[Math.PI / 2, 0]], leg: [[0, 0]] }; // 사선, 반대 사선, 가로, X자, 눕힌 내려 베기, 눕힌 올려 베기, 세로, 다리(LEG 높이에서 곧게)
  const LEG = 0.42;
  const normalOf = (a) => new T.Vector3(Math.cos(a), Math.sin(a), 0).cross(new T.Vector3(0, 0.22, -1).normalize()).normalize();
  // ── 겨눈 자리 ── 허수아비는 시선이 닿은 곳에서 썰린다
  // gaze: 지금의 시선. slope: 앞으로 1m 갈 때 시선이 오르내리는 만큼
  const FRONT = 0.3, LOW = 0.3, TOP = 1.85, SIDE = 0.4, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), gaze = (P, eye) => ({ x: P.x, y: P.y + eye, z: P.z, yaw: P.yaw, slope: Math.tan(clamp(P.pitch, -1.3, 1.3)) }); // FRONT: 가운데에서 겉면까지, LOW와 TOP: 썰릴 수 있는 높이, SIDE: 가운데에서 옆으로 겨눌 수 있는 만큼
  // x, z에 선 것의 겉면 어디를 겨누었는가. y: 높이, u: 가운데에서 오른쪽으로, direct: 시선이 그 몸에 닿는가, off: 시선에서 벗어난 만큼
  function aimAt(g, x, z, size = 1) {
    const dx = x - g.x, dz = z - g.z, s = Math.sin(g.yaw), c = Math.cos(g.yaw), f = -s * dx - c * dz, u = c * dx - s * dz, direct = f > 0.2 && Math.abs(u) < 0.6 * size;
    return { y: clamp(g.y + g.slope * Math.max(0.3, (direct ? f : Math.hypot(dx, dz)) - FRONT * size), LOW * size, TOP * size), u: direct ? clamp(-u, -SIDE * size, SIDE * size) : 0, direct, off: (f > 0 ? 0 : 9) + Math.max(0, Math.abs(u) - 0.45) * 3 + Math.abs(f) };
  }
  // 겉면의 한 점(옆으로 u, 높이 y)을 지나 a만큼 기운 면: [각도, 가운데의 높이, 세로로 가를 때의 옆 자리]. 발치 가까이에서는 받침까지 베지 않게 덜 기운다
  const LEAN = 0.22;
  function through(a, u, y) {
    if (Math.abs(Math.cos(a)) < 0.01) return [a, 0, clamp(u, -0.24, 0.24)];
    const v = clamp(y, LOW, TOP), m = Math.max(0.15, (v - 0.1) / 0.4), k = clamp(Math.tan(a), -m, m); return [Math.atan(k) + (Math.cos(a) < 0 ? Math.PI : 0), clamp(v + LEAN * FRONT - k * u, LOW, TOP), 0];
  }
  const planeOf = ([a, h, u]) => { const n = normalOf(a); return { n, d: n.y * h + n.x * u }; };
  // 여럿을 한 번에 벨 때는 모두를 지나는 하나의 면으로 자른다. 칼이 지나간 높이는 옆으로 갈수록 조금씩 달라진다
  // TILT: 옆으로 1m 갈 때 높이가 달라지는 만큼, BAND: 겨눈 곳에서 이만큼까지만 오르내린다, RUNG: 높이를 나누는 칸
  const TILT = { slash: 0.3, back: 0.3, flat: 0.12, cross: 0.3, level: 0.16, rise: -0.16 }, BAND = 0.32, RUNG = 0.08;
  const LINE = 40; // 검흔 한 줄을 이루는 점의 수
  const AGAIN = 0.8; // 마지막 하나가 썰린 뒤 한꺼번에 다시 떨어지기 시작할 때까지(초)
  const shard = (o) => ({ rot: new T.Euler(), v: new T.Vector3(), w: new T.Vector3(), t: 0, ...o });

  function create(world, { onLand, onThud, lucky, flood = () => false, rest = () => 1 }) { // lucky: 지금 새로 서는 것이 보물 허수아비인가, flood: 이번에는 모두 보물 허수아비로 서는가, rest: 다시 설 때까지 걸리는 시간의 배율
    const { scene } = world, MAX = Logic.FIELD.most ** 2, SECTORS = 12, HOLD = MAX, NEAR = 7, SPARE = 40; // SECTORS: 조각 틀을 몇 방향으로 나눠 만드는가, HOLD: 한 틀로 한꺼번에 그리는 조각의 수, NEAR: 이보다 멀면 간단한 모양으로 그린다, SPARE: 남겨 두는 틀의 수
    // 연습용의 자리. 정비 공간을 바라보고 줄지어 서고, 맨 앞줄의 자리는 줄 수가 늘어도 그대로다
    const { gap } = Logic.FIELD, list = []; let cols = 0, rows = 0, again = 0; // again: 모두 썰린 뒤 다시 설 때까지 남은 시간
    function plant(c, r) { cols = c; rows = r; list.length = 0; for (let i = 0; i < c * r; i++) { const x = world.field.x + ((i % c) - (c - 1) / 2) * gap, z = world.field.z + Math.floor(i / c) * gap; list.push({ home: { x, z }, x, z, up: false, ring: [x, z, 0] }); } }
    const extra = []; // 연습용이 아니지만 칼에 맞는 것: 상인과 슬롯머신 허수아비. { x, z, npc, up }
    let kind = null, level = -1, gilt = null, alive = 0, moved = true, busy = false;
    const circles = world.solid.crowd; // 걸어 다닐 때 부딪히는 자리
    const mx = new T.Matrix4(), q = new T.Quaternion(), q2 = new T.Quaternion(), q3 = new T.Quaternion(), q4 = new T.Quaternion(), e = new T.Euler(), v3 = new T.Vector3(), sc = new T.Vector3(), zero = new T.Matrix4().makeScale(0, 0, 0);
    const instanced = (geo, mat, n) => { const o = new T.InstancedMesh(geo, mat, n); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.count = 0; o.instanceMatrix.setUsage(T.DynamicDrawUsage); scene.add(o); return o; };

    // ── 보물 허수아비를 감싸는 빛기둥 ── 멀리서도, 짚 허수아비 사이에서도 눈에 띄게
    const beams = new T.InstancedMesh(new T.CylinderGeometry(0.62, 0.78, 5.2, 20, 1, true).translate(0, 2.6, 0), new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
      vertexShader: 'varying vec2 q; varying float f; void main(){ q = uv; vec4 v = modelViewMatrix*instanceMatrix*vec4(position,1.); f = abs(dot(normalize(normalMatrix*mat3(instanceMatrix)*normal), normalize(-v.xyz))); gl_Position = projectionMatrix*v; }',
      fragmentShader: 'varying vec2 q; varying float f; void main(){ gl_FragColor = vec4(1.,.72,.2, pow(1.-q.y,1.6)*smoothstep(0.,.75,f)*.2); }',
    }), MAX); beams.frustumCulled = false; beams.renderOrder = 3; beams.count = 0; scene.add(beams);

    // ── 조각 틀 ── 벤 방식과 방향마다 한 번만 잘라 두고, 조각은 그 틀을 옮겨 그린다
    const molds = new Map(), hotCol = new T.Color();
    function moldOf(id, rel, rich, cuts) { // cuts: 가르는 면들. through가 돌려주는 것과 같다
      const { kind, dead } = rich ? gilt : base, k = Math.round((rel / (2 * Math.PI)) * SECTORS), sector = ((k % SECTORS) + SECTORS) % SECTORS;
      const key = (id === 'leg' ? id : cuts.map((c) => c.map((v) => v.toFixed(2)).join()).join('/')) + '|' + sector + (rich ? 'g' : ''), old = molds.get(key); if (old) { molds.delete(key); molds.set(key, old); return old; }
      for (const [k, m] of molds) { if (molds.size < SPARE) break; if (m.parts.every((s) => !s.live.length)) { scrap(m); molds.delete(k); } } // 오래 쓰지 않은 것부터 버린다
      const a = (sector / SECTORS) * 2 * Math.PI, planes = id === 'leg' ? [{ n: UP.clone(), d: LEG }] : cuts.map((c) => { const p = planeOf(c); p.n.applyAxisAngle(UP, a); return p; });
      const m = { n: normalOf(id === 'leg' ? 0 : cuts[0][0]), parts: Dummy.cutUp(kind, planes).map(({ ps, c, base }) => { const b = Dummy.pack(kind, ps, c); return { c, base, live: [], meshes: [instanced(b.geo, dead, HOLD)], cap: b.cap && instanced(b.cap, capMat, HOLD) }; }) };
      for (const p of m.parts) if (p.cap) { p.cap.setColorAt(0, hotCol); p.cap.castShadow = false; }
      molds.set(key, m); return m;
    }
    const scrap = (m) => { for (const s of m.parts) { s.meshes.forEach(drop); if (s.cap) drop(s.cap); } };
    const capMat = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }); let keep = null, base = null; // base, gilt: 보통 허수아비와 보물 허수아비의 모델(kind), 썰린 것을 칠하는 재질(dead), 가까운 것(near)과 먼 것(far)을 그리는 몸. gilt는 처음 나올 때 만든다. keep: 등급이 바뀌어도 셰이더가 버려지지 않게 붙들어 두는 빈 그림

    function drop(o) { scene.remove(o); o.dispose(); o.geometry.dispose(); }
    function build(p) {
      molds.forEach(scrap); molds.clear();
      for (const o of [base, gilt]) if (o) { drop(o.near); drop(o.far); o.kind.head.map.dispose(); o.face.dispose(); o.near.material.dispose(); o.dead.dispose(); }
      level = p; base = dress(false); gilt = null; ({ kind } = base); moved = true;
      if (!keep) { const g = Dummy.pack(kind, kind.parts.slice(0, 1)).geo, c = g.clone(); c.setAttribute('color', g.attributes.tint); keep = [instanced(g, Dummy.skin(kind), 1), instanced(c, capMat, 1)]; keep[1].setColorAt(0, hotCol); keep[1].castShadow = false; for (const o of keep) { o.setMatrixAt(0, zero); o.visible = false; } }
    }
    function dress(rich) {
      const kind = Dummy.model(Logic.tierOf(level), Logic.rankOfFarm(level), false, rich), low = Dummy.model(Logic.tierOf(level), Logic.rankOfFarm(level), false, rich, kind), face = Dummy.deadFace(kind), mat = Dummy.skin(kind);
      const o = { kind, face, dead: Dummy.skin(kind, face), near: instanced(Dummy.pack(kind, kind.parts).geo, mat, MAX), far: instanced(Dummy.pack(low, low.parts).geo, mat, MAX), away: 0, all: 0 };
      o.near.castShadow = false; o.far.onBeforeRender = () => { o.far.count = o.away; }; o.far.onAfterRender = () => { o.far.count = o.all; }; return o; // far는 그림자에는 모두, 화면에는 앞의 away개만 그린다
    }
    // 서 있는 것만 골라 담는다. 등 뒤에 있는 것은 그림자만 그린다
    function gather(P) {
      const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
      for (const o of [base, gilt]) if (o) {
        const back = []; let near = 0, far = 0;
        for (const d of list) { if (!d.up || !d.at || !!d.rich !== (o === gilt)) continue; const x = d.x - P.x, z = d.z - P.z, seen = x * fx + z * fz > -1; if (seen && x * x + z * z >= NEAR * NEAR) o.far.setMatrixAt(far++, d.at); else { back.push(d); if (seen) o.near.setMatrixAt(near++, d.at); } }
        o.away = far; for (const d of back) o.far.setMatrixAt(far++, d.at); o.all = o.far.count = far; o.near.count = near; o.near.visible = near > 0; o.far.visible = far > 0; o.near.instanceMatrix.needsUpdate = o.far.instanceMatrix.needsUpdate = true;
      }
    }

    // ── 서기 ──
    const HIGH = 2.6, WIDE = 0.22, BODY = 0.3, max = () => Logic.farmHp(level);
    function put(d, still, all) {
      const rich = all || lucky(); if (rich) gilt ??= dress(true); moved = true; alive++;
      d.at = null; d.lift = null; Object.assign(d, { ...d.home, rich, yaw: Math.PI + rnd(-0.07, 0.07), hp: max(), max: max(), blow: null, up: true, y: still ? 0 : HIGH, vy: 0, delay: rnd(0, 0.3), falling: !still, face: 0, wx: 0, wz: 0, vx: 0, vz: 0, pulled: 0 }); d.ring[2] = still ? WIDE : -BODY;
    }
    // 모든 자리에 새로 세운다. still: 떨어뜨리지 않고 서 있게
    function wave(still) { alive = 0; const all = !still && flood(); for (const d of list) put(d, still, all); walls(); }
    // p: 등급, c·r: 가로와 세로로 몇씩 서는가. 하나라도 바뀌었으면 모두 새로 선다
    function set(p, c, r, still) { const same = c === cols && r === rows; if (p === level && same) return; if (p !== level) build(p); if (!same) plant(c, r); wave(still); }
    function walls() { circles.length = 0; for (const d of list) if (d.up) circles.push(d.ring); moved = true; } // 떨어지는 동안에는 둘레가 서서히 넓어져서, 그 자리에 선 사람을 부드럽게 밀어낸다

    // ── 맞기 ──
    const standing = (d) => d.up && !d.falling;
    const all = () => [...extra, ...list];
    const pick = (area, P) => all().filter((d) => standing(d) && Logic.inArea(area, P, d.x, d.z)).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z)); // 가까운 것부터
    function nearest(P) { let best = null, r = Infinity; for (const d of list) if (d.up) { const k = Math.hypot(d.x - P.x, d.z - P.z); if (k < r) { r = k; best = d; } } return best; }
    // 맞고 흔들린다. face: 때린 사람이 있는 쪽, way: 벤 쪽, k: 세기
    const cap = (v) => Math.max(-9, Math.min(9, v));
    function knock(d, face, way, k) { d.face = face; d.vx = cap(d.vx - 1.6 - 2.6 * k); d.vz = cap(d.vz + (2 + 3.4 * k) * way); }
    // at 둘레 r 안에 선 것들을 c로 끌어당긴다. 한 점에 겹치지 않게 조금씩 떨어져 멈춘다
    function pull(at, r, c, dt, who = list, rate = 5.5) { // who: 이것들만 끈다
      const k = 1 - Math.exp(-dt * rate); who.forEach((d, i) => { if (!standing(d) || d.npc || Math.hypot(d.x - at.x, d.z - at.z) > r + 0.3) return; const a = i * 2.4, m = 0.5 + 0.21 * Math.sqrt(i); d.x += (c.x + Math.cos(a) * m - d.x) * k; d.z += (c.z + Math.sin(a) * m - d.z) * k; const x = d.x - at.x, z = d.z - at.z, e = Math.hypot(x, z) || 1; if (e < 1.5) { d.x = at.x + (x / e) * 1.5; d.z = at.z + (z / e) * 1.5; } d.vz += 9 * dt; d.pulled = 0.25; }); moved = true; // 사람을 뚫고 지나가지 않고 비켜 간다
    }
    // 바람에 떠오른다. h: 높이, dur: 떨어질 때까지, delay: 몇 초 뒤에. 떠 있는 동안에도 맞는다
    function lift(d, h, dur, delay = 0) { d.lift = { t: -delay, h, dur }; }
    // 한 번에 썬다. dead: 이번에 썰리는 것들, way: 벤 쪽, apart: 저마다 따로 터지는가, spotOf: 그것의 어디를 겨누었는가(aimAt). 화면에 그을 검흔을 돌려준다: 하나만 벤 자리({ d, face, a, y, u })이거나 모두를 지나는 한 줄(path)
    function fell(dead, id, way, P, apart, spotOf) {
      const faceOf = (d) => Math.atan2(P.x - d.x, P.z - d.z), size = kind.size, one = (d) => { const s = spotOf(d); return { d, face: faceOf(d), ...s, a: through(s.a ?? CUTS[id][0][0], s.u / size, s.y / size)[0] }; }, ride = dead.length > 0 && spotOf(dead[0]).ride, step = (v, n) => Math.round(v / n) * n;
      if (dead.length < 2 || apart || ride || id === 'split') { // ride: 날아가는 것이 저마다 지나간 높이에서 썬다
        const any = [1, 1.25, 1.5][(Math.random() * 3) | 0]; // 겨누지 않은 것이 따로 터질 때의 높이. 틀을 너무 많이 만들지 않게 한 번에 하나만 쓴다
        for (const d of dead) { const s = spotOf(d), y = apart && !s.direct ? any : step(s.y / size, 0.06); cut(d, id, faceOf(d), P, { cuts: CUTS[id].slice(0, id === 'cross' ? 2 : 1).map(([a], i) => through(i || s.a === undefined ? a : step(s.a, 0.05), step(s.u / size, 0.08), y)) }); }
        return dead.length < 2 ? dead.map(one) : apart || ride ? [] : [one(dead.reduce((a, b) => (Math.hypot(a.x - P.x, a.z - P.z) < Math.hypot(b.x - P.x, b.z - P.z) ? a : b)))]; } // 세로로 가를 때는 맨 앞에만 긋는다
      const c = Math.cos(P.yaw), s = Math.sin(P.yaw), side = (x, z) => (x - P.x) * c - (z - P.z) * s, us = dead.map((d) => side(d.x, d.z)), lo = Math.min(...us), hi = Math.max(...us);
      const aimed = dead.map(spotOf).reduce((a, b) => (b.off < a.off ? b : a)), pin = clamp(0, lo, hi), k = Math.min(TILT[id], BAND / Math.max(0.4, hi - pin, pin - lo)) * way, planes = id === 'cross' ? [[k, 0.15], [-k, -0.15]] : [[k, 0]], level = ([k, y], u) => clamp(aimed.y + y + k * (u - pin), LOW * size, TOP * size); // 시선이 닿은 곳을 지나는 면. level: 옆으로 u만큼 간 곳에서 그 면의 높이
      dead.forEach((d, i) => cut(d, id, P.yaw, P, { cuts: planes.map((p) => [Math.atan(step(p[0], 0.04)), step(level(p, us[i]) / size + LEAN * FRONT, RUNG), 0]), push: -way, wait: ((way > 0 ? hi - us[i] : us[i] - lo) / (hi - lo || 1)) * 0.07 }));
      // 검흔은 저마다의 방향에서 맨 앞에 있는 것들을 이어 지난다
      const spots = dead.map((d) => ({ a: Math.atan2(side(d.x, d.z), -(d.x - P.x) * s - (d.z - P.z) * c), r: Math.hypot(d.x - P.x, d.z - P.z) })).sort((p, q) => p.a - q.a), front = spots.filter((p) => !spots.some((q) => q.r < p.r - 0.7 && Math.abs(q.a - p.a) < 0.75 / q.r));
      const first = front[0], last = front[front.length - 1], a0 = first.a - 0.62 / Math.max(1, first.r), a1 = last.a + 0.62 / Math.max(1, last.r);
      return planes.map((p) => ({ path: Array.from({ length: LINE }, (_, i) => {
        const a = a0 + ((a1 - a0) * i) / (LINE - 1); let j = 0; while (j < front.length - 1 && front[j + 1].a < a) j++; const f = front[j], g = front[Math.min(j + 1, front.length - 1)], m = g.a > f.a ? Math.min(1, Math.max(0, (a - f.a) / (g.a - f.a))) : 0, r = Math.max(0.8, f.r + (g.r - f.r) * m * m * (3 - 2 * m) - 0.3), u = Math.sin(a) * r, w = Math.cos(a) * r;
        return new T.Vector3(P.x + u * c - w * s, level(p, u), P.z - u * s - w * c);
      }) }));
    }
    // 충격파가 다리를 썬다. from에서 멀어지는 쪽으로 넘어지고, 벤 사람 쪽으로는 쓰러지지 않는다. 가까운 것부터 차례로 넘어간다
    function topple(dead, from, P) {
      for (const d of dead) {
        let x = d.x - from.x, z = d.z - from.z; const far = Math.hypot(x, z), px = P.x - d.x, pz = P.z - d.z, r = Math.hypot(px, pz) || 1, near = Math.max(0, (x * px + z * pz) / r); x -= (near * px) / r; z -= (near * pz) / r; if (Math.hypot(x, z) < 0.2) { x = -px; z = -pz; }
        cut(d, 'leg', Math.atan2(-x, -z), P, { wait: far * 0.045 });
      }
    }
    // 하나가 썰린다. face: 벤 사람이 있는 쪽. 다 썰고 나서 walls를 부른다
    function cut(d, id, face, player, { cuts, push = 0, wait = 0 } = {}) {
      const high = d.y || 0; d.up = false; d.lift = null; moved = true; if (!--alive) again = AGAIN * rest();
      const m = moldOf(id, id === 'leg' ? 0 : face - d.yaw, d.rich, cuts), inner = d.yaw - face, size = kind.size, room = Math.max(0, Math.hypot(d.x - player.x, d.z - player.z) - 1.05);
      for (const s of m.parts) {
        const pos = s.c.clone().applyAxisAngle(UP, inner).multiplyScalar(size); pos.y += high; if (s.live.length >= HOLD) s.live.shift();
        s.live.push(shard({ t: -wait, push, pos, foot: pos.clone(), base: s.base && high < 0.2, n: m.n, side: push ? push * 0.25 : pos.x, half: id === 'split' ? Math.sign(pos.x) || 1 : 0, tip: id === 'leg' && !s.base && high < 0.2 ? LEG * size : 0, roll: rnd(-0.25, 0.25), room, x: d.x, z: d.z, face, inner }));
      }
    }
    const worldOf = (p, out = v3) => out.copy(p.pos).applyAxisAngle(UP, p.face).add(sc.set(p.x, 0, p.z));

    const seen = { x: 0, z: 0, yaw: 0 };
    function update(dt, P) {
      if (!alive && (again -= dt) <= 0) wave(); let any = moved;
      list.forEach((d) => {
        if (!d.up) return;
        if (d.falling) {
          any = true; if ((d.delay -= dt) > 0) return;
          d.vy -= 26 * dt; d.y += d.vy * dt; d.ring[2] = -BODY + (WIDE + BODY) * Math.min(1, 1 - d.y / HIGH); if (d.y <= 0) { d.y = 0; d.falling = false; d.vz = 1.2; d.vx = 1.5; d.face = d.yaw; onLand(d); }
        }
        if (d.lift) { const l = d.lift; l.t += dt; const u = Math.min(1, Math.max(0, l.t / l.dur)); d.y = l.h * Math.sin(Math.PI * u) ** 0.6; if (u > 0) { d.vz += Math.sin(l.t * 9 + d.home.x) * 26 * dt; any = d.was = true; } if (u >= 1) { d.lift = null; d.y = 0; d.vx = 1.5; onLand(d); } }
        const live = Math.abs(d.wx) + Math.abs(d.wz) + (Math.abs(d.vx) + Math.abs(d.vz)) * 0.1 > 0.0008;
        if (live) for (let k = 0; k < 2; k++) { const h = dt / 2; d.vx += (-d.wx * 190 - d.vx * 7) * h; d.vz += (-d.wz * 170 - d.vz * 6.5) * h; d.wx += d.vx * h; d.wz += d.vz * h; }
        // 블랙홀에 끌려갔으면 제자리로 돌아온다
        if (d.pulled > 0) d.pulled -= dt; else if (d.x !== d.home.x || d.z !== d.home.z) { const k = 1 - Math.exp(-dt * 6); d.x += (d.home.x - d.x) * k; d.z += (d.home.z - d.z) * k; if (Math.hypot(d.x - d.home.x, d.z - d.home.z) < 0.01) Object.assign(d, d.home); any = d.was = true; }
        if (!live && !d.falling && d.at && !d.was) return; d.was = live || d.falling; any = true;
        q2.setFromAxisAngle(UP, d.face); q.copy(q2).multiply(q4.copy(q2).invert().premultiply(q3.setFromEuler(e.set(d.wx * 0.6, 0, d.wz * 0.6)))).multiply(q2.setFromAxisAngle(UP, d.yaw));
        (d.at ??= new T.Matrix4()).compose(v3.set(d.x, d.y, d.z), q, sc.set(kind.size, kind.size * (d.falling ? 1.03 : 1 + d.vx * 0.006), kind.size));
      });
      busy = any; if (any || Math.abs(P.x - seen.x) + Math.abs(P.z - seen.z) > 0.3 || Math.abs(P.yaw - seen.yaw) > 0.05) { seen.x = P.x; seen.z = P.z; seen.yaw = P.yaw; gather(P); } moved = false;
      if (any) { let k = 0; for (const d of list) if (d.rich && d.up && !d.falling) beams.setMatrixAt(k++, mx.makeTranslation(d.x, 0, d.z)); beams.count = k; beams.visible = k > 0; beams.instanceMatrix.needsUpdate = true; }
      // 조각
      for (const m of molds.values()) for (const s of m.parts) {
        const live = s.live; if (!live.length && !s.on) continue; busy = true;
        for (const p of live) { fall(p, dt, onThud && ((o, k) => onThud(worldOf(o), k))); if (!p.base && !p.half && !p.tip) p.pos.z = Math.min(p.pos.z, Math.max(p.foot.z, p.room)); } // 벤 사람 코앞까지 밀려오지 않는다
        while (live.length && live[0].t > LIFE) live.shift();
        live.forEach((p, i) => {
          q.setFromAxisAngle(UP, p.face).multiply(q2.setFromEuler(p.rot)); q.multiply(q2.setFromAxisAngle(UP, p.inner)); const k = Math.min(1, Math.max(0, (Math.hypot(worldOf(p, v3).x - P.x, v3.z - P.z, v3.y - 1.62) - 0.6) / 0.35)); mx.compose(v3, q, sc.setScalar(kind.size * k)); // 눈앞을 가리는 조각은 줄인다
          for (const o of s.meshes) o.setMatrixAt(i, mx); if (s.cap) { s.cap.setMatrixAt(i, mx); s.cap.setColorAt(i, hotCol.setScalar(0.72 + 2.6 * Math.exp(-p.t * 2.6))); }
        });
        s.on = live.length > 0; for (const o of s.cap ? [...s.meshes, s.cap] : s.meshes) { o.count = live.length; o.visible = s.on; o.instanceMatrix.needsUpdate = true; } if (s.cap?.instanceColor) s.cap.instanceColor.needsUpdate = true;
      }
    }
    function clear() { for (const m of molds.values()) for (const s of m.parts) s.live.length = 0; }
    return { set, wave, pick, all, extra, standing, nearest, knock, pull, lift, walls, fell, topple, update, clear, list, get busy() { return busy; }, get alive() { return alive; }, get kind() { return kind; }, get size() { return kind.size; } };
  }
  return { create, fall, shard, normalOf, gaze, aimAt, through, planeOf, CUTS, CUT, LEG, LIFE, AGAIN, turn };
})();
