// 허수아비: 볼록한 부품들을 모아 만든다. 볼록해야 평면으로 잘랐을 때 단면을 부채꼴로 바로 메울 수 있다.
window.Dummy = (function () {
  'use strict';
  const T = THREE, { merge, M, box, cyl } = window.World;
  const rnd = (a, b) => a + Math.random() * (b - a);

  // cap: 속살 색
  const SKINS = [
    { body: '#e0ad45', arm: '#d39c38', tex: 'straw', cap: '#ffe08a', hat: 'straw' },
    { body: '#8a5a33', arm: '#744826', tex: 'bark', cap: '#e8bd80', hat: 'straw' },
    { body: '#9a4f2c', arm: '#7d3d22', tex: 'pot', cap: '#d98a5c', rough: 0.35, hat: 'lid' },
    { body: '#9b9a94', arm: '#83827d', tex: 'stone', cap: '#d5d3cb', hat: 'straw' },
    { body: '#c0813f', arm: '#a56c30', tex: 'plate', metal: 1, rough: 0.4, cap: '#ffb066', hat: 'helm' },
    { body: '#71777e', arm: '#5c6268', tex: 'plate', metal: 1, rough: 0.5, cap: '#ff8a4a', hat: 'helm' },
    { body: '#c3ccd4', arm: '#9da7b0', tex: 'plate', metal: 1, rough: 0.28, cap: '#ff9a5a', hat: 'horn' },
    { body: '#eff2f5', arm: '#cfd5da', tex: 'plate', metal: 1, rough: 0.2, cap: '#fff0d8', hat: 'horn' },
    { body: '#ffc23f', arm: '#eaa626', tex: 'plate', metal: 1, rough: 0.22, cap: '#fff2b8', hat: 'crown' },
    { body: '#46ab80', arm: '#2f8a66', tex: 'marble', rough: 0.2, metal: 0.1, cap: '#c7f5df', hat: 'crown' },
    { body: '#e48fcb', arm: '#c96fb0', tex: 'crystal', rough: 0.08, glow: '#b23a90', gi: 0.2, cap: '#ffe0f5', hat: 'spike' },
    { body: '#9fe0f4', arm: '#79c8e2', tex: 'crystal', rough: 0.08, glow: '#2b92b8', gi: 0.3, cap: '#eefcff', hat: 'spike' },
    { body: '#3a2722', arm: '#2d1d19', tex: 'lava', rough: 0.8, glow: '#ff5a1f', gi: 1.6, cap: '#ff8a2f', hat: 'horn' },
    { body: '#2f6b52', arm: '#245542', tex: 'scales', rough: 0.35, metal: 0.4, cap: '#d3453a', hat: 'horn' },
    { body: '#40508f', arm: '#323f75', tex: 'veins', rough: 0.3, metal: 0.6, glow: '#a5d3ff', gi: 1.7, cap: '#e4f3ff', hat: 'spike' },
    { body: '#dfe5f7', arm: '#bfc8e4', tex: 'stone', rough: 0.6, glow: '#7f97ff', gi: 0.28, cap: '#ffffff', hat: 'crown' },
    { body: '#ff9d1f', arm: '#f07f12', tex: 'lava', rough: 0.5, glow: '#ffd63f', gi: 1.7, cap: '#fff6c0', hat: 'crown' },
  ];
  const VOID = ['#7a3dff', '#ff3d78', '#22d3ad', '#ff9a35', '#3d95ff'];
  const skinOf = (t) => SKINS[t] || { body: '#1a1130', arm: '#120b24', tex: 'stars', rough: 0.2, metal: 0.4, glow: VOID[(t - SKINS.length) % 5], gi: 2, cap: VOID[(t - SKINS.length) % 5], hat: ['spike', 'horn', 'crown'][t % 3] };

  // ── 무늬 ──
  function cv(w, h, fill) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = fill; x.fillRect(0, 0, w, h); return [c, x]; }
  const toTex = (c) => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t; };
  const cache = {};
  function pattern(kind) {
    if (cache[kind]) return cache[kind];
    const [c, x] = cv(256, 256, '#fff'); let e = null;
    const crack = (g, col, w, n) => { g.strokeStyle = col; for (let i = 0; i < n; i++) { let px = rnd(0, 256), py = rnd(0, 256); g.lineWidth = rnd(w * 0.5, w); g.beginPath(); g.moveTo(px, py); for (let j = 0; j < 6; j++) { px += rnd(-32, 32); py += rnd(-32, 32); g.lineTo(px, py); } g.stroke(); } };
    if (kind === 'straw') for (let i = 0; i < 420; i++) { x.strokeStyle = Math.random() < 0.55 ? `rgba(110,64,8,${rnd(0.1, 0.5)})` : `rgba(255,246,196,${rnd(0.3, 0.9)})`; x.lineWidth = rnd(1, 3); const px = rnd(0, 256), y = rnd(-60, 256); x.beginPath(); x.moveTo(px, y); x.lineTo(px + rnd(-9, 9), y + rnd(50, 150)); x.stroke(); }
    if (kind === 'bark') for (let i = 0; i < 150; i++) { x.strokeStyle = `rgba(35,18,6,${rnd(0.15, 0.6)})`; x.lineWidth = rnd(1, 5); const px = rnd(0, 256), y = rnd(-40, 256); x.beginPath(); x.moveTo(px, y); x.quadraticCurveTo(px + rnd(-14, 14), y + 30, px + rnd(-6, 6), y + rnd(50, 110)); x.stroke(); }
    if (kind === 'pot') { for (let i = 0; i < 9; i++) { x.fillStyle = `rgba(255,220,170,${i % 3 ? 0.12 : 0.35})`; x.fillRect(0, i * 29, 256, i % 3 ? 5 : 9); } x.strokeStyle = 'rgba(40,14,4,.4)'; x.lineWidth = 7; x.beginPath(); for (let i = 0; i <= 256; i += 8) x.lineTo(i, 150 + Math.sin(i / 20.4) * 16); x.stroke(); }
    if (kind === 'stone') { for (let i = 0; i < 700; i++) { x.fillStyle = Math.random() < 0.5 ? 'rgba(30,30,40,.16)' : 'rgba(255,255,255,.4)'; x.fillRect(rnd(0, 256), rnd(0, 256), rnd(1, 7), rnd(1, 5)); } crack(x, 'rgba(30,30,36,.4)', 3, 12); }
    if (kind === 'plate') { x.strokeStyle = 'rgba(10,14,20,.6)'; x.lineWidth = 5; for (let i = 0; i < 4; i++) x.strokeRect(i * 64, -5, 64, 270); x.strokeRect(-5, 128, 270, 64); x.fillStyle = 'rgba(10,14,20,.5)'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (const d of [12, 52]) { x.beginPath(); x.arc(i * 64 + d, j * 64 + 14, 4, 0, 7); x.fill(); } }
    if (kind === 'scales') for (let j = 0; j < 14; j++) for (let i = 0; i < 9; i++) { const px = i * 32 + (j % 2) * 16, py = j * 20; const g = x.createLinearGradient(0, py - 6, 0, py + 24); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(0,20,12,.85)'); x.fillStyle = g; x.beginPath(); x.arc(px, py, 16, 0, Math.PI); x.fill(); }
    if (kind === 'marble') { crack(x, 'rgba(255,255,255,.7)', 12, 20); crack(x, 'rgba(0,50,34,.3)', 5, 20); }
    if (kind === 'crystal') for (let i = 0; i < 70; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '40,50,130'},${rnd(0.08, 0.3)})`; const a = rnd(0, 256), b = rnd(0, 256); x.beginPath(); x.moveTo(a, b); x.lineTo(a + rnd(-90, 90), b + rnd(-90, 90)); x.lineTo(a + rnd(-90, 90), b + rnd(-90, 90)); x.fill(); }
    if (['lava', 'veins', 'stars'].includes(kind)) {
      const [ec, g] = cv(256, 256, '#000'); e = toTex(ec);
      if (kind === 'lava') { crack(g, 'rgba(255,255,255,.4)', 16, 18); crack(g, '#fff', 5, 24); }
      if (kind === 'veins') { crack(g, 'rgba(255,255,255,.3)', 11, 14); crack(g, '#fff', 2.5, 18); }
      if (kind === 'stars') { crack(g, 'rgba(255,255,255,.14)', 30, 10); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,255,255,${rnd(0.3, 1)})`; g.beginPath(); g.arc(rnd(0, 256), rnd(0, 256), rnd(0.5, 2.2), 0, 7); g.fill(); } }
    }
    return (cache[kind] = { map: toTex(c), emissiveMap: e });
  }

  // 얼굴은 네 가지. 베이면 눈이 X가 된다
  function face(rank, dead, tint) {
    const [c, x] = cv(1024, 512, '#efdcb2');
    x.fillStyle = tint; x.globalAlpha = 0.22; x.fillRect(0, 0, 1024, 512); x.globalAlpha = 1;
    x.strokeStyle = 'rgba(120,84,36,.22)'; x.lineWidth = 2;
    for (let i = 0; i < 1024; i += 9) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 512); x.stroke(); }
    for (let i = 0; i < 512; i += 9) { x.beginPath(); x.moveTo(0, i); x.lineTo(1024, i); x.stroke(); }
    x.translate(256, 262); x.strokeStyle = x.fillStyle = '#2a1a12'; x.lineCap = x.lineJoin = 'round';
    const line = (w, ...p) => { x.lineWidth = w; x.beginPath(); p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); };
    for (const s of [-1, 1]) {
      const ex = s * 52;
      if (dead) { line(13, [ex - 19, -34], [ex + 19, 4]); line(13, [ex + 19, -34], [ex - 19, 4]); } else {
        x.beginPath(); x.ellipse(ex, -14, 15, rank === 0 ? 20 : 16, 0, 0, 7); x.fill();
        x.fillStyle = '#fff'; x.beginPath(); x.arc(ex + 5, -21, 5, 0, 7); x.fill(); x.fillStyle = '#2a1a12';
        if (rank > 0) line(rank > 1 ? 15 : 11, [ex - s * 30, -40 + rank * 3], [ex + s * 26, -56 - rank * 5]);
      }
      x.fillStyle = 'rgba(229,72,45,.55)'; x.beginPath(); x.ellipse(s * 88, 26, 20, 13, 0, 0, 7); x.fill(); x.fillStyle = '#2a1a12';
    }
    if (dead) { x.lineWidth = 11; x.beginPath(); x.ellipse(0, 60, 17, 22, 0, 0, 7); x.stroke(); } else if (rank === 0) { x.lineWidth = 11; x.beginPath(); x.arc(0, 30, 34, 0.35, 2.8); x.stroke(); } else if (rank === 1) { line(12, [-34, 56], [34, 56]); for (let i = -2; i < 3; i++) line(7, [i * 14, 46], [i * 14, 67]); } else {
      x.lineWidth = 10; x.strokeRect(-42, 40, 84, 30); for (let i = -2; i < 3; i++) line(6, [i * 16, 40], [i * 16, 70]);
      if (rank === 3) for (const s of [-1, 1]) { x.lineWidth = 17; x.beginPath(); x.moveTo(s * 6, 22); x.quadraticCurveTo(s * 40, 14, s * 82, 48); x.stroke(); }
    }
    return toTex(c);
  }
  function targetTexture() {
    const [c, x] = cv(256, 256, '#fff');
    [['#e5482d', 128], ['#fff', 98], ['#e5482d', 70], ['#fff', 44], ['#e5482d', 20]].forEach(([f, r]) => { x.fillStyle = f; x.beginPath(); x.arc(128, 128, r, 0, 7); x.fill(); });
    return toTex(c);
  }

  // ── 부품: {표면들, 단면 색} ──
  function part(geo, m, mat, cap, open) {
    const g = (geo.index ? geo.toNonIndexed() : geo).applyMatrix4(m || new T.Matrix4());
    return { s: [{ p: g.attributes.position.array, n: g.attributes.normal.array, u: g.attributes.uv?.array || new Float32Array(g.attributes.position.count * 2), mat }], cap, open };
  }
  function toMesh(s) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(s.p instanceof Float32Array ? s.p.slice() : new Float32Array(s.p), 3));
    g.setAttribute('normal', new T.BufferAttribute(new Float32Array(s.n), 3));
    g.setAttribute('uv', new T.BufferAttribute(new Float32Array(s.u), 2));
    const m = new T.Mesh(g, s.mat); m.castShadow = m.receiveShadow = true;
    return m;
  }

  function tuft(n, len, spread, down) {
    const items = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + rnd(-0.2, 0.2), l = len * rnd(0.7, 1.15), q = new T.Euler(Math.sin(a) * spread, 0, -Math.cos(a) * spread); const g = new T.ConeGeometry(0.011, l, 3); g.translate(0, l / 2, 0); items.push({ g, m: new T.Matrix4().compose(new T.Vector3(Math.cos(a) * 0.035, 0, Math.sin(a) * 0.035), new T.Quaternion().setFromEuler(q), new T.Vector3(1, down ? -1 : 1, 1)) }); }
    const p = [], nn = [], u = [];
    for (const { g, m } of items) { const h = g.toNonIndexed().applyMatrix4(m); p.push(...h.attributes.position.array); nn.push(...h.attributes.normal.array); u.push(...h.attributes.uv.array); }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nn, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2));
    return g;
  }

  let target = null;
  function make(stage) {
    const tier = Logic.dummyTier(stage), rank = Logic.dummyRank(stage), k = skinOf(tier), tx = pattern(k.tex);
    const mat = (color, o) => new T.MeshStandardMaterial({ color, roughness: k.rough ?? 0.85, metalness: k.metal || 0, map: tx.map, emissiveMap: tx.emissiveMap, emissive: k.glow || '#000', emissiveIntensity: k.gi || 0, ...o });
    const body = mat(k.body), arm = mat(k.arm);
    const plain = (color, o) => new T.MeshStandardMaterial({ color, roughness: 0.8, ...o });
    const wood = plain('#7b5230', { map: pattern('bark').map }), rope = plain('#8c6a38'), straw = plain('#efc45c', { side: T.DoubleSide });
    const cloth = plain(['#e5482d', '#0f5553', '#26345e', '#8c1f2b'][rank]);
    const head = new T.MeshStandardMaterial({ map: face(rank, false, k.body), roughness: 0.9 });
    const P = [], add = (g, m, mt, cap = k.cap, open) => P.push(part(g, m, mt, cap, open));
    add(cyl(0.055, 0.065, 1.0, 9), M(0, 0.45, 0), wood, '#e8bd80');
    add(cyl(0.3, 0.36, 0.09, 12), M(0, 0.045, 0), wood, '#e8bd80');
    add(cyl(0.21, 0.34, 0.42, 16), M(0, 0.79, 0), body);
    add(cyl(0.285, 0.205, 0.58, 16), M(0, 1.2, 0), body);
    add(cyl(0.226, 0.226, 0.07, 16), M(0, 0.95, 0), cloth, '#5a1f16');
    add(cyl(0.19, 0.285, 0.09, 16), M(0, 1.535, 0), body);
    add(cyl(0.038, 0.038, 1.62, 8), M(0, 1.4, 0, 0, 0, Math.PI / 2), wood, '#e8bd80');
    for (const s of [-1, 1]) {
      add(cyl(0.13, 0.085, 0.44, 12), M(s * 0.47, 1.4, 0, 0, 0, (s * Math.PI) / 2), arm);
      add(cyl(0.096, 0.096, 0.04, 12), M(s * 0.64, 1.4, 0, 0, 0, Math.PI / 2), rope, '#5a4020');
      add(tuft(16, 0.2, 0.42), M(s * 0.68, 1.4, 0, 0, 0, (-s * Math.PI) / 2), straw, null, true);
    }
    add(tuft(26, 0.2, 0.62, true), M(0, 0.62, 0, 0, 0, 0, 3.6, 1, 3.6), straw, null, true);
    add(tuft(22, 0.12, 0.9), M(0, 1.585, 0, 0, 0, 0, 2.4, 1, 2.4), straw, null, true);
    add(cyl(0.1, 0.1, 0.06, 12), M(0, 1.6, 0), rope, '#5a4020');
    add(new T.SphereGeometry(0.215, 24, 16), M(0, 1.79, 0, 0, 0, 0, 1, 1.04, 0.95), head, '#ffe08a');
    target ??= plain('#fff', { map: targetTexture(), roughness: 0.7 });
    add(cyl(0.165, 0.165, 0.03, 26), M(0, 1.26, 0.262, Math.PI / 2, 0, 0.0).multiply(M(0, 0, 0, 0, Math.PI / 2)), target, '#fff');
    // 머리쓰개
    const hatY = 1.93;
    const metal = plain(k.metal ? k.body : '#d9a441', { metalness: 0.95, roughness: 0.28 });
    if (k.hat === 'straw') { add(new T.ConeGeometry(0.46, 0.27, 20), M(0, hatY + 0.08, 0, -0.08), plain('#d6a348', { map: pattern('straw').map }), '#ffe08a'); } else if (k.hat === 'lid') { add(cyl(0.2, 0.27, 0.07, 18), M(0, hatY + 0.02, 0), body); add(cyl(0.05, 0.06, 0.07, 10), M(0, hatY + 0.09, 0), body); } else {
      add(new T.SphereGeometry(0.235, 20, 8, 0, 6.2832, 0, 1.45), M(0, 1.83, -0.01, -0.12), k.hat === 'spike' || k.hat === 'crown' ? body : metal);
      if (k.hat === 'helm') add(new T.ConeGeometry(0.03, 0.2, 8), M(0, 2.14, -0.03), metal);
      if (k.hat === 'horn') for (const s of [-1, 1]) add(new T.ConeGeometry(0.05, 0.34, 8), M(s * 0.24, 2.05, 0, 0, 0, s * -0.55), plain('#f0e3c4'), '#fff');
      if (k.hat === 'crown') for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283; add(new T.ConeGeometry(0.042, 0.17, 5), M(Math.sin(a) * 0.2, 2.03, Math.cos(a) * 0.2), metal, '#fff'); }
      if (k.hat === 'spike') for (const [x, z, h, r] of [[0, 0, 0.42, 0], [0.12, 0, 0.3, -0.4], [-0.12, 0.03, 0.27, 0.42], [0.02, -0.12, 0.26, 0]]) add(new T.ConeGeometry(0.055, h, 5), M(x, 2.03 + h * 0.3, z, z * -2, 0, r), body);
    }
    if (rank >= 2) for (const s of [-1, 1]) add(new T.SphereGeometry(0.15, 14, 7, 0, 6.2832, 0, 1.57), M(s * 0.3, 1.44, 0, 0, 0, s * -0.35, 1.1, 0.95, 1.15), k.metal ? metal : wood);
    if (rank === 3) { add(new T.ConeGeometry(0.05, 0.34, 6), M(0, k.hat === 'straw' ? 2.24 : 2.26, -0.1, -0.35), cloth, '#fff'); add(new T.BoxGeometry(0.13, 0.52, 0.02), M(-0.14, 0.72, 0.31, -0.28, 0, -0.06), cloth, '#fff'); add(new T.BoxGeometry(0.13, 0.46, 0.02), M(0.1, 0.74, 0.3, -0.28, 0, 0.08), cloth, '#fff'); }

    const root = new T.Group(); root.scale.setScalar(1 + rank * 0.045);
    for (const p of P) for (const s of p.s) root.add(toMesh(s));
    return { root, parts: P, head, rank, tint: k.body, chip: k.cap, skin: k, metal: !!k.metal };
  }

  // ── 평면 절단 (Sutherland–Hodgman + 볼록 단면 메우기) ──
  const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  function split(p, n, d) {
    const side = [[], []], rim = [];
    for (const s of p.s) {
      const o = [{ p: [], n: [], u: [], mat: s.mat }, { p: [], n: [], u: [], mat: s.mat }];
      for (let i = 0; i < s.p.length; i += 9) {
        const v = [0, 1, 2].map((j) => { const a = i + j * 3, b = (i / 3 + j) * 2; const q = [s.p[a], s.p[a + 1], s.p[a + 2]]; return { q, n: [s.n[a], s.n[a + 1], s.n[a + 2]], u: [s.u[b], s.u[b + 1], 0], h: q[0] * n.x + q[1] * n.y + q[2] * n.z - d }; });
        for (const k of [0, 1]) {
          const sg = k ? -1 : 1, out = [];
          for (let j = 0; j < 3; j++) {
            const a = v[j], b = v[(j + 1) % 3], ina = a.h * sg >= 0, inb = b.h * sg >= 0;
            if (ina) out.push(a);
            if (ina !== inb) { const t = a.h / (a.h - b.h), q = lerp3(a.q, b.q, t); out.push({ q, n: lerp3(a.n, b.n, t), u: lerp3(a.u, b.u, t) }); if (!k) rim.push(q); }
          }
          for (let j = 1; j + 1 < out.length; j++) for (const w of [out[0], out[j], out[j + 1]]) { o[k].p.push(...w.q); o[k].n.push(...w.n); o[k].u.push(w.u[0], w.u[1]); }
        }
      }
      for (const k of [0, 1]) if (o[k].p.length) side[k].push(o[k]);
    }
    if (rim.length >= 3 && p.cap && !p.open) {
      const c = rim.reduce((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], [0, 0, 0]).map((x) => x / rim.length);
      const e1 = new T.Vector3(1, 0, 0).cross(n).lengthSq() > 0.01 ? new T.Vector3(1, 0, 0).cross(n).normalize() : new T.Vector3(0, 0, 1).cross(n).normalize(), e2 = new T.Vector3().crossVectors(n, e1);
      const pol = rim.map((q) => { const v = new T.Vector3(q[0] - c[0], q[1] - c[1], q[2] - c[2]); return { q, a: Math.atan2(v.dot(e2), v.dot(e1)), r: v.length() }; }).sort((a, b) => a.a - b.a);
      const mat = (p.capMat ??= new T.MeshStandardMaterial({ color: p.cap, roughness: 0.75, emissive: p.cap, emissiveIntensity: 1.6 }));
      for (const k of [0, 1]) {
        const f = { p: [], n: [], u: [], mat }, up = k ? 1 : -1; // 위쪽 조각의 단면은 아래를 본다
        for (let i = 0; i < pol.length; i++) {
          const a = pol[i], b = pol[(i + 1) % pol.length]; if (Math.abs(a.a - b.a) < 1e-5) continue;
          const tri = up > 0 ? [c, a.q, b.q] : [c, b.q, a.q];
          for (const q of tri) { f.p.push(...q); f.n.push(n.x * up, n.y * up, n.z * up); f.u.push(0.5, 0.5); }
        }
        if (f.p.length) side[k].push(f);
      }
    }
    return side.map((s) => (s.length ? { s, cap: p.cap, open: p.open, capMat: p.capMat } : null));
  }

  // planes: [{n, d}] — root 안쪽 좌표
  function slice(dummy, planes) {
    let pieces = [dummy.parts];
    for (const { n, d } of planes) pieces = pieces.flatMap((ps) => { const a = [], b = []; for (const p of ps) { const [x, y] = split(p, n, d); if (x) a.push(x); if (y) b.push(y); } return [a, b].filter((l) => l.length); });
    const dead = face(dummy.rank, true, dummy.tint);
    dummy.head.map.dispose(); dummy.head.map = dead; dummy.head.needsUpdate = true;
    return pieces.map((ps) => {
      const c = new T.Vector3(); let k = 0, low = 9;
      for (const p of ps) for (const s of p.s) for (let i = 0; i < s.p.length; i += 3) { c.x += s.p[i]; c.y += s.p[i + 1]; c.z += s.p[i + 2]; low = Math.min(low, s.p[i + 1]); k++; }
      c.divideScalar(k);
      const g = new T.Group(), hot = new Set();
      for (const p of ps) { if (p.capMat) hot.add(p.capMat); for (const s of p.s) { const m = toMesh(s); m.geometry.translate(-c.x, -c.y, -c.z); g.add(m); } }
      g.position.copy(c);
      return { g, c, hot: [...hot], base: low < 0.02 };
    });
  }
  function dispose(o) { o.traverse((m) => { if (!m.isMesh) return; m.geometry.dispose(); if (m.material !== target) { if (m.material.map && !Object.values(cache).some((x) => x.map === m.material.map)) m.material.map.dispose(); m.material.dispose(); } }); }

  return { make, slice, dispose };
})();
