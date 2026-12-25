// 무대: 하늘, 논, 산, 대장간(모루·용광로·검 거치대), 감나무. 허수아비는 원점에 선다.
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

  // ── 시간대: 재료 단계(허수아비 네 단계)마다 천천히 흐른다 ──
  const TIMES = [
    { at: 0, top: '#1579bd', hor: '#bfe3e6', sun: '#fff1cf', si: 3.0, hemi: 0.85, field: '#e3b23c', hill: '#4e8f7a', star: 0 },
    { at: 4, top: '#2a7fbd', hor: '#fbe7bd', sun: '#ffe2a6', si: 3.1, hemi: 0.8, field: '#e8a92f', hill: '#5b8a63', star: 0 },
    { at: 7, top: '#4a5fae', hor: '#ff9d5e', sun: '#ffb26b', si: 3.0, hemi: 0.75, field: '#dd8a35', hill: '#7a4f6b', star: 0.1 },
    { at: 10, top: '#29235f', hor: '#d0567f', sun: '#ff9aa0', si: 2.5, hemi: 0.85, field: '#a65a62', hill: '#46295c', star: 0.5 },
    { at: 13, top: '#071233', hor: '#2f6d94', sun: '#b9d4ff', si: 2.5, hemi: 1.1, field: '#5f7f9c', hill: '#142a4c', star: 1 },
    { at: 17, top: '#080314', hor: '#6a1f8f', sun: '#e2b8ff', si: 2.6, hemi: 1.1, field: '#7b57c9', hill: '#241044', star: 1 },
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
        varying vec3 d; uniform vec3 top, hor, sun, ground; uniform float star, t;
        float h31(vec3 p){ p = fract(p*vec3(.1031,.11369,.13787)); p += dot(p,p.yzx+19.19); return fract((p.x+p.y)*p.z); }
        void main(){
          vec3 n = normalize(d);
          float y = max(n.y, 0.);
          vec3 c = mix(hor, top, pow(y, .5));
          float g = max(dot(n, normalize(vec3(-.35,.16,-1.))), 0.);
          c += sun * (pow(g, 10.)*.14 + pow(g, 90.)*.3);
          if (star > 0.) {
            vec3 q = n*150., id = floor(q); float r = h31(id);
            float s = smoothstep(.42, .05, length(fract(q)-.5)) * step(.988, r);
            c += vec3(1.)*s*star*(.5+.5*sin(t*2.+r*900.))*smoothstep(.02,.3,n.y);
          }
          c = mix(c, ground, smoothstep(.0, -.06, n.y));
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    });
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

  function dirtTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(256, 256, 40, 256, 256, 256);
    g.addColorStop(0, '#d9b98a'); g.addColorStop(0.7, '#c39c6a'); g.addColorStop(0.93, '#a98149'); g.addColorStop(1, 'rgba(169,129,73,0)');
    x.fillStyle = g; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 900; i++) {
      const a = R() * 6.28, r = Math.sqrt(R()) * 235;
      x.fillStyle = R() < 0.5 ? 'rgba(90,60,30,.13)' : 'rgba(255,238,200,.2)';
      x.beginPath(); x.ellipse(256 + Math.cos(a) * r, 256 + Math.sin(a) * r, between(1, 6), between(1, 3), R() * 3, 0, 7); x.fill();
    }
    x.strokeStyle = 'rgba(226,178,70,.75)'; x.lineWidth = 1.4; // 떨어진 지푸라기
    for (let i = 0; i < 260; i++) {
      const a = R() * 6.28, r = Math.sqrt(R()) * 150, px = 256 + Math.cos(a) * r, py = 256 + Math.sin(a) * r, b = R() * 3.14;
      x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(b) * 10, py + Math.sin(b) * 10); x.stroke();
    }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    return t;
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

  // ── 특성 아이콘 ── 무리마다 색이 같다. 24×24 칸에 그린 선
  const SHIELD = 'M12 2.5l8 3v6c0 5-4 8-8 10-4-2-8-5-8-10v-6z', TRAIT_ART = {
    big: ['#d9483b', 'M12 20.500C4 14.500 2.500 11 3.500 8a4.500 4.500 0 0 1 8.500-1 4.500 4.500 0 0 1 8.500 1c1 3-.5 6.500-8.500 12.500zM12 9v6M9 12h6'],
    critx: ['#c26f12', SHIELD + 'M12 7l1.400 3.600L17 12l-3.600 1.400L12 17l-1.400-3.600L7 12l3.600-1.400z'], critp: ['#c26f12', 'M2 12c5-8 15-8 20 0-5 8-15 8-20 0zM12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM4 3.500l16 17'],
    slash: ['#2c78b4', SHIELD + 'M8 15.500l8-8'], pierce: ['#2c78b4', SHIELD + 'M12 7v9M9 13.500l3 3 3-3'],
    weak: ['#7d50c4', 'M5 5l7 6 7-6M5 13l7 6 7-6'], taste: ['#7d50c4', 'M7 4h10l4 6-9 11L3 10zM3 10h18M12 21l-3-11M12 21l3-11'],
    wary: ['#23876a', 'M6 3h12M6 21h12M7.500 3c0 6 9 12 9 18M16.500 3c0 6-9 12-9 18'], adapt: ['#23876a', 'M12 3l9 4.500-9 4.500-9-4.500zM3 12l9 4.500 9-4.500M3 16.500 12 21l9-4.500'],
  };
  function traitCanvas(id) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), [color, d] = TRAIT_ART[id];
    x.fillStyle = color; x.beginPath(); x.roundRect(4, 4, 120, 120, 26); x.fill(); x.lineWidth = 5; x.strokeStyle = '#fff'; x.stroke();
    x.translate(20, 20); x.scale(88 / 24, 88 / 24); x.lineWidth = 2; x.lineCap = x.lineJoin = 'round'; x.stroke(new Path2D(d));
    return c;
  }

  // ── 배치 ──
  // 마당 가운데(CENTER)에서 시작한다. 허수아비는 원점에서 +Z(가운데)를, 대장간도 왼쪽에서 가운데를 바라본다
  const CENTER = [0, 3.55], YARD = { x: -1, z: 1.2, r: 7.6 };
  const TURN = (80 * Math.PI) / 180, HUT = 1.05, HALF = 3.2, BACK = -2.1, FRONT = 1.6, FAR = 3.5; // 대장간: 도는 각도, 크기, 안쪽 좌표의 폭 절반과 뒤·앞, 가운데에서 앞줄까지의 거리
  const SMITHY = new T.Vector3(CENTER[0] - Math.sin(TURN) * (FAR + FRONT * HUT), 0, CENTER[1] - Math.cos(TURN) * (FAR + FRONT * HUT));
  const cosT = Math.cos(TURN), sinT = Math.sin(TURN), inHut = (x, z) => [SMITHY.x + (x * cosT + z * sinT) * HUT, SMITHY.z + (z * cosT - x * sinT) * HUT]; // 대장간 안쪽 좌표 → 마당 좌표
  // 대장간 안쪽 좌표(가운데에서 봤을 때 오른쪽이 +x, 앞이 +z). 물건은 모두 벽에 붙인다: 왼쪽 벽 바깥쪽에 거치대, 왼쪽 구석에 용광로, 뒷벽에 모루와 물통.
  // 가운데와 오른쪽 칸(x 1.0~3.1)은 나중에 놓을 것을 위해 비워 둔다
  const WALL = -HALF + 0.06, ANVIL = [-0.6, -1.62], FURNACE = [-2.3, -1.28], BUCKET = [0.22, -1.76], RACK = [WALL + 0.145, 0.7], POSTS = [[-HALF, BACK], [0.9, BACK], [HALF, BACK], [-HALF, FRONT], [0.9, FRONT], [HALF, FRONT]];
  const JARS = [[-3.5, -3.7, 0.5], [-2.8, -4.3, 0.62], [-2.05, -3.95, 0.42]], TREE = [4.4, -3.6], GAUGE = [1.6, -0.6, 0.32], NARROW = [1.32, -1.15]; // NARROW: 세로 화면에서 계기판이 잘리지 않게 안쪽으로 옮긴 자리
  const SOLID = {
    yard: YARD,
    hut: { x: SMITHY.x, z: SMITHY.z, cos: cosT, sin: sinT }, // roof와 boxes는 이 자리와 방향을 기준으로 한 [x0, x1, z0, z1]
    roof: [-HALF - 0.3, HALF + 0.3, BACK - 0.4, FRONT + 0.4].map((v) => v * HUT),
    boxes: [[-HALF, HALF, BACK - 0.11, BACK + 0.01], [-HALF - 0.06, WALL + 0.21, BACK, FRONT]].map((b) => b.map((v) => v * HUT)), // 뒷벽, 거치대가 걸린 왼쪽 벽
    circles: [
      [0, 0, 0.4], [...inHut(...ANVIL), 0.38], [...inHut(ANVIL[0] - 0.5, ANVIL[1]), 0.12], [...inHut(...FURNACE), 0.82], [...inHut(...BUCKET), 0.32], ...POSTS.map((q) => [...inHut(...q), 0.11]),
      ...JARS.map(([x, z, s]) => [x, z, s * 0.85]), [...TREE, 0.3], GAUGE,
    ],
  };
  // 조준할 수 있는 것: 대장간 안쪽 좌표의 상자 [x0, y0, z0, x1, y1, z1]
  const RACK_Y = [1.95, 1.65, 1.35, 1.05, 0.75];
  const REACHABLE = {
    anvil: [ANVIL[0] - 0.64, 0, ANVIL[1] - 0.36, ANVIL[0] + 0.45, 1.14, ANVIL[1] + 0.36],
    furnace: [FURNACE[0] - 0.57, 0, FURNACE[1] + 0.3, FURNACE[0] + 0.57, 1.43, FURNACE[1] + 0.78],
    rack: [RACK[0] - 0.19, RACK_Y[4] - 0.14, RACK[1] - 0.9, RACK[0] + 0.1, RACK_Y[0] + 0.24, RACK[1] + 0.9],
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
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    const small = Math.min(innerWidth, innerHeight) < 560;

    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(46, 1, 0.05, 400);
    scene.add(camera);
    const now = timeAt(0), goal = timeAt(0);
    scene.fog = new T.Fog(now.hor.clone(), 16, 100);

    const u = { top: { value: now.top }, hor: { value: now.hor }, sun: { value: now.sun }, ground: { value: new T.Color('#a98149') }, star: { value: 0 }, t: { value: 0 } };
    const sky = new T.Mesh(new T.SphereGeometry(300, 32, 20), skyMaterial(u));
    sky.renderOrder = -10; sky.frustumCulled = false;
    scene.add(sky);

    // 금속에 비칠 주변광
    const pm = new T.PMREMGenerator(renderer), envScene = new T.Scene();
    envScene.add(new T.Mesh(new T.SphereGeometry(50, 24, 16), skyMaterial(u)));
    for (const [x, y, z, w, h, i] of [[8, 9, 8, 5, 9, 9], [-11, 6, 3, 2.5, 12, 6], [0, 14, -4, 12, 3, 5], [3, 2, 12, 9, 1.2, 4]]) {
      const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(i, i, i), side: T.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); envScene.add(m);
    }
    // 검에는 논 색이 물들지 않는 중립 반사광을 쓴다 (은은 은으로, 강철은 강철로 보이게)
    const gray = { top: { value: new T.Color('#9fb6c4') }, hor: { value: new T.Color('#e4ebee') }, sun: { value: new T.Color('#ffffff') }, ground: { value: new T.Color('#4a5054') }, star: { value: 0 }, t: u.t };
    const skyMat = envScene.children[0].material; envScene.children[0].material = skyMaterial(gray);
    const studio = pm.fromScene(envScene, 0.02, 0.1, 100).texture;
    envScene.children[0].material = skyMat;
    let envRT = null;
    function bakeEnv() {
      const old = envRT;
      envRT = pm.fromScene(envScene, 0.02, 0.1, 100);
      scene.environment = envRT.texture;
      old?.dispose();
    }

    const hemi = new T.HemisphereLight('#ffffff', '#b98d52', now.hemi); scene.add(hemi);
    const sun = new T.DirectionalLight(now.sun, now.si);
    sun.position.set(4.5, 8.5, 8.5); sun.target.position.set(-1.5, 0, 1);
    sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -9.5, right: 9.5, top: 9.5, bottom: -9.5, near: 1, far: 28 });
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
    scene.add(sun, sun.target);

    // ── 땅과 논 ──
    const field = new T.Mesh(new T.CircleGeometry(170, 48), new T.MeshLambertMaterial({ color: now.field }));
    field.rotation.x = -Math.PI / 2; field.position.y = -0.03; field.receiveShadow = true; scene.add(field);
    const yard = new T.Mesh(new T.CircleGeometry(YARD.r + 1.5, 56), new T.MeshLambertMaterial({ map: dirtTexture(), transparent: true }));
    yard.rotation.x = -Math.PI / 2; yard.position.set(YARD.x, 0, YARD.z); yard.receiveShadow = true; scene.add(yard);

    // 벼: 잎 셋에 고개 숙인 이삭 하나
    const blade = (ry, lean, h, w) => {
      const g = new T.PlaneGeometry(w, h, 1, 3); g.translate(0, h / 2, 0);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const k = p.getY(i) / h; p.setX(i, p.getX(i) * (1 - k * 0.8)); p.setZ(i, k * k * lean); }
      g.computeVertexNormals(); return { geo: g, m: M(0, 0, 0, 0, ry), color: '#fff', shade: (i, q) => 0.45 + 0.6 * (q.getY(i) / h) };
    };
    const ear = { geo: new T.ConeGeometry(0.035, 0.26, 4), color: '#ffe9ae', m: M(0, 0.7, 0.2, 2.35, 0.3) };
    const riceGeo = merge([blade(0, 0.22, 0.72, 0.06), blade(2.1, 0.3, 0.62, 0.06), blade(4.2, 0.26, 0.66, 0.06), ear]);
    const riceMat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, color: now.field });
    riceMat.onBeforeCompile = (s) => {
      s.uniforms.t = u.t;
      s.vertexShader = 'uniform float t;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 o = instanceMatrix * vec4(0.,0.,0.,1.);
        float w = sin(t*1.5 + o.x*.45 + o.z*.3)*.6 + sin(t*3.1 + o.x*1.7)*.25;
        transformed.x += w * position.y * position.y * .3;`);
    };
    const nRice = small ? 3200 : 7600;
    const rice = new T.InstancedMesh(riceGeo, riceMat, nRice);
    for (let i = 0; i < nRice; i++) {
      let x, z;
      do {
        const a = R() * Math.PI * 2, r = YARD.r + 0.5 + Math.pow(R(), 1.6) * 30;
        x = YARD.x + Math.cos(a) * r; z = YARD.z + Math.sin(a) * r;
      } while ((Math.abs(x - 0.35 * z - 3.5) < 0.9 && z < -6) || Math.hypot(x - SMITHY.x, z - SMITHY.z) < 4.5); // 논 사이로 난 길과 대장간 자리
      const s = between(0.85, 1.5);
      rice.setMatrixAt(i, M(x, -0.03, z, 0, R() * 6.28, 0, s, s * between(0.9, 1.25), s));
    }
    rice.frustumCulled = false; scene.add(rice);

    const hills = [[95, 15, 5, 1, 0.3], [130, 27, 4, 4, 0.55], [170, 46, 3, 8, 0.78]].map(([r, h, b, s, haze]) => {
      const m = new T.Mesh(ridge(r, h, b, s), new T.MeshBasicMaterial({ fog: false, side: T.DoubleSide }));
      m.userData.haze = haze; m.renderOrder = -9 - haze; scene.add(m); return m;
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
    const hut = new T.Group(); hut.position.copy(SMITHY); hut.rotation.y = TURN; hut.scale.setScalar(HUT);
    const wood = '#6f4627', parts = [], plank = (w, h, d, color, m, lo = 0.84, hi = 1.12) => { const k = between(lo, hi); parts.push({ geo: box(w, h, d), color, m, shade: () => k }); };
    // 마루와 널벽: 널 하나하나의 색이 조금씩 다르다
    for (let i = 0; i < 12; i++) plank(2 * HALF + 0.1, 0.03, 0.3, '#86603a', M(0, 0.012, BACK + 0.13 + i * 0.312));
    for (let i = 0; i < 24; i++) plank(0.262, 2.42, 0.07, '#a87443', M(-HALF + 0.135 + i * 0.2683, 1.21, BACK - 0.04));
    for (let i = 0; i < 14; i++) plank(0.07, 2.42, 0.258, '#9c6a3c', M(-HALF, 1.21, BACK + 0.13 + i * 0.264));
    parts.push({ geo: box(2 * HALF, 2.42, 0.02), color: '#6b4526', m: M(0, 1.21, BACK - 0.08) }, { geo: box(0.02, 2.42, FRONT - BACK), color: '#6b4526', m: M(-HALF - 0.04, 1.21, (BACK + FRONT) / 2) }); // 널 틈으로 밖이 비치지 않게
    // 기둥과 들보
    const EAVE = 2.45, MID = (BACK + FRONT) / 2, SPAN = (FRONT - BACK) / 2, RISE = 1.2, PITCH = Math.atan2(RISE, SPAN), beam = (w, h, d, x, y, z, rx = 0) => parts.push({ geo: box(w, h, d), color: wood, m: M(x, y, z, rx) });
    for (const [x, z] of POSTS) { beam(0.17, EAVE, 0.17, x, EAVE / 2, z); parts.push({ geo: box(0.3, 0.14, 0.3), color: '#8c847b', m: M(x, 0.05, z) }); }
    for (const z of [BACK, FRONT]) beam(2 * HALF + 0.5, 0.17, 0.15, 0, EAVE, z);
    for (const x of [-HALF, 0.9, HALF]) { beam(0.15, 0.16, 2 * SPAN + 0.3, x, EAVE + 0.02, MID); beam(0.13, RISE, 0.13, x, EAVE + RISE / 2, MID); }
    beam(2 * HALF + 0.9, 0.16, 0.14, 0, EAVE + RISE, MID);
    // 양옆 세모벽
    for (const x of [-HALF, HALF]) for (let i = 0; i < 14; i++) { const z = BACK + 0.13 + i * 0.264, h = RISE * Math.min(1, 1 - (Math.abs(z - MID) - 0.132) / SPAN); if (h > 0.06) plank(0.05, h, 0.264, '#9c6a3c', M(x, EAVE + h / 2, z)); }
    // 지붕: 서까래 위에 널을 깔고 그 위에 너와를 겹쳐 얹는다
    const slope = Math.hypot(SPAN, RISE) + 0.55, ROWS = 7;
    for (const side of [-1, 1]) {
      const down = (d, up) => [EAVE + RISE + 0.08 - Math.sin(PITCH) * d + Math.cos(PITCH) * up, MID + side * (Math.cos(PITCH) * d + Math.sin(PITCH) * up)], tilt = side * PITCH; // 마루에서 비탈을 따라 d만큼 내려온 곳
      for (let i = 0; i <= 8; i++) { const [y, z] = down(slope / 2, 0); beam(0.09, 0.1, slope, -HALF + (i * 2 * HALF) / 8, y, z, tilt); }
      for (let i = 0; i < 9; i++) { const [y, z] = down(((i + 0.5) * slope) / 9, 0.065); plank(2 * HALF + 0.9, 0.03, slope / 9 - 0.012, '#b28d62', M(0, y, z, tilt)); }
      for (let r = 0; r < ROWS; r++) for (let x = -HALF - 0.5, w; x < HALF + 0.44; x += w) {
        w = Math.min(between(0.3, 0.52), HALF + 0.5 - x); const [y, z] = down(((r + 0.5) * slope) / ROWS + 0.03, 0.115 + between(0, 0.014));
        plank(w - 0.018, 0.05, slope / ROWS + 0.13, '#7a4f2e', M(x + w / 2, y, z, tilt - side * 0.045 + between(-0.012, 0.012)), 0.78, 1.18);
      }
    }
    beam(2 * HALF + 1.04, 0.1, 0.3, 0, EAVE + RISE + 0.25, MID);
    // 용광로
    const [fx, fz] = FURNACE;
    parts.push({ geo: cyl(0.62, 0.78, 1.15, 9), color: '#6d6660', m: M(fx, 0.57, fz), shade: () => between(0.7, 1.15) });
    parts.push({ geo: cyl(0.3, 0.6, 0.5, 9), color: '#5a534d', m: M(fx, 1.38, fz), shade: () => between(0.8, 1.1) });
    parts.push({ geo: cyl(0.2, 0.24, 3.5, 8), color: '#5a534d', m: M(fx, 3.12, fz) });
    for (let i = 0; i < 9; i++) { const a = -0.2 + (i / 8) * 3.54; parts.push({ geo: box(0.2, 0.16, 0.16), color: '#8c847b', m: M(fx + Math.cos(a) * 0.36, 0.62 + Math.sin(a) * 0.32, fz + 0.72, 0, 0, a) }); }
    // 모루와 그루터기, 물통
    parts.push({ geo: cyl(0.3, 0.36, 0.52, 11), color: '#6b4526', m: M(ANVIL[0], 0.26, ANVIL[1]) }, ...anvil(...ANVIL));
    parts.push({ geo: cyl(0.3, 0.25, 0.5, 12), color: '#8a5a30', m: M(BUCKET[0], 0.25, BUCKET[1]) }, { geo: cyl(0.265, 0.265, 0.02, 12), color: '#2d6f82', m: M(BUCKET[0], 0.47, BUCKET[1]) });
    // 벽에 걸린 연장
    for (let i = 0; i < 4; i++) parts.push({ geo: box(0.05, 0.62, 0.05), color: wood, m: M(0.02 + i * 0.23, 1.5, BACK + 0.07) }, { geo: box(0.19, 0.11, 0.09), color: '#3f474d', m: M(0.02 + i * 0.23, 1.8, BACK + 0.1) });
    hut.add(solid(parts));
    const fc = document.createElement('canvas'); fc.width = fc.height = 128;
    { const x = fc.getContext('2d'), g = x.createRadialGradient(64, 84, 4, 64, 70, 64); g.addColorStop(0, '#fff3b0'); g.addColorStop(0.35, '#ffb02e'); g.addColorStop(0.7, '#ef4a12'); g.addColorStop(1, '#5c1408'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
    const ft = new T.CanvasTexture(fc); ft.colorSpace = T.SRGBColorSpace;
    const fire = new T.Mesh(new T.CircleGeometry(0.33, 24), new T.MeshBasicMaterial({ map: ft, toneMapped: false }));
    fire.position.set(fx, 0.68, fz + 0.75); hut.add(fire);
    const glow = new T.PointLight('#ff7a2e', 1.6, 4, 1.7); glow.position.set(fx, 0.95, fz + 1.1); hut.add(glow);
    scene.add(hut); hut.updateMatrixWorld(true);

    // ── 왼쪽 벽의 검 거치대: 다섯 칸 ──
    const [rackX, rackZ] = RACK, pegs = [];
    for (const z of [rackZ - 0.4, rackZ + 0.4]) {
      pegs.push({ geo: box(0.07, 1.5, 0.09), color: '#5b3820', m: M(rackX - 0.11, 1.33, z) });
      for (const y of RACK_Y) pegs.push({ geo: cyl(0.016, 0.02, 0.17, 7), color: '#d9a441', m: M(rackX - 0.005, y - 0.012, z, 0, 0, -Math.PI / 2 + 0.2) });
    }
    hut.add(solid(pegs));
    const plankGeo = box(0.03, 0.2, 1.5);
    const slots = RACK_Y.map((y) => {
      const board = new T.Mesh(plankGeo, new T.MeshStandardMaterial({ color: '#94663a', roughness: 0.9, emissive: '#ffb648', emissiveIntensity: 0 }));
      board.position.set(rackX - 0.13, y + 0.03, rackZ); board.receiveShadow = true;
      const g = new T.Group(); g.position.set(rackX, y, rackZ);
      hut.add(board, g);
      return { g, plank: board };
    });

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
    for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2 + between(-0.05, 0.05), x = YARD.x + Math.cos(a) * (YARD.r + 0.4), z = YARD.z + Math.sin(a) * (YARD.r + 0.4); if (Math.hypot(x - SMITHY.x, z - SMITHY.z) > 4.3) yardParts.push({ geo: rock(between(0.16, 0.34)), color: '#9a9488', m: M(x, 0.05, z, R(), R(), R()), shade: () => between(0.75, 1.1) }); }
    scene.add(solid(yardParts));

    // ── 계기판: 허수아비 뒤에 서서 줄로 이어져 있다 ──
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
    // 특성 판: 눈금판 위에 얹은 널. 아래쪽은 손에 든 검에 가린다. 지금 허수아비의 특성 아이콘이 세 개씩 한 줄로 걸린다
    const SIZE = 0.25, GAP = 0.28, plate = new T.Group(), slab = solid([{ geo: box(1, 1, 0.05), color: '#5a3820', m: M(0, 0, 0) }]), tiles = []; plate.add(slab); gauge.add(plate);
    const inks = {}, ink = (id) => (inks[id] ||= (() => { const t = new T.CanvasTexture(traitCanvas(id)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; })());
    let low = false; // low: 가로로 길고 낮은 화면. 위쪽은 체력 바에 가려서 판을 눈금판 오른쪽에 붙인다
    const hang = () => plate.position.set(low ? 0.49 + slab.scale.x / 2 : 0, low ? 1.98 - slab.scale.y / 2 : 2.52, 0.075);
    function setTraits(list) {
      for (const t of tiles.splice(0)) { plate.remove(t.mesh); t.mesh.geometry.dispose(); t.mesh.material.dispose(); }
      const rows = Math.ceil(list.length / 3); plate.visible = rows > 0; if (!rows) return;
      slab.scale.set(Math.min(3, list.length) * GAP + 0.07, rows * GAP + 0.07, 1); slab.position.y = (rows * GAP + 0.07) / 2; hang();
      list.forEach(({ id }, i) => {
        const row = Math.floor(i / 3), n = Math.min(3, list.length - row * 3), x = ((i % 3) - (n - 1) / 2) * GAP, y = 0.035 + (rows - row - 0.5) * GAP;
        const mesh = new T.Mesh(new T.PlaneGeometry(SIZE, SIZE), new T.MeshBasicMaterial({ map: ink(id), transparent: true, toneMapped: false })); mesh.position.set(x, y, 0.032); plate.add(mesh);
        tiles.push({ id, mesh, pop: 0, box: [x - GAP / 2, y - GAP / 2, 0, x + GAP / 2, y + GAP / 2, 0.05] }); // box: 조준할 수 있는 범위. 널의 좌표다
      });
    }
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
    let dpr = Math.min(devicePixelRatio || 1, small ? 1.75 : 2);
    function resize(w, h) { Object.assign(view, { w, h }); setGauge(w < h); low = h < 700 && w / h > 1.7; hang(); renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); fit(); }
    function frame(o) { Object.assign(view, o); fit(); } // 패널이 가린 폭(left, right, bottom, top)과 화각(fov)

    function paint() {
      hills.forEach((m) => m.material.color.copy(now.hill).lerp(now.hor, m.userData.haze));
      field.material.color.copy(now.field).multiplyScalar(0.78); riceMat.color.copy(now.field);
      scene.fog.color.copy(now.hor); u.ground.value.copy(now.field).multiplyScalar(0.45);
      u.star.value = now.star; puff.color.copy(now.hor).lerp(new T.Color('#ffffff'), 0.6 * (1 - now.star)); puff.opacity = 0.9 - now.star * 0.6;
      hemi.intensity = now.hemi; hemi.color.copy(now.top).lerp(new T.Color('#ffffff'), 0.65); hemi.groundColor.copy(now.field).multiplyScalar(0.7);
      sun.color.copy(now.sun); sun.intensity = now.si;
    }
    let shifting = 0;
    function setTier(tier, instant) {
      Object.assign(goal, timeAt(tier));
      if (instant) { for (const k in goal) now[k].isColor ? now[k].copy(goal[k]) : (now[k] = goal[k]); paint(); bakeEnv(); } else shifting = 2.5;
    }

    let slow = 0, flame = 0;
    function update(dt, time) {
      u.t.value = time;
      if (shifting > 0) {
        shifting -= dt;
        const k = 1 - Math.exp(-dt * 2.2);
        for (const key in goal) now[key].isColor ? now[key].lerp(goal[key], k) : (now[key] += (goal[key] - now[key]) * k);
        paint();
        if (shifting <= 0) bakeEnv();
      }
      for (const c of clouds) { c.position.x += dt * 0.9; if (c.position.x > 170) c.position.x = -170; }
      const f = 1 + 0.18 * Math.sin(time * 13) + 0.12 * Math.sin(time * 29);
      flame *= Math.exp(-dt * 1.8); glow.intensity = 1.6 * f + flame * 7; fire.scale.setScalar(0.96 + 0.05 * f + flame * 0.12);
      if (nd.t < 1) { nd.t = Math.min(1, nd.t + dt / nd.dur); nd.a = nd.from + (nd.to - nd.from) * nd.t * nd.t * (3 - 2 * nd.t); } else {
        nd.rt += dt; nd.a = Math.min(nd.cap, nd.to + nd.ring * Math.sin(nd.rt * 50) * Math.exp(-nd.rt * 7.5)); // 다 와서 그 값을 가운데 두고 잘게 떨다 멈춘다
        if (nd.hold > 0 && (nd.hold -= dt) <= 0) needleTo(REST, 0.2, 0, 0.06);
      }
      needle.rotation.z = -nd.a;
      for (const t of tiles) { t.pop *= Math.exp(-dt * 7); t.mesh.scale.setScalar(1 + 0.35 * t.pop); t.mesh.position.z = 0.032 + 0.05 * t.pop; }
      // 느린 기기에서는 해상도를 낮춘다
      slow += ((dt > 0.042 ? 1 : -1) - slow) * 0.01;
      if (slow > 0.5 && dpr > 1) { dpr = Math.max(1, dpr - 0.35); slow = -0.5; renderer.setPixelRatio(dpr); renderer.setSize(view.w, view.h, false); }
    }
    paint();

    return {
      renderer, scene, camera, view, studio, resize, frame, update, setTier, bakeEnv, small,
      solid: SOLID, hut, slots, rig,
      center: CENTER, turn: TURN, reachable: REACHABLE,
      anvil: hut.localToWorld(new T.Vector3(ANVIL[0] + 0.05, 0.86, ANVIL[1])), // 윗면 가운데
      furnace: hut.localToWorld(new T.Vector3(fx, 0.72, fz + 0.78)), // 아궁이 앞
      tree: TREE, // 감나무 밑동 [x, z]
      flare: () => { flame = 1; },
      measure: (ratio, hold, on) => { if (!on) nd.a = REST; needleTo(gaugeAngle(ratio), 0.12, 0.075, 0.1, ratio < 1 ? GA[1] - 0.01 : 9); nd.hold = hold; }, // 계기판: 때릴 때마다 맨 아래에서 다시 올라와 그 값에서 잠깐 떨다가 돌아온다. on: 연속 베기의 둘째 타부터는 있던 데서 이어 오른다. 썰지 못한 한 방은 떨려도 빨간 칸에 들어가지 않는다
      setTraits, plate, tiles, foiled: (ids) => { for (const t of tiles) if (ids.includes(t.id)) t.pop = 1; }, // 특성이 공격을 막아 내면 그 아이콘이 튀어나온다
      tie: (on) => { rope.visible = on; }, // 허수아비가 없는 동안에는 줄도 없다
    };
  }

  return { TRAIT_ART, create, merge, M, box, cyl, rock };
})();
