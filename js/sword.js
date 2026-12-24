// 검: 종류마다 칼날 윤곽이 다르고, 재료마다 무늬와 빛이 다르다. 손잡이 가운데가 원점, 칼끝은 +Y.
window.Sword = (function () {
  'use strict';
  const T = THREE, { merge, M, box, cyl } = window.World;

  // w(k): 폭 비율, bend(k): 휘어짐. k는 0(슴베)~1(칼끝)
  const tip = (k, at, pow = 1) => (k < at ? 1 : Math.pow(Math.max(0, 1 - (k - at) / (1 - at)), pow));
  const FORM = {
    long: { len: 1.0, wide: 0.044, thick: 0.013, w: (k) => (1 - 0.18 * k) * tip(k, 0.86, 0.8), grip: 0.25 },
    dagger: { len: 0.46, wide: 0.043, thick: 0.013, w: (k) => (1 + 0.15 * Math.sin(k * 3.1)) * tip(k, 0.55, 0.9), grip: 0.17 },
    saber: { len: 1.0, wide: 0.043, thick: 0.012, single: true, w: (k) => (0.86 + 0.32 * k * k) * tip(k, 0.88, 0.7), bend: (k) => -0.17 * k * k, grip: 0.27 },
    great: { len: 1.36, wide: 0.088, thick: 0.02, w: (k) => (1 - 0.1 * Math.sin(k * 3.1)) * tip(k, 0.84, 0.85), grip: 0.38 },
    rapier: { len: 1.16, wide: 0.02, thick: 0.013, w: (k) => (1 - 0.55 * k) * tip(k, 0.93, 1), grip: 0.2 },
  };

  function bladeGeometry(id) {
    const f = FORM[id], N = 30, rings = [], base = f.grip / 2 + 0.035;
    for (let i = 0; i <= N; i++) {
      const k = i / N, w = Math.max(0.0008, f.wide * f.w(k)), t = f.thick * (1 - 0.45 * k) * Math.min(1, w / (f.wide * 0.45)), x = f.bend ? f.bend(k) : 0;
      // 양날은 가운데 홈(혈조), 외날은 두꺼운 등과 얇은 날
      const pts = f.single
        ? [[-w, -t * 0.8], [-w, t * 0.8], [0.05 * w, t], [w, 0], [0.05 * w, -t]]
        : [[-w, 0], [-0.5 * w, t], [0, t * (k < 0.66 ? 0.45 : 1)], [0.5 * w, t], [w, 0], [0.5 * w, -t], [0, -t * (k < 0.66 ? 0.45 : 1)], [-0.5 * w, -t]];
      rings.push(pts.map(([px, pz]) => [px + x, base + k * f.len, pz, (px / f.wide) * 0.5 + 0.5, k]));
    }
    const pos = [], uv = [], put = (...v) => v.forEach((p) => { pos.push(p[0], p[1], p[2]); uv.push(p[3], p[4]); });
    const n = rings[0].length;
    for (let i = 0; i < N; i++) for (let j = 0; j < n; j++) {
      const a = rings[i][j], b = rings[i][(j + 1) % n], c = rings[i + 1][(j + 1) % n], d = rings[i + 1][j];
      put(a, c, b, a, d, c);
    }
    for (let j = 1; j < n - 1; j++) put(rings[0][0], rings[0][j], rings[0][j + 1]);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    // 감긴 방향이 안쪽이면 뒤집는다
    const nn = g.attributes.normal, pp = g.attributes.position;
    let s = 0;
    for (let i = 0; i < pp.count; i += 3) s += nn.getZ(i) * Math.sign(pp.getZ(i) + pp.getZ(i + 1) + pp.getZ(i + 2));
    if (s < 0) {
      for (const at of [g.attributes.position, g.attributes.uv]) for (let i = 0; i < at.count; i += 3) for (let c = 0; c < at.itemSize; c++) {
        const q = i * at.itemSize + c, r = (i + 1) * at.itemSize + c, x = at.array[q]; at.array[q] = at.array[r]; at.array[r] = x;
      }
      g.computeVertexNormals();
    }
    return g;
  }
  const geoCache = {};
  const bladeOf = (id) => (geoCache[id] ??= bladeGeometry(id));

  // ── 재질 무늬 ──
  const W = 64, H = 512;
  function canvas(fill) { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.fillStyle = fill; x.fillRect(0, 0, W, H); return [c, x]; }
  const rnd = (a, b) => a + Math.random() * (b - a);
  function crack(x, col, w, n) {
    x.strokeStyle = col; x.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      let px = rnd(8, W - 8), py = rnd(0, H); x.lineWidth = rnd(w * 0.5, w);
      x.beginPath(); x.moveTo(px, py);
      for (let j = 0; j < 7; j++) { px += rnd(-14, 14); py += rnd(-26, 10); x.lineTo(px, py); }
      x.stroke();
    }
  }
  function textures(kind) {
    const [c, x] = canvas('#fff'); let e = null, ex = null;
    const glow = () => { [e, ex] = canvas('#000'); return ex; };
    // 구리: 망치 자국 위에 푸른 녹이 얼룩진다
    if (kind === 'patina') { for (let i = 0; i < 200; i++) { x.fillStyle = Math.random() < 0.5 ? 'rgba(60,20,0,.12)' : 'rgba(255,240,220,.3)'; x.beginPath(); x.ellipse(rnd(0, W), rnd(0, H), rnd(3, 9), rnd(3, 9), 0, 0, 7); x.fill(); } for (let i = 0; i < 26; i++) { const px = Math.random() < 0.5 ? rnd(-4, 12) : rnd(W - 12, W + 4), py = rnd(0, H); for (let j = 0; j < 7; j++) { x.fillStyle = `rgba(70,190,165,${rnd(0.1, 0.32)})`; x.beginPath(); x.ellipse(px + rnd(-6, 6), py + rnd(-14, 14), rnd(2, 6), rnd(3, 11), 0, 0, 7); x.fill(); } } }
    if (kind === 'forged') for (let i = 0; i < 260; i++) { x.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,.1)' : 'rgba(255,255,255,.35)'; x.beginPath(); x.ellipse(rnd(0, W), rnd(0, H), rnd(3, 9), rnd(3, 9), 0, 0, 7); x.fill(); }
    if (kind === 'damascus') for (let i = 0; i < 64; i++) { x.strokeStyle = `rgba(20,24,34,${rnd(0.12, 0.42)})`; x.lineWidth = rnd(1, 3); const y0 = i * 8.4; x.beginPath(); for (let px = 0; px <= W; px += 4) x.lineTo(px, y0 + Math.sin(px / 9 + i * 0.7) * 7 + Math.sin(px / 23 + i) * 6); x.stroke(); }
    if (kind === 'marble') { crack(x, 'rgba(255,255,255,.7)', 6, 26); crack(x, 'rgba(0,40,30,.22)', 3, 30); }
    if (kind === 'crystal') for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '40,60,120'},${rnd(0.08, 0.3)})`; const px = rnd(0, W), py = rnd(0, H); x.beginPath(); x.moveTo(px, py); x.lineTo(px + rnd(-40, 40), py + rnd(-50, 50)); x.lineTo(px + rnd(-40, 40), py + rnd(-50, 50)); x.fill(); }
    if (kind === 'lava') { const g = glow(); crack(g, 'rgba(255,255,255,.5)', 9, 26); crack(g, '#fff', 3.5, 30); }
    if (kind === 'veins') { const g = glow(); crack(g, 'rgba(255,255,255,.35)', 6, 16); crack(g, '#fff', 1.8, 20); }
    if (kind === 'stars') { const g = glow(); for (let i = 0; i < 230; i++) { g.fillStyle = `rgba(255,255,255,${rnd(0.3, 1)})`; g.beginPath(); g.ellipse(rnd(0, W), rnd(0, H), rnd(0.4, 1.5), rnd(0.8, 2.8), 0, 0, 7); g.fill(); } const s = g.createLinearGradient(0, 0, W, H); s.addColorStop(0.35, 'rgba(255,255,255,0)'); s.addColorStop(0.5, 'rgba(255,255,255,.4)'); s.addColorStop(0.65, 'rgba(255,255,255,0)'); g.fillStyle = s; g.fillRect(0, 0, W, H); }
    const tex = (cv) => { if (!cv) return null; const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };
    return { map: kind === 'plain' ? null : tex(c), emissiveMap: tex(e) };
  }
  const texCache = {}, matCache = {};
  let env = null; // world.studio
  function bladeMaterial(t) {
    if (matCache[t]) return matCache[t];
    const d = Logic.material(t), tx = (texCache[d.tex] ??= textures(d.tex));
    return (matCache[t] = new T.MeshStandardMaterial({
      color: d.color, metalness: d.metal, roughness: d.rough, map: tx.map, emissiveMap: tx.emissiveMap,
      emissive: d.glow || '#000000', emissiveIntensity: d.gi || 0, envMap: env, envMapIntensity: 1.1,
    }));
  }

  // 손잡이 천과 쇠장식은 재료를 따라간다
  const WRAP = ['#7b5230', '#4a5a44', '#6b2f2a', '#5b2e22', '#2f3f4c', '#3a2a24', '#1f4f5a', '#26345e', '#8c1f2b', '#7a1620', '#e9e2cf', '#58306b', '#dfeef2', '#2a1712', '#7d2d1b', '#1d2f6b', '#2b1d3c', '#31406e', '#a3341c', '#d9dcf0'];
  const TRIM = ['#a86a48', '#8d918b', '#b98a35', '#8f6a35', '#a89c8c', '#4b5157', '#c8973f', '#d2a24a', '#a9adb4', '#fff0c0', '#d2a24a', '#f0d9ea', '#dff6ff', '#58453d', '#4b3a2e', '#dfe7ff', '#9b86b8', '#f3f5ff', '#fff3c8', '#aebcff'];
  const pick = (a, i) => a[Math.min(i, a.length - 1)];

  function hilt(id, mat) {
    const f = FORM[id], g = f.grip, trim = pick(TRIM, mat), wrap = pick(WRAP, mat), y = g / 2 + 0.018, cloth = [], metal = [];
    cloth.push({ geo: cyl(0.0165, 0.019, g, 10), color: wrap, m: M() });
    const n = Math.round(g / 0.024);
    for (let i = 0; i < n; i++) cloth.push({ geo: new T.TorusGeometry(0.0182, 0.0042, 5, 12), color: wrap, m: M(0, -g / 2 + (i + 0.5) * (g / n), 0, Math.PI / 2 + 0.28), shade: () => (i % 2 ? 0.72 : 1.2) });
    metal.push({ geo: new T.SphereGeometry(id === 'great' ? 0.036 : 0.027, 14, 10), color: trim, m: M(0, -g / 2 - 0.018, 0, 0, 0, 0, 1, 0.85, 1) });
    if (id === 'long') metal.push({ geo: box(0.25, 0.026, 0.034), color: trim, m: M(0, y) }, ...[-1, 1].map((s) => ({ geo: new T.SphereGeometry(0.024, 12, 8), color: trim, m: M(s * 0.128, y) })), { geo: new T.OctahedronGeometry(0.026), color: '#e5482d', m: M(0, y, 0.012) });
    if (id === 'dagger') metal.push({ geo: cyl(0.056, 0.05, 0.024, 16), color: trim, m: M(0, y, 0, 0, 0, 0, 1, 1, 0.55) });
    if (id === 'saber') metal.push({ geo: cyl(0.066, 0.066, 0.014, 24), color: trim, m: M(0, y, 0, 0, 0, 0, 1, 1, 0.86) }, { geo: new T.TorusGeometry(0.062, 0.0075, 8, 28), color: trim, m: M(0, y, 0, Math.PI / 2, 0, 0, 1, 0.86, 1) }, { geo: box(0.075, 0.03, 0.026), color: '#c8973f', m: M(0, y + 0.02) });
    if (id === 'great') for (const s of [-1, 1]) metal.push({ geo: box(0.2, 0.034, 0.042), color: trim, m: M(s * 0.095, y + 0.008, 0, 0, 0, s * 0.16) }, { geo: new T.ConeGeometry(0.026, 0.1, 7), color: trim, m: M(s * 0.205, y + 0.05, 0, 0, 0, s * -0.35) }, { geo: new T.ConeGeometry(0.022, 0.085, 6), color: trim, m: M(s * 0.1, y + 0.13, 0, 0, 0, s * -1.2) });
    if (id === 'rapier') {
      metal.push({ geo: new T.SphereGeometry(0.075, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2.1), color: trim, m: M(0, y - 0.035) }, { geo: cyl(0.0085, 0.0085, 0.24, 8), color: trim, m: M(0, y + 0.012, 0, 0, 0, Math.PI / 2) });
      metal.push({ geo: new T.TorusGeometry(g / 2 + 0.012, 0.007, 7, 22, Math.PI), color: trim, m: M(0.006, 0, 0, 0, 0, -Math.PI / 2, 1, 0.62, 1) });
    }
    const a = new T.Mesh(merge(cloth), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
    const b = new T.Mesh(merge(metal), new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.95, roughness: 0.28, envMap: env }));
    return [a, b];
  }

  // ── 강화 기운 ──
  const BANDS = [[20, '#d58bff', 1.5], [15, '#ff4a36', 1.25], [10, '#ffc93d', 1.0], [5, '#7fdcff', 0.8]];
  const bandOf = (lv) => BANDS.findIndex(([n]) => lv >= n);
  const glowColor = (lv) => BANDS[bandOf(lv)]?.[1] || null;
  const auraTime = { value: 0 };
  function aura(id, lv) {
    const b = BANDS[bandOf(lv)];
    if (!b) return null;
    const m = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.BackSide,
      uniforms: { c: { value: new T.Color(b[1]) }, k: { value: b[2] }, t: auraTime, s: { value: id === 'great' ? 0.02 : 0.014 } },
      vertexShader: `uniform float s, t; varying float f, y; varying vec2 q;
        void main(){ vec3 p = position; y = uv.y; q = uv;
          float n = sin(p.y*22. - t*7.)*.35 + sin(p.y*47. - t*11.)*.25;
          p += normalize(vec3(normal.x*.6 + (uv.x-.5)*1.4, 0., normal.z)) * s * (1. + n);
          vec4 v = modelViewMatrix * vec4(p,1.); vec3 e = normalize(-v.xyz);
          f = pow(1. - abs(dot(normalize(normalMatrix*normal), e)), 1.2); gl_Position = projectionMatrix * v; }`,
      fragmentShader: `uniform vec3 c; uniform float k, t; varying float f, y; varying vec2 q;
        void main(){ float w = .65 + .35*sin(y*30. - t*9. + q.x*4.); gl_FragColor = vec4(c*k*w, (.25 + .75*f) * smoothstep(0.,.08,y)); }`,
    });
    const mesh = new T.Mesh(bladeOf(id), m); mesh.renderOrder = 5;
    return mesh;
  }

  function build(sw) {
    const g = new T.Group();
    const blade = new T.Mesh(bladeOf(sw.shape), bladeMaterial(sw.mat));
    g.add(blade, ...hilt(sw.shape, sw.mat));
    const a = aura(sw.shape, sw.lv || 0); if (a) g.add(a);
    g.traverse((o) => { if (o.isMesh && o !== a) o.castShadow = true; });
    g.userData = { blade, aura: a, len: FORM[sw.shape].len, base: FORM[sw.shape].grip / 2 + 0.035 };
    return g;
  }
  const keyOf = (sw) => [sw.mat, sw.shape, bandOf(sw.lv || 0)].join('|');
  function dispose(g) {
    g.traverse((o) => { if (!o.isMesh || o === g.userData.blade) return; if (o !== g.userData.aura) o.geometry.dispose(); o.material.dispose(); });
  }

  // ── 목록에 쓸 작은 그림: 본 렌더러로 찍어 둔다 ──
  const thumbs = {};
  function thumb(world, { mat, shape }) {
    const sw = { mat, shape, lv: 0 }, key = keyOf(sw);
    if (thumbs[key]) return thumbs[key];
    const w = 360, h = 104, r = world.renderer, rt = new T.WebGLRenderTarget(w, h, { samples: 4, type: T.HalfFloatType });
    const sc = new T.Scene(), len = FORM[sw.shape].len + FORM[sw.shape].grip, cam = new T.OrthographicCamera(-w / h, w / h, 1, -1, -5, 5);
    sc.environment = world.studio;
    const g = build(sw), hold = new T.Group();
    g.position.y = -FORM[sw.shape].len / 2; g.rotation.y = 0.35;
    hold.add(g); hold.rotation.z = -Math.PI / 2 + 0.06; hold.scale.setScalar(Math.min(5.6 / len, sw.shape === 'great' ? 4.2 : 4.9)); sc.add(hold);
    const l = new T.DirectionalLight('#ffffff', 2.6); l.position.set(-1, 3, 3); sc.add(l, new T.AmbientLight('#ffffff', 0.9));
    const old = r.getRenderTarget(), a0 = r.getClearAlpha(), c0 = r.getClearColor(new T.Color());
    r.setRenderTarget(rt); r.setClearColor('#000000', 0); r.clear(); r.render(sc, cam);
    const f = new Uint16Array(w * h * 4); r.readRenderTargetPixels(rt, 0, 0, w, h, f);
    r.setRenderTarget(old); r.setClearColor(c0, a0); rt.dispose(); dispose(g);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'), im = x.createImageData(w, h);
    const lin = T.DataUtils.fromHalfFloat, enc = (v) => 255 * Math.pow(Math.min(1, Math.max(0, v / (v + 0.22) * 1.18)), 1 / 1.7);
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
      const s = ((h - 1 - yy) * w + xx) * 4, d = (yy * w + xx) * 4, R = lin(f[s]), G = lin(f[s + 1]), B = lin(f[s + 2]), A = lin(f[s + 3]);
      im.data[d] = enc(R); im.data[d + 1] = enc(G); im.data[d + 2] = enc(B); im.data[d + 3] = 255 * Math.min(1, Math.max(A, Math.max(R, G, B)));
    }
    x.putImageData(im, 0, 0);
    return (thumbs[key] = c.toDataURL());
  }

  return { init: (e) => { env = e; }, build, dispose, keyOf, bladeOf, bladeMaterial, glowColor, thumb, auraTime, FORM };
})();
