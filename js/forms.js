// 검 형태 목록(게임에 나오는 순서대로): 형태마다 칼날 윤곽, 손잡이 장식, 재질이 하나로 정해져 있다. 모델로 짓는 일은 sword.js가 한다.
window.Forms = (function () {
  'use strict';
  const T = THREE, { M, box, cyl } = window.World, PI = Math.PI, { sin, cos, abs, pow, exp, max, min } = Math;

  // ── 재질 ── tex: sword.js의 무늬 이름, glow: 스스로 빛나는 색과 세기, wrap: 손잡이 천, trim: 쇠장식
  const LOOKS = {
    wood: { color: '#b98a55', metal: 0, rough: 0.6, tex: 'wood', wrap: '#6d4526', trim: '#8a5c34' },
    copper: { color: '#d4714a', metal: 1, rough: 0.42, tex: 'patina', wrap: '#7b5230', trim: '#a86a48' },
    tin: { color: '#b9bdb6', metal: 1, rough: 0.42, tex: 'forged', wrap: '#4a5a44', trim: '#8d918b' },
    brass: { color: '#e3bd52', metal: 1, rough: 0.3, tex: 'forged', wrap: '#6b2f2a', trim: '#b98a35' },
    bronze: { color: '#c0924a', metal: 1, rough: 0.38, tex: 'forged', wrap: '#5b2e22', trim: '#8f6a35' },
    nickel: { color: '#d9cdbd', metal: 1, rough: 0.26, tex: 'plain', wrap: '#2f3f4c', trim: '#a89c8c' },
    iron: { color: '#7d8288', metal: 1, rough: 0.5, tex: 'forged', wrap: '#3a2a24', trim: '#4b5157' },
    steel: { color: '#cfd6dc', metal: 1, rough: 0.24, tex: 'damascus', wrap: '#1f4f5a', trim: '#c8973f' },
    mirror: { color: '#dfe5ea', metal: 1, rough: 0.14, tex: 'plain', wrap: '#7a1620', trim: '#d2a24a' },
    silver: { color: '#f1f3f5', metal: 1, rough: 0.16, tex: 'plain', wrap: '#26345e', trim: '#d2a24a' },
    black: { color: '#3a3d45', metal: 1, rough: 0.3, tex: 'damascus', wrap: '#8c1f2b', trim: '#a9adb4' },
    rust: { color: '#9a6a4c', metal: 0.8, rough: 0.7, tex: 'rust', wrap: '#4a3b30', trim: '#6b5646' },
    gold: { color: '#ffc74d', metal: 1, rough: 0.2, tex: 'plain', wrap: '#7a1620', trim: '#fff0c0' },
    jade: { color: '#4fb286', metal: 0.2, rough: 0.18, tex: 'marble', wrap: '#e9e2cf', trim: '#d2a24a' },
    leaf: { color: '#7fbf5a', metal: 0.1, rough: 0.4, tex: 'leaf', wrap: '#3f6b35', trim: '#5f8f45' },
    feather: { color: '#f4f1e8', metal: 0.1, rough: 0.5, tex: 'feather', wrap: '#e9e2cf', trim: '#d9b65c' },
    crystal: { color: '#e79ad0', metal: 0.1, rough: 0.06, tex: 'crystal', glow: '#c04c9c', gi: 0.25, wrap: '#58306b', trim: '#f0d9ea' },
    ice: { color: '#a9e4f5', metal: 0.1, rough: 0.08, tex: 'crystal', glow: '#2f9fc4', gi: 0.35, wrap: '#dfeef2', trim: '#dff6ff' },
    lava: { color: '#33201c', metal: 0.2, rough: 0.7, tex: 'lava', glow: '#ff5a1f', gi: 1.6, wrap: '#2a1712', trim: '#58453d' },
    bone: { color: '#e9ddc0', metal: 0, rough: 0.55, tex: 'marble', glow: '#8c2f1b', gi: 0.1, wrap: '#7d2d1b', trim: '#cdbb93' },
    thunder: { color: '#7fa2ff', metal: 0.9, rough: 0.2, tex: 'veins', glow: '#9fd0ff', gi: 1.5, wrap: '#1d2f6b', trim: '#dfe7ff' },
    blood: { color: '#7d0f1c', metal: 0.5, rough: 0.16, tex: 'veins', glow: '#ff2a3c', gi: 0.9, wrap: '#2a0c10', trim: '#4a1218' },
    meteor: { color: '#54505e', metal: 1, rough: 0.35, tex: 'veins', glow: '#b45cff', gi: 1.2, wrap: '#2b1d3c', trim: '#9b86b8' },
    moon: { color: '#dfe6ff', metal: 0.8, rough: 0.12, tex: 'damascus', glow: '#8ea6ff', gi: 0.45, wrap: '#31406e', trim: '#f3f5ff' },
    sun: { color: '#ffb02e', metal: 0.8, rough: 0.2, tex: 'lava', glow: '#ffd44a', gi: 1.4, wrap: '#a3341c', trim: '#fff3c8' },
    star: { color: '#1b2350', metal: 0.4, rough: 0.2, tex: 'stars', glow: '#dfeaff', gi: 1.8, wrap: '#d9dcf0', trim: '#aebcff' },
    void: { color: '#120c1f', metal: 0.5, rough: 0.12, tex: 'stars', glow: '#9a5cff', gi: 2, wrap: '#1a1130', trim: '#4b3a78' },
    light: { color: '#dffcff', metal: 0, rough: 0.4, tex: 'plain', glow: '#8ff2ff', gi: 2.2, wrap: '#23282e', trim: '#c5ccd3' },
    curse: { color: '#23202b', metal: 0.5, rough: 0.35, tex: 'veins', glow: '#e0142c', gi: 1.2, wrap: '#2c0d12', trim: '#5a3a42' },
    heaven: { color: '#fbf6e6', metal: 0.7, rough: 0.16, tex: 'marble', glow: '#ffe9ac', gi: 0.35, wrap: '#f3ead2', trim: '#ffd46a' },
  };

  // ── 윤곽을 만드는 함수들 ── k는 0(슴베)~1(칼끝)
  const tip = (k, at, p = 1) => (k < at ? 1 : pow(max(0, 1 - (k - at) / (1 - at)), p));
  const dome = (at) => (k) => (k < at ? 1 : Math.sqrt(max(0, 1 - ((k - at) / (1 - at)) ** 2))); // 반구처럼 둥근 끝
  const bump = (k, at, wide) => exp(-(((k - at) / wide) ** 2));
  const saw = (k, n) => (k * n) % 1;
  const jag = (k, n, s) => { const i = Math.floor(k * n), f = k * n - i, h = (j) => abs(sin((j + s) * 91.7) * 437.5) % 1; return h(i) * (1 - f) + h(i + 1) * f; }; // 들쭉날쭉한 값 0~1

  // ── 도형 ──
  const ball = (r) => new T.SphereGeometry(r, 16, 12), cone = (r, h, s = 8) => new T.ConeGeometry(r, h, s), ring = (R, r, arc = PI * 2, s = 30) => new T.TorusGeometry(R, r, 8, s, arc), gem = (r) => new T.OctahedronGeometry(r);
  // 납작한 판: 점들을 이은 모양을 두께만큼 민다
  function plate(pts, d) {
    const s = new T.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath();
    return new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: d * 0.4, bevelSize: d * 0.4, bevelSegments: 1 }).translate(0, 0, -d / 2);
  }
  const star = (n, R, r) => Array.from({ length: n * 2 }, (_, i) => { const a = PI / 2 + (i * PI) / n, q = i % 2 ? r : R; return [cos(a) * q, sin(a) * q]; });
  const gear = (n, R, r) => Array.from({ length: n * 4 }, (_, i) => { const a = ((i + 0.5) * PI) / (n * 2), q = i % 4 < 2 ? R : r; return [cos(a) * q, sin(a) * q]; });
  function moon(R, open, fat) { // 위로 열린 초승달
    const N = 26, a0 = PI / 2 + open, a1 = PI * 2.5 - open, out = [], inn = [];
    for (let i = 0; i <= N; i++) { const a = a0 + ((a1 - a0) * i) / N; out.push([cos(a) * R, sin(a) * R]); inn.unshift([cos(a) * (R - fat * sin((PI * i) / N)), sin(a) * (R - fat * sin((PI * i) / N))]); }
    return [...out, ...inn.slice(1, -1)];
  }
  const tube = (pts, r, n = 40) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(([x, y, z = 0]) => new T.Vector3(x, y, z))), n, r, 7);
  const bolt = (pts, r) => pts.slice(1).map(([x, y], i) => { const [a, b] = pts[i], l = Math.hypot(x - a, y - b); return P(cyl(r, r, l + r, 6), (x + a) / 2, (y + b) / 2, 0, 0, 0, -Math.atan2(x - a, y - b)); }); // 꺾은선 번개
  const P = (geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => ({ geo, m: M(x, y, z, rx, ry, rz, sx, sy, sz) });
  const C = (color, ...list) => list.map((p) => ({ ...p, color }));
  const both = (f) => [f(-1), f(1)];

  // ── 코등이 ── y: 손잡이 위쪽 끝
  const G = {
    cross: (w = 0.125, end = 0.024) => (y) => [P(box(w * 2, 0.026, 0.034), 0, y), ...both((s) => P(ball(end), s * w, y))],
    oval: (r = 0.056, flat = 0.55) => (y) => [P(cyl(r, r * 0.9, 0.024, 18), 0, y, 0, 0, 0, 0, 1, 1, flat)],
    disc: (r = 0.066) => (y) => [P(cyl(r, r, 0.014, 26), 0, y, 0, 0, 0, 0, 1, 1, 0.86), P(ring(r - 0.004, 0.0075), 0, y, 0, PI / 2, 0, 0, 1, 0.86, 1)],
    horns: (w = 0.2, up = 1) => (y) => both((s) => P(box(w, 0.034, 0.042), s * w * 0.47, y + 0.008 * up, 0, 0, 0, s * 0.16 * up)).concat(both((s) => P(cone(0.026, 0.1, 7), s * w * 1.02, y + 0.05 * up, 0, up < 0 ? PI : 0, 0, s * -0.35))),
    vee: (w = 0.15, a = 0.5) => (y) => both((s) => P(cyl(0.008, 0.018, w, 8), s * w * 0.45 * cos(a), y + w * 0.45 * sin(a), 0, 0, 0, s * (a - PI / 2))),
    none: () => () => [],
  };
  const knob = (r = 0.027) => (b) => [P(ball(r), 0, b - 0.018, 0, 0, 0, 0, 1, 0.85, 1)];

  // ── 검 ──
  // look: 재질, blades: 칼날들. 칼날마다
  //   len 길이, wide 폭의 절반, thick 두께의 절반, cut 단면(double 양날, single 외날, gem 보석, round 둥근 봉, flat 납작한 판), w(k) 폭 비율, l·r(k) 왼쪽·오른쪽 폭 비율
  //   bend(k) 옆으로 휘는 거리, pts 칼날이 지나가는 점들, poly 칼날 모양을 그대로 그린 점들, at·rz 붙는 자리와 기울기, N 마디 수, t(k) 두께 비율, step 마디를 촘촘히 놓을 곳
  // grip: 손잡이 길이, guard·pommel·more: 쇠장식, glow: 스스로 빛나는 장식, floats: 떠다니는 조각, halo: 늘 두르는 빛, pair: 두 자루
  // no: 모델 번호(바뀌지 않는다). 이름, 공격, 나오는 순서는 logic.js가 정하고, 여기서도 같은 순서로 적는다
  const LIST = [
    { no: 1, id: 'wood', /* 목검 */ look: 'wood', grip: 0.27, bare: true,
      blades: [{ len: 0.86, wide: 0.026, thick: 0.017, cut: 'flat', w: (k) => (1 - 0.12 * k) * tip(k, 0.93, 0.8), bend: (k) => -0.09 * k * k, at: [0, -0.045, 0] }], guard: G.none(), pommel: (b) => [P(cyl(0.02, 0.018, 0.02, 12), 0, b - 0.006)] },
    { no: 2, id: 'dagger', /* 단검 */ look: 'copper', grip: 0.17,
      blades: [{ len: 0.46, wide: 0.043, thick: 0.013, w: (k) => (1 + 0.15 * sin(k * 3.1)) * tip(k, 0.55, 0.9) }], guard: G.oval() },
    { no: 3, id: 'gladius', /* 글라디우스 */ look: 'bronze', grip: 0.19,
      blades: [{ len: 0.62, wide: 0.05, thick: 0.014, w: (k) => (1 - 0.24 * sin(min(1, k / 0.72) * PI)) * tip(k, 0.72, 0.95) }], guard: () => [], pommel: () => [],
      wood: (y, b) => [P(ball(0.062), 0, y + 0.002, 0, 0, 0, 0, 1, 0.42, 0.62), P(ball(0.036), 0, b - 0.022)] },
    { no: 4, id: 'long', /* 장검 */ look: 'tin', grip: 0.25,
      blades: [{ len: 1.0, wide: 0.044, thick: 0.013, w: (k) => (1 - 0.18 * k) * tip(k, 0.86, 0.8) }], guard: G.cross(), jewel: ['#e5482d', 0.026] },
    { no: 43, id: 'throwing', /* 스로잉 나이프 */ look: 'iron', grip: 0.02, bare: true,
      blades: [-1, 0, 1].map((i) => ({ len: 0.5, wide: 0.034, thick: 0.008, w: (k) => (k < 0.42 ? 0.36 + 0.1 * bump(k, 0.2, 0.1) : 0.72 + 0.4 * sin((k - 0.42) * 4.2)) * tip(k, 0.72, 0.9), at: [i * 0.034, -0.05, i * 0.012], rz: i * -0.36, N: 60 })), guard: G.none(), pommel: () => [],
      more: () => [-1, 0, 1].map((i) => P(ring(0.021, 0.006), i * 0.034 - sin(i * 0.36) * 0.022, -0.026, i * 0.012)), cloth: () => C('#8c1f2b', ...[-1, 0, 1].map((i) => P(cyl(0.0155, 0.0155, 0.12, 8), i * 0.034 + sin(i * 0.36) * 0.12, -0.005 + cos(i * 0.36) * 0.12, i * 0.012, 0, 0, i * -0.36, 1, 1, 0.75))) },
    { no: 5, id: 'ring', /* 환두대도 */ look: 'mirror', grip: 0.26,
      blades: [{ len: 0.98, wide: 0.036, thick: 0.012, cut: 'single', w: (k) => tip(k, 0.95, 1), l: (k) => 1, r: (k) => tip(k, 0.9, 0.8) }], guard: G.oval(0.05, 0.6),
      pommel: (b) => [P(ring(0.045, 0.011), 0, b - 0.05, 0, 0, 0, 0, 1.12, 0.92, 1), P(ring(0.018, 0.007), 0, b - 0.045), P(cone(0.01, 0.04, 6), 0, b - 0.072)] },
    { no: 7, id: 'rapier', /* 레이피어 */ look: 'silver', grip: 0.2,
      blades: [{ len: 1.16, wide: 0.02, thick: 0.013, w: (k) => (1 - 0.55 * k) * tip(k, 0.93, 1) }],
      guard: (y) => [P(new T.SphereGeometry(0.075, 20, 8, 0, PI * 2, 0, PI / 2.1), 0, y - 0.035), P(cyl(0.0085, 0.0085, 0.24, 8), 0, y + 0.012, 0, 0, 0, PI / 2), P(ring(0.112, 0.007, PI, 22), 0.006, 0, 0, 0, 0, -PI / 2, 1, 0.62, 1)] },
    { no: 8, id: 'twin', /* 쌍검 */ look: 'nickel', grip: 0.2, pair: true,
      blades: [{ len: 0.68, wide: 0.036, thick: 0.012, cut: 'single', w: (k) => (0.8 + 0.5 * k) * tip(k, 0.78, 0.75), bend: (k) => -0.06 * k * k }], guard: G.vee(0.1, 0.35), pommel: (b) => [P(gem(0.026), 0, b - 0.02)] },
    { no: 11, id: 'scimitar', /* 시미터 */ look: 'gold', grip: 0.22,
      blades: [{ len: 0.92, wide: 0.054, thick: 0.012, cut: 'single', w: (k) => (0.62 + 0.75 * bump(k, 0.72, 0.26)) * tip(k, 0.8, 0.8), l: (k) => 1 - 0.75 * max(0, k - 0.72) / 0.28, bend: (k) => -0.3 * pow(k, 2.2) + 0.05 * sin(k * PI) }], guard: G.vee(0.13, -0.18), pommel: (b) => [P(ball(0.026), 0.012, b - 0.012), P(cone(0.018, 0.06, 8), 0.034, b - 0.024, 0, 0, 0, -1.9)] },
    { no: 12, id: 'saw', /* 톱날검 */ look: 'iron', grip: 0.27,
      blades: [{ len: 1.02, wide: 0.052, thick: 0.014, cut: 'single', w: (k) => tip(k, 0.93, 0.8), l: (k) => 0.7, r: (k) => 0.75 + 0.6 * saw(k, 15), N: 150 }], guard: G.horns(0.13, -1), more: (y) => [0.2, 0.4, 0.6].map((h) => P(cyl(0.011, 0.011, 0.034, 10), -0.012, y + h, 0, PI / 2)) },
    { no: 10, id: 'shotel', /* 쇼텔 */ look: 'iron', grip: 0.22,
      blades: [{ len: 1.35, wide: 0.032, thick: 0.013, w: (k) => (1.05 - 0.4 * k) * tip(k, 0.8, 0.9), pts: [[0, 0], [0.02, 0.16], [0.14, 0.36], [0.26, 0.6], [0.24, 0.86], [0.08, 1.04], [-0.14, 1.06]], N: 60 }], guard: G.oval(0.04, 0.8) },
    { no: 14, id: 'great', /* 츠바이헨더 */ look: 'black', grip: 0.46, hold: 0.7,
      blades: [{ len: 1.62, wide: 0.13, thick: 0.03, w: (k) => (1 - 0.1 * sin(k * 3.1)) * tip(k, 0.84, 0.85) }], guard: G.horns(0.24), pommel: knob(0.046), more: (y) => both((s) => P(cone(0.032, 0.12, 6), s * 0.145, y + 0.19, 0, 0, 0, s * -1.2)) },
    { no: 6, id: 'saber', /* 사브르 */ look: 'steel', grip: 0.27,
      blades: [{ len: 1.0, wide: 0.043, thick: 0.012, cut: 'single', w: (k) => (0.86 + 0.32 * k * k) * tip(k, 0.88, 0.7), bend: (k) => -0.17 * k * k }], guard: G.disc() },
    { no: 45, id: 'gale', /* 질풍 레이피어 */ look: 'mirror', grip: 0.21, halo: '#9ff0dc',
      blades: [{ len: 1.24, wide: 0.026, thick: 0.014, cut: 'gem', w: (k) => (1.1 - 0.75 * k) * tip(k, 0.94, 1) }],
      guard: (y) => [P(cyl(0.036, 0.024, 0.04, 14), 0, y), ...both((s) => [0, 1, 2].map((i) => P(plate([[0, -0.014], [0.1, -0.03], [0.21 - i * 0.03, -0.085], [0.11, 0.002], [0, 0.016]], 0.008), s * 0.02, y + 0.014 - i * 0.012, 0, 0, s < 0 ? PI : 0, 0.42 - i * 0.42))).flat()], jewel: ['#5fe0c4', 0.022, true], pommel: (b) => [P(cone(0.02, 0.08, 8), 0, b - 0.03, 0, PI)],
      cloth: (y, b) => C('#2fa08c', ...both((s) => P(tube([[0, b - 0.01], [s * 0.03, b - 0.08], [s * 0.012, b - 0.16], [s * 0.05, b - 0.25]], 0.006, 24), 0, 0, 0, 0, 0, 0, 1, 1, 2.2))) },
    { no: 13, id: 'wave', /* 플랑베르주 */ look: 'steel', grip: 0.32,
      blades: [{ len: 1.2, wide: 0.046, thick: 0.014, w: (k) => (1.05 - 0.3 * k) * tip(k, 0.9, 0.9), bend: (k) => 0.024 * sin(k * 34) * min(1, k * 5) * (1 - k * 0.5), N: 110 }], guard: G.cross(0.16, 0.026), jewel: ['#2f9fc4', 0.024], more: (y) => both((s) => P(cone(0.018, 0.09, 6), s * 0.075, y + 0.09, 0, 0, 0, s * -0.9)) },
    { no: 15, id: 'rings', /* 구환도 */ look: 'brass', grip: 0.26,
      blades: [{ len: 0.98, wide: 0.075, thick: 0.013, cut: 'single', w: (k) => 1, l: (k) => (0.62 + 0.25 * k) * (1 - 0.9 * max(0, k - 0.93) / 0.07), r: (k) => (0.7 + 0.75 * k) * tip(k, 0.8, 0.8) }], guard: G.disc(0.07), pommel: (b) => [P(ring(0.03, 0.008), 0, b - 0.034)],
      more: (y) => Array.from({ length: 7 }, (_, i) => P(ring(0.026, 0.0055), -0.062 - i * 0.0026, y + 0.16 + i * 0.105, 0, 0, 0.5)) },
    { no: 17, id: 'axe', /* 할버드 */ look: 'black', grip: 0.4,
      blades: [{ len: 1.2, wide: 0.048, thick: 0.02, w: (k) => tip(k, 0.9, 0.9), l: () => 0.8, r: () => 0.8 },
        { len: 1, wide: 0.07, thick: 0.016, poly: [[0.02, 0.6], [0.09, 0.6], [0.15, 0.52], [0.2, 0.4], [0.25, 0.52], [0.272, 0.7], [0.25, 0.88], [0.2, 1.0], [0.15, 0.88], [0.09, 0.8], [0.02, 0.8]] }, { len: 0.17, wide: 0.05, thick: 0.016, w: (k) => 1 - 0.95 * k, at: [-0.02, 0.7, 0], rz: PI / 2 + 0.25, N: 8 }], guard: G.oval(0.045, 0.8), pommel: (b) => [P(cone(0.03, 0.08, 6), 0, b - 0.035, 0, PI)] },
    { no: 18, id: 'glaive', /* 월도 */ look: 'mirror', grip: 1.05, shaft: true,
      blades: [{ len: 0.68, wide: 0.058, thick: 0.013, cut: 'single', w: (k) => (0.75 + 0.55 * bump(k, 0.6, 0.3)) * tip(k, 0.78, 0.8), l: (k) => 0.7 + 1.5 * bump(k, 0.34, 0.045), bend: (k) => -0.2 * k * k, N: 80 }], guard: (y) => [P(cyl(0.034, 0.026, 0.05, 14), 0, y), P(cone(0.03, 0.05, 10), 0, y + 0.03)], pommel: (b) => [P(cone(0.022, 0.1, 8), 0, b - 0.04, 0, PI)],
      cloth: (y) => C('#c22b2b', ...Array.from({ length: 9 }, (_, i) => P(cone(0.012, 0.13, 5), cos(i * 0.7) * 0.03, y - 0.085, sin(i * 0.7) * 0.03, 0, 0, 0))) },
    { no: 25, id: 'whip', /* 사복검 */ look: 'moon', grip: 0.24,
      blades: Array.from({ length: 12 }, (_, i) => { const u = (i + 0.5) / 12, x = (q) => 0.13 * sin(q * 6.2) * q; return { len: 0.105, wide: 0.044 - 0.016 * u, thick: 0.012, w: (k) => 0.45 + 0.65 * (1 - k) * min(1, k * 6 + 0.35), at: [x(u - 0.04), 0.03 + (u - 0.04) * 1.2, 0], rz: -Math.atan2(x(u + 0.03) - x(u - 0.03), 0.072), last: i === 11, N: 10 }; }).map((b) => (b.last ? { ...b, len: 0.17, w: (k) => tip(k, 0.12, 0.9) } : b)),
      guard: G.disc(0.05), more: (y) => [P(tube(Array.from({ length: 16 }, (_, i) => [0.13 * sin((i / 15) * 6.2) * (i / 15), y + 0.02 + (i / 15) * 1.2]), 0.006, 60))] },
    { no: 44, id: 'kunai', /* 축지 쿠나이 */ look: 'black', grip: 0.16,
      blades: [{ len: 0.4, wide: 0.056, thick: 0.02, cut: 'gem', w: (k) => (k < 0.1 ? 0.3 : k < 0.3 ? 0.3 + 0.7 * ((k - 0.1) / 0.2) : 1) * tip(k, 0.3, 0.92), N: 40 }], guard: G.none(), more: (y) => [P(cyl(0.022, 0.02, 0.026, 8), 0, y + 0.002)], pommel: (b) => [P(ring(0.04, 0.01), 0, b - 0.042)],
      glow: (y) => C('#7fffd4', P(gem(0.013), 0, y + 0.15, 0.019, 0, 0, 0, 1, 1.7, 0.5), P(gem(0.009), 0, y + 0.2, 0.017, 0, 0, 0, 1, 1.7, 0.5)),
      cloth: (y, b) => [...C('#f1e6c8', P(plate([[-0.028, 0], [0.028, 0], [0.03, -0.17], [-0.026, -0.17]], 0.003), 0.03, b - 0.078, 0.004, 0.1, 0, 0.16)), ...C('#c22b2b', P(box(0.03, 0.007, 0.006), 0.036, b - 0.11, 0.004, 0.1, 0, 0.16), P(box(0.007, 0.075, 0.006), 0.043, b - 0.155, -0.001, 0.1, 0, 0.16), P(box(0.03, 0.007, 0.006), 0.049, b - 0.19, -0.004, 0.1, 0, 0.16))] },
    { no: 16, id: 'cleaver', /* 참마도 */ look: 'iron', grip: 0.42,
      blades: [{ len: 1.42, wide: 0.12, thick: 0.02, cut: 'single', w: (k) => 1, l: (k) => 0.5 - 0.08 * bump(k, 0.55, 0.05) * 2, r: (k) => (1 - 0.72 * exp(-k * 16)) * tip(k, 0.86, 0.62), bend: (k) => 0.02 }], guard: G.none(), pommel: (b) => [P(ring(0.03, 0.01), 0, b - 0.034)],
      more: (y) => [P(box(0.11, 0.05, 0.05), 0.01, y + 0.012), ...[0.14, 0.24, 0.34].map((h) => P(cyl(0.014, 0.014, 0.046, 6), -0.01, y + h, 0, PI / 2))] },
    { no: 47, id: 'arc', /* 테슬라 블레이드 */ look: 'nickel', grip: 0.27, halo: '#6fb8ff',
      blades: [-1, 1].map((s) => ({ len: 1.04, wide: 0.026, thick: 0.013, cut: 'single', flip: s < 0, w: (k) => tip(k, 0.86, 0.8), l: () => 0.6, at: [s * 0.047, 0, 0] })), guard: (y) => [P(box(0.17, 0.05, 0.05), 0, y + 0.01), ...both((s) => P(cyl(0.016, 0.016, 0.09, 10), s * 0.1, y + 0.02))],
      more: (y) => C('#d4714a', ...both((s) => [0.09, 0.115, 0.14, 0.165, 0.19].map((h) => P(ring(0.03, 0.0075), s * 0.047, y + h, 0, PI / 2, 0, 0, 1, 0.75, 1))).flat()), pommel: (b) => [P(cyl(0.03, 0.022, 0.05, 10), 0, b - 0.014)],
      glow: (y) => C('#a8dcff', ...bolt(Array.from({ length: 15 }, (_, i) => [(i % 2 ? 1 : -1) * (0.008 + 0.006 * ((i * 7) % 3)), y + 0.1 + i * 0.062]), 0.0048), ...both((s) => P(ball(0.017), s * 0.1, y + 0.078))) },
    { no: 20, id: 'double', /* 트윈블레이드 */ look: 'black', grip: 0.36,
      blades: [0, 1].map((i) => ({ len: 0.82, wide: 0.044, thick: 0.013, cut: 'single', w: (k) => (0.8 + 0.5 * k) * tip(k, 0.75, 0.8), bend: (k) => -0.14 * k * k, down: !!i })), guard: G.disc(0.05), pommel: (b) => [P(cyl(0.05, 0.05, 0.014, 24), 0, b - 0.018, 0, 0, 0, 0, 1, 1, 0.86)], jewel: ['#ff5a3c', 0.02] },
    { no: 21, id: 'fan', /* 철선 */ look: 'mirror', grip: 0.22,
      blades: [-2, -1, 0, 1, 2].map((i) => ({ len: 0.8 - abs(i) * 0.03, wide: 0.036, thick: 0.007, w: (k) => (0.35 + 0.75 * k) * tip(k, 0.82, 0.8), at: [0, 0, i * 0.006], rz: i * -0.21 })), guard: G.none(),
      more: (y) => [P(cyl(0.032, 0.032, 0.06, 18), 0, y + 0.02, 0, PI / 2), P(ring(0.2, 0.006, 0.95), 0, y + 0.035, 0.02, 0, 0, PI / 2 - 0.475)], cloth: (y, b) => C('#c22b2b', P(cone(0.018, 0.13, 7), 0, b - 0.11), P(ball(0.014), 0, b - 0.045)) },
    { no: 24, id: 'seven', /* 칠지도 */ look: 'gold', grip: 0.2,
      blades: [{ len: 1.0, wide: 0.026, thick: 0.012, w: (k) => (1 - 0.1 * k) * tip(k, 0.88, 0.9) }, ...[0, 1, 2, 3, 4, 5].map((i) => { const s = i % 2 ? 1 : -1; return { len: 0.24, wide: 0.021, thick: 0.01, w: (k) => (0.9 + 0.2 * k) * tip(k, 0.72, 0.9), at: [0, 0.14 + i * 0.112, 0], pts: [[s * 0.008, 0], [s * 0.05, 0.02], [s * 0.088, 0.06], [s * 0.1, 0.14], [s * 0.094, 0.21]] }; })], guard: G.oval(0.036, 0.8) },
    { no: 46, id: 'curse', /* 티르빙 */ look: 'curse', grip: 0.28, halo: '#d0142a',
      blades: [{ len: 1.12, wide: 0.058, thick: 0.015, w: (k) => (0.95 - 0.2 * k) * tip(k, 0.8, 0.85), l: (k) => 0.75 + 0.45 * jag(k, 9, 5), r: (k) => (0.9 + 0.35 * saw(k, 6)) * (1 - 0.55 * bump(k, 0.52, 0.03)), bend: (k) => 0.05 * sin(k * 5.5), N: 120 }],
      guard: (y) => [...C('#e9ddc0', P(ball(0.054), 0, y + 0.022, 0.006, 0, 0, 0, 1, 1.02, 0.85), P(box(0.052, 0.036, 0.05), 0, y - 0.024, 0.012)), ...both((s) => P(tube([[s * 0.04, y + 0.03], [s * 0.11, y + 0.02], [s * 0.15, y + 0.07], [s * 0.12, y + 0.14]], 0.012, 20)))],
      glow: (y) => C('#ff3448', ...both((s) => P(ball(0.0135), s * 0.02, y + 0.022, 0.044)), P(cone(0.006, 0.014, 3), 0, y + 0.001, 0.05)), cloth: (y) => C('#b9ab8c', ...[0.13, 0.165, 0.2].map((h, i) => P(ring(0.05, 0.011), 0.01, y + h, 0, PI / 2 + 0.2 * (i - 1), 0, 0, 1, 0.42, 1))),
      floats: [0, 1, 2].map((i) => ({ geo: new T.SphereGeometry(0.022, 10, 8).scale(1, 1.5, 1), color: '#ff3a4c', lit: true, at: [0, 0.35 + i * 0.26, 0], orbit: [0.14, 1.2 - i * 0.2, i * 2.1] })) },
    { no: 30, id: 'ice', /* 빙검 */ look: 'ice', grip: 0.24, halo: '#7fdcff',
      blades: [{ len: 1.08, wide: 0.05, thick: 0.024, cut: 'gem', w: (k) => (1 - 0.7 * k) * (1 - 0.32 * saw(k, 5)) * tip(k, 0.9, 1), N: 90 }, ...[[-1, 0.1, 0.24], [1, 0.22, 0.22], [-1, 0.36, 0.19], [1, 0.48, 0.16], [-1, 0.62, 0.13]].map(([s, y, len]) => ({ len, wide: 0.017, thick: 0.012, cut: 'gem', w: (k) => 1 - k * 0.97, at: [s * 0.02, y, 0], rz: s * -0.5, N: 8 }))], guard: G.none(),
      more: (y) => both((s) => [P(cone(0.02, 0.16, 5), s * 0.075, y + 0.015, 0, 0, 0, s * -1.35), P(cone(0.014, 0.1, 5), s * 0.045, y - 0.035, 0, 0, 0, s * -2.2)]).flat() },
    { no: 27, id: 'feather', /* 페더 블레이드 */ look: 'feather', grip: 0.2,
      blades: [{ len: 1.0, wide: 0.075, thick: 0.007, w: (k) => (0.35 + 0.75 * sin(pow(k, 0.7) * PI)) * tip(k, 0.86, 0.7), l: (k) => 1 - 0.7 * bump(k, 0.38, 0.018) - 0.6 * bump(k, 0.63, 0.015), r: (k) => 0.72 - 0.5 * bump(k, 0.5, 0.018) - 0.4 * bump(k, 0.74, 0.014), bend: (k) => -0.13 * k * k, N: 130 }],
      guard: (y) => [...both((s) => P(cone(0.02, 0.12, 6), s * 0.05, y + 0.03, 0, 0, 0, s * -1.1, 1, 1, 0.5)), P(tube([[0, y], [-0.012, y + 0.3], [-0.062, y + 0.68], [-0.11, y + 0.93]], 0.007))], pommel: (b) => [P(cone(0.016, 0.07, 8), 0, b - 0.026, 0, PI)] },
    { no: 29, id: 'crystal', /* 크리스탈 소드 */ look: 'crystal', grip: 0.24,
      blades: [{ len: 1.0, wide: 0.055, thick: 0.034, cut: 'gem', w: (k) => (0.8 + 0.2 * min(1, k * 4)) * tip(k, 0.8, 1), N: 10 }, ...[[-0.05, 0.02, 0.42, 0.3], [0.05, 0.05, 0.34, -0.36], [-0.035, 0.3, 0.3, 0.26], [0.04, 0.42, 0.26, -0.28], [0.02, 0, 0.24, -0.7]].map(([x, y, len, rz]) => ({ len, wide: 0.028, thick: 0.02, cut: 'gem', w: (k) => tip(k, 0.7, 1), at: [x, y, 0.004], rz, N: 8 }))], guard: G.none(),
      more: (y) => [P(cyl(0.05, 0.03, 0.04, 6), 0, y)] },
    { no: 31, id: 'lava', /* 레바테인 */ look: 'lava', grip: 0.34, halo: '#ff6a2a',
      blades: [{ len: 1.22, wide: 0.078, thick: 0.022, w: (k) => (1 - 0.25 * k) * tip(k, 0.84, 0.9), l: (k) => 0.72 + 0.5 * jag(k, 15, 3), r: (k) => 0.72 + 0.5 * jag(k, 15, 8), N: 120 }], guard: (y) => both((s) => [P(cone(0.034, 0.17, 6), s * 0.09, y + 0.03, 0, 0, 0, s * -1.15), P(cone(0.02, 0.1, 5), s * 0.05, y + 0.07, 0, 0, 0, s * -0.5)]).flat(), glow: (y) => C('#ff8a2f', P(gem(0.032), 0, y + 0.01, 0.022)) },
    { no: 26, id: 'broken', /* 부러진 검 */ look: 'rust', grip: 0.26,
      blades: [{ len: 0.42, wide: 0.052, thick: 0.015, w: () => 1, l: (k) => (k < 0.72 ? 1 : max(0, 1 - (k - 0.72) / 0.28)), r: (k) => (k < 0.9 ? 1 - 0.25 * bump(k, 0.4, 0.04) : 1 - (k - 0.9) * 6), N: 60 }], guard: G.cross(0.12, 0.018),
      ghost: { color: '#6fe0d2', blades: [{ len: 0.76, wide: 0.052, thick: 0.012, w: (k) => (1 - 0.15 * k) * tip(k, 0.8, 0.8), at: [0, 0.34, 0] }] } },
    { no: 28, id: 'flower', /* 블로섬 소드 */ look: 'leaf', grip: 0.22,
      blades: [{ len: 0.92, wide: 0.05, thick: 0.01, w: (k) => (0.45 + 0.75 * sin(pow(k, 0.8) * PI)) * tip(k, 0.8, 0.9) * (1 - 0.1 * saw(k, 16)), bend: (k) => 0.035 * sin(k * 5), N: 130 }, ...[-1, 1].map((s) => ({ len: 0.2, wide: 0.03, thick: 0.008, w: (k) => sin(pow(k, 0.8) * PI) + 0.05, at: [0, -0.05, 0], rz: s * 1.05 }))], guard: () => [], pommel: (b) => [P(ball(0.02), 0, b - 0.012)],
      cloth: (y) => [...C('#f27aa8', ...Array.from({ length: 7 }, (_, i) => P(ball(0.05), cos((i * PI * 2) / 7) * 0.05, y + 0.006, sin((i * PI * 2) / 7) * 0.05, 0, (-i * PI * 2) / 7, 0.45, 1, 0.22, 0.75))), ...C('#d94b86', ...Array.from({ length: 5 }, (_, i) => P(ball(0.036), cos(i * 1.257 + 0.4) * 0.03, y + 0.032, sin(i * 1.257 + 0.4) * 0.03, 0, -i * 1.257 - 0.4, 0.9, 1, 0.25, 0.75))), ...C('#ffd45c', P(ball(0.02), 0, y + 0.036))] },
    { no: 32, id: 'bone', /* 드래곤본 소드 */ look: 'bone', grip: 0.32,
      blades: [{ len: 1.14, wide: 0.046, thick: 0.03, cut: 'gem', w: (k) => (1 - 0.45 * k) * (0.62 + 0.5 * abs(sin(k * PI * 9))) * tip(k, 0.88, 0.9), N: 120 }, ...[0, 1, 2, 3, 4, 5, 6].flatMap((i) => [-1, 1].map((s) => ({ len: 0.2 - i * 0.015, wide: 0.014, thick: 0.01, cut: 'gem', w: (k) => 1 - 0.95 * k, at: [0, 0.1 + i * 0.122, 0], pts: [[s * 0.01, 0], [s * 0.075, 0.03], [s * 0.1, 0.1], [s * 0.085, 0.16 - i * 0.006]], N: 10 })))],
      guard: (y) => [P(ball(0.052), 0, y + 0.01, 0, 0, 0, 0, 1.1, 0.85, 0.8), ...both((s) => P(tube([[s * 0.03, y + 0.02], [s * 0.1, y + 0.03], [s * 0.15, y + 0.09], [s * 0.145, y + 0.16]], 0.013, 20)))], glow: (y) => C('#ff4a1f', ...both((s) => P(ball(0.011), s * 0.024, y + 0.016, 0.037))) },
    { no: 33, id: 'thunder', /* 뇌전 쿠나이 */ look: 'thunder', grip: 0.15, halo: '#8fc0ff',
      blades: [{ len: 0.56, thick: 0.012, wide: 0.05, poly: [[-0.022, 0], [0.022, 0], [0.078, 0.15], [0.034, 0.16], [0.082, 0.34], [0.034, 0.35], [0.03, 0.56], [-0.05, 0.3], [0, 0.29], [-0.07, 0.12], [-0.022, 0.11]] }], guard: G.none(), more: (y) => [P(cyl(0.024, 0.019, 0.03, 8), 0, y + 0.004)], pommel: (b) => [P(ring(0.036, 0.009), 0, b - 0.038)], jewel: ['#fff27a', 0.018, true] },
    { no: 34, id: 'blood', /* 혈검 */ look: 'blood', grip: 0.26, halo: '#ff2a3c',
      blades: [{ len: 1.06, wide: 0.04, thick: 0.013, w: (k) => (1.05 - 0.35 * k) * tip(k, 0.84, 0.9), bend: (k) => -0.1 * k * k + 0.02 * sin(k * 8), N: 60 }, ...[0.16, 0.3, 0.44, 0.58, 0.72].flatMap((y, i) => [-1, 1].map((s) => ({ len: 0.13 - i * 0.01, wide: 0.014, thick: 0.008, w: (k) => 1 - 0.95 * k, at: [-0.1 * (y / 1.06) ** 2 + s * 0.024, y + (s > 0 ? 0.06 : 0), 0], rz: s * -0.75, N: 8 })))], guard: (y) => both((s) => P(tube([[0, y], [s * 0.07, y - 0.01], [s * 0.13, y + 0.04], [s * 0.12, y + 0.11]], 0.012, 20))), jewel: ['#ff2a3c', 0.024, true] },
    { no: 36, id: 'flying', /* 비검 */ look: 'silver', grip: 0.14,
      blades: [{ len: 0.4, wide: 0.036, thick: 0.011, w: (k) => (k < 0.1 ? 0.45 : 1) * (0.8 + 0.25 * sin(k * 3.2)) * tip(k, 0.5, 0.95), N: 50 }], guard: G.none(), more: (y) => [P(cyl(0.022, 0.018, 0.03, 10), 0, y + 0.004)], pommel: (b) => [P(ring(0.036, 0.009), 0, b - 0.038)], jewel: ['#7fe0b0', 0.014, true],
      floats: [-3, -2, -1, 1, 2, 3].map((i) => ({ blade: { len: 0.36, wide: 0.028, thick: 0.009, w: (k) => (k < 0.3 ? 0.3 : 1.05) * tip(k, 0.55, 0.95), N: 40 }, at: [i * 0.105, 0.34 - abs(i) * 0.1, -0.02], rz: i * -0.17, bob: [0.022, 1.5, i] })) },
    { no: 37, id: 'moon', /* 월광검 */ look: 'moon', grip: 0.26, halo: '#a9bcff',
      blades: [{ len: 1.12, wide: 0.034, thick: 0.012, w: (k) => (0.75 + 0.35 * sin(k * PI)) * tip(k, 0.8, 0.95) }], guard: (y) => [P(plate(moon(0.15, 0.55, 0.055), 0.016), 0, y + 0.13), P(gem(0.022), 0, y + 0.02, 0.016)], pommel: (b) => [P(plate(moon(0.036, 0.6, 0.02), 0.01), 0, b - 0.03, 0, 0, 0, PI)] },
    { no: 38, id: 'sun', /* 태양검 */ look: 'sun', grip: 0.3, halo: '#ffc93d',
      blades: [{ len: 1.2, wide: 0.06, thick: 0.017, w: (k) => (1.05 - 0.35 * k) * tip(k, 0.85, 0.9) * (1 + 0.1 * sin(k * 40)), N: 100 }], guard: (y) => [P(plate(star(12, 0.16, 0.085), 0.016), 0, y + 0.05), P(ring(0.075, 0.01), 0, y + 0.05, 0.014)], glow: (y) => C('#ffe27a', P(cyl(0.062, 0.062, 0.036, 26), 0, y + 0.05, 0, PI / 2)) },
    { no: 35, id: 'meteor', /* 메테오 소드 */ look: 'meteor', grip: 0.3, halo: '#b45cff',
      blades: [[0.02, 0.17, 0.062], [0.215, 0.19, 0.078], [0.43, 0.2, 0.07], [0.655, 0.18, 0.058], [0.86, 0.26, 0.05]].map(([y, len, wide], i) => ({ len, wide, thick: 0.03, cut: 'gem', w: (k) => (i === 4 ? 1.1 - k : 0.55 + 0.5 * sin(k * PI)), l: (k) => 0.7 + 0.5 * jag(k, 4, i), r: (k) => 0.7 + 0.5 * jag(k, 4, i + 9), at: [(i % 2 ? 1 : -1) * 0.01, y, 0], N: 12 })),
      guard: (y) => [P(new T.IcosahedronGeometry(0.05, 0), 0, y, 0, 0.4, 0, 0.3, 1.5, 0.7, 0.9)], floats: [0, 1, 2, 3].map((i) => ({ geo: new T.IcosahedronGeometry(0.018 + (i % 2) * 0.008, 0), color: '#6a6376', at: [0, 0.3 + i * 0.2, 0], orbit: [0.13, 0.9 + i * 0.12, i * 1.7] })) },
    { no: 41, id: 'light', /* 광검 */ look: 'light', grip: 0.3, mist: 0.03, halo: '#8ff2ff',
      blades: [{ len: 1.12, wide: 0.026, thick: 0.026, cut: 'round', w: dome(0.977), t: dome(0.977), step: (u) => (u < 0.5 ? u * 2 * 0.977 : 0.977 + 0.023 * sin((u - 0.5) * PI)), N: 28 }], guard: (y) => [P(cyl(0.036, 0.028, 0.06, 18), 0, y), P(ring(0.034, 0.006), 0, y + 0.028, 0, PI / 2), ...both((s) => P(box(0.012, 0.1, 0.02), s * 0.034, y - 0.02))], pommel: (b) => [P(cyl(0.024, 0.02, 0.04, 14), 0, b - 0.012)] },
    { no: 42, id: 'heaven', /* 천검 */ look: 'heaven', grip: 0.4, halo: '#ffe9ac',
      blades: [{ len: 1.62, wide: 0.1, thick: 0.02, w: (k) => (0.72 + 0.28 * bump(k, 0.08, 0.1) + 0.2 * k) * tip(k, 0.78, 0.95), N: 60 }], pommel: knob(0.036),
      guard: (y) => [P(box(0.12, 0.05, 0.05), 0, y), ...both((s) => [0, 1, 2, 3].map((i) => P(plate([[0, -0.016], [0.2 - i * 0.026, 0.02], [0.26 - i * 0.03, 0.075], [0.12, 0.045], [0, 0.022]], 0.012), s * 0.03, y + 0.012, 0, 0, s < 0 ? PI : 0, 0.1 + i * 0.3))).flat()],
      glow: (y) => C('#fff0b8', P(gem(0.036), 0, y, 0.026), P(ring(0.17, 0.006), 0, y + 0.03, -0.05)) },
    { no: 39, id: 'star', /* 칠성검 */ look: 'star', grip: 0.27, halo: '#9fb4ff',
      blades: [{ len: 1.22, wide: 0.046, thick: 0.013, w: (k) => (0.6 + 0.6 * bump(k, 0.16, 0.12) + 0.35 * k) * tip(k, 0.66, 1), N: 60 }], guard: (y) => [P(plate(star(4, 0.13, 0.035), 0.016), 0, y + 0.01)], glow: (y) => C('#fff6c8', P(plate(star(5, 0.045, 0.019), 0.012), 0, y + 0.012, 0.018)), pommel: (b) => [P(gem(0.03), 0, b - 0.022)],
      floats: [0, 1, 2, 3, 4, 5].map((i) => ({ geo: gem(0.012 + (i % 3) * 0.004), color: '#fff3c4', lit: true, at: [0, 0.25 + i * 0.17, 0], orbit: [0.11 + (i % 2) * 0.05, i % 2 ? 1.1 : -0.8, i * 1.3] })) },
    { no: 40, id: 'void', /* 보이드 블레이드 */ look: 'void', grip: 0.3, halo: '#8a4cff',
      blades: [-1, 1].map((s) => ({ len: 1.18, wide: 0.036, thick: 0.014, cut: 'single', flip: s < 0, w: (k) => (0.9 + 0.3 * k) * tip(k, 0.78, 0.8), l: () => 0.6, pts: [[s * 0.028, 0], [s * 0.06, 0.2], [s * 0.066, 0.55], [s * 0.052, 0.9], [s * 0.018, 1.17]], N: 50 })), guard: (y) => both((s) => P(tube([[0, y], [s * 0.08, y + 0.005], [s * 0.15, y - 0.03], [s * 0.17, y - 0.1]], 0.014, 20))),
      glow: (y) => C('#b98aff', P(cyl(0.002, 0.005, 0.95, 6), 0, y + 0.52)), floats: [0, 1, 2].map((i) => ({ geo: ball(0.017 - i * 0.003), color: '#d7b5ff', lit: true, at: [0, 0.36 + i * 0.24, 0], bob: [0.05, 1.3, i * 2] })) },
  ];
  for (const f of LIST) { f.len = f.blades[0].len; f.thick = max(...f.blades.map((b) => b.thick)); f.wide = f.blades[0].wide; f.reach = max(...[...f.blades, ...(f.ghost?.blades || [])].map((b) => b.len * Math.cos(b.rz || 0) + (b.at ? b.at[1] : 0))); } // reach: 여러 조각으로 된 날의 끝까지 잰 길이

  return { LOOKS, LIST, FORM: Object.fromEntries(LIST.map((f) => [f.id, f])) };
})();
