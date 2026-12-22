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

  // 대장간 자리와, 그 안의 물건 자리(대장간 안쪽 좌표 x, z). 부딪히는 범위도 여기서 함께 정한다
  const SMITHY = new T.Vector3(-4.3, 0, -4.4), HUT = 1.05;
  const ANVIL = [-0.42, 0.3], FURNACE = [1.0, -1.35], BUCKET = [-0.2, -1.72];
  const hx = (x) => SMITHY.x + x * HUT, hz = (z) => SMITHY.z + z * HUT;
  const JARS = [[-1.55, -5.9, 0.5], [-0.85, -6.3, 0.62], [-0.2, -5.95, 0.42]], TREE = [4.7, -4.6];
  const SOLID = {
    yard: { x: -1, z: -1.2, r: 7.1 },
    roof: [hx(-2), hx(2), hz(-2.2), hz(1.1)],
    circles: [
      [0, 0, 0.4], [hx(ANVIL[0]), hz(ANVIL[1]), 0.38], [hx(ANVIL[0] - 0.5), hz(ANVIL[1]), 0.12], [hx(FURNACE[0]), hz(FURNACE[1]), 0.82], [hx(BUCKET[0]), hz(BUCKET[1]), 0.32],
      ...JARS.map(([x, z, s]) => [x, z, s * 0.85]), [...TREE, 0.3],
      ...[-1.9, 1.9].flatMap((x) => [-2.1, 1.0].map((z) => [hx(x), hz(z), 0.11])),
    ],
    boxes: [[hx(-1.9), hx(1.9), hz(-2.21), hz(-2.09)], [hx(-2.01), hx(-1.68), hz(-2.1), hz(0.8)]], // 뒷벽, 거치대가 걸린 왼쪽 벽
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
    sun.position.set(5, 8.5, 5.5); sun.target.position.set(-1, 0, -2);
    sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 26 });
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
    scene.add(sun, sun.target);

    // ── 땅과 논 ──
    const field = new T.Mesh(new T.CircleGeometry(170, 48), new T.MeshLambertMaterial({ color: now.field }));
    field.rotation.x = -Math.PI / 2; field.position.y = -0.03; field.receiveShadow = true; scene.add(field);
    const yard = new T.Mesh(new T.CircleGeometry(8.6, 56), new T.MeshLambertMaterial({ map: dirtTexture(), transparent: true }));
    yard.rotation.x = -Math.PI / 2; yard.position.set(-1, 0, -1.2); yard.receiveShadow = true; scene.add(yard);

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
        const a = R() * Math.PI * 2, r = 7.6 + Math.pow(R(), 1.6) * 30;
        x = -1 + Math.cos(a) * r; z = -1.2 + Math.sin(a) * r;
      } while ((Math.abs(x - 0.35 * z - 3.5) < 0.9 && z < -6) || (Math.abs(x + 4.3) < 2.8 && Math.abs(z + 5) < 2.8)); // 논 사이로 난 길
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
    const hut = new T.Group(); hut.position.copy(SMITHY); hut.position.y = 0; hut.scale.setScalar(HUT);
    const wood = '#7a4e2b', parts = [];
    for (const x of [-1.9, 1.9]) for (const z of [-2.1, 1.0]) parts.push({ geo: cyl(0.09, 0.11, 2.5, 7), color: wood, m: M(x, 1.25, z) });
    parts.push({ geo: box(4.2, 0.14, 0.14), color: wood, m: M(0, 2.45, 1.0) }, { geo: box(4.2, 0.14, 0.14), color: wood, m: M(0, 2.45, -2.1) });
    parts.push({ geo: box(3.8, 2.3, 0.12), color: '#c99a62', m: M(0, 1.15, -2.15) }, { geo: box(0.12, 2.3, 2.9), color: '#bd8d57', m: M(-1.95, 1.15, -0.65) });
    const roof = new T.SphereGeometry(1, 18, 7, 0, Math.PI * 2, 0, Math.PI / 2);
    parts.push({ geo: roof, color: '#d8a944', m: M(0, 2.4, -0.55, 0, 0, 0, 2.75, 1.25, 2.35), shade: () => between(0.82, 1.08) });
    parts.push({ geo: cyl(1, 1, 0.16, 18), color: '#a87c2e', m: M(0, 2.38, -0.55, 0, 0, 0, 2.72, 1, 2.32) });
    // 천장과 서까래
    parts.push({ geo: cyl(1, 1, 0.02, 18), color: '#6a4d2c', m: M(0, 2.285, -0.55, 0, 0, 0, 2.6, 1, 2.2) });
    for (let i = -3; i <= 3; i++) parts.push({ geo: box(0.09, 0.09, 4.3 * Math.sqrt(1 - (i * i) / 14)), color: '#3f2914', m: M(i * 0.68, 2.245, -0.55) });
    for (let i = -5; i <= 5; i++) parts.push({ geo: new T.ConeGeometry(0.16, 0.42, 5), color: '#efc765', m: M(i * 0.2, 3.62 - i * i * 0.007, -0.55, 0, i, i * 0.09) });
    // 용광로
    const [fx, fz] = FURNACE;
    parts.push({ geo: cyl(0.62, 0.78, 1.15, 9), color: '#6d6660', m: M(fx, 0.57, fz), shade: () => between(0.7, 1.15) });
    parts.push({ geo: cyl(0.3, 0.6, 0.5, 9), color: '#5a534d', m: M(fx, 1.38, fz), shade: () => between(0.8, 1.1) });
    parts.push({ geo: cyl(0.2, 0.24, 2.6, 8), color: '#5a534d', m: M(fx, 2.7, fz) });
    for (let i = 0; i < 9; i++) { const a = -0.2 + (i / 8) * 3.54; parts.push({ geo: box(0.2, 0.16, 0.16), color: '#8c847b', m: M(fx + Math.cos(a) * 0.36, 0.62 + Math.sin(a) * 0.32, fz + 0.72, 0, 0, a) }); }
    // 모루와 그루터기, 물통
    parts.push({ geo: cyl(0.3, 0.36, 0.52, 11), color: '#6b4526', m: M(ANVIL[0], 0.26, ANVIL[1]) }, ...anvil(...ANVIL));
    parts.push({ geo: cyl(0.3, 0.25, 0.5, 12), color: '#8a5a30', m: M(BUCKET[0], 0.25, BUCKET[1]) }, { geo: cyl(0.265, 0.265, 0.02, 12), color: '#2d6f82', m: M(BUCKET[0], 0.47, BUCKET[1]) });
    // 벽에 걸린 연장
    for (let i = 0; i < 4; i++) parts.push({ geo: box(0.05, 0.62, 0.05), color: wood, m: M(-1.4 + i * 0.27, 1.5, -2.03) }, { geo: box(0.19, 0.11, 0.09), color: '#3f474d', m: M(-1.4 + i * 0.27, 1.8, -2.0) });
    hut.add(solid(parts));
    const fc = document.createElement('canvas'); fc.width = fc.height = 128;
    { const x = fc.getContext('2d'), g = x.createRadialGradient(64, 84, 4, 64, 70, 64); g.addColorStop(0, '#fff3b0'); g.addColorStop(0.35, '#ffb02e'); g.addColorStop(0.7, '#ef4a12'); g.addColorStop(1, '#5c1408'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
    const ft = new T.CanvasTexture(fc); ft.colorSpace = T.SRGBColorSpace;
    const fire = new T.Mesh(new T.CircleGeometry(0.33, 24), new T.MeshBasicMaterial({ map: ft, toneMapped: false }));
    fire.position.set(fx, 0.68, fz + 0.75); hut.add(fire);
    const glow = new T.PointLight('#ff7a2e', 1.6, 4, 1.7); glow.position.set(fx, 0.95, fz + 1.1); hut.add(glow);
    scene.add(hut);

    // ── 왼쪽 벽의 검 거치대: 다섯 칸 ──
    const rackZ = -0.65, rackY = [1.95, 1.65, 1.35, 1.05, 0.75], pegs = [];
    for (const z of [rackZ - 0.4, rackZ + 0.4]) {
      pegs.push({ geo: box(0.07, 1.5, 0.09), color: '#5b3820', m: M(-1.855, 1.33, z) });
      for (const y of rackY) pegs.push({ geo: cyl(0.016, 0.02, 0.17, 7), color: '#d9a441', m: M(-1.75, y - 0.012, z, 0, 0, -Math.PI / 2 + 0.2) });
    }
    hut.add(solid(pegs));
    const plankGeo = box(0.03, 0.2, 1.5);
    const slots = rackY.map((y) => {
      const plank = new T.Mesh(plankGeo, new T.MeshStandardMaterial({ color: '#94663a', roughness: 0.9, emissive: '#ffb648', emissiveIntensity: 0 }));
      plank.position.set(-1.875, y + 0.03, rackZ); plank.receiveShadow = true;
      const g = new T.Group(); g.position.set(-1.745, y, rackZ);
      hut.add(plank, g);
      return { g, plank };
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
    for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2 + between(-0.05, 0.05); yardParts.push({ geo: rock(between(0.16, 0.34)), color: '#9a9488', m: M(-1 + Math.cos(a) * 7.5, 0.05, -1.2 + Math.sin(a) * 7.5, R(), R(), R()), shade: () => between(0.75, 1.1) }); }
    scene.add(solid(yardParts));

    // ── 화면 맞춤: 패널이 가린 만큼 시점을 밀어 준다 ──
    const view = { w: 1, h: 1, left: 0, right: 0, bottom: 0, top: 0, kick: 0, fov: 46 };
    const rig = new T.Group(); camera.add(rig); // 손과 칼빛: 화각이 넓어져도 화면에서 같은 크기로 보인다
    function fit() {
      const { w, h } = view, fw = Math.max(1, w - view.left - view.right), fh = Math.max(1, h - view.bottom - view.top);
      const need = 0.4 / (fw / fh), tan = (d) => Math.tan((d * Math.PI) / 360), t = Math.max(tan(view.fov), need), r = t / Math.max(tan(46), need);
      rig.scale.set(r, r, 1);
      camera.fov = (Math.atan((t * h) / fh) * 360) / Math.PI * (1 + view.kick);
      camera.aspect = w / h;
      camera.setViewOffset(w, h, (view.right - view.left) / 2, (view.bottom - view.top) / 2, w, h);
    }
    let dpr = Math.min(devicePixelRatio || 1, small ? 1.75 : 2);
    function resize(w, h) { Object.assign(view, { w, h }); renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); fit(); }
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
      // 느린 기기에서는 해상도를 낮춘다
      slow += ((dt > 0.042 ? 1 : -1) - slow) * 0.01;
      if (slow > 0.5 && dpr > 1) { dpr = Math.max(1, dpr - 0.35); slow = -0.5; renderer.setPixelRatio(dpr); renderer.setSize(view.w, view.h, false); }
      if (view.kick) { view.kick *= Math.exp(-dt * 7); if (Math.abs(view.kick) < 0.0005) view.kick = 0; fit(); }
    }
    paint();

    return {
      renderer, scene, camera, view, studio, resize, frame, update, setTier, bakeEnv, small,
      solid: SOLID, hut, slots, rig,
      anvil: new T.Vector3(hx(ANVIL[0] + 0.05), 0.86 * HUT, hz(ANVIL[1])), // 윗면 가운데
      furnace: new T.Vector3(hx(fx), 0.72 * HUT, hz(fz + 0.78)), // 아궁이 앞
      flare: () => { flame = 1; },
      kick: (k) => { view.kick = k; },
    };
  }

  return { create, merge, M, box, cyl, rock };
})();
