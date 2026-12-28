// 허수아비: 볼록한 부품들을 모아 만든다. 볼록해야 평면으로 잘랐을 때 단면을 부채꼴로 바로 메울 수 있다.
window.Dummy = (function () {
  'use strict';
  const T = THREE, { merge, M, box, cyl } = window.World;
  const rnd = (a, b) => a + Math.random() * (b - a);

  // cap: 속살 색
  const SKINS = [
    { body: '#e0ad45', arm: '#d39c38', tex: 'straw', cap: '#ffe08a', hat: 'straw' }, // 짚
    { body: '#8a5a33', arm: '#744826', tex: 'bark', cap: '#e8bd80', hat: 'straw' }, // 통나무
    { body: '#9a4f2c', arm: '#7d3d22', tex: 'pot', rough: 0.35, cap: '#d98a5c', hat: 'lid' }, // 옹기
    { body: '#b5573d', arm: '#95452f', tex: 'brick', rough: 0.9, cap: '#e0a284', hat: 'lid' }, // 벽돌
    { body: '#9b9a94', arm: '#83827d', tex: 'stone', cap: '#d5d3cb', hat: 'straw' }, // 바위
    { body: '#c0713f', arm: '#a55c30', tex: 'plate', metal: 1, rough: 0.36, cap: '#ffb066', hat: 'helm' }, // 구리
    { body: '#8f8a4a', arm: '#746f38', tex: 'plate', metal: 1, rough: 0.45, cap: '#e8d88a', hat: 'helm' }, // 청동
    { body: '#5f656c', arm: '#4c5157', tex: 'plate', metal: 1, rough: 0.55, cap: '#ff8a4a', hat: 'helm' }, // 무쇠
    { body: '#c3ccd4', arm: '#9da7b0', tex: 'plate', metal: 1, rough: 0.28, cap: '#ff9a5a', hat: 'horn' }, // 강철
    { body: '#eff2f5', arm: '#cfd5da', tex: 'plate', metal: 1, rough: 0.2, cap: '#fff0d8', hat: 'horn' }, // 백은
    { body: '#ffc23f', arm: '#eaa626', tex: 'plate', metal: 1, rough: 0.22, cap: '#fff2b8', hat: 'crown' }, // 황금
    { body: '#dfe3df', arm: '#b9c2c0', tex: 'plate', metal: 1, rough: 0.12, cap: '#c9f0ff', hat: 'crown' }, // 백금
    { body: '#f09a1e', arm: '#d07c0e', tex: 'crystal', rough: 0.12, glow: '#a04a00', gi: 0.35, cap: '#ffe3a0', hat: 'straw' }, // 호박
    { body: '#ff7f73', arm: '#e8605a', tex: 'coral', rough: 0.7, cap: '#ffe0d6', hat: 'spike' }, // 산호
    { body: '#46ab80', arm: '#2f8a66', tex: 'marble', rough: 0.2, metal: 0.1, cap: '#c7f5df', hat: 'crown' }, // 비취
    { body: '#f6ece6', arm: '#e6d6dc', tex: 'pearl', rough: 0.12, metal: 0.15, cap: '#ffd9e8', hat: 'crown' }, // 진주
    { body: '#a56be0', arm: '#8a4fc8', tex: 'crystal', rough: 0.08, glow: '#5a1fb0', gi: 0.25, cap: '#ecd9ff', hat: 'spike' }, // 자수정
    { body: '#9fe0f4', arm: '#79c8e2', tex: 'crystal', rough: 0.08, glow: '#2b92b8', gi: 0.3, cap: '#eefcff', hat: 'spike' }, // 수정
    { body: '#e0263f', arm: '#b81a34', tex: 'crystal', rough: 0.06, glow: '#a00020', gi: 0.35, cap: '#ffc4cc', hat: 'crown' }, // 루비
    { body: '#2f62e0', arm: '#234cb8', tex: 'crystal', rough: 0.06, glow: '#1238b0', gi: 0.35, cap: '#c9dcff', hat: 'crown' }, // 사파이어
    { body: '#24222c', arm: '#18161f', tex: 'crystal', rough: 0.05, metal: 0.3, cap: '#8d7fb0', hat: 'horn' }, // 흑요석
    { body: '#e9f7ff', arm: '#cfe8f7', tex: 'crystal', rough: 0.02, metal: 0.2, glow: '#a8dcff', gi: 0.3, cap: '#ffffff', hat: 'crown' }, // 금강석
    { body: '#cdb78e', arm: '#b19a70', tex: 'fossil', rough: 0.9, cap: '#8a6f48', hat: 'horn' }, // 화석
    { body: '#c9d2dc', arm: '#aeb9c6', tex: 'pearl', metal: 1, rough: 0.04, cap: '#ffffff', hat: 'lid' }, // 수은
    { body: '#2f4a1c', arm: '#233a14', tex: 'lava', rough: 0.5, glow: '#7dff2a', gi: 1.4, cap: '#b6ff5e', hat: 'spike' }, // 맹독
    { body: '#c4efff', arm: '#9fdcf5', tex: 'crystal', rough: 0.04, glow: '#5fc4f0', gi: 0.4, cap: '#ffffff', hat: 'spike' }, // 얼음
    { body: '#3a2722', arm: '#2d1d19', tex: 'lava', rough: 0.8, glow: '#ff5a1f', gi: 1.6, cap: '#ff8a2f', hat: 'horn' }, // 용암
    { body: '#2f6b52', arm: '#245542', tex: 'scales', rough: 0.35, metal: 0.4, cap: '#d3453a', hat: 'horn' }, // 용비늘
    { body: '#4a4d5c', arm: '#3a3d4a', tex: 'veins', metal: 0.9, rough: 0.35, glow: '#ffb070', gi: 0.9, cap: '#ffc48a', hat: 'helm' }, // 운철
    { body: '#16131f', arm: '#0e0c16', tex: 'cloud', rough: 0.95, glow: '#5a2fa0', gi: 0.7, cap: '#b48cff', hat: 'horn' }, // 그림자
    { body: '#b9c6cc', arm: '#a3b2ba', tex: 'cloud', rough: 1, glow: '#7f96a0', gi: 0.45, cap: '#f0f7fa', hat: 'straw' }, // 안개
    { body: '#ffffff', arm: '#e9f1fb', tex: 'cloud', rough: 1, glow: '#b8d4f0', gi: 0.4, cap: '#cfe6ff', hat: 'straw' }, // 구름
    { body: '#1f7fc4', arm: '#17649e', tex: 'sea', rough: 0.15, metal: 0.1, glow: '#d8f6ff', gi: 0.35, cap: '#bff0ff', hat: 'spike' }, // 파도
    { body: '#3b4657', arm: '#2c3543', tex: 'storm', rough: 0.6, glow: '#8fb4ff', gi: 1, cap: '#c9dcff', hat: 'horn' }, // 폭풍
    { body: '#40508f', arm: '#323f75', tex: 'veins', rough: 0.3, metal: 0.6, glow: '#ffe45a', gi: 1.8, cap: '#fff6b8', hat: 'spike' }, // 번개
    { body: '#ffffff', arm: '#ff8f6a', tex: 'dusk', rough: 0.6, glow: '#ffffff', gi: 0.4, cap: '#ffd9a0', hat: 'straw' }, // 노을
    { body: '#ffffff', arm: '#ffffff', tex: 'rainbow', rough: 0.35, glow: '#ffffff', gi: 0.35, cap: '#ffffff', hat: 'crown' }, // 무지개
    { body: '#1c2f4a', arm: '#16263c', tex: 'aurora', rough: 0.4, glow: '#ffffff', gi: 1.2, cap: '#a8ffe0', hat: 'spike' }, // 오로라
    { body: '#ffffff', arm: '#f2d9b0', tex: 'mirage', rough: 0.25, glow: '#ffffff', gi: 0.3, cap: '#ffe9c4', hat: 'lid' }, // 신기루
    { body: '#1b2f5c', arm: '#142347', tex: 'comet', rough: 0.25, metal: 0.3, glow: '#ffffff', gi: 1.5, cap: '#a8e4ff', hat: 'spike' }, // 혜성
    { body: '#141a3c', arm: '#0f142e', tex: 'stars', rough: 0.2, metal: 0.4, glow: '#ffdf6a', gi: 2, cap: '#ffe88a', hat: 'crown' }, // 별
    { body: '#2a1650', arm: '#1e0f3c', tex: 'galaxy', rough: 0.2, metal: 0.3, glow: '#ffffff', gi: 1.5, cap: '#f0b8ff', hat: 'crown' }, // 은하
    { body: '#dfe5f7', arm: '#bfc8e4', tex: 'stone', rough: 0.6, glow: '#7f97ff', gi: 0.28, cap: '#ffffff', hat: 'crown' }, // 달
    { body: '#ff9d1f', arm: '#f07f12', tex: 'lava', rough: 0.5, glow: '#ffd63f', gi: 1.7, cap: '#fff6c0', hat: 'crown' }, // 태양
  ];
  const VOID = ['#7a3dff', '#ff3d78', '#22d3ad', '#ff9a35', '#3d95ff'];
  const skinOf = (t) => SKINS[t] || { body: '#1a1130', arm: '#120b24', tex: 'stars', rough: 0.2, metal: 0.4, glow: VOID[(t - SKINS.length) % 5], gi: 2, cap: VOID[(t - SKINS.length) % 5], hat: ['spike', 'horn', 'crown'][t % 3] };

  const GILT = { body: '#ffd21f', arm: '#ffbe0a', tex: 'plate', metal: 0.7, rough: 0.2, glow: '#ff8a00', gi: 0.42, cap: '#fff0a8', hat: 'crown' }; // 왕관 모양 투구, 금판 몸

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
    if (kind === 'brick') { x.strokeStyle = 'rgba(255,226,200,.75)'; x.lineWidth = 5; for (let j = 0; j < 8; j++) { x.beginPath(); x.moveTo(0, j * 32); x.lineTo(256, j * 32); for (let i = 0; i < 4; i++) { const px = i * 64 + (j % 2) * 32; x.moveTo(px, j * 32); x.lineTo(px, j * 32 + 32); } x.stroke(); } for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(60,16,6,${rnd(0.05, 0.3)})`; x.fillRect(rnd(0, 256), rnd(0, 256), rnd(1, 6), rnd(1, 4)); } }
    if (kind === 'coral') for (let i = 0; i < 240; i++) { const px = rnd(0, 256), py = rnd(0, 256), r = rnd(3, 8); x.fillStyle = 'rgba(255,255,255,.55)'; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); x.fillStyle = 'rgba(120,20,30,.55)'; x.beginPath(); x.arc(px, py, r * 0.5, 0, 7); x.fill(); }
    if (kind === 'fossil') { crack(x, 'rgba(70,46,18,.35)', 3, 14); for (let i = 0; i < 9; i++) { const px = rnd(20, 236), py = rnd(20, 236), r = rnd(16, 30); x.strokeStyle = 'rgba(70,46,18,.75)'; x.lineWidth = 4; x.beginPath(); for (let w = 0; w < 17; w += 0.25) x.lineTo(px + Math.cos(w) * r * (w / 17), py + Math.sin(w) * r * (w / 17)); x.stroke(); } }
    // 색이 번지는 결. 가로로 이어지고, 빛나는 것은 같은 그림으로 빛난다
    const bands = (g, list, wave = 14) => { for (let px = 0; px < 256; px += 2) { const d = Math.sin(px / 20.37) * wave + Math.sin(px / 40.74) * wave * 0.6, l = g.createLinearGradient(0, d - 20, 0, 276 + d); list.forEach((c, i) => l.addColorStop(i / (list.length - 1), c)); g.fillStyle = l; g.fillRect(px, 0, 2, 256); } };
    const puffs = (g, n, col, r) => { for (let i = 0; i < n; i++) { const px = rnd(0, 256), py = rnd(0, 256), q = rnd(r * 0.5, r), l = g.createRadialGradient(px, py, 0, px, py, q); l.addColorStop(0, `rgba(${col},.55)`); l.addColorStop(1, `rgba(${col},0)`); g.fillStyle = l; g.fillRect(px - q, py - q, q * 2, q * 2); } };
    const dots = (g, n) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(255,255,255,${rnd(0.3, 1)})`; g.beginPath(); g.arc(rnd(0, 256), rnd(0, 256), rnd(0.5, 2.2), 0, 7); g.fill(); } };
    if (kind === 'pearl') bands(x, ['#ffe3ee', '#e6f3ff', '#fff6e0', '#eadfff', '#ffe3ee'], 26);
    if (['cloud', 'sea', 'storm', 'dusk', 'rainbow', 'aurora', 'mirage', 'comet', 'galaxy'].includes(kind)) {
      const [ec, g] = cv(256, 256, '#000'), RAIN = ['#ff5a5a', '#ffa53d', '#ffe94d', '#5fe07a', '#4db4ff', '#8a6bff', '#ff6bd0'], SUNSET = ['#5a3f9e', '#c9508f', '#ff8a5a', '#ffd27a', '#ff9a6a'], SAND = ['#ffe2a8', '#f7c98a', '#bfe6ee', '#ffe9c0', '#f3b98a']; e = toTex(ec);
      if (kind === 'cloud') { puffs(x, 60, '90,110,140', 40); puffs(g, 46, '255,255,255', 46); }
      if (kind === 'sea') for (const c of [x, g]) for (let j = 0; j < 9; j++) { c.strokeStyle = c === g ? 'rgba(255,255,255,.8)' : 'rgba(235,252,255,.95)'; c.lineWidth = j % 3 ? 3 : 8; c.beginPath(); for (let i = 0; i <= 256; i += 4) c.lineTo(i, j * 29 + 12 + Math.abs(Math.sin(i / 20.37 + j)) * 13); c.stroke(); }
      if (kind === 'storm') { puffs(x, 60, '10,14,24', 44); puffs(g, 16, '120,150,220', 40); crack(g, '#fff', 3, 7); }
      if (kind === 'dusk') { bands(x, SUNSET); bands(g, SUNSET); } if (kind === 'rainbow') { bands(x, RAIN, 10); bands(g, RAIN, 10); } if (kind === 'mirage') { bands(x, SAND, 30); bands(g, SAND, 30); }
      if (kind === 'aurora') { bands(g, ['#02060c', '#0c4a44', '#3dffb0', '#2a7f9a', '#a04dff', '#1a0f38', '#02060c'], 34); dots(g, 60); }
      if (kind === 'comet') { for (let i = 0; i < 26; i++) { const px = rnd(0, 256), py = rnd(0, 256), n = rnd(40, 110), l = g.createLinearGradient(px, py, px + n * 0.7, py - n); l.addColorStop(0, '#dff6ff'); l.addColorStop(0.2, 'rgba(90,190,255,.7)'); l.addColorStop(1, 'rgba(40,90,255,0)'); g.strokeStyle = l; g.lineWidth = rnd(2, 6); g.lineCap = 'round'; g.beginPath(); g.moveTo(px, py); g.lineTo(px + n * 0.7, py - n); g.stroke(); } dots(g, 90); }
      if (kind === 'galaxy') { puffs(g, 26, '190,70,255', 46); puffs(g, 18, '60,120,255', 40); puffs(g, 10, '255,120,190', 30); dots(g, 320); }
    }
    if (['lava', 'veins', 'stars'].includes(kind)) {
      const [ec, g] = cv(256, 256, '#000'); e = toTex(ec);
      if (kind === 'lava') { crack(g, 'rgba(255,255,255,.4)', 16, 18); crack(g, '#fff', 5, 24); }
      if (kind === 'veins') { crack(g, 'rgba(255,255,255,.3)', 11, 14); crack(g, '#fff', 2.5, 18); }
      if (kind === 'stars') { crack(g, 'rgba(255,255,255,.14)', 30, 10); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,255,255,${rnd(0.3, 1)})`; g.beginPath(); g.arc(rnd(0, 256), rnd(0, 256), rnd(0.5, 2.2), 0, 7); g.fill(); } }
    }
    return (cache[kind] = { map: toTex(c), emissiveMap: e });
  }

  // 얼굴은 등급마다 하나씩 네 가지에, 상인('merchant')과 슬롯머신('slot')의 얼굴이 있다. 베이면 눈이 X가 된다
  function face(rank, dead, tint) {
    const [c, x] = cv(1024, 512, '#efdcb2');
    x.fillStyle = tint; x.globalAlpha = 0.22; x.fillRect(0, 0, 1024, 512); x.globalAlpha = 1;
    x.strokeStyle = 'rgba(120,84,36,.22)'; x.lineWidth = 2;
    for (let i = 0; i < 1024; i += 9) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 512); x.stroke(); }
    for (let i = 0; i < 512; i += 9) { x.beginPath(); x.moveTo(0, i); x.lineTo(1024, i); x.stroke(); }
    x.translate(256, 262); x.strokeStyle = x.fillStyle = '#2a1a12'; x.lineCap = x.lineJoin = 'round';
    const line = (w, ...p) => { x.lineWidth = w; x.beginPath(); p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); };
    if (!dead && typeof rank === 'string') {
      const star = (cx, cy, r) => { x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.45 : r; x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } x.closePath(); x.fill(); };
      for (const s of [-1, 1]) {
        x.fillStyle = 'rgba(229,72,45,.55)'; x.beginPath(); x.ellipse(s * 88, 26, 22, 14, 0, 0, 7); x.fill();
        if (rank === 'slot') { x.fillStyle = '#e5482d'; star(s * 52, -16, 34); x.fillStyle = '#ffd84d'; star(s * 52, -16, 20); } else { x.strokeStyle = '#2a1a12'; x.lineWidth = 11; x.beginPath(); x.arc(s * 52, 2, 25, Math.PI * 1.15, Math.PI * 1.85); x.stroke(); line(8, [s * 30, -52], [s * 76, -46]); x.lineWidth = 9; x.beginPath(); x.moveTo(s * 5, 28); x.quadraticCurveTo(s * 34, 22, s * 58, 46); x.stroke(); }
      }
      x.fillStyle = '#2a1a12'; x.strokeStyle = '#2a1a12';
      if (rank === 'slot') { x.beginPath(); x.moveTo(-58, 30); x.quadraticCurveTo(0, 48, 58, 30); x.quadraticCurveTo(46, 98, 0, 98); x.quadraticCurveTo(-46, 98, -58, 30); x.fill(); x.fillStyle = '#fff'; x.fillRect(-40, 40, 80, 13); x.fillStyle = '#ffd84d'; x.fillRect(8, 40, 15, 13); } else { x.lineWidth = 9; x.beginPath(); x.arc(0, 36, 26, 0.3, 2.84); x.stroke(); x.beginPath(); x.moveTo(-13, 84); x.lineTo(13, 84); x.lineTo(0, 122); x.fill(); }
      return toTex(c);
    }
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

  // 부품을 만든다. tier: 재질 번호, rank: 연습용의 등급(0~3), duel: 도전용. 등급이 오를수록 얼굴이 사납고, 대장부터 어깨받이를, 제왕은 왕관을 쓴다. 도전용은 더 크고 깃발을 단다
  // low: 멀리 있는 것과 그림자에 쓸 간단한 모양. 넘겨준 모델의 얼굴을 함께 쓴다
  // rich: 보물 허수아비. 재질과 상관없이 온몸이 금빛이고 가슴에 큰 금화를, 두 팔에 돈주머니를 달았다
  function model(tier, rank, duel = false, rich = false, low = null) {
    const seg = (n) => (low ? Math.max(4, Math.round(n * 0.5)) : n), cyl = (a, b, h, s) => World.cyl(a, b, h, seg(s)), ball = (r, w, h, ...o) => new T.SphereGeometry(r, seg(w), seg(h), ...o);
    const k = rich ? { ...skinOf(tier), ...GILT } : skinOf(tier), tx = pattern(k.tex);
    const mat = (color, o) => new T.MeshStandardMaterial({ color, roughness: k.rough ?? 0.85, metalness: k.metal || 0, map: tx.map, emissiveMap: tx.emissiveMap, emissive: k.glow || '#000', emissiveIntensity: k.gi || 0, ...o });
    const body = mat(k.body), arm = mat(k.arm);
    const plain = (color, o) => new T.MeshStandardMaterial({ color, roughness: 0.8, ...o });
    const wood = plain('#7b5230', { map: pattern('bark').map }), rope = plain('#8c6a38'), straw = plain('#efc45c', { side: T.DoubleSide });
    const cloth = plain(duel ? '#c22718' : ['#e5482d', '#0f5553', '#26345e', '#6b2f8f'][rank]);
    const head = low?.head || new T.MeshStandardMaterial({ map: face(rank, false, k.body), roughness: 0.9 });
    const P = [], add = (g, m, mt, cap = k.cap, open) => P.push(part(g, m, mt, cap, open));
    add(cyl(0.055, 0.065, 1.0, 9), M(0, 0.45, 0), wood, '#e8bd80');
    add(cyl(0.3, 0.36, 0.09, 12), M(0, 0.045, 0), wood, '#e8bd80');
    add(cyl(0.21, 0.34, 0.42, 16), M(0, 0.79, 0), body);
    add(cyl(0.285, 0.205, 0.58, 16), M(0, 1.2, 0), body);
    add(cyl(0.226, 0.226, 0.07, 16), M(0, 0.95, 0), cloth);
    add(cyl(0.19, 0.285, 0.09, 16), M(0, 1.535, 0), body);
    add(cyl(0.038, 0.038, 1.62, 8), M(0, 1.4, 0, 0, 0, Math.PI / 2), wood, '#e8bd80');
    for (const s of [-1, 1]) {
      add(cyl(0.13, 0.085, 0.44, 12), M(s * 0.47, 1.4, 0, 0, 0, (s * Math.PI) / 2), arm);
      add(cyl(0.096, 0.096, 0.04, 12), M(s * 0.64, 1.4, 0, 0, 0, Math.PI / 2), rope, '#5a4020');
      add(tuft(seg(16), 0.2, 0.42), M(s * 0.68, 1.4, 0, 0, 0, (-s * Math.PI) / 2), straw, null, true);
    }
    add(tuft(seg(26), 0.2, 0.62, true), M(0, 0.62, 0, 0, 0, 0, 3.6, 1, 3.6), straw, null, true);
    add(tuft(seg(22), 0.12, 0.9), M(0, 1.585, 0, 0, 0, 0, 2.4, 1, 2.4), straw, null, true);
    add(cyl(0.1, 0.1, 0.06, 12), M(0, 1.6, 0), rope, '#5a4020');
    add(ball(0.215, 24, 16), M(0, 1.79, 0, 0, 0, 0, 1, 1.04, 0.95), head, '#ffe08a');
    // 머리쓰개
    const hatY = 1.93;
    const metal = plain(k.metal ? k.body : '#d9a441', { metalness: 0.95, roughness: 0.28 });
    if (k.hat === 'straw') { add(new T.ConeGeometry(0.46, 0.27, 20), M(0, hatY + 0.08, 0, -0.08), plain('#d6a348', { map: pattern('straw').map }), '#ffe08a'); } else if (k.hat === 'lid') { add(cyl(0.2, 0.27, 0.07, 18), M(0, hatY + 0.02, 0), body); add(cyl(0.05, 0.06, 0.07, 10), M(0, hatY + 0.09, 0), body); } else {
      add(ball(0.235, 20, 8, 0, 6.2832, 0, 1.45), M(0, 1.83, -0.01, -0.12), k.hat === 'spike' || k.hat === 'crown' ? body : metal);
      if (k.hat === 'helm') add(new T.ConeGeometry(0.03, 0.2, 8), M(0, 2.14, -0.03), metal);
      if (k.hat === 'horn') for (const s of [-1, 1]) add(new T.ConeGeometry(0.05, 0.34, 8), M(s * 0.24, 2.05, 0, 0, 0, s * -0.55), plain('#f0e3c4'), '#fff');
      if (k.hat === 'crown') for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283; add(new T.ConeGeometry(0.042, 0.17, 5), M(Math.sin(a) * 0.2, 2.03, Math.cos(a) * 0.2), metal, '#fff'); }
      if (k.hat === 'spike') for (const [x, z, h, r] of [[0, 0, 0.42, 0], [0.12, 0, 0.3, -0.4], [-0.12, 0.03, 0.27, 0.42], [0.02, -0.12, 0.26, 0]]) add(new T.ConeGeometry(0.055, h, 5), M(x, 2.03 + h * 0.3, z, z * -2, 0, r), body);
    }
    if (rank >= 2 || duel) for (const s of [-1, 1]) add(ball(0.15, 14, 7, 0, 6.2832, 0, 1.57), M(s * 0.3, 1.44, 0, 0, 0, s * -0.35, 1.1, 0.95, 1.15), k.metal ? metal : wood);
    if (rich) {
      const coin = plain('#ffd84d', { metalness: 0.9, roughness: 0.22, emissive: '#c77800', emissiveIntensity: 0.35 }), sack = plain('#a8733a', { map: pattern('straw').map });
      add(cyl(0.155, 0.155, 0.035, 22), M(0, 1.24, 0.27, Math.PI / 2 + 0.1), coin, '#fff0a8'); add(new T.BoxGeometry(0.055, 0.12, 0.02), M(0, 1.24, 0.297, 0.1), plain('#b46a00'), '#fff0a8');
      for (const s of [-1, 1]) { add(ball(0.135, 14, 10), M(s * 0.5, 1.1, 0.02, 0, 0, 0, 1, 1.05, 0.95), sack, '#ffd84d'); add(cyl(0.075, 0.04, 0.08, 10), M(s * 0.5, 1.26, 0.02), sack, '#ffd84d'); add(cyl(0.05, 0.05, 0.03, 10), M(s * 0.5, 1.225, 0.02), coin, '#fff0a8'); }
    }
    const top = k.hat === 'straw' ? 2.24 : 2.26;
    if (duel) { add(new T.ConeGeometry(0.05, 0.34, 6), M(0, top, -0.1, -0.35), cloth, '#fff'); add(new T.BoxGeometry(0.13, 0.52, 0.02), M(-0.14, 0.72, 0.31, -0.28, 0, -0.06), cloth, '#fff'); add(new T.BoxGeometry(0.13, 0.46, 0.02), M(0.1, 0.74, 0.3, -0.28, 0, 0.08), cloth, '#fff'); }
    if (rank === 3) { // 왕관
      const gold = plain('#ffcf4a', { metalness: 0.9, roughness: 0.25 }), y = top - (k.hat === 'straw' ? 0.06 : 0.12);
      add(cyl(0.15, 0.14, 0.07, 14), M(0, y, 0), gold, '#fff'); for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283; add(new T.ConeGeometry(0.036, 0.14, 4), M(Math.sin(a) * 0.125, y + 0.09, Math.cos(a) * 0.125), gold, '#fff'); }
    }
    return { parts: P, head, rank, tint: k.body, chip: k.cap, metal: !!k.metal, size: duel ? 1.22 : 1 + rank * 0.045 };
  }
  // 정비 공간의 두 허수아비. 상인: 갓을 쓰고 두루마기에 봇짐을 졌다. 슬롯머신: 몸통이 붉은 칠을 한 슬롯머신이고 오른팔이 손잡이다. screen: 세 칸이 도는 화면의 재질
  function folk(kind, screen) {
    const plain = (color, o) => new T.MeshStandardMaterial({ color, roughness: 0.8, ...o }), P = [], add = (g, m, mt, cap = '#ffe08a', open) => P.push(part(g, m, mt, cap, open));
    const wood = plain('#7b5230', { map: pattern('bark').map }), rope = plain('#8c6a38'), straw = plain('#efc45c', { side: T.DoubleSide }), gold = plain('#ffc93a', { metalness: 0.85, roughness: 0.25 }), head = new T.MeshStandardMaterial({ map: face(kind, false, '#e0ad45'), roughness: 0.9 });
    add(cyl(0.055, 0.065, 1.0, 9), M(0, 0.45, 0), wood); add(cyl(0.3, 0.36, 0.09, 12), M(0, 0.045, 0), wood); add(new T.SphereGeometry(0.215, 24, 16), M(0, 1.79, 0, 0, 0, 0, 1, 1.04, 0.95), head); add(tuft(22, 0.12, 0.9), M(0, 1.585, 0, 0, 0, 0, 2.4, 1, 2.4), straw, null, true);
    const bulbs = [];
    if (kind === 'merchant') {
      const robe = plain('#f1ead6'), vest = plain('#2b4f66'), black = plain('#17181b', { roughness: 0.55, side: T.DoubleSide }), pack = plain('#8c3f6b');
      add(cyl(0.2, 0.44, 0.78, 18), M(0, 0.63, 0), robe); add(cyl(0.29, 0.21, 0.6, 18), M(0, 1.24, 0), vest); add(cyl(0.19, 0.29, 0.08, 18), M(0, 1.57, 0), vest); add(cyl(0.235, 0.235, 0.06, 16), M(0, 0.98, 0), gold);
      for (const s of [-1, 1]) { add(new T.BoxGeometry(0.06, 0.42, 0.02), M(s * 0.075, 1.4, 0.268, -0.13, 0, s * 0.36), robe); add(cyl(0.2, 0.09, 0.5, 14), M(s * 0.47, 1.38, 0, 0, 0, (s * Math.PI) / 2), robe); add(tuft(16, 0.2, 0.42), M(s * 0.74, 1.38, 0, 0, 0, (-s * Math.PI) / 2), straw, null, true); }
      add(cyl(0.53, 0.53, 0.016, 32), M(0, 1.97, 0, -0.05), black, '#444'); add(cyl(0.145, 0.18, 0.27, 20), M(0, 2.11, -0.005, -0.05), black, '#444'); add(cyl(0.186, 0.186, 0.03, 20), M(0, 2.0, 0, -0.05), plain('#b3261e'), '#444');
      add(new T.SphereGeometry(0.27, 14, 10), M(0, 1.24, -0.4, 0, 0, 0, 1.15, 0.9, 0.75), pack); add(new T.ConeGeometry(0.09, 0.2, 8), M(0, 1.53, -0.42, 0.25), pack);
      for (let i = 0; i < 4; i++) add(cyl(0.06, 0.06, 0.016, 14), M(0.17, 0.92 - i * 0.075, 0.3 + i * 0.022, Math.PI / 2 + 0.2, 0, 0.1), gold);
      add(cyl(0.008, 0.008, 0.34, 5), M(-0.72, 1.24, 0), rope); add(new T.SphereGeometry(0.135, 14, 10), M(-0.72, 1.0, 0, 0, 0, 0, 1, 1.15, 1), plain('#ff6a3a', { emissive: '#ff5a1f', emissiveIntensity: 0.9 })); for (const y of [0.86, 1.14]) add(cyl(0.07, 0.07, 0.03, 10), M(-0.72, y, 0), black);
      return { parts: P, head, rank: kind, tint: '#e0ad45', chip: '#f1ead6', metal: false, size: 1.08 };
    }
    const red = plain('#c5221c', { roughness: 0.3, metalness: 0.15 }), deep = plain('#5e0f12', { roughness: 0.5 }), white = plain('#fff4e0');
    add(cyl(0.25, 0.38, 0.44, 18), M(0, 0.78, 0), red); add(cyl(0.3, 0.3, 0.05, 18), M(0, 0.96, 0), gold);
    add(new T.BoxGeometry(0.92, 0.6, 0.42), M(0, 1.28, 0), red); add(new T.BoxGeometry(0.98, 0.05, 0.47), M(0, 0.985, 0), gold); add(new T.BoxGeometry(0.98, 0.05, 0.47), M(0, 1.575, 0), gold);
    add(new T.BoxGeometry(0.8, 0.42, 0.02), M(0, 1.31, 0.212), deep); add(new T.BoxGeometry(0.72, 0.3, 0.02), M(0, 1.31, 0.226), screen); for (const x of [-0.12, 0.12]) add(new T.BoxGeometry(0.018, 0.3, 0.02), M(x, 1.31, 0.232), gold);
    add(new T.BoxGeometry(0.5, 0.1, 0.16), M(0, 0.9, 0.36, 0.12), gold); for (let i = 0; i < 6; i++) add(cyl(0.05, 0.05, 0.014, 12), M(-0.17 + i * 0.068, 0.965 + (i % 2) * 0.012, 0.37, 0.4 * (i % 3) - 0.3, 0, 0.3), gold);
    add(cyl(0.038, 0.038, 1.62, 8), M(0, 1.42, 0, 0, 0, Math.PI / 2), wood);
    for (let i = 0; i < 4; i++) add(cyl(0.12 - i * 0.008, 0.112 - i * 0.008, 0.075, 12), M(-0.52 - i * 0.075, 1.42, 0, 0, 0, -Math.PI / 2), i % 2 ? white : red); add(tuft(16, 0.2, 0.42), M(-0.82, 1.42, 0, 0, 0, Math.PI / 2), straw, null, true);
    add(cyl(0.085, 0.085, 0.1, 14), M(0.56, 1.42, 0, 0, 0, Math.PI / 2), gold); add(cyl(0.026, 0.026, 0.5, 8), M(0.72, 1.62, 0, 0, 0, -0.2), plain('#dfe6ea', { metalness: 0.95, roughness: 0.2 })); add(new T.SphereGeometry(0.085, 16, 12), M(0.775, 1.9, 0), plain('#ff3021', { roughness: 0.15 }));
    for (const c of ['#ffe27a', '#ff7a4a', '#7fe8ff']) bulbs.push(plain('#fff2c0', { emissive: c, emissiveIntensity: 1, roughness: 0.3 }));
    let n = 0; for (const y of [1.075, 1.545]) for (let i = 0; i < 9; i++) add(new T.SphereGeometry(0.021, 8, 6), M(-0.4 + i * 0.1, y, 0.222), bulbs[n++ % 3], '#fff'); for (const x of [-0.42, 0.42]) for (const y of [1.17, 1.265, 1.36, 1.455]) add(new T.SphereGeometry(0.021, 8, 6), M(x, y, 0.222), bulbs[n++ % 3], '#fff');
    add(cyl(0.34, 0.34, 0.03, 24), M(0, 1.97, 0, -0.06), red); add(cyl(0.22, 0.2, 0.34, 20), M(0, 2.14, 0, -0.06), red); add(cyl(0.212, 0.206, 0.07, 20), M(0, 2.02, 0, -0.06), gold); add(cyl(0.07, 0.07, 0.03, 5), M(0, 2.17, 0.215, Math.PI / 2 - 0.06, Math.PI), gold);
    return { parts: P, head, bulbs, rank: kind, tint: '#e0ad45', chip: '#ffd84d', metal: true, size: 1.1 };
  }
  // 하나만 세우는 허수아비 (도전용, 상인, 슬롯머신)
  function make(d) {
    const root = new T.Group(); root.scale.setScalar(d.size);
    for (const { geo, mat } of bundle(d.parts).bodies) { const m = new T.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; root.add(m); }
    return Object.assign(d, { root });
  }

  // ── 평면 절단 (Sutherland–Hodgman + 볼록 단면 메우기) ──
  const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  function split(p, n, d) {
    let lo = Infinity, hi = -Infinity; for (const s of p.s) for (let i = 0; i < s.p.length; i += 3) { const h = s.p[i] * n.x + s.p[i + 1] * n.y + s.p[i + 2] * n.z - d; if (h < lo) lo = h; if (h > hi) hi = h; }
    if (lo >= 0) return [p, null]; if (hi <= 0) return [null, p]; // 면에 닿지 않은 부품은 그대로 쓴다
    const side = [[], []], rim = [];
    for (const s of p.s) {
      const o = [{ p: [], n: [], u: [], mat: s.mat }, { p: [], n: [], u: [], mat: s.mat }];
      for (let i = 0; i < s.p.length; i += 9) {
        const at = (j) => s.p[i + j * 3] * n.x + s.p[i + j * 3 + 1] * n.y + s.p[i + j * 3 + 2] * n.z - d, h0 = at(0), h1 = at(1), h2 = at(2), whole = h0 > 0 && h1 > 0 && h2 > 0 ? o[0] : h0 < 0 && h1 < 0 && h2 < 0 ? o[1] : null;
        if (whole) { const j = (i / 3) * 2; for (let q = i; q < i + 9; q++) { whole.p.push(s.p[q]); whole.n.push(s.n[q]); } for (let q = j; q < j + 6; q++) whole.u.push(s.u[q]); continue; }
        const v = [0, 1, 2].map((j) => { const a = i + j * 3, b = (i / 3 + j) * 2; return { q: [s.p[a], s.p[a + 1], s.p[a + 2]], n: [s.n[a], s.n[a + 1], s.n[a + 2]], u: [s.u[b], s.u[b + 1], 0], h: [h0, h1, h2][j] }; });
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
  function cutUp(dummy, planes) {
    let pieces = [dummy.parts];
    for (const { n, d } of planes) pieces = pieces.flatMap((ps) => { const a = [], b = []; for (const p of ps) { const [x, y] = split(p, n, d); if (x) a.push(x); if (y) b.push(y); } return [a, b].filter((l) => l.length); });
    return pieces.map((ps) => { // c: 조각의 가운데, base: 발치에 붙은 조각인가
      const c = new T.Vector3(); let k = 0, low = 9;
      for (const p of ps) for (const s of p.s) for (let i = 0; i < s.p.length; i += 3) { c.x += s.p[i]; c.y += s.p[i + 1]; c.z += s.p[i + 2]; low = Math.min(low, s.p[i + 1]); k++; }
      return { ps, c: c.divideScalar(k), base: low < 0.02 };
    });
  }
  const deadFace = (dummy) => face(dummy.rank, true, dummy.tint);
  function slice(dummy, planes) {
    dummy.head.map.dispose(); dummy.head.map = deadFace(dummy); dummy.head.needsUpdate = true;
    return cutUp(dummy, planes).map(({ ps, c, base }) => {
      const g = new T.Group(), hot = new Set();
      for (const p of ps) { if (p.capMat) hot.add(p.capMat); for (const s of p.s) { const m = toMesh(s); m.geometry.translate(-c.x, -c.y, -c.z); g.add(m); } }
      g.position.copy(c);
      return { g, c, hot: [...hot], base };
    });
  }
  // 한꺼번에 여럿을 그리려고 같은 재질끼리 한 덩어리로 묶는다. 단면(capMat)은 색만 입혀 따로 하나로 묶는다. at: 원점으로 삼을 자리
  function bundle(parts, at) {
    const by = new Map(), caps = { p: [], c: [] }, col = new T.Color();
    for (const p of parts) for (const s of p.s) {
      if (s.mat === p.capMat) { col.set(p.cap); caps.p.push(...s.p); for (let i = 0; i < s.p.length; i += 3) caps.c.push(col.r, col.g, col.b); continue; }
      const o = by.get(s.mat) || by.set(s.mat, { p: [], n: [], u: [] }).get(s.mat); for (const k of ['p', 'n', 'u']) for (const v of s[k]) o[k].push(v);
    }
    const geo = (o) => { const g = new T.BufferGeometry(); for (const [k, name, n] of [['p', 'position', 3], ['n', 'normal', 3], ['u', 'uv', 2], ['c', 'color', 3]]) if (o[k]) g.setAttribute(name, new T.Float32BufferAttribute(o[k], n)); return at ? g.translate(-at.x, -at.y, -at.z) : g; };
    return { bodies: [...by].map(([mat, o]) => ({ geo: geo(o), mat })), cap: caps.p.length ? geo(caps) : null };
  }
  // ── 한 벌 ── 무리를 그릴 때는 재질이 다른 부품까지 한 덩어리로 묶어 한 번에 그린다. 색, 거칠기, 금속, 무늬 번호, 빛을 꼭짓점마다 적어 두고 skin 하나가 모두 칠한다
  // pack: 부품들을 한 덩어리로. 단면은 색만 입혀 따로 준다. at: 원점으로 삼을 자리
  const mapsOf = (d) => (d.maps ??= [...new Set(d.parts.flatMap((p) => p.s.map((s) => s.mat.map)).filter(Boolean))]);
  function pack(d, parts, at) {
    const maps = mapsOf(d), n = parts.reduce((a, p) => a + p.s.reduce((b, s) => b + (s.mat === p.capMat ? 0 : s.p.length / 3), 0), 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), tint = new Float32Array(n * 3), aux = new Float32Array(n * 3), glow = new Float32Array(n * 4), caps = []; let k = 0;
    for (const p of parts) for (const s of p.s) {
      if (s.mat === p.capMat) { caps.push({ p: s.p, c: new T.Color(p.cap) }); continue; }
      const m = s.mat, c = m.color, e = m.emissive, g = m.emissiveIntensity, id = maps.indexOf(m.map), l = s.p.length / 3; pos.set(s.p, k * 3); nor.set(s.n, k * 3); uv.set(s.u, k * 2);
      if (m.side === T.DoubleSide) for (let i = k; i < k + l; i += 3) { // 뒤집힌 면을 바로 세워 한쪽만 그린다
        const v = (j, q) => pos[(i + j) * 3 + q], a = [0, 1, 2].map((q) => v(1, q) - v(0, q)), b = [0, 1, 2].map((q) => v(2, q) - v(0, q)), x = (i) => nor[i * 3], f = (a[1] * b[2] - a[2] * b[1]) * x(i) + (a[2] * b[0] - a[0] * b[2]) * nor[i * 3 + 1] + (a[0] * b[1] - a[1] * b[0]) * nor[i * 3 + 2];
        if (f < 0) for (const [arr, w] of [[pos, 3], [nor, 3], [uv, 2]]) for (let q = 0; q < w; q++) { const y = arr[(i + 1) * w + q]; arr[(i + 1) * w + q] = arr[(i + 2) * w + q]; arr[(i + 2) * w + q] = y; }
      }
      for (let i = k; i < k + l; i++) { tint[i * 3] = c.r; tint[i * 3 + 1] = c.g; tint[i * 3 + 2] = c.b; aux[i * 3] = m.roughness; aux[i * 3 + 1] = m.metalness; aux[i * 3 + 2] = id; glow[i * 4] = e.r * g; glow[i * 4 + 1] = e.g * g; glow[i * 4 + 2] = e.b * g; glow[i * 4 + 3] = +!!m.emissiveMap; }
      k += l;
    }
    const geo = new T.BufferGeometry(); for (const [name, a, w] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['tint', tint, 3], ['aux', aux, 3], ['glow', glow, 4]]) geo.setAttribute(name, new T.BufferAttribute(a, w));
    let cap = null; if (caps.length) { const p = caps.flatMap((o) => o.p), c = caps.flatMap((o) => Array.from({ length: o.p.length / 3 }, () => [o.c.r, o.c.g, o.c.b]).flat()); cap = new T.BufferGeometry(); cap.setAttribute('position', new T.Float32BufferAttribute(p, 3)); cap.setAttribute('color', new T.Float32BufferAttribute(c, 3)); }
    if (at) for (const g of [geo, cap]) g?.translate(-at.x, -at.y, -at.z);
    return { geo, cap };
  }
  const paintSkin = function (s) { // 모든 skin이 같은 셰이더를 쓴다. 무늬만 저마다 다르다
    Object.assign(s.uniforms, this.userData.maps);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 tint, aux; attribute vec4 glow; varying vec3 kTint, kAux; varying vec4 kGlow; varying vec2 kUv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nkTint = tint; kAux = aux; kGlow = glow; kUv = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D k0, k1, k2, k3, kE; varying vec3 kTint, kAux; varying vec4 kGlow; varying vec2 kUv;')
      .replace('#include <map_fragment>', 'vec2 kx = dFdx(kUv), ky = dFdy(kUv); diffuseColor.rgb *= kTint; if (kAux.z > 2.5) diffuseColor.rgb *= textureGrad(k3, kUv, kx, ky).rgb; else if (kAux.z > 1.5) diffuseColor.rgb *= textureGrad(k2, kUv, kx, ky).rgb; else if (kAux.z > .5) diffuseColor.rgb *= textureGrad(k1, kUv, kx, ky).rgb; else if (kAux.z > -.5) diffuseColor.rgb *= textureGrad(k0, kUv, kx, ky).rgb;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = kAux.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = kAux.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = kGlow.rgb; if (kGlow.w > .5) totalEmissiveRadiance *= textureGrad(kE, kUv, kx, ky).rgb;');
  };
  // face: 얼굴을 바꿔 끼울 그림 (썰린 얼굴)
  function skin(d, face) {
    const m = new T.MeshStandardMaterial(), maps = mapsOf(d), e = d.parts.flatMap((p) => p.s).find((s) => s.mat.emissiveMap)?.mat.emissiveMap || maps[0], at = (i) => ({ value: maps[i] === d.head.map && face ? face : maps[i] || maps[0] });
    m.userData.maps = { k0: at(0), k1: at(1), k2: at(2), k3: at(3), kE: { value: e } }; m.onBeforeCompile = paintSkin; return m;
  }
  const shared = (map) => Object.values(cache).some((x) => x.map === map);
  const freeMat = (m) => { if (m.map && !shared(m.map)) m.map.dispose(); m.dispose(); };
  function dispose(o) { o.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); freeMat(m.material); } }); }

  return { model, folk, make, slice, cutUp, deadFace, bundle, pack, skin, freeMat, dispose };
})();
