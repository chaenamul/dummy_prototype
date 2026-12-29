// 무대: 하늘, 논, 산, 그리고 한 줄로 이어진 세 공간. 도전 공간(원점)과 연습 공간 사이에 대장간과 상인, 슬롯머신이 있는 정비 공간이 있다. 상인과 슬롯머신 허수아비는 folk.js가 세운다.
window.World = (function () {
  'use strict';
  const T = THREE;

  // ── 여러 도형을 색 입혀 한 덩어리로 (드로우콜 절약) ──
  function merge(items) {
    const pos = [], nor = [], col = [], c = new T.Color(), v = new T.Vector3(), nm = new T.Matrix3();
    for (const it of items) {
      const g = it.geo.index ? it.geo.toNonIndexed() : it.geo;
      const m = it.m || new T.Matrix4();
      nm.getNormalMatrix(m);
      c.set(it.color);
      const p = g.attributes.position, n = g.attributes.normal;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(m); pos.push(v.x, v.y, v.z);
        v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z);
        const k = it.shade ? it.shade(i, p) : 1;
        col.push(c.r * k, c.g * k, c.b * k);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    return g;
  }
  const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
    new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));
  const box = (w, h, d) => new T.BoxGeometry(w, h, d);
  const cyl = (a, b, h, s = 10) => new T.CylinderGeometry(a, b, h, s);
  const rock = (r) => new T.IcosahedronGeometry(r, 0);

  // 씨앗 고정 난수: 열 때마다 같은 풍경
  let seed = 20261;
  const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const between = (a, b) => a + (b - a) * R();

  // ── 시간대: 도전용 허수아비의 재질이 바뀔 때마다 흐른다 ──
  const TIMES = [
    { at: 0, top: '#1579bd', hor: '#bfe3e6', sun: '#fff1cf', si: 3.0, hemi: 0.85, field: '#e3b23c', hill: '#4e8f7a', star: 0 },
    { at: 9, top: '#2a7fbd', hor: '#fbe7bd', sun: '#ffe2a6', si: 3.1, hemi: 0.8, field: '#e8a92f', hill: '#5b8a63', star: 0 },
    { at: 17, top: '#4a5fae', hor: '#ff9d5e', sun: '#ffb26b', si: 3.0, hemi: 0.75, field: '#dd8a35', hill: '#7a4f6b', star: 0.1 },
    { at: 25, top: '#29235f', hor: '#d0567f', sun: '#ff9aa0', si: 2.5, hemi: 0.85, field: '#a65a62', hill: '#46295c', star: 0.5 },
    { at: 34, top: '#071233', hor: '#2f6d94', sun: '#b9d4ff', si: 2.5, hemi: 1.1, field: '#5f7f9c', hill: '#142a4c', star: 1 },
    { at: 44, top: '#080314', hor: '#6a1f8f', sun: '#e2b8ff', si: 2.6, hemi: 1.1, field: '#7b57c9', hill: '#241044', star: 1 },
  ];
  function timeAt(tier) {
    let i = 0;
    while (i < TIMES.length - 2 && tier >= TIMES[i + 1].at) i++;
    const a = TIMES[i], b = TIMES[i + 1], k = Math.min(1, Math.max(0, (tier - a.at) / (b.at - a.at)));
    const out = {};
    for (const key of ['top', 'hor', 'sun', 'field', 'hill']) out[key] = new T.Color(a[key]).lerp(new T.Color(b[key]), k);
    for (const key of ['si', 'hemi', 'star']) out[key] = a[key] + (b[key] - a[key]) * k;
    return out;
  }

  function skyMaterial(u) {
    return new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false, uniforms: u,
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `
        varying vec3 d; uniform vec3 top, hor, sun, ground; uniform vec3 omen; uniform float star, t, dim, om;
        float h31(vec3 p){ p = fract(p*vec3(.1031,.11369,.13787)); p += dot(p,p.yzx+19.19); return fract((p.x+p.y)*p.z); }
        void main(){
          vec3 n = normalize(d);
          float y = max(n.y, 0.);
          vec3 c = mix(hor, top, pow(y, .5));
          float g = max(dot(n, normalize(vec3(-.35,.16,-1.))), 0.);
          c += sun * (pow(g, 10.)*.14 + pow(g, 90.)*.3);
          c = mix(c, omen*(.35 + .9*pow(1.-y, 2.2)) + omen*dot(c, vec3(.3,.4,.2))*.35, om);
          if (star > 0.) {
            vec3 q = n*150., id = floor(q); float r = h31(id);
            float s = smoothstep(.42, .05, length(fract(q)-.5)) * step(.988, r);
            c += vec3(1.)*s*star*(.5+.5*sin(t*2.+r*900.))*smoothstep(.02,.3,n.y);
          }
          c = mix(c, ground, smoothstep(.0, -.06, n.y));
          gl_FragColor = vec4(mix(c, vec3(dot(c, vec3(.2,.35,.3))) * vec3(.42,.5,.62), dim), 1.);
          #include <colorspace_fragment>
        }`,
    });
  }
  // 금속에 비칠 하늘과 조명 판
  function mirrored(sky) {
    const s = new T.Scene(); s.add(new T.Mesh(new T.SphereGeometry(50, 24, 16), sky));
    for (const [x, y, z, w, h, i] of [[8, 9, 8, 5, 9, 9], [-11, 6, 3, 2.5, 12, 6], [0, 14, -4, 12, 3, 5], [3, 2, 12, 9, 1.2, 4]]) {
      const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(i, i, i), side: T.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
    }
    return s;
  }
  // 검에는 논 색이 물들지 않는 중립 반사광을 쓴다 (은은 은으로, 강철은 강철로 보이게)
  function studioOf(renderer) {
    const v = (c) => ({ value: new T.Color(c) }), gray = { top: v('#9fb6c4'), hor: v('#e4ebee'), sun: v('#ffffff'), ground: v('#4a5054'), star: { value: 0 }, dim: { value: 0 }, t: { value: 0 } };
    return new T.PMREMGenerator(renderer).fromScene(mirrored(skyMaterial(gray)), 0.02, 0.1, 100).texture;
  }

  // 겹겹이 멀어지는 산 능선
  function ridge(radius, height, bumps, s) {
    const n = 180, p = [];
    const h = (a) => height * (0.45 + 0.3 * Math.sin(a * bumps + s) + 0.18 * Math.sin(a * Math.round(bumps * 2.3) + s * 3) + 0.08 * Math.sin(a * Math.round(bumps * 6.1) + s * 7));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2;
      const ax = Math.cos(a) * radius, az = Math.sin(a) * radius, bx = Math.cos(b) * radius, bz = Math.sin(b) * radius;
      const ha = Math.max(1, h(a)), hb = Math.max(1, h(b));
      p.push(ax, -2, az, bx, -2, bz, bx, hb, bz, ax, -2, az, bx, hb, bz, ax, ha, az);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    return g;
  }

  // 흙바닥. 가장자리는 논으로 스며든다. square: 네모난 마당
  function dirtTexture(square) {
    const c = document.createElement('canvas'); c.width = c.height = 1024;
    const x = c.getContext('2d'); x.scale(2, 2);
    if (square) { x.filter = 'blur(7px)'; x.fillStyle = '#a98149'; x.fillRect(16, 16, 480, 480); x.filter = 'blur(16px)'; x.fillStyle = '#cba673'; x.fillRect(34, 34, 444, 444); x.filter = 'none'; } else {
      const g = x.createRadialGradient(256, 256, 40, 256, 256, 256);
      g.addColorStop(0, '#d9b98a'); g.addColorStop(0.7, '#c39c6a'); g.addColorStop(0.93, '#a98149'); g.addColorStop(1, 'rgba(169,129,73,0)');
      x.fillStyle = g; x.fillRect(0, 0, 512, 512);
    }
    const spot = (k) => { if (square) return [256 + between(-k, k), 256 + between(-k, k)]; const a = R() * 6.28, r = Math.sqrt(R()) * k; return [256 + Math.cos(a) * r, 256 + Math.sin(a) * r]; };
    for (let i = 0; i < 2600; i++) {
      const [px, py] = spot(232); x.fillStyle = R() < 0.5 ? 'rgba(90,60,30,.13)' : 'rgba(255,238,200,.2)';
      x.beginPath(); x.ellipse(px, py, between(0.6, 3.6), between(0.6, 1.8), R() * 3, 0, 7); x.fill();
    }
    x.strokeStyle = 'rgba(226,178,70,.75)'; x.lineWidth = 0.8; // 떨어진 지푸라기
    for (let i = 0; i < (square ? 1500 : 500); i++) { const [px, py] = spot(212), b = R() * 3.14; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(b) * 5, py + Math.sin(b) * 5); x.stroke(); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }
  // 도전 공간의 바닥: 검은 흙 위에 돌을 둥글게 깔았다
  function stoneTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 1024;
    const x = c.getContext('2d'), g = x.createRadialGradient(512, 512, 120, 512, 512, 512); x.lineJoin = 'round';
    g.addColorStop(0, '#34373a'); g.addColorStop(0.86, '#2b2d2c'); g.addColorStop(1, 'rgba(48,44,34,0)'); x.fillStyle = g; x.fillRect(0, 0, 1024, 1024);
    const rings = [[0, 74, 1], [82, 150, 8], [158, 232, 13], [240, 318, 18], [326, 398, 24]];
    for (const [a, b, n] of rings) for (let i = 0; i < n; i++) {
      const o = a * 0.013, t0 = o + (i / n) * 6.2832 + 0.016, t1 = o + ((i + 1) / n) * 6.2832 - 0.016, k = between(0.8, 1.12), v = (h) => Math.round(h * k);
      x.fillStyle = `rgb(${v(104)},${v(108)},${v(110)})`; x.beginPath(); if (n === 1) x.arc(512, 512, b, 0, 7); else { x.arc(512, 512, b, t0, t1); x.arc(512, 512, a, t1, t0, true); } x.closePath(); x.fill();
    }
    x.strokeStyle = 'rgba(150,40,26,.55)'; x.lineWidth = 7; x.beginPath(); x.arc(512, 512, 154, 0, 7); x.stroke(); x.beginPath(); x.arc(512, 512, 402, 0, 7); x.stroke();
    for (let i = 0; i < 2600; i++) { const a = R() * 6.28, r = Math.sqrt(R()) * 470; x.fillStyle = R() < 0.55 ? 'rgba(12,14,16,.2)' : 'rgba(220,226,226,.09)'; x.beginPath(); x.ellipse(512 + Math.cos(a) * r, 512 + Math.sin(a) * r, between(1, 7), between(1, 4), R() * 3, 0, 7); x.fill(); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
  }

  // ── 계기판: 한 방이 최대 체력의 몇 분의 일인가. 큰 눈금 한 칸이 2배다 ──
  const GA = [-2.2, 1.35], TWOS = 4, REST = -2.45; // 바늘 각도: 1/16(2배씩 TWOS칸) → 최대 체력, 쉴 때
  const gaugeAngle = (ratio) => { if (!(ratio > 0)) return REST; const k = 1 + Math.log2(ratio) / TWOS; return Math.max(-2.3, Math.min(2.3, GA[0] + (GA[1] - GA[0]) * k)); };
  function dialTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const x = c.getContext('2d'), up = (a) => a - Math.PI / 2, font = (px) => { x.font = `500 ${px}px "SB Aggro", sans-serif`; };
    x.translate(256, 256);
    x.fillStyle = '#fbfbf5'; x.beginPath(); x.arc(0, 0, 250, 0, 7); x.fill();
    x.lineWidth = 46; x.strokeStyle = '#e5482d'; x.beginPath(); x.arc(0, 0, 205, up(GA[1]), up(2.4)); x.stroke(); // 여기부터는 썰린다
    x.strokeStyle = '#172322';
    for (let i = 0; i <= 4 * TWOS; i++) {
      const k = Math.floor(i / 4) + Math.log2(1 + (i % 4) / 4), a = up(GA[0] + ((GA[1] - GA[0]) * k) / TWOS), big = i % 4 === 0, r = big ? 178 : 205;
      x.lineWidth = big ? 9 : 3; x.beginPath(); x.moveTo(Math.cos(a) * 230, Math.sin(a) * 230); x.lineTo(Math.cos(a) * r, Math.sin(a) * r); x.stroke();
    }
    x.fillStyle = '#172322'; x.textBaseline = 'middle'; font(46); x.textAlign = 'center';
    [['1/16', -90, 70], ['1/4', -52, -112]].forEach(([t, px, py]) => x.fillText(t, px, py));
    x.fillStyle = '#e5482d'; font(54); x.fillText('썰림', 100, 62);
    x.fillStyle = '#172322'; font(32); x.fillText('최대 체력 대비', 0, 178);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
    return t;
  }

  // ── 배치 ──
  // 원점이 도전용의 자리다. +z 쪽으로 돌길을 따라가면 정비 공간(CENTER)이고, 더 가면 연습 공간이다. FIELD: 연습용 맨 앞줄의 가운데
  const CENTER = [0, 17], FIELD = { x: 0, z: 28.4 }, RING = 7, PLAZA = 8.2;
  const AREAS = [{ x: 0, z: 0, r: RING }, { x0: -1.7, x1: 1.7, z0: 5, z1: 11 }, { x: CENTER[0], z: CENTER[1], r: PLAZA }, { x0: -8, x1: 8, z0: 23.9, z1: 42 }]; // 걸어 다닐 수 있는 곳: 도전 공간, 돌길, 정비 공간, 연습 공간
  const inAreas = (x, z, m = 0) => AREAS.some((a) => (a.r ? Math.hypot(x - a.x, z - a.z) < a.r + m : x > a.x0 - m && x < a.x1 + m && z > a.z0 - m && z < a.z1 + m));
  const TURN = (80 * Math.PI) / 180, FAR = 6.2; // 대장간: 도는 각도, 정비 공간의 가운데에서 떨어진 거리
  const SMITHY = new T.Vector3(CENTER[0] - Math.sin(TURN) * FAR, 0, CENTER[1] - Math.cos(TURN) * FAR);
  const cosT = Math.cos(TURN), sinT = Math.sin(TURN), inForge = (x, z) => [SMITHY.x + x * cosT + z * sinT, SMITHY.z + z * cosT - x * sinT]; // 대장간 안쪽 좌표 → 마당 좌표
  // 대장간은 집 없이 돌바닥 위에 차린 자리다. 안쪽 좌표는 가운데에서 봤을 때 오른쪽이 +x, 앞이 +z다. 가운데에 모루가 있고 뒤에 화덕과 풀무, 둘레에 연장과 재료를 둔다. 모루 말고는 꾸밈이다
  const ANVIL = [0.1, -0.35], HEARTH = [-0.95, -1.95], BUCKET = [1.12, -0.5], RACK = [1.45, -2.05], GRIND = [2.45, 0.35], COAL = [-2.75, -0.55], INGOT = [-2.1, 0.75], SWORDS = [2.75, -1.2];
  const JARS = [[-6.7, 12, 0.5], [-5.95, 11.2, 0.62], [-5.2, 10.6, 0.42]], TREE = [-6.3, 22.2], GAUGE = [1.6, -0.6, 0.32], NARROW = [1.32, -1.15]; // NARROW: 세로 화면에서 계기판이 잘리지 않게 안쪽으로 옮긴 자리
  // 상인과 슬롯머신은 정비 공간의 가운데를 보고 선다. yaw 0은 +z를 본다. PAD: 슬롯머신 앞의 키패드, ALTAR: 환생 제단. 대장간과 도전 공간 사이에 있다
  const toHub = (x, z) => ({ x, z, yaw: Math.atan2(CENTER[0] - x, CENTER[1] - z) }), off = (o, fwd, side) => ({ x: o.x + Math.sin(o.yaw) * fwd + Math.cos(o.yaw) * side, z: o.z + Math.cos(o.yaw) * fwd - Math.sin(o.yaw) * side, yaw: o.yaw });
  const MERCHANT = toHub(5.7, 20), SLOT = toHub(5.6, 14), PAD = off(SLOT, 1.15, -0.72), ALTAR = [-4.3, 12.2];
  const GATE = 9.2, STONES = [[-5.9, -2.6, 2.6], [-4.6, -4.6, 3.3], [-2.4, -6, 2.9], [0, -6.6, 4], [2.4, -6, 3], [4.6, -4.6, 3.4], [5.9, -2.6, 2.7]], LAMPS = [[-2.5, 6.9], [2.5, 6.9], [-2.6, 11.3], [2.6, 11.3]]; // 홍살문, 둘러선 돌, 석등
  const SOLID = {
    areas: AREAS,
    forge: { x: SMITHY.x, z: SMITHY.z, cos: cosT, sin: sinT }, // boxes는 이 자리와 방향을 기준으로 한 [x0, x1, z0, z1]
    boxes: [[HEARTH[0] - 0.85, HEARTH[0] + 0.85, HEARTH[1] - 0.5, HEARTH[1] + 0.5], [HEARTH[0] - 2, HEARTH[0] - 0.85, HEARTH[1] - 0.3, HEARTH[1] + 0.3], [RACK[0] - 0.8, RACK[0] + 0.8, RACK[1] - 0.12, RACK[1] + 0.12], [GRIND[0] - 0.3, GRIND[0] + 0.3, GRIND[1] - 0.45, GRIND[1] + 0.45]], // 화덕, 풀무, 연장 걸이, 숫돌
    circles: [
      [0, 0, 0.4], [...inForge(...ANVIL), 0.38], [...inForge(ANVIL[0] - 0.5, ANVIL[1]), 0.12], [...inForge(...BUCKET), 0.32], [...inForge(...COAL), 0.55], [...inForge(...INGOT), 0.42], [...inForge(...SWORDS), 0.32],
      ...JARS.map(([x, z, s]) => [x, z, s * 0.85]), [...TREE, 0.3], GAUGE, [...ALTAR, 0.62], ...STONES.map(([x, z]) => [x, z, 0.5]), ...LAMPS.map((q) => [...q, 0.28]), [-1.9, GATE, 0.16], [1.9, GATE, 0.16],
      [MERCHANT.x, MERCHANT.z, 0.36], ...[-0.9, -0.45, 0, 0.45, 0.9].map((u) => { const q = off(MERCHANT, 0.75, u); return [q.x, q.z, 0.3]; }), ...[-1.25, 1.25].map((u) => { const q = off(MERCHANT, -0.55, u); return [q.x, q.z, 0.4]; }), [SLOT.x, SLOT.z, 0.42], [PAD.x, PAD.z, 0.2],
    ],
    crowd: [], // 서 있는 연습용. crowd.js가 채운다
  };
  // 조준할 수 있는 것: 상자 [x0, y0, z0, x1, y1, z1]. 모루는 대장간 안쪽 좌표, 나머지는 마당 좌표다
  const cube = (x, z, w, h) => [x - w, 0, z - w, x + w, h, z + w];
  const REACHABLE = {
    altar: cube(...ALTAR, 0.6, 1.9), merchant: cube(MERCHANT.x + Math.sin(MERCHANT.yaw) * 0.3, MERCHANT.z + Math.cos(MERCHANT.yaw) * 0.3, 0.95, 2.4),
    anvil: [ANVIL[0] - 0.64, 0, ANVIL[1] - 0.36, ANVIL[0] + 0.45, 1.14, ANVIL[1] + 0.36],
  };

  // 모루: 옆모습을 밀어 만든 몸통에 뿔과 윗판을 붙인다. 윗면 높이가 0.86, 가운데가 x=0
  function anvil(x, z) {
    const s = new T.Shape();
    s.moveTo(-0.2, 0.555); s.lineTo(0.2, 0.555); s.quadraticCurveTo(0.105, 0.6, 0.105, 0.665); s.quadraticCurveTo(0.115, 0.725, 0.2, 0.75);
    s.lineTo(0.3, 0.8); s.lineTo(0.3, 0.83); s.lineTo(-0.3, 0.83); s.lineTo(-0.3, 0.765); s.quadraticCurveTo(-0.115, 0.725, -0.105, 0.665); s.quadraticCurveTo(-0.105, 0.6, -0.2, 0.555);
    const body = new T.ExtrudeGeometry(s, { depth: 0.13, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.012, bevelSegments: 1, curveSegments: 5 }); body.translate(0, 0, -0.065);
    const horn = new T.ConeGeometry(0.088, 0.36, 14, 4), p = horn.attributes.position; // 뿔 끝이 살짝 들린다
    for (let i = 0; i < p.count; i++) { const k = p.getY(i) / 0.36 + 0.5; p.setX(i, p.getX(i) + k * k * 0.05); }
    horn.computeVertexNormals();
    const iron = '#4a535a', face = '#7d8890';
    return [
      { geo: box(0.46, 0.045, 0.28), color: iron, m: M(x, 0.54, z) }, { geo: body, color: iron, m: M(x, 0, z) },
      { geo: horn, color: iron, m: M(x - 0.48, 0.752, z, 0, 0, Math.PI / 2, 1, 1, 0.92) },
      { geo: box(0.5, 0.036, 0.215), color: face, m: M(x + 0.06, 0.842, z) }, { geo: box(0.03, 0.002, 0.03), color: '#1d2226', m: M(x + 0.27, 0.8605, z - 0.05) },
    ];
  }

  function create(canvas) {
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true; // 그림자는 필요할 때만 다시 그린다 (update)
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    const small = Math.min(innerWidth, innerHeight) < 560;

    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(46, 1, 0.05, 400);
    scene.add(camera);
    const now = timeAt(0), goal = timeAt(0);
    scene.fog = new T.Fog(now.hor.clone(), 16, 100);

    const u = { top: { value: now.top }, hor: { value: now.hor }, sun: { value: now.sun }, ground: { value: new T.Color('#a98149') }, star: { value: 0 }, dim: { value: 0 }, t: { value: 0 }, omen: { value: new T.Color() }, om: { value: 0 } };
    const sky = new T.Mesh(new T.SphereGeometry(300, 32, 20), skyMaterial(u));
    sky.renderOrder = 6; sky.frustumCulled = false; // 불투명한 것 가운데 맨 나중에 그려서, 가려진 하늘은 칠하지 않는다
    scene.add(sky);

    // 금속에 비칠 주변광
    const pm = new T.PMREMGenerator(renderer), envScene = mirrored(skyMaterial(u)), studio = studioOf(renderer);
    let envRT = null;
    function bakeEnv() {
      const old = envRT, om = u.om.value, st = u.star.value; u.om.value = 0; u.star.value = now.star; // 검이 잠깐 바꾼 하늘은 비치지 않는다
      envRT = pm.fromScene(envScene, 0.02, 0.1, 100);
      u.om.value = om; u.star.value = st; scene.environment = envRT.texture;
      old?.dispose();
    }

    const hemi = new T.HemisphereLight('#ffffff', '#b98d52', now.hemi); scene.add(hemi);
    const sun = new T.DirectionalLight(now.sun, now.si);
    const SUN = new T.Vector3(7, 13, 11.6);
    sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -14.5, right: 14.5, top: 13, bottom: -13, near: 1, far: 42 });
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
    scene.add(sun, sun.target);

    // 그림자는 사람이 있는 곳을 따라다닌다. 그림자 한 칸의 배수로만 띄엄띄엄 옮겨, 가장자리가 떨리지 않고 자주 다시 그리지도 않는다
    const sx = new T.Vector3(0, 1, 0).cross(SUN).normalize(), sy = SUN.clone().cross(sx).normalize(), texel = 29 / sun.shadow.mapSize.x, STEP = Math.round(1.2 / texel) * texel, snap = (v) => Math.round(v / STEP) * STEP, spot = [NaN, NaN];
    function shade(x, z) { const a = snap(sx.x * x + sx.z * z), b = snap(sy.x * x + sy.z * z), d = (SUN.x * x + SUN.z * z) / SUN.lengthSq(); if (a === spot[0] && b === spot[1]) return; spot[0] = a; spot[1] = b; renderer.shadowMap.needsUpdate = true; sun.target.position.copy(sx).multiplyScalar(a).addScaledVector(sy, b).addScaledVector(SUN, d); sun.position.copy(sun.target.position).add(SUN); }
    shade(...CENTER);

    // ── 땅과 논 ──
    const field = new T.Mesh(new T.CircleGeometry(170, 48), new T.MeshLambertMaterial({ color: now.field }));
    field.rotation.x = -Math.PI / 2; field.position.y = -0.03; field.receiveShadow = true; scene.add(field);
    const ground = (geo, map, x, z, order) => { const m = new T.Mesh(geo, new T.MeshLambertMaterial({ map, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.001 * order, z); m.renderOrder = -6 + order; m.receiveShadow = true; scene.add(m); };
    ground(new T.PlaneGeometry(22.4, 21.4), dirtTexture(true), 0, 33, 1); ground(new T.CircleGeometry(PLAZA + 1.6, 48), dirtTexture(), ...CENTER, 2); ground(new T.CircleGeometry(RING + 1.7, 48), stoneTexture(), 0, 0, 3);

    // 벼: 잎 셋에 고개 숙인 이삭 하나
    const blade = (ry, lean, h, w, n = 3) => {
      const g = new T.PlaneGeometry(w, h, 1, n); g.translate(0, h / 2, 0);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const k = p.getY(i) / h; p.setX(i, p.getX(i) * (1 - k * 0.8)); p.setZ(i, k * k * lean); }
      g.computeVertexNormals(); return { geo: g, m: M(0, 0, 0, 0, ry), color: '#fff', shade: (i, q) => 0.45 + 0.6 * (q.getY(i) / h) };
    };
    const ear = { geo: new T.ConeGeometry(0.035, 0.26, 4), color: '#ffe9ae', m: M(0, 0.7, 0.2, 2.35, 0.3) };
    const riceGeo = merge([blade(0, 0.22, 0.72, 0.06), blade(2.1, 0.3, 0.62, 0.06), blade(4.2, 0.26, 0.66, 0.06), ear]);
    const farRice = merge([blade(0, 0.2, 0.72, 0.07, 1), blade(2.1, 0.27, 0.62, 0.07, 1), blade(4.2, 0.24, 0.66, 0.07, 1), { ...ear, geo: new T.ConeGeometry(0.035, 0.26, 3, 1, true) }]); // 멀리 있는 벼
    const riceMat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, color: now.field });
    riceMat.onBeforeCompile = (s) => {
      s.uniforms.t = u.t;
      s.vertexShader = 'uniform float t;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 o = instanceMatrix * vec4(0.,0.,0.,1.);
        float w = sin(t*1.5 + o.x*.45 + o.z*.3)*.6 + sin(t*3.1 + o.x*1.7)*.25;
        transformed.x += w * position.y * position.y * .3;`);
    };
    const nRice = small ? 3600 : 8600, plots = new Map(); // plots: 논을 칸칸이 나눠, 보이는 칸만 그린다
    for (let i = 0; i < nRice; i++) {
      let x, z;
      do {
        const a = R() * Math.PI * 2, r = Math.pow(R(), 0.72) * 34;
        x = Math.cos(a) * r; z = 19 + Math.sin(a) * r * 1.35;
      } while (inAreas(x, z, 0.7) || Math.hypot(x - SMITHY.x, z - SMITHY.z) < 4.5 || Math.hypot(x, z) < RING + 2.2); // 도전 공간 둘레에는 벼가 자라지 않는다
      const s = between(0.85, 1.5);
      const near = inAreas(x, z, 7), key = [Math.floor(x / 11), Math.floor(z / 11), near].join(); if (!plots.has(key)) plots.set(key, { near, l: [] });
      plots.get(key).l.push(M(x, -0.03, z, 0, R() * 6.28, 0, s, s * between(0.9, 1.25), s));
    }
    for (const { near, l } of plots.values()) { const o = new T.InstancedMesh(near ? riceGeo : farRice, riceMat, l.length); l.forEach((m, i) => o.setMatrixAt(i, m)); o.computeBoundingSphere(); o.boundingSphere.radius += 0.6; o.renderOrder = 1; scene.add(o); }

    const hills = [[95, 15, 5, 1, 0.3], [130, 27, 4, 4, 0.55], [170, 46, 3, 8, 0.78]].map(([r, h, b, s, haze]) => {
      const m = new T.Mesh(ridge(r, h, b, s), new T.MeshBasicMaterial({ fog: false, side: T.DoubleSide }));
      m.userData.haze = haze; m.renderOrder = 4 + haze; scene.add(m); return m;
    });

    const puff = new T.MeshBasicMaterial({ color: '#ffffff', fog: false, transparent: true, opacity: 0.85 });
    const clouds = [];
    for (let i = 0; i < 10; i++) {
      const items = [];
      for (let j = 0; j < 6; j++) items.push({ geo: new T.IcosahedronGeometry(1, 2), color: '#ffffff', m: M((j - 2.5) * between(3, 5), between(-0.6, 1.6), 0, 0, 0, 0, between(4, 7), between(1.6, 3.2), 3), shade: (k, p) => 0.86 + 0.14 * p.getY(k) });
      const c = new T.Mesh(merge(items), puff); puff.vertexColors = true;
      c.position.set(i < 6 ? -130 + i * 52 : -120 + (i - 6) * 85, between(38, 66), i < 6 ? -165 : 165); scene.add(c); clouds.push(c);
    }

    // ── 대장간과 마당 ──
    const std = (o) => new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, ...o });
    const solid = (items, mat) => { const m = new T.Mesh(merge(items), mat || std()); m.castShadow = m.receiveShadow = true; return m; };
    const forge = new T.Group(); forge.position.copy(SMITHY); forge.rotation.y = TURN;
    const wood = '#6f4627', iron = '#3f474d', parts = [], add = (geo, color, m, lo = 1, hi = 1) => { const k = between(lo, hi); parts.push({ geo, color, m, shade: () => k }); };
    // 돌바닥: 크기가 조금씩 다른 돌을 깐다. 가장자리로 갈수록 듬성듬성하다
    for (let i = -6; i <= 6; i++) for (let j = -4; j <= 3; j++) { const x = i * 0.56 + (j % 2) * 0.28, z = -0.5 + j * 0.54, e = Math.hypot(x / 3.5, (z + 0.6) / 2.3); if (e > 1 || (e > 0.8 && R() < 0.4)) continue; add(box(between(0.46, 0.53), 0.05, between(0.44, 0.51)), '#7d7a74', M(x, 0.008 + between(0, 0.012), z, 0, between(-0.05, 0.05)), 0.82, 1.1); }
    // 화덕: 돌로 쌓은 몸통 위에 숯불이 타고, 갓과 굴뚝이 연기를 뺀다
    const [hx, hz] = HEARTH;
    for (let y = 0; y < 4; y++) for (const [w, d, ox, oz, n] of [[1.6, 0.2, 0, 0.4, 4], [1.6, 0.2, 0, -0.4, 4], [0.2, 0.6, -0.7, 0, 1], [0.2, 0.6, 0.7, 0, 1]]) for (let i = 0; i < n; i++) { const s = w / n, off = n > 1 && y % 2 ? 0.05 : 0; add(box(s - 0.02, 0.2, d + between(0, 0.04)), '#8a8178', M(hx + ox - w / 2 + s * (i + 0.5) + off * (i % 2 ? 1 : -1), 0.12 + y * 0.215, hz + oz), 0.78, 1.12); }
    add(box(1.3, 0.72, 0.66), '#2a2624', M(hx, 0.38, hz)); add(box(0.62, 0.34, 0.04), '#171312', M(hx, 0.32, hz + 0.53));
    for (let i = 0; i < 44; i++) add(rock(between(0.05, 0.09)), '#26211f', M(hx + between(-0.56, 0.56), 0.79 + between(0, 0.06), hz + between(-0.27, 0.27), R() * 3, R() * 3), 0.7, 1.4);
    for (const x of [-0.72, 0.72]) add(box(0.13, 0.95, 0.13), '#4b4641', M(hx + x, 1.33, hz - 0.38));
    add(new T.CylinderGeometry(0.3, 1.12, 0.62, 4, 1).rotateY(Math.PI / 4), '#5b5550', M(hx, 2.05, hz - 0.08, 0, 0, 0, 1, 1, 0.66)); add(box(0.44, 1.5, 0.34), '#7a7067', M(hx, 3.05, hz - 0.08)); add(box(0.56, 0.12, 0.46), '#5b5550', M(hx, 3.8, hz - 0.08));
    for (let i = 0; i < 6; i++) add(box(0.47, 0.035, 0.37), '#5f574f', M(hx, 2.5 + i * 0.22, hz - 0.08));
    // 달구는 쇠막대 둘이 숯불에 꽂혀 있다
    for (const [x, a] of [[0.16, 0.25], [-0.22, -0.18]]) add(box(0.05, 0.03, 0.9), iron, M(hx + x, 0.93, hz + 0.42, 0.13, a));
    // 풀무: 주름진 가죽 자루와 손잡이
    const bx = hx - 1.42; add(box(0.95, 0.07, 0.5), wood, M(bx, 0.52, hz)); for (const [x, z] of [[-0.4, -0.2], [-0.4, 0.2], [0.4, -0.2], [0.4, 0.2]]) add(box(0.07, 0.5, 0.07), wood, M(bx + x, 0.25, hz + z));
    for (let i = 0; i < 5; i++) add(box(0.86 - (i % 2) * 0.1, 0.075, 0.46 - (i % 2) * 0.08), i % 2 ? '#5d2f1c' : '#7c4327', M(bx - 0.02, 0.6 + i * 0.07, hz, 0, 0, 0.05 * i)); add(box(0.95, 0.06, 0.5), wood, M(bx, 0.97, hz, 0, 0, 0.24)); add(cyl(0.025, 0.03, 0.75, 7), '#8a5a30', M(bx - 0.62, 1.0, hz, 0, 0, 1.75)); add(cyl(0.05, 0.09, 0.4, 9), iron, M(bx + 0.62, 0.62, hz, 0, 0, Math.PI / 2 + 0.05));
    // 연장 걸이: 기둥 둘에 가로대 둘, 망치와 집게와 줄이 걸려 있다
    const [rx, rz] = RACK; for (const x of [-0.75, 0.75]) add(box(0.1, 2, 0.1), wood, M(rx + x, 1, rz)); for (const y of [1.18, 1.82]) add(box(1.7, 0.09, 0.06), '#8a5a30', M(rx, y, rz + 0.02)); add(box(1.8, 0.1, 0.16), '#7a4f2e', M(rx, 2.03, rz));
    for (const [x, k] of [[-0.55, 1], [-0.3, 0.8]]) { add(cyl(0.018, 0.022, 0.56 * k, 7), '#a8733f', M(rx + x, 1.6, rz + 0.09)); add(box(0.2 * k, 0.1 * k, 0.1 * k), iron, M(rx + x, 1.86, rz + 0.1)); }
    for (const x of [0, 0.24]) for (const s of [-1, 1]) { add(cyl(0.012, 0.014, 0.6, 6), iron, M(rx + x + s * 0.035, 1.5, rz + 0.09, 0, 0, s * 0.1)); add(cyl(0.013, 0.013, 0.14, 6), iron, M(rx + x + s * 0.03, 1.86, rz + 0.09, 0, 0, -s * 0.32)); }
    add(box(0.055, 0.5, 0.02), '#8b969d', M(rx + 0.5, 1.6, rz + 0.08)); add(cyl(0.02, 0.026, 0.16, 7), '#a8733f', M(rx + 0.5, 1.27, rz + 0.08)); for (const x of [-0.5, -0.1, 0.3]) add(new T.TorusGeometry(0.1, 0.018, 6, 14, Math.PI * 1.45), '#59636a', M(rx + x, 1.02, rz + 0.08, 0, 0, -0.7)); // 말굽
    // 숫돌: 나무 틀에 걸린 둥근 돌
    const [gx, gz] = GRIND; for (const x of [-0.17, 0.17]) for (const s of [-1, 1]) add(box(0.06, 0.86, 0.07), wood, M(gx + x, 0.4, gz + s * 0.17, s * 0.4)); add(cyl(0.36, 0.36, 0.15, 26), '#a59d90', M(gx, 0.76, gz, 0, 0, Math.PI / 2)); add(cyl(0.03, 0.03, 0.56, 8), iron, M(gx, 0.76, gz, 0, 0, Math.PI / 2)); add(box(0.03, 0.24, 0.04), iron, M(gx + 0.28, 0.66, gz)); add(cyl(0.022, 0.022, 0.14, 7), '#a8733f', M(gx + 0.35, 0.56, gz, 0, 0, Math.PI / 2)); add(box(0.3, 0.09, 0.62), '#5a3820', M(gx, 0.3, gz));
    // 숯 더미와 삽, 쇳덩이 더미, 벼려 둔 칼을 꽂은 통
    for (let i = 0; i < 90; i++) { const a = R() * 6.28, q = Math.sqrt(R()), h = 0.44 * (1 - q); add(rock(between(0.06, 0.12)), '#2b2725', M(COAL[0] + Math.cos(a) * q * 0.55, 0.05 + h * between(0.6, 1), COAL[1] + Math.sin(a) * q * 0.55, R() * 3, R() * 3), 0.6, 1.5); }
    add(cyl(0.018, 0.02, 1, 7), '#a8733f', M(COAL[0] + 0.28, 0.72, COAL[1] + 0.1, 0.1, 0, -0.35)); add(box(0.2, 0.26, 0.02), iron, M(COAL[0] + 0.08, 0.2, COAL[1] + 0.06, 0.1, 0, -0.35));
    for (let y = 0; y < 3; y++) for (let i = 0; i < 4 - y; i++) { const across = y % 2; add(new T.CylinderGeometry(0.065, 0.09, 0.56, 4, 1).rotateY(Math.PI / 4), ['#8f9aa1', '#a56a3e', '#8f9aa1'][y], M(INGOT[0] + (across ? 0 : (i - 1.5) * 0.17), 0.09 + y * 0.12, INGOT[1] + (across ? (i - 1) * 0.17 : 0), Math.PI / 2, 0, across ? Math.PI / 2 : 0), 0.85, 1.1); }
    const [kx, kz] = SWORDS; add(cyl(0.27, 0.23, 0.6, 12), '#8a5a30', M(kx, 0.3, kz)); for (const y of [0.12, 0.48]) add(cyl(0.272, 0.262, 0.05, 12), iron, M(kx, y, kz)); add(cyl(0.235, 0.235, 0.02, 12), '#3a2415', M(kx, 0.585, kz));
    for (const [x, z, a, b] of [[-0.1, 0.05, 0.1, 0.12], [0.09, 0.08, -0.12, -0.14], [0.02, -0.1, -0.16, 0.05], [-0.06, -0.06, 0.2, 0.2]]) { const m = M(kx + x, 0.55, kz + z, a, x * 9, b), on = (geo, color, y) => add(geo, color, m.clone().multiply(M(0, y, 0))); on(box(0.055, 0.6, 0.014), '#b8c4cb', 0.2); on(box(0.2, 0.035, 0.04), '#c8973f', 0.51); on(cyl(0.017, 0.017, 0.17, 7), '#4d3222', 0.61); on(new T.SphereGeometry(0.03, 8, 6), '#c8973f', 0.71); }
    // 모루와 그루터기, 물통
    parts.push({ geo: cyl(0.3, 0.36, 0.52, 11), color: '#6b4526', m: M(ANVIL[0], 0.26, ANVIL[1]) }, ...anvil(...ANVIL));
    parts.push({ geo: cyl(0.3, 0.25, 0.5, 12), color: '#8a5a30', m: M(BUCKET[0], 0.25, BUCKET[1]) }, { geo: cyl(0.265, 0.265, 0.02, 12), color: '#2d6f82', m: M(BUCKET[0], 0.495, BUCKET[1]) });
    for (const y of [0.12, 0.4]) add(cyl(0.306 - (0.5 - y) * 0.1, 0.302 - (0.5 - y) * 0.1, 0.04, 12), iron, M(BUCKET[0], y, BUCKET[1]));
    forge.add(solid(parts)); scene.add(forge); forge.updateMatrixWorld(true);
    // 숯불: 겉은 붉게 이글거리고 둘레를 비춘다
    const coals = new T.Mesh(new T.PlaneGeometry(1.1, 0.52).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#ff5a1c', transparent: true, opacity: 0.85, toneMapped: false })), hearthLight = new T.PointLight('#ff8a3a', 5, 5, 1.5); coals.position.set(hx, 0.815, hz); hearthLight.position.set(hx, 1.25, hz + 0.45); forge.add(coals, hearthLight);

    const yardParts = [];
    // 장독대
    for (const [x, z, s] of JARS) {
      yardParts.push({ geo: new T.SphereGeometry(1, 14, 10), color: '#7b3f24', m: M(x, s * 0.95, z, 0, 0, 0, s * 0.82, s, s * 0.82) });
      yardParts.push({ geo: cyl(0.62, 0.68, 0.16, 14), color: '#8e4e2e', m: M(x, s * 1.9, z, 0, 0, 0, s) });
    }
    // 감나무
    const [tx, tz] = TREE, bark = '#5b4334';
    yardParts.push({ geo: cyl(0.16, 0.28, 2.1, 7), color: bark, m: M(tx, 1.0, tz, 0, 0, 0.08) });
    const limbs = [[0.9, 0.5, 0.3], [-1.0, 0.7, 1.2], [0.4, 0.9, 2.6], [-0.5, 0.45, 4.1], [1.0, 0.75, 5.2]];
    const leaf = [];
    for (const [lean, up, ry] of limbs) {
      const dir = new T.Vector3(Math.cos(ry) * Math.abs(lean), up + 0.35, Math.sin(ry) * Math.abs(lean)).normalize();
      const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir), L = 1.7, a = new T.Vector3(tx - 0.08, 1.85, tz);
      yardParts.push({ geo: cyl(0.045, 0.1, L, 6), color: bark, m: new T.Matrix4().compose(a.clone().addScaledVector(dir, L / 2), q, new T.Vector3(1, 1, 1)) });
      const tip = a.clone().addScaledVector(dir, L);
      for (let j = 0; j < 4; j++) leaf.push({ geo: rock(between(0.3, 0.55)), color: ['#d9632b', '#e88b2d', '#b84a2a', '#c97a22'][j], m: M(tip.x + between(-0.5, 0.5), tip.y + between(-0.25, 0.4), tip.z + between(-0.5, 0.5), R() * 3, R() * 3), shade: () => between(0.8, 1.15) });
      for (let j = 0; j < 5; j++) leaf.push({ geo: new T.SphereGeometry(0.085, 8, 6), color: '#ff5a1c', m: M(tip.x + between(-0.75, 0.75), tip.y + between(-0.65, 0), tip.z + between(-0.3, 0.8), 0, 0, 0, 1, 0.85, 1) });
    }
    yardParts.push(...leaf);
    const pebble = (x, z, a, b, color) => yardParts.push({ geo: rock(between(a, b)), color, m: M(x, 0.05, z, R(), R(), R()), shade: () => between(0.75, 1.1) });
    for (let i = 0; i < 46; i++) { const a = (i / 46) * Math.PI * 2 + between(-0.04, 0.04), x = CENTER[0] + Math.cos(a) * (PLAZA + 0.4), z = CENTER[1] + Math.sin(a) * (PLAZA + 0.4); if (Math.abs(x) > 1.9 && z < 23.4) pebble(x, z, 0.16, 0.34, '#9a9488'); }
    // 연습 공간: 나무 울타리와 새끼줄, 모서리의 깃발, 볏짚 더미
    const [, , , F] = AREAS, rail = '#8a6238', post = (x, z, h = 1.05) => yardParts.push({ geo: cyl(0.06, 0.075, h, 7), color: rail, m: M(x, h / 2, z, between(-0.04, 0.04), 0, between(-0.04, 0.04)), shade: () => between(0.85, 1.1) });
    const fence = (x0, z0, x1, z1) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 2.4)), a = Math.atan2(x1 - x0, z1 - z0), l = Math.hypot(x1 - x0, z1 - z0) / n; for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n; post(x, z); if (i < n) for (const y of [0.42, 0.82]) yardParts.push({ geo: cyl(0.026, 0.026, l, 5), color: '#c79a55', m: new T.Matrix4().multiplyMatrices(M(x + ((x1 - x0) / n) / 2, y - 0.03, z + ((z1 - z0) / n) / 2, 0, a), M(0, 0, 0, Math.PI / 2)) }); } };
    const f0 = F.x0 - 0.35, f1 = F.x1 + 0.35, z0 = F.z0 - 0.1, z1 = F.z1 + 0.35, door = 5.1; fence(-door, z0, f0, z0); fence(door, z0, f1, z0); fence(f0, z0, f0, z1); fence(f1, z0, f1, z1); fence(f0, z1, f1, z1);
    const flags = [];
    for (const [x, z, c] of [[-door, z0, '#e5482d'], [door, z0, '#e5482d'], [f0, z1, '#0f7f7a'], [f1, z1, '#0f7f7a'], [f0, z0, '#d9a441'], [f1, z0, '#d9a441']]) { yardParts.push({ geo: cyl(0.045, 0.06, 3.4, 7), color: rail, m: M(x, 1.7, z) }); flags.push({ geo: new T.PlaneGeometry(0.5, 1.5, 1, 6).translate(0.27, 0, 0), color: c, m: M(x, 2.55, z) }); }
    for (const [x, z, a] of [[-7, 25.4, 0.3], [-5.9, 25, 1.2], [7.1, 25.2, -0.4], [7, 40.8, 0.9], [-7.1, 40.6, 0.2]]) { yardParts.push({ geo: cyl(0.52, 0.52, 0.85, 14), color: '#d8ab4e', m: M(x, 0.5, z, Math.PI / 2, 0, a), shade: () => between(0.82, 1.1) }, { geo: new T.TorusGeometry(0.525, 0.02, 5, 16), color: '#8c6a38', m: M(x, 0.5, z, 0, a) }); SOLID.circles.push([x, z, 0.5]); }

    // ── 도전 공간 ── 홍살문을 지나 돌길 끝에 검은 돌판이 있고, 선돌이 뒤를 두른다. 불빛은 불씨처럼 붉다
    const red = '#8f2417', dark = '#3a3d41', stoneParts = [], fires = [-0.3, 0.05, 0.36].map((x, i) => { const [a, b] = inForge(hx + x, hz + [0.04, -0.08, 0.06][i]); return [a, 0.95, b, [0.13, 0.19, 0.12][i]]; }); // fires: 불꽃 [x, y, z, 크기]. 처음 셋은 화덕의 불이다
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const z = 5.6 + i * 0.74; stoneParts.push({ geo: box(between(0.95, 1.25), 0.05, 0.62), color: '#6d7174', m: M(s * between(0.6, 0.68), 0.01, z, 0, between(-0.05, 0.05)), shade: () => 1 }); }
    for (const s of [-1, 1]) { yardParts.push({ geo: cyl(0.13, 0.15, 4.3, 10), color: red, m: M(s * 1.9, 2.15, GATE) }); stoneParts.push({ geo: cyl(0.3, 0.36, 0.4, 8), color: '#5b5f63', m: M(s * 1.9, 0.2, GATE) }); }
    for (const y of [3.35, 3.85]) yardParts.push({ geo: box(4.5, 0.13, 0.13), color: red, m: M(0, y, GATE) });
    for (let i = 0; i < 13; i++) yardParts.push({ geo: cyl(0.022, 0.03, 1.15 + (i === 6 ? 0.35 : 0), 5), color: red, m: M(-1.62 + i * 0.27, 3.95 + (i === 6 ? 0.17 : 0), GATE) });
    for (const [x, z, h] of STONES) stoneParts.push({ geo: new T.CylinderGeometry(0.3, 0.52, h, 5), color: dark, m: M(x, h / 2 - 0.1, z, between(-0.05, 0.05), R() * 6, between(-0.05, 0.05), 1, 1, 0.75), shade: () => between(0.85, 1.12) }, { geo: rock(0.55), color: dark, m: M(x + 0.35, 0.1, z + 0.2, R(), R(), R()) });
    for (const [x, z] of LAMPS) { stoneParts.push({ geo: cyl(0.26, 0.32, 0.22, 6), color: '#5b5f63', m: M(x, 0.11, z) }, { geo: cyl(0.11, 0.13, 0.75, 6), color: '#5b5f63', m: M(x, 0.55, z) }, { geo: cyl(0.27, 0.16, 0.14, 6), color: '#666a6e', m: M(x, 0.98, z) }, { geo: cyl(0.1, 0.42, 0.26, 6), color: '#4b4f53', m: M(x, 1.47, z) }); for (const a of [0, 1.57, 3.14, 4.71]) stoneParts.push({ geo: box(0.06, 0.3, 0.06), color: '#5b5f63', m: M(x + Math.cos(a + 0.78) * 0.17, 1.2, z + Math.sin(a + 0.78) * 0.17) }); fires.push([x, 1.17, z, 0.13]); }
    // 화로 둘과, 돌에 걸린 검은 깃발
    for (const s of [-1, 1]) { const x = s * 4.3, z = -1.2; stoneParts.push({ geo: cyl(0.07, 0.1, 1.1, 6), color: '#25282b', m: M(x, 0.55, z) }, { geo: cyl(0.42, 0.2, 0.3, 9), color: '#2d3034', m: M(x, 1.2, z) }); fires.push([x, 1.5, z, 0.34]); SOLID.circles.push([x, z, 0.32]); for (const k of [2.4, 4.6]) { const [sx0, sz0, h] = STONES.find(([a]) => a === s * k); flags.push({ geo: new T.PlaneGeometry(0.62, 1.9, 1, 6), color: k > 3 ? '#7d1712' : '#17181c', m: M(sx0 * 0.93, h * 0.62, sz0 * 0.93 + 0.12, 0, Math.atan2(-sx0, -sz0)) }); } }
    // 환생 제단: 층진 돌 위에 푸른 불이 떠 있다. 환생할 수 있을 때 크게 타오른다
    const [ax, az] = ALTAR; for (const [w, h, y] of [[1.25, 0.24, 0.12], [0.95, 0.3, 0.38], [0.6, 0.5, 0.75], [0.85, 0.14, 1.05]]) stoneParts.push({ geo: box(w, h, w), color: '#4d565f', m: M(ax, y, az, 0, 0.6) });
    scene.add(solid(stoneParts));
    const cloth = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, emissive: '#2a1a14' }); cloth.onBeforeCompile = (s) => { s.uniforms.t = u.t; s.vertexShader = 'uniform float t;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n float hang = max(0., 3.35 - position.y); transformed.z += sin(t*2.3 + position.x*1.7 + position.y*2.6)*.05*hang; transformed.x += sin(t*1.6 + position.z)*.03*hang;'); };
    const banners = new T.Mesh(merge(flags), cloth); banners.castShadow = true; scene.add(banners);
    // 불꽃: 겹친 고깔 셋이 일렁인다
    const flame = (color, core) => { const g = new T.Group(); for (const [r, h, c, o] of [[1, 2.5, color, 0.62], [0.66, 1.8, core, 0.8], [0.36, 1.05, '#fff8d8', 0.9]]) { const m = new T.Mesh(new T.ConeGeometry(r, h, 9, 1, true).translate(0, h / 2, 0), new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, toneMapped: false })); g.add(m); } scene.add(g); return g; };
    const burning = fires.map(([x, y, z, k]) => { const g = flame('#ff4a16', '#ffb13d'); g.position.set(x, y - k * 0.6, z); g.userData = { k, a: R() * 9 }; return g; }), soul = flame('#2f7dff', '#7fe3ff'); soul.position.set(ax, 1.15, az); soul.userData = { k: 0.16, a: 2 };
    const ember = new T.PointLight('#ff6a2a', 0, 9, 1.4); ember.position.set(0, 2.2, -3.2); scene.add(ember);
    let mood = 0, open = false; // mood: 도전 공간에 들어선 정도 0~1. 하늘과 빛이 가라앉는다

    scene.add(solid(yardParts));

    // ── 계기판: 도전용 허수아비 뒤에 서서 줄로 이어져 있다 ──
    const gauge = new T.Group(); gauge.position.set(GAUGE[0], 0, GAUGE[1]); gauge.rotation.y = -0.4;
    gauge.add(solid([
      { geo: box(0.12, 1.75, 0.12), color: '#6b4428', m: M(0, 0.87, 0) }, { geo: box(0.7, 0.1, 0.5), color: '#5a3820', m: M(0, 0.05, 0) },
      { geo: cyl(0.5, 0.5, 0.14, 30), color: '#0f5553', m: M(0, 1.98, 0, Math.PI / 2) }, { geo: new T.TorusGeometry(0.5, 0.035, 8, 34), color: '#d9a441', m: M(0, 1.98, 0.07) },
      { geo: new T.SphereGeometry(0.06, 8, 6), color: '#d9a441', m: M(0, 2.53, 0) },
    ], std({ flatShading: false, roughness: 0.5 })));
    const dial = new T.Mesh(new T.CircleGeometry(0.475, 40), new T.MeshStandardMaterial({ map: dialTexture(), roughness: 0.6, envMapIntensity: 0.4 })); dial.position.set(0, 1.98, 0.075);
    const needle = new T.Group(); needle.position.set(0, 1.98, 0.095); needle.rotation.z = -REST;
    needle.add(solid([{ geo: new T.ConeGeometry(0.022, 0.4, 4), color: '#172322', m: M(0, 0.17, 0, 0, 0, 0, 1, 1, 0.3) }, { geo: cyl(0.045, 0.045, 0.02, 14), color: '#e5482d', m: M(0, 0, 0.01, Math.PI / 2) }]));
    gauge.add(dial, needle); scene.add(gauge);
    const rope = new T.Mesh(undefined, new T.MeshLambertMaterial({ color: '#8b6a3c' }));
    rope.castShadow = true; scene.add(rope);
    const HOME = GAUGE.slice(0, 2);
    function setGauge(narrow) {
      const [x, z] = narrow ? NARROW : HOME; if (rope.userData.x === x) return; rope.userData.x = x; GAUGE[0] = x; GAUGE[1] = z; gauge.position.set(x, 0, z);
      rope.geometry.dispose(); rope.geometry = new T.TubeGeometry(new T.CatmullRomCurve3([[0, 0.95, -0.1], [0.38 * x, 0.5, 0.55 * z], [0.75 * x, 0.75, 0.83 * z], [x - 0.04, 1.55, z + 0.03]].map((v) => new T.Vector3(...v))), 20, 0.014, 5);
    }
    setGauge(false);
    // 바늘: 지금 각도, 떠난 곳, 갈 곳, 흐른 비율, 걸리는 시간, 머무는 시간, 떨림(크기, 흐른 시간), 넘지 못하는 각도
    const nd = { a: REST, from: REST, to: REST, t: 1, dur: 1, hold: 0, ring: 0, rt: 9, cap: 9 };
    // 멀리 움직일수록 크게 떨되 least~most 사이
    function needleTo(to, dur, least, most, cap = 9) {
      const far = to - nd.a;
      Object.assign(nd, { from: nd.a, to, t: 0, dur, ring: Math.sign(far) * Math.min(most, Math.max(least, Math.abs(far) * 0.25)), rt: 0, cap });
    }
    document.fonts?.load('40px "SB Aggro"', '썰림최대체력대비1/0').then(() => { dial.material.map.dispose(); dial.material.map = dialTexture(); }).catch(() => {});

    // ── 화면 맞춤: 패널이 가린 만큼 시점을 밀어 준다 ──
    const view = { w: 1, h: 1, left: 0, right: 0, bottom: 0, top: 0, fov: 46 };
    const rig = new T.Group(); camera.add(rig); // 손과 칼빛: 화각이 넓어져도 화면에서 같은 크기로 보인다
    function fit() {
      const { w, h } = view, fw = Math.max(1, w - view.left - view.right), fh = Math.max(1, h - view.bottom - view.top);
      const need = 0.4 / (fw / fh), tan = (d) => Math.tan((d * Math.PI) / 360), t = Math.max(tan(view.fov), need), r = t / Math.max(tan(46), need);
      rig.scale.set(r, r, 1);
      camera.fov = (Math.atan((t * h) / fh) * 360) / Math.PI;
      camera.aspect = w / h;
      camera.setViewOffset(w, h, (view.right - view.left) / 2, (view.bottom - view.top) / 2, w, h);
    }
    const LEAST = 0.75; let dpr = Math.min(devicePixelRatio || 1, small ? 1.75 : 2); // LEAST: 느린 기기에서 해상도를 낮추는 한계
    function resize(w, h) { Object.assign(view, { w, h }); setGauge(w < h); renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); fit(); }
    function frame(o) { Object.assign(view, o); fit(); } // 패널이 가린 폭(left, right, bottom, top)과 화각(fov)

    function paint() {
      hills.forEach((m) => m.material.color.copy(now.hill).lerp(now.hor, m.userData.haze));
      field.material.color.copy(now.field).multiplyScalar(0.78); riceMat.color.copy(now.field);
      scene.fog.color.copy(now.hor); u.ground.value.copy(now.field).multiplyScalar(0.45);
      u.star.value = now.star; puff.color.copy(now.hor).lerp(new T.Color('#ffffff'), 0.6 * (1 - now.star)); puff.opacity = 0.9 - now.star * 0.6;
      hemi.intensity = now.hemi; hemi.color.copy(now.top).lerp(new T.Color('#ffffff'), 0.65); hemi.groundColor.copy(now.field).multiplyScalar(0.7);
      sun.color.copy(now.sun); sun.intensity = now.si; dim();
    }
    const gloom = new T.Color('#20262e');
    // 후반의 검이 하늘빛을 잠깐 바꾼다. color: 물드는 색, power: 얼마나, hold: 머무는 시간(초), star: 별이 뜨는 정도, lit: 햇빛이 남는 비율. 잇달아 부르면 끊기지 않고 이어진다
    const sign = { k: 0, to: 0, left: 0, star: 0, lit: 1, hue: new T.Color('#000000') }, hueTo = new T.Color();
    function omen(color, power, hold, { star = 0, lit = 0.5 } = {}) { hueTo.set(color); if (sign.k < 0.03) sign.hue.copy(hueTo); Object.assign(sign, { to: power, left: hold, star, lit }); }
    function foretell(dt) {
      if (sign.left > 0 && (sign.left -= dt) <= 0) sign.to = 0; if (!sign.to && sign.k < 0.004) { if (sign.k) { sign.k = 0; paint(); } return; }
      sign.k += (sign.to - sign.k) * (1 - Math.exp(-dt * (sign.to > sign.k ? 5 : 2))); sign.hue.lerp(hueTo, 1 - Math.exp(-dt * 5)); dim();
    }
    function dim() { u.dim.value = mood * 0.72; hemi.intensity = now.hemi * (1 - 0.45 * mood); sun.intensity = now.si * (1 - 0.42 * mood); scene.fog.color.copy(now.hor).lerp(gloom, 0.62 * mood); scene.fog.near = 16 - 8 * mood; scene.fog.far = 100 - 56 * mood; hills.forEach((m) => m.material.color.copy(now.hill).lerp(now.hor, m.userData.haze).lerp(gloom, 0.6 * mood)); ember.intensity = 5 * mood;
      const o = sign.k; u.om.value = o; u.star.value = Math.max(now.star, sign.star * o); if (!o) return; u.omen.value.copy(sign.hue); const s = 1 - (1 - sign.lit) * o; hemi.intensity *= 0.35 + 0.65 * s; sun.intensity *= s; sun.color.copy(now.sun).lerp(sign.hue, 0.45 * o); scene.fog.color.lerp(sign.hue, 0.8 * o); hills.forEach((m) => m.material.color.lerp(sign.hue, 0.6 * o)); puff.color.copy(now.hor).lerp(new T.Color('#ffffff'), 0.6 * (1 - now.star)).lerp(sign.hue, 0.85 * o); }
    let shifting = 0;
    function setTier(tier, instant) {
      Object.assign(goal, timeAt(tier));
      if (instant) { for (const k in goal) now[k].isColor ? now[k].copy(goal[k]) : (now[k] = goal[k]); paint(); bakeEnv(); } else shifting = 2.5;
    }

    // busy: 그림자를 드리우는 것이 움직이는가. 움직이는 동안에는 초당 30번, 가만히 있으면 8번만 그림자를 다시 그린다
    let slow = 0, stale = 0;
    function update(dt, time, P, busy) {
      u.t.value = time; stale += dt; if (stale > (busy ? 0.03 : 0.12)) { stale = 0; renderer.shadowMap.needsUpdate = true; }
      shade(P.x - Math.sin(P.yaw) * 6, P.z - Math.cos(P.yaw) * 6);
      const near = Math.max(0, Math.min(1, (11.5 - Math.hypot(P.x, P.z)) / 4)); if (Math.abs(near - mood) > 0.002) { mood += (near - mood) * (1 - Math.exp(-dt * 2.4)); dim(); }
      for (const g of [...burning, soul]) { const { k, a } = g.userData, big = g === soul ? (open ? 2.1 : 0.8) : 1, w = 1 + 0.14 * Math.sin(time * 11 + a) + 0.09 * Math.sin(time * 23 + a * 3); g.scale.set(k * big * (2 - w), k * big * w, k * big * (2 - w)); g.rotation.y = time * 1.7 + a; g.rotation.z = 0.07 * Math.sin(time * 5 + a); }
      hearthLight.intensity = 5 + 0.9 * Math.sin(time * 9) + 0.6 * Math.sin(time * 21.7); coals.material.opacity = 0.72 + 0.14 * Math.sin(time * 3.1);
      foretell(dt);
      if (shifting > 0) {
        shifting -= dt;
        const k = 1 - Math.exp(-dt * 2.2);
        for (const key in goal) now[key].isColor ? now[key].lerp(goal[key], k) : (now[key] += (goal[key] - now[key]) * k);
        paint();
        if (shifting <= 0) bakeEnv();
      }
      for (const c of clouds) { c.position.x += dt * 0.9; if (c.position.x > 170) c.position.x = -170; }
      if (nd.t < 1) { nd.t = Math.min(1, nd.t + dt / nd.dur); nd.a = nd.from + (nd.to - nd.from) * nd.t * nd.t * (3 - 2 * nd.t); } else {
        nd.rt += dt; nd.a = Math.min(nd.cap, nd.to + nd.ring * Math.sin(nd.rt * 50) * Math.exp(-nd.rt * 7.5)); // 다 와서 그 값을 가운데 두고 잘게 떨다 멈춘다
        if (nd.hold > 0 && (nd.hold -= dt) <= 0) needleTo(REST, 0.2, 0, 0.06);
      }
      needle.rotation.z = -nd.a;

      // 느린 기기에서는 해상도를 낮춘다
      slow += ((dt > 0.034 ? 1 : -1) - slow) * (1 - Math.exp(-dt / 1.2));
      if (slow > 0.5 && dpr > LEAST) { dpr = Math.max(LEAST, dpr - 0.25); slow = -0.5; renderer.setPixelRatio(dpr); renderer.setSize(view.w, view.h, false); }
    }
    paint();

    // 지금 보이지 않는 것까지 한 번 모두 그린다. 처음 나타나는 순간에 그림을 준비하느라 멈칫하지 않는다. 시작 화면이 덮고 있을 때 부른다
    function rehearse() {
      const was = []; scene.traverse((o) => { was.push([o, o.visible, o.frustumCulled, o.count]); o.visible = true; o.frustumCulled = false; if (o.isInstancedMesh && !o.count) o.count = 1; });
      for (let i = 0; i < 2; i++) { renderer.shadowMap.needsUpdate = true; renderer.render(scene, camera); } // 그림자 셰이더는 빛이 자리 잡은 두 번째에 제대로 준비된다
      for (const [o, v, f, n] of was) { o.visible = v; o.frustumCulled = f; if (o.isInstancedMesh) o.count = n; } renderer.shadowMap.needsUpdate = true;
    }

    return {
      renderer, scene, camera, view, studio, rehearse, resize, frame, update, setTier, bakeEnv, small,
      solid: SOLID, forge, rig, field: FIELD, merchant: MERCHANT, slot: SLOT, pad: PAD, altar: ALTAR,
      kindle: (on) => { open = on; }, omen, get mood() { return mood; }, // kindle: 환생 제단의 불을 키운다
      center: CENTER, turn: TURN, reachable: REACHABLE,
      anvil: forge.localToWorld(new T.Vector3(ANVIL[0] + 0.05, 0.86, ANVIL[1])), // 윗면 가운데
      measure: (ratio, hold, on) => { if (!on) nd.a = REST; needleTo(gaugeAngle(ratio), 0.12, 0.075, 0.1, ratio < 1 ? GA[1] - 0.01 : 9); nd.hold = hold; }, // 계기판: 때릴 때마다 맨 아래에서 다시 올라와 그 값에서 잠깐 떨다가 돌아온다. on: 연속 베기의 둘째 타부터는 있던 데서 이어 오른다. 썰지 못한 한 방은 떨려도 빨간 칸에 들어가지 않는다

      tie: (on) => { rope.visible = on; }, // 허수아비가 없는 동안에는 줄도 없다
    };
  }

  return { create, studioOf, merge, M, box, cyl, rock };
})();
