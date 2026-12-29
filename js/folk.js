// 정비 공간의 허수아비 둘: 상인과 슬롯머신. 좌판과 키패드, 도는 세 칸, 당첨 축하까지 그린다. 돈 계산은 logic.js, 언제 맞는가는 main.js가 정한다.
window.Folk = (function () {
  'use strict';
  const T = THREE, L = Logic, { merge, M, box, cyl } = World, UP = new T.Vector3(0, 1, 0), rnd = (a, b) => a + Math.random() * (b - a);
  const FONT = (px) => `500 ${px}px "SB Aggro", sans-serif`;
  const paper = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }), t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return { c, x, t, w, h }; }; // willReadFrequently: 그림을 메모리에 두어, 고쳐 그린 것을 화면에 올릴 때 멈칫하지 않는다
  const round = (x, a, b, w, h, r) => { x.beginPath(); x.roundRect(a, b, w, h, r); };

  // 슬롯머신의 그림: 감, 금화, 검, 별, 왕관. s는 반지름쯤 되는 크기
  const DRAW = {
    kaki(x, s) { x.fillStyle = '#ff7a1c'; x.beginPath(); x.ellipse(0, s * 0.14, s * 0.86, s * 0.74, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(255,220,160,.75)'; x.beginPath(); x.ellipse(-s * 0.34, -s * 0.1, s * 0.16, s * 0.24, 0.6, 0, 7); x.fill(); x.fillStyle = '#3f7d32'; for (let i = 0; i < 4; i++) { x.save(); x.translate(0, -s * 0.5); x.rotate((i * Math.PI) / 2 + 0.78); x.beginPath(); x.ellipse(s * 0.3, 0, s * 0.32, s * 0.15, 0, 0, 7); x.fill(); x.restore(); } x.fillStyle = '#5b4334'; x.fillRect(-s * 0.05, -s * 0.8, s * 0.1, s * 0.3); },
    coin(x, s) { x.fillStyle = '#b87900'; x.beginPath(); x.arc(0, s * 0.05, s * 0.88, 0, 7); x.fill(); x.fillStyle = '#ffc93a'; x.beginPath(); x.arc(0, 0, s * 0.84, 0, 7); x.fill(); x.strokeStyle = '#c98a10'; x.lineWidth = s * 0.09; x.beginPath(); x.arc(0, 0, s * 0.62, 0, 7); x.stroke(); x.fillStyle = '#9c6400'; x.fillRect(-s * 0.2, -s * 0.2, s * 0.4, s * 0.4); },
    sword(x, s) { x.save(); x.rotate(0.72); x.fillStyle = '#c9d6de'; x.beginPath(); x.moveTo(0, -s * 1.02); x.lineTo(s * 0.17, -s * 0.76); x.lineTo(s * 0.17, s * 0.34); x.lineTo(-s * 0.17, s * 0.34); x.lineTo(-s * 0.17, -s * 0.76); x.fill(); x.fillStyle = '#8fa3af'; x.fillRect(0, -s * 0.8, s * 0.17, s * 1.14); x.fillStyle = '#d9a441'; x.fillRect(-s * 0.44, s * 0.32, s * 0.88, s * 0.17); x.fillStyle = '#7b3f24'; x.fillRect(-s * 0.09, s * 0.48, s * 0.18, s * 0.38); x.fillStyle = '#d9a441'; x.beginPath(); x.arc(0, s * 0.92, s * 0.14, 0, 7); x.fill(); x.restore(); },
    star(x, s) { x.fillStyle = '#4aa8ff'; x.strokeStyle = '#d7f0ff'; x.lineWidth = s * 0.1; x.lineJoin = 'round'; x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = s * (i % 2 ? 0.42 : 0.95); x.lineTo(Math.cos(a) * q, Math.sin(a) * q); } x.closePath(); x.fill(); x.stroke(); },
    crown(x, s) { x.fillStyle = '#ffce2e'; x.beginPath(); x.moveTo(-s * 0.86, -s * 0.5); x.lineTo(-s * 0.42, s * 0.02); x.lineTo(0, -s * 0.8); x.lineTo(s * 0.42, s * 0.02); x.lineTo(s * 0.86, -s * 0.5); x.lineTo(s * 0.68, s * 0.62); x.lineTo(-s * 0.68, s * 0.62); x.fill(); x.fillStyle = '#c98a10'; x.fillRect(-s * 0.68, s * 0.4, s * 1.36, s * 0.24); x.fillStyle = '#e0263f'; for (const u of [-0.42, 0, 0.42]) { x.beginPath(); x.arc(u * s, s * 0.52, s * 0.09, 0, 7); x.fill(); } for (const [u, v] of [[-0.86, -0.54], [0, -0.84], [0.86, -0.54]]) { x.beginPath(); x.arc(u * s, v * s, s * 0.11, 0, 7); x.fill(); } },
  };
  const sym = (x, i, cx, cy, s) => { x.save(); x.translate(cx, cy); DRAW[L.REELS[i].id](x, s); x.restore(); };
  const money = (n) => (n < 1e6 ? Math.floor(n).toLocaleString('en-US') : L.fmt(n));

  function create(world, { fx, spells, Snd }) {
    const { scene } = world, touchy = document.body.classList.contains('touch');
    const std = (o) => new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8, ...o }), solid = (items, mat) => { const m = new T.Mesh(merge(items), mat || std()); m.castShadow = m.receiveShadow = true; return m; };
    const base = ({ x, z, yaw }) => { const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = yaw; scene.add(g); return g; };

    // ── 상인의 좌판 ── 줄무늬 차양 아래 물건을 늘어놓은 나무 판매대, 뒤에는 짐짝
    {
      const g = base(world.merchant), it = [], wood = '#8a5a30', put = (geo, color, m, shade) => it.push({ geo, color, m, shade });
      put(box(2.1, 0.08, 0.62), '#a8733f', M(0, 0.86, 0.75)); put(box(1.96, 0.8, 0.04), '#7a4f2e', M(0, 0.42, 1)); for (const x of [-0.97, 0.97]) put(box(0.05, 0.8, 0.5), '#6b4526', M(x, 0.42, 0.76));
      for (let i = 0; i < 7; i++) put(box(0.278, 0.34, 0.02), i % 2 ? '#fff1d6' : '#d6402b', M(-0.834 + i * 0.278, 0.7, 1.03));
      for (const x of [-1.22, 1.22]) { put(cyl(0.05, 0.06, 2.75, 8), wood, M(x, 1.375, -0.5)); put(cyl(0.05, 0.06, 2.35, 8), wood, M(x, 1.175, 1.12)); }
      for (let i = 0; i < 9; i++) { const x = -1.2 + i * 0.3, c = i % 2 ? '#fff1d6' : '#d6402b'; put(box(0.3, 0.035, 2.02), c, M(x, 2.58, 0.36, 0.215)); put(box(0.3, 0.24, 0.025), c, M(x, 2.27, 1.35)); }
      // 판매대 위의 물건: 볏짚 인형, 금화 더미, 돈주머니, 주판, 옹기
      for (const x of [-0.88, -0.68]) { put(cyl(0.05, 0.08, 0.2, 8), '#e0ad45', M(x, 1.0, 0.8)); put(new T.SphereGeometry(0.06, 10, 8), '#efdcb2', M(x, 1.15, 0.8)); put(new T.ConeGeometry(0.1, 0.07, 10), '#c98f35', M(x, 1.22, 0.8)); put(cyl(0.013, 0.013, 0.26, 5), '#7b5230', M(x, 1.06, 0.8, 0, 0, Math.PI / 2)); }
      for (let i = 0; i < 16; i++) put(cyl(0.05, 0.05, 0.016, 12), i % 3 ? '#ffc93a' : '#e6a617', M(0.36 + (i % 4) * 0.105, 0.908 + Math.floor(i / 4) * 0.017 * (1 + (i % 2)), 0.84 - (i % 3) * 0.05));
      put(new T.SphereGeometry(0.13, 12, 9), '#a8733a', M(0.86, 1.01, 0.68)); put(cyl(0.06, 0.035, 0.08, 9), '#a8733a', M(0.86, 1.15, 0.68)); put(cyl(0.04, 0.04, 0.025, 9), '#ffc93a', M(0.86, 1.115, 0.68));
      put(box(0.4, 0.03, 0.2), '#5a3820', M(-0.12, 0.915, 0.86)); for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) put(new T.SphereGeometry(0.019, 6, 5), '#c9502f', M(-0.27 + i * 0.075, 0.944, 0.79 + j * 0.04 + (i % 2) * 0.012));
      for (const [x, z, k, a] of [[-1.15, -0.62, 0.62, 0.2], [1.15, -0.6, 0.7, -0.3], [1.1, -0.62, 0.4, 0.5]]) { const y = k === 0.4 ? 0.9 : k / 2; put(box(k, k, k), '#8f6238', M(x, y, z, 0, a), () => 1); put(box(k * 1.03, 0.05, k * 1.03), '#5a3820', M(x, y + k * 0.3, z, 0, a)); put(box(k * 1.03, 0.05, k * 1.03), '#5a3820', M(x, y - k * 0.3, z, 0, a)); }
      put(new T.SphereGeometry(0.3, 12, 9), '#c9a063', M(-1.12, 0.84, -0.62, 0, 0, 0, 1, 0.8, 1)); put(cyl(0.09, 0.14, 0.12, 9), '#c9a063', M(-1.12, 1.1, -0.62));
      g.add(solid(it));
      const lit = new T.MeshStandardMaterial({ color: '#ffb35c', emissive: '#ff8a2a', emissiveIntensity: 1.1 }); for (const x of [-1.05, 1.05]) { const o = new T.Mesh(new T.SphereGeometry(0.13, 12, 10), lit); o.scale.y = 1.2; o.position.set(x, 1.98, 1.2); g.add(o); }
    }

    // ── 슬롯머신의 자리 ── 붉은 깔개, 금빛 줄 기둥, 당첨표
    const reelsPaper = paper(576, 240), screen = new T.MeshBasicMaterial({ map: reelsPaper.t, toneMapped: false });
    {
      const g = base(world.slot), it = [], put = (geo, color, m) => it.push({ geo, color, m });
      g.add(solid([{ geo: cyl(1.02, 1.02, 0.03, 36), color: '#c08a2c', m: M(0, 0.012, 0.1) }, { geo: cyl(0.95, 0.95, 0.034, 36), color: '#8f1512', m: M(0, 0.014, 0.1) }], std({ roughness: 1 })));
      for (const [x, z] of [[-1.05, -0.55], [1.05, -0.55]]) { put(cyl(0.035, 0.035, 0.95, 10), '#d9a441', M(x, 0.47, z)); put(cyl(0.14, 0.17, 0.05, 14), '#d9a441', M(x, 0.03, z)); put(new T.SphereGeometry(0.065, 12, 9), '#ffd84d', M(x, 0.98, z)); }
      put(cyl(0.04, 0.05, 1.75, 8), '#6b1512', M(1.28, 0.87, -0.1));
      g.add(solid(it, std({ flatShading: false, roughness: 0.4, metalness: 0.3 })));
      const rope = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([[-1.05, 0.88, -0.55], [-0.5, 0.62, -0.75], [0.5, 0.62, -0.75], [1.05, 0.88, -0.55]].map((v) => new T.Vector3(...v))), 20, 0.028, 7), new T.MeshStandardMaterial({ color: '#a3201c', roughness: 0.7 })); rope.castShadow = true; g.add(rope);
      const p = paper(420, 560), board = new T.Mesh(new T.BoxGeometry(0.72, 0.96, 0.05), [0, 1, 2, 3, 4, 5].map((i) => (i === 4 ? new T.MeshStandardMaterial({ map: p.t, roughness: 0.6 }) : new T.MeshStandardMaterial({ color: '#d9a441', metalness: 0.6, roughness: 0.35 })))); board.position.set(1.28, 1.72, -0.05); board.rotation.y = -0.28; board.castShadow = true; g.add(board);
      fonts.push(() => { const { x, w, h } = p; x.fillStyle = '#7d1512'; x.fillRect(0, 0, w, h); const n = L.REELS.length, H = h / n; [...L.REELS].reverse().forEach((q, j) => { const y = H * (j + 0.5), i = n - 1 - j; if (j % 2) { x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, j * H, w, H); } for (let k = 0; k < 3; k++) sym(x, i, 42 + k * 66, y, 29); x.fillStyle = '#ffe9b8'; x.font = FONT(52); x.textAlign = 'right'; x.textBaseline = 'middle'; x.fillText('x' + q.x, w - 22, y + 5); }); p.t.needsUpdate = true; });
    }

    // ── 키패드 ── 기둥 위에 비스듬히 누운 숫자판. 맨 위 창에 건 골드가 뜬다
    const KEYS = [['7', '8', '9'], ['4', '5', '6'], ['1', '2', '3'], ['0', 'x10', 'x1000'], ['초기화']], PW = 0.46, PH = 0.7, TOP = 118, W = 360, H = 548, CH = (H - TOP) / KEYS.length, faces = [0, 1, 2].map(() => paper(W, H)), glass = paper(W - 24, TOP - 22); // PW, PH: 판의 크기(미터), TOP: 창의 높이(px), faces: 보통, 가리킨, 눌린 판. 미리 그려 두고 버튼 자리만 겹쳐 보인다, glass: 건 골드가 뜨는 창
    const stand = base(world.pad), plate = new T.Group(); plate.position.set(0, 1.1, 0); plate.rotation.x = -0.62; stand.add(plate);
    stand.add(solid([{ geo: cyl(0.05, 0.06, 1.05, 10), color: '#d9a441', m: M(0, 0.52, -0.03) }, { geo: cyl(0.2, 0.24, 0.06, 18), color: '#d9a441', m: M(0, 0.03, -0.03) }], std({ flatShading: false, roughness: 0.35, metalness: 0.5 })));
    plate.add(solid([{ geo: box(PW + 0.05, PH + 0.05, 0.06), color: '#8f1a18', m: M(0, 0, -0.034) }], std({ roughness: 0.4 })));
    // 판의 일부(px)를 덮는 그림
    const patch = (p, a, b, w, h, z) => { const m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: p.t, toneMapped: false })); m.scale.set((w / W) * PW, (h / H) * PH, 1); m.position.set(((a + w / 2) / W - 0.5) * PW, (0.5 - (b + h / 2) / H) * PH, z); plate.add(m); return m; };
    patch(faces[0], 0, 0, W, H, 0); patch(glass, 12, 12, glass.w, glass.h, 0.001);
    const cellOf = (k) => { const j = KEYS.findIndex((r) => r.includes(k)), i = KEYS[j].indexOf(k), w = (W - 16) / KEYS[j].length; return [8 + i * w, TOP + j * CH, w, CH]; };
    const over = [1, 2].map((n) => Object.fromEntries(KEYS.flat().map((k) => { const [a, b, w, h] = cellOf(k), m = patch(faces[n], a, b, w, h, 0.001 * n + 0.0005), uv = m.geometry.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, (a + uv.getX(i) * w) / W, 1 - (b + (1 - uv.getY(i)) * h) / H); m.visible = false; return [k, m]; })));
    let hot = null, sunk = null, sunkT = 0, bet = -1, alarm = 0; // hot: 가리키고 있는 버튼, sunk: 막 눌린 버튼, alarm: 창이 붉게 깜빡이는 시간
    // 세 판은 글꼴을 읽었을 때만 그린다
    function drawFaces() {
      faces.forEach(({ x, t }, n) => {
        x.fillStyle = '#5e0f12'; x.fillRect(0, 0, W, H); x.textBaseline = 'middle'; x.textAlign = 'center'; const on = n > 0, dy = n === 2 ? 5 : 0;
        for (const k of KEYS.flat()) { const [ca, cb, cw] = cellOf(k), a = ca + 6, b = cb + 5, w = cw - 12, h = CH - 12, clear = k === '초기화'; round(x, a, b + 5, w, h, 12); x.fillStyle = clear ? '#5a0d0a' : k[0] === 'x' ? '#8a5a06' : '#a08a62'; x.fill(); round(x, a, b + dy, w, h, 12); x.fillStyle = clear ? (on ? '#ff6a4f' : '#d6402b') : k[0] === 'x' ? (on ? '#ffe27a' : '#ffc93a') : on ? '#ffffff' : '#f4e6c6'; x.fill(); if (on) { x.strokeStyle = '#fff'; x.lineWidth = 5; x.stroke(); } x.fillStyle = clear ? '#fff' : '#3a1a10'; x.font = FONT(k.length > 4 ? 27 : k.length > 3 ? 32 : 40); x.fillText(k, a + w / 2, b + h / 2 + 4 + dy); }
        t.needsUpdate = true; world.renderer.initTexture(t);
      });
    }
    function drawPad() { // 건 골드가 뜨는 창
      const { x, w, h } = glass; x.fillStyle = '#5e0f12'; x.fillRect(0, 0, w, h); round(x, 0, 0, w, h, 12); x.fillStyle = alarm > 0 ? '#5a1010' : '#0c2a26'; x.fill();
      x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillStyle = 'rgba(160,255,214,.75)'; x.font = FONT(22); x.fillText('건 골드', 14, 22); const t = money(Math.max(0, bet)); x.textAlign = 'right'; x.fillStyle = alarm > 0 ? '#ff8a7a' : '#7dffc4'; x.font = FONT(t.length > 7 ? 40 : 52); x.fillText(t, w - 14, 64); glass.t.needsUpdate = true;
    }
    const press = (k) => { if (sunk) over[1][sunk].visible = false; sunk = k; if (k) over[1][k].visible = true; };
    const lo = new T.Vector3(), ld = new T.Vector3();
    // 시선이 가리키는 버튼. 손이 닿지 않으면 null
    function keyAt({ o, d }) {
      plate.worldToLocal(lo.copy(o)); plate.worldToLocal(ld.copy(o).add(d)); ld.sub(lo); if (ld.z > -1e-4) return null; const t = -lo.z / ld.z; if (t < 0 || t > 2.6) return null;
      const u = (lo.x + ld.x * t) / PW + 0.5, v = 0.5 - (lo.y + ld.y * t) / PH; if (u < 0 || u > 1 || v < 0 || v > 1) return null; const y = v * H - TOP; if (y < 0) return ''; const row = KEYS[Math.min(KEYS.length - 1, Math.floor(y / CH))]; return row[Math.min(row.length - 1, Math.floor(u * row.length))];
    }
    const point = (k) => { if (k !== hot) { if (hot) over[0][hot].visible = false; hot = k; if (k) over[0][k].visible = true; } };
    function type(S, k) { // 버튼을 누른다
      const b = S.slot.bet; L.setBet(S, k === '초기화' ? 0 : k === 'x10' ? b * 10 : k === 'x1000' ? b * 1000 : b * 10 + +k); Snd.beep(k === '초기화' ? -7 : k[0] === 'x' ? 9 : +k); press(k); sunkT = 0.12; bet = S.slot.bet; drawPad();
    }

    // ── 도는 세 칸 ──
    const N = L.REELS.length, STRIP = [0, 1, 0, 2, 1, 0, 3, 1, 0, 4, 0, 1, 2, 0, 3, 1]; // 한 칸에 감긴 그림의 순서
    const strips = [0, 1, 2].map((i) => ({ pos: 3 + i * 5, from: 0, to: 0, dur: 0, done: true, last: 0 })); let spinT = -1, res = null, onStop = null, glow = 0;
    const at = (r, k) => STRIP[(((k + r * 5) % STRIP.length) + STRIP.length) % STRIP.length];
    function drawReels() {
      const { x, w, h } = reelsPaper, W = w / 3; x.fillStyle = '#fff6e2'; x.fillRect(0, 0, w, h);
      strips.forEach((s, r) => { x.save(); x.beginPath(); x.rect(r * W, 0, W, h); x.clip(); const f = Math.floor(s.pos), k = s.pos - f; for (let j = -1; j <= 1; j++) sym(x, at(r, f - j), W * (r + 0.5), h / 2 + (j + k) * h * 0.82, h * 0.34); x.restore(); });
      const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(40,10,0,.62)'); g.addColorStop(0.24, 'rgba(40,10,0,0)'); g.addColorStop(0.76, 'rgba(40,10,0,0)'); g.addColorStop(1, 'rgba(40,10,0,.62)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
      if (glow) { x.strokeStyle = `rgba(255,120,20,${glow})`; x.lineWidth = 18; x.strokeRect(9, 9, w - 18, h - 18); } reelsPaper.t.needsUpdate = true;
    }
    function spin(r, done) { // r: Logic.spin이 돌려준 것
      res = r; onStop = done; spinT = 0; Snd.lever(); const wait = r.reels[0] === r.reels[1] ? 1.1 : 0; // 앞의 둘이 같으면 마지막 칸이 오래 돈다
      strips.forEach((s, i) => { s.from = s.pos = Math.round(s.pos); s.dur = 0.8 + i * 0.45 + (i === 2 ? wait : 0); let k = s.from + Math.round(13 + i * 8 + (i === 2 ? wait * 11 : 0)); while (at(i, k) !== r.reels[i]) k++; s.to = k; s.done = false; s.last = s.pos; });
    }
    // 저장된 당첨을 다시 보여 준다
    function setReels(reels) { strips.forEach((s, i) => { let k = Math.round(s.pos); while (at(i, k) !== reels[i]) k++; s.pos = k; }); drawReels(); }

    // ── 두 허수아비 ── 언제나 무적이라 흔들리기만 한다. 슬롯머신은 당첨되었을 때만 체력 1이 되어 썰린다
    const person = (spot, npc) => ({ ...spot, npc, up: true, falling: false, d: null, face: 0, wx: 0, wz: 0, vx: 0, vz: 0, y: 0, vy: 0, back: 0, busy: false }); // busy: 세 칸이 돌고 있는가
    const merchant = person(world.merchant, 'merchant'), slot = person(world.slot, 'slot'), all = [merchant, slot], q = new T.Quaternion(), q2 = new T.Quaternion(), e = new T.Euler();
    function stand2(n, drop) { n.d = Dummy.make(Dummy.folk(n.npc, screen)); scene.add(n.d.root); Object.assign(n, { up: true, falling: drop, y: drop ? 3 : 0, vy: 0, wx: 0, wz: 0, vx: 0, vz: 0 }); n.d.root.position.set(n.x, n.y, n.z); }
    all.forEach((n) => stand2(n, false));
    function shake(n, face, way, k) { n.face = face; n.vx -= 1.4 + 2.2 * k; n.vz += (1.8 + 2.6 * k) * way; }
    // 슬롯머신이 썰렸다. 자를 허수아비를 넘겨주고, 잠시 뒤에 새로 선다
    function cut() { const { d } = slot; scene.remove(d.root); slot.d = null; slot.up = false; slot.back = 3; return d; }

    // ── 당첨 축하 ── k: 몇 번째 그림인가. 귀한 그림일수록 크고 오래간다
    const jobs = []; const soon = (t, fn) => jobs.push({ t, fn });
    const HUE = ['#ff8a2a', '#ffd84d', '#cfe8ff', '#5ab4ff', '#ffce2e'], PARTY = ['#ff5a5a', '#ffd84d', '#5fe07a', '#5ab4ff', '#ff8ae0'];
    function firework() {
      const a = rnd(0, 6.28), r = rnd(1.5, 5), to = new T.Vector3(slot.x + Math.cos(a) * r, rnd(5, 8.5), slot.z + Math.sin(a) * r), from = new T.Vector3(slot.x + Math.cos(a) * r * 0.4, 0.3, slot.z + Math.sin(a) * r * 0.4), c = PARTY[Math.floor(rnd(0, 5))];
      Snd.fling(); spells.streak(from, to, 0.5, c, {}, () => { fx.sparks(to, touchy ? 36 : 70, c, 5.2, { g: 1.6, drag: 1.8, life: 1.9, size: 1.7 }); fx.sparks(to, 18, '#ffffff', 2.4, { g: 1, life: 1.3 }); spells.flash(to, 2.6, c, 0.3); Snd.boom(0.35); });
    }
    function celebrate(k) {
      const c = HUE[k], mid = new T.Vector3(slot.x + Math.sin(slot.yaw) * 0.5, 1.5, slot.z + Math.cos(slot.yaw) * 0.5), here = { x: slot.x, z: slot.z, yaw: slot.yaw }; Snd.win(k); fx.setFace(slot.yaw);
      for (let i = 0; i <= k; i++) soon(i * 0.3, () => { fx.sparks(mid, 30 + k * 12, i % 2 ? '#ffffff' : c, 3 + k * 0.5, { up: 1.6, life: 1.3 }); fx.coin(mid, 8 + k * 5, 1.3); spells.wave(here, 2 + k * 0.9 + i * 0.4, c, 0.7); });
      if (k >= 2) { fx.shake(0.15 * k); for (let i = 0; i < 6; i++) soon(0.1 + i * 0.12, () => { const a = (i / 6) * 6.28; spells.pillar(slot.x + Math.cos(a) * 1.8, slot.z + Math.sin(a) * 1.8, 0.35, 4 + k, c, 0.8); }); }
      if (k >= 3) for (let i = 0; i < (k === 3 ? 7 : 22); i++) soon(0.5 + i * 0.24, firework);
      if (k === 4) { Snd.fanfare(); soon(1.4, () => Snd.fanfare()); spells.beam(slot.x, slot.z, 1.6, 30, c, 2.4); spells.dome(slot.x, 1, slot.z, 9, c, 1.2); for (let i = 0; i < 12; i++) soon(0.6 + i * 0.35, () => { fx.coin(new T.Vector3(slot.x + rnd(-2, 2), rnd(3, 5), slot.z + rnd(-2, 2)), 16, 1.4); Snd.jingle(14); fx.shake(0.12); }); }
    }

    let clock = 0, tickT = 0;
    function update(dt, P, S) {
      clock += dt; slot.busy = spinT >= 0; for (let i = jobs.length - 1; i >= 0; i--) if ((jobs[i].t -= dt) <= 0) jobs.splice(i, 1)[0].fn();
      if (S.slot.bet !== bet) { bet = S.slot.bet; drawPad(); } if (sunk && (sunkT -= dt) <= 0) press(null); if (alarm > 0 && (alarm -= dt) <= 0) drawPad();
      // 세 칸
      if (spinT >= 0) {
        spinT += dt; let tick = false;
        strips.forEach((s, i) => { if (s.done) return; const u = Math.min(1, spinT / s.dur); s.pos = s.from + (s.to - s.from) * (1 - Math.pow(1 - u, 1.9)); if (Math.floor(s.pos) !== s.last) { s.last = Math.floor(s.pos); tick = true; } if (u >= 1) { s.pos = s.to; s.done = true; Snd.reelStop(i); slot.vz += (i - 1) * 0.6 + 0.3; } });
        if (tick && clock - tickT > 0.045) { tickT = clock; Snd.reel(); } drawReels(); if (strips.every((s) => s.done)) { spinT = -1; const done = onStop; onStop = null; done?.(res); }
      }
      const win = S.slot.win > 0 && spinT < 0, g = win ? 0.5 + 0.5 * Math.sin(clock * 9) : 0; if (Math.abs(g - glow) > 0.04 || (!g && glow)) { glow = g; drawReels(); }
      for (const n of all) {
        if (!n.up) { if ((n.back -= dt) <= 0 && Math.hypot(n.x - P.x, n.z - P.z) > 0.8) stand2(n, true); continue; }
        if (n.falling) { n.vy -= 26 * dt; n.y += n.vy * dt; if (n.y <= 0) { n.y = 0; n.falling = false; n.vx = 1.5; n.vz = 1.2; Snd.thump(0.8); fx.smoke(new T.Vector3(n.x, 0.1, n.z), 6, '#d9bd92', 1.4, 0.4); } }
        for (let i = 0; i < 2; i++) { const h = dt / 2; n.vx += (-n.wx * 170 - n.vx * 6) * h; n.vz += (-n.wz * 150 - n.vz * 5.5) * h; n.wx += n.vx * h; n.wz += n.vz * h; }
        const { root, bulbs } = n.d; root.position.y = n.y; q2.setFromAxisAngle(UP, n.face); q.copy(q2).multiply(q.clone().setFromEuler(e.set(n.wx * 0.6, 0, n.wz * 0.6))).multiply(q2.invert()); root.quaternion.copy(q.multiply(q2.setFromAxisAngle(UP, n.yaw)));
        if (bulbs) { const v = win ? 9 : spinT >= 0 ? 14 : 2.4, on = Math.floor(clock * v) % 3; bulbs.forEach((b, i) => { b.emissiveIntensity = win ? (on % 2 === i % 2 ? 3 : 0.4) : i === on ? 2.4 : 0.25; }); }
      }
    }
    const warn = () => { alarm = 0.6; drawPad(); };
    function reset(S) { jobs.length = 0; spinT = -1; onStop = null; strips.forEach((s) => (s.done = true)); bet = S.slot.bet; if (S.slot.win) setReels([S.slot.hit, S.slot.hit, S.slot.hit]); for (const n of all) { if (!n.up) stand2(n, false); n.falling = false; n.y = 0; } drawPad(); drawReels(); }
    const inked = () => { for (const fn of fonts) fn(); drawFaces(); drawPad(); drawReels(); }; inked(); document.fonts?.load('40px "SB Aggro"', '건골드초기화0123456789x/').then(inked).catch(() => {});
    return { get busy() { return all.some((n) => n.falling || Math.abs(n.vx) + Math.abs(n.vz) > 0.02); }, all, merchant, slot, shake, cut, spin, celebrate, keyAt, point, type, warn, update, reset, get spinning() { return spinT >= 0; }, get key() { return hot; } };
  }
  const fonts = []; // 글꼴을 읽은 뒤에 다시 그릴 것들
  return { create };
})();
