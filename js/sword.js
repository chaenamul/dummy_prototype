// 검: 종류마다 칼날 윤곽이 다르고, 재료마다 무늬와 빛이 다르다. 손잡이 가운데가 원점, 칼끝은 +Y.
window.Sword = (function () {
  'use strict';
  const T = THREE, { merge, M, box, cyl } = window.World;

  const { FORM, LOOKS } = window.Forms;
  const baseOf = (f) => f.grip / 2 + 0.035; // 손잡이 가운데에서 칼날이 시작하는 높이
  // 칼날 단면: [가로, 두께]. 가로는 -1(왼쪽 날)~1(오른쪽 날)
  const CUTS = {
    double: (k) => { const g = k < 0.66 ? 0.45 : 1; return [[-1, 0], [-0.5, 1], [0, g], [0.5, 1], [1, 0], [0.5, -1], [0, -g], [-0.5, -1]]; }, // 양날은 가운데 홈(혈조)
    single: () => [[-1, -0.8], [-1, 0.8], [0.05, 1], [1, 0], [0.05, -1]], // 외날은 두꺼운 등과 얇은 날
    gem: () => [[-1, 0], [-0.35, 1], [0.35, 1], [1, 0], [0.35, -1], [-0.35, -1]],
    flat: () => [[-1, -0.7], [-1, 0.7], [-0.8, 1], [0.8, 1], [1, 0.7], [1, -0.7], [0.8, -1], [-0.8, -1]],
    round: () => Array.from({ length: 10 }, (_, i) => [-Math.cos((i * Math.PI) / 5), Math.sin((i * Math.PI) / 5)]),
  };

  // 칼날 하나. Forms의 blades 한 칸을 점과 무늬 좌표로 바꾼다
  function bladeRaw(f, base) {
    const pos = [], uv = [], put = (...v) => v.forEach((p) => { pos.push(p[0], p[1], p[2]); uv.push(p[3], p[4]); });
    if (f.poly) {
      const e = new T.ExtrudeGeometry(new T.Shape(f.poly.map(([x, y]) => new T.Vector2(x, y))), { depth: 0.002, bevelEnabled: true, bevelThickness: f.thick, bevelSize: 0.016, bevelOffset: -0.012, bevelSegments: 1 }), q = e.attributes.position;
      for (let i = 0; i < q.count; i++) put([q.getX(i), q.getY(i), q.getZ(i) - 0.001, q.getX(i) / (f.wide * 4) + 0.5, q.getY(i) / f.len]);
    } else {
      const N = f.N || 30, rings = [], cut = CUTS[f.cut || 'double'], w1 = f.w || (() => 1), L = f.l || (() => 1), R = f.r || (() => 1), sg = f.flip ? -1 : 1;
      const curve = f.pts && new T.CatmullRomCurve3(f.pts.map(([x, y]) => new T.Vector3(x, y, 0))), at = (k) => (curve ? curve.getPointAt(Math.min(1, Math.max(0, k))).toArray() : [f.bend ? f.bend(k) : 0, k * f.len]);
      for (let i = 0; i <= N; i++) {
        const k = f.step ? f.step(i / N) : i / N, w = Math.max(0.0008, f.wide * w1(k)), t = f.t ? f.thick * f.t(k) : f.thick * (1 - 0.45 * k) * Math.min(1, w / (f.wide * 0.45)), [cx, cy] = at(k);
        let nx = 1, ny = 0; if (curve) { const a = at(k - 0.01), b = at(k + 0.01), l = Math.hypot(b[0] - a[0], b[1] - a[1]); nx = (b[1] - a[1]) / l; ny = -(b[0] - a[0]) / l; } // 휘어진 칼날은 폭도 휘어진 쪽을 따라 돈다
        rings.push(cut(k).map(([px, pz]) => { const x = px * w * Math.max(0.01, px < 0 ? L(k) : R(k)) * sg; return [cx + nx * x, cy + ny * x, pz * t, px * 0.5 * Math.min(1, w1(k)) + 0.5, k]; }));
      }
      const n = rings[0].length;
      for (let i = 0; i < N; i++) for (let j = 0; j < n; j++) { const a = rings[i][j], b = rings[i][(j + 1) % n], c = rings[i + 1][(j + 1) % n], d = rings[i + 1][j]; put(a, c, b, a, d, c); }
      for (let j = 1; j < n - 1; j++) { put(rings[0][0], rings[0][j], rings[0][j + 1]); put(rings[N][0], rings[N][j + 1], rings[N][j]); }
    }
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
    const [x, y, z] = f.at || [0, 0, 0];
    return g.applyMatrix4(f.down ? M(0, -base, 0, 0, 0, Math.PI) : M(x, base + y, z, 0, 0, f.rz || 0));
  }
  // 여러 칼날을 한 덩어리로
  function bladeGeometry(list, base) {
    const all = list.map((b) => bladeRaw(b, base)), g = new T.BufferGeometry();
    for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(k, new T.Float32BufferAttribute(all.flatMap((q) => Array.from(q.attributes[k].array)), n));
    return g;
  }
  const geoCache = {};
  const bladeOf = (id) => (geoCache[id] ??= bladeGeometry(FORM[id].blades, baseOf(FORM[id])));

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
    if (kind === 'wood') for (let i = 0; i < 90; i++) { x.strokeStyle = Math.random() < 0.6 ? `rgba(70,34,8,${rnd(0.12, 0.4)})` : `rgba(255,232,190,${rnd(0.15, 0.4)})`; x.lineWidth = rnd(0.6, 2.6); const px = rnd(0, W), a = rnd(2, 5); x.beginPath(); for (let y = 0; y <= H; y += 16) x.lineTo(px + Math.sin(y / 70 + i) * a, y); x.stroke(); }
    if (kind === 'rust') { for (let i = 0; i < 260; i++) { x.fillStyle = ['rgba(90,34,10,.3)', 'rgba(200,110,50,.35)', 'rgba(50,40,40,.3)', 'rgba(255,240,220,.25)'][i % 4]; x.beginPath(); x.ellipse(rnd(0, W), rnd(0, H), rnd(2, 10), rnd(2, 12), 0, 0, 7); x.fill(); } crack(x, 'rgba(30,14,6,.6)', 2, 16); }
    if (kind === 'leaf' || kind === 'feather') { const leaf = kind === 'leaf'; for (let i = 0; i < (leaf ? 26 : 150); i++) for (const d of [-1, 1]) { const y = (i / (leaf ? 26 : 150)) * H; x.strokeStyle = leaf ? 'rgba(20,60,10,.45)' : `rgba(90,80,70,${rnd(0.08, 0.32)})`; x.lineWidth = leaf ? 1.6 : 1; x.beginPath(); x.moveTo(W / 2, y); x.lineTo(W / 2 + d * W / 2, y - (leaf ? 26 : 34)); x.stroke(); } x.fillStyle = leaf ? 'rgba(235,255,200,.7)' : 'rgba(217,182,92,.5)'; x.fillRect(W / 2 - 1.5, 0, 3, H); }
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
    const d = LOOKS[t], tx = (texCache[d.tex] ??= textures(d.tex));
    return (matCache[t] = new T.MeshStandardMaterial({
      color: d.color, metalness: d.metal, roughness: d.rough, map: tx.map, emissiveMap: tx.emissiveMap,
      emissive: d.glow || '#000000', emissiveIntensity: d.gi || 0, envMap: env, envMapIntensity: 1.1,
    }));
  }

  const lookOf = (sw) => FORM[sw.shape].look; // 재질. 형태마다 정해져 있다

  function hilt(id, look) {
    const f = FORM[id], g = f.grip, { trim, wrap } = LOOKS[look], y = g / 2 + 0.018, b = -g / 2, cloth = [], metal = [], glow = [];
    const trimmed = (l) => (l || []).flat().map((p) => ({ color: trim, ...p }));
    cloth.push({ geo: cyl(0.0165, 0.019, g, 10), color: wrap, m: M() });
    if (f.shaft) metal.push(...[-0.42, -0.2, 0.2, 0.42].map((k) => ({ geo: cyl(0.0215, 0.0215, 0.03, 12), color: trim, m: M(0, k * g) })));
    if (!f.bare) { const w = f.shaft ? g * 0.34 : g, n = Math.round(w / 0.024); for (let i = 0; i < n; i++) cloth.push({ geo: new T.TorusGeometry(0.0182, 0.0042, 5, 12), color: wrap, m: M(0, -w / 2 + (i + 0.5) * (w / n), 0, Math.PI / 2 + 0.28), shade: () => (i % 2 ? 0.72 : 1.2) }); }
    metal.push(...trimmed(f.guard(y)), ...trimmed(f.more?.(y, b)), ...trimmed(f.pommel ? f.pommel(b) : [{ geo: new T.SphereGeometry(0.027, 14, 10), m: M(0, b - 0.018, 0, 0, 0, 0, 1, 0.85, 1) }]));
    if (f.wood) cloth.push(...f.wood(y, b).map((p) => ({ color: '#8a5530', ...p })));
    if (f.cloth) cloth.push(...f.cloth(y, b));
    if (f.jewel) (f.jewel[2] ? glow : metal).push({ geo: new T.OctahedronGeometry(f.jewel[1]), color: f.jewel[0], m: M(0, y, 0.014) });
    if (f.glow) glow.push(...f.glow(y, b));
    const out = [new T.Mesh(merge(cloth), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }))];
    if (metal.length) out.push(new T.Mesh(merge(metal), new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.95, roughness: 0.28, envMap: env })));
    if (glow.length) out.push(new T.Mesh(merge(glow), new T.MeshBasicMaterial({ vertexColors: true })));
    return out;
  }
  // 떠다니는 조각. 자리는 tick에서 움직인다
  function floats(id, look) {
    const f = FORM[id], base = baseOf(f);
    return (f.floats || []).map((o) => {
      const m = o.blade ? new T.Mesh(bladeGeometry([o.blade], 0), bladeMaterial(look)) : new T.Mesh(merge([{ geo: o.geo, color: o.color, m: M() }]), o.lit ? new T.MeshBasicMaterial({ vertexColors: true }) : new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.9, roughness: 0.35, envMap: env }));
      m.position.set(o.at[0], base + o.at[1], o.at[2]); m.rotation.z = o.rz || 0; m.userData = { o, y: base + o.at[1], keep: !!o.blade };
      return m;
    });
  }
  function tick(g, t) {
    for (const m of g.userData.floats) {
      const { o, y } = m.userData;
      if (o.spin) m.rotation.z = t * o.spin;
      if (o.orbit) { const a = t * o.orbit[1] + o.orbit[2]; m.position.set(Math.cos(a) * o.orbit[0], y, Math.sin(a) * o.orbit[0]); m.rotation.y = a * 1.6; }
      if (o.bob) m.position.y = y + Math.sin(t * o.bob[1] + o.bob[2]) * o.bob[0];
    }
  }

  // ── 강화 기운 ──
  const BANDS = [[10, '#d58bff', 1.5], [8, '#ff4a36', 1.25], [5, '#ffc93d', 1.0], [3, '#7fdcff', 0.8]];
  const bandOf = (lv) => BANDS.findIndex(([n]) => lv >= n);
  const glowColor = (lv) => BANDS[bandOf(lv)]?.[1] || null;
  const auraTime = { value: 0 };
  function aura(id, lv) {
    const f = FORM[id], b = BANDS[bandOf(lv)] || (f.halo && [0, f.halo, 0.55]); // halo: 강화하지 않아도 두르는 빛
    return b ? haze(bladeOf(id), b, f.mist || (id === 'great' ? 0.02 : 0.014)) : null;
  }
  function haze(geo, b, wide) {
    const m = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.BackSide,
      uniforms: { c: { value: new T.Color(b[1]) }, k: { value: b[2] }, t: auraTime, s: { value: wide } },
      vertexShader: `uniform float s, t; varying float f, y; varying vec2 q;
        void main(){ vec3 p = position; y = uv.y; q = uv;
          float n = sin(p.y*22. - t*7.)*.35 + sin(p.y*47. - t*11.)*.25;
          p += normalize(vec3(normal.x*.6 + (uv.x-.5)*1.4, 0., normal.z)) * s * (1. + n);
          vec4 v = modelViewMatrix * vec4(p,1.); vec3 e = normalize(-v.xyz);
          f = pow(1. - abs(dot(normalize(normalMatrix*normal), e)), 1.2); gl_Position = projectionMatrix * v; }`,
      fragmentShader: `uniform vec3 c; uniform float k, t; varying float f, y; varying vec2 q;
        void main(){ float w = .65 + .35*sin(y*30. - t*9. + q.x*4.); gl_FragColor = vec4(c*k*w, (.25 + .75*f) * smoothstep(0.,.08,y)); }`,
    });
    const mesh = new T.Mesh(geo, m); mesh.renderOrder = 5;
    return mesh;
  }

  function build(sw) {
    const g = new T.Group(), f = FORM[sw.shape], look = lookOf(sw), fl = floats(sw.shape, look);
    const blade = new T.Mesh(bladeOf(sw.shape), bladeMaterial(look));
    g.add(blade, ...hilt(sw.shape, look), ...fl);
    let ghost = null;
    if (f.ghost) { ghost = new T.Mesh(bladeGeometry(f.ghost.blades, baseOf(f)), new T.MeshBasicMaterial({ color: f.ghost.color, transparent: true, opacity: 0.34, depthWrite: false, blending: T.AdditiveBlending })); ghost.renderOrder = 4; g.add(ghost); }
    const a = aura(sw.shape, sw.lv || 0); if (a) g.add(a);
    g.traverse((o) => { if (o.isMesh && o !== a && o !== ghost) o.castShadow = true; });
    g.userData = { blade, aura: a, floats: fl, len: f.len, base: baseOf(f) };
    return g;
  }
  const keyOf = (sw) => [lookOf(sw), sw.shape, bandOf(sw.lv || 0)].join('|');
  function dispose(g) {
    g.traverse((o) => { if (!o.isMesh || o === g.userData.blade) return; if (o !== g.userData.aura) o.geometry.dispose(); if (!o.userData.keep) o.material.dispose(); });
  }

  // ── 목록에 쓸 작은 그림: 본 렌더러로 찍어 둔다 ──
  const thumbs = {};
  function thumb(world, shape) {
    const sw = { shape, lv: 0 }, key = keyOf(sw);
    if (thumbs[key]) return thumbs[key];
    const w = 360, h = 104, r = world.renderer, rt = new T.WebGLRenderTarget(w, h, { samples: 4, type: T.HalfFloatType });
    const sc = new T.Scene(), cam = new T.OrthographicCamera(-w / h, w / h, 1, -1, -5, 5);
    sc.environment = world.studio;
    const g = build(sw), hold = new T.Group();
    g.position.y = -FORM[sw.shape].len / 2; g.rotation.y = 0.35;
    hold.add(g); hold.rotation.z = -Math.PI / 2 + 0.06; sc.add(hold);
    { hold.updateMatrixWorld(true); const box = new T.Box3(), one = new T.Box3(); g.traverse((o) => { if (o.isMesh && o !== g.userData.aura) box.union(one.setFromObject(o)); }); const s = Math.min((w / h) * 1.88 / (box.max.x - box.min.x), 1.84 / (box.max.y - box.min.y), 4.9), m = box.getCenter(new T.Vector3()); hold.scale.setScalar(s); hold.position.set(-m.x * s, -m.y * s, 0); } // 가운데에 꽉 차게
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

  return { init: (e) => { env = e; }, build, dispose, keyOf, bladeOf, bladeMaterial, glowColor, thumb, auraTime, tick, FORM };
})();
