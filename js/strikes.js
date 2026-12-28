// 검마다 다른 공격: 어떤 동작으로 휘두르고, 몇 초에 어디에 있는 것이 맞고, 무엇이 보이는가. 데미지와 범위의 숫자는 logic.js, 그림은 spells.js, 손의 움직임은 main.js가 맡는다.
window.Strikes = (function () {
  'use strict';
  const T = THREE, L = Logic, { sin, cos, PI, min, max, hypot, atan2, abs } = Math, { rnd, unit, smooth } = Spells;

  // g: main.js가 넘겨주는 것. deal(h, i, {farm, foe}, o)가 i번째 데미지를 넣는다. after(초, 할 일), foeUp(): 도전용이 서 있는가, held(): 손에 든 검의 모델
  function create({ world, fx, spells, crowd, Snd, player, deal, after, foeUp, held, miss, touchy, blend, settle }) {
    const P = player.P, V = (x, y, z) => new T.Vector3(x, y, z), camera = world.camera, FEW = touchy ? 10 : 24; // FEW: 맞은 것마다 그리는 그림은 가까운 것부터 이만큼만
    const snap = () => ({ x: P.x, z: P.z, yaw: P.yaw }), ahead = (at, d, side = 0) => ({ x: at.x - sin(at.yaw) * d + cos(at.yaw) * side, z: at.z - cos(at.yaw) * d - sin(at.yaw) * side, yaw: at.yaw });
    const heart = (at, a) => (a.type === 'arc' && a.at ? ahead(at, a.at) : at); // 부채꼴과 둥근 범위의 가운데
    const FOE = { x: 0, z: 0, foe: true }, far = (a, b) => hypot(a.x - b.x, a.z - b.z), chest = (d, y = 1.3) => V(d.x, d.foe ? y * 1.2 : y, d.z);
    const mark = (d) => V(d.x, Crowd.aimAt(Crowd.gaze(P, player.EYE), d.x, d.z, d.foe ? 1.22 : crowd.size).y, d.z); // 시선이 닿은 높이
    const local = (at, x, z) => { const dx = x - at.x, dz = z - at.z, s = sin(at.yaw), c = cos(at.yaw); return [-s * dx - c * dz, c * dx - s * dz]; }; // [앞으로, 오른쪽으로]
    const muzzle = (y = -0.18, side = 0.2, fwd = 0.8) => V(side, y, -fwd).applyMatrix4(camera.matrixWorld); // 손 언저리

    // ── 누가 맞는가 ──
    const near = (at) => (a, b) => far(a, at) - far(b, at);
    const alive = (l) => l.filter(crowd.standing), both = (t) => (t.foe ? [FOE, ...t.farm] : t.farm);
    function targets(a, at = P) {
      const t = { farm: crowd.pick(a, at), foe: foeUp() && L.inArea(a, at, 0, 0) }; if (!a.n) return t;
      const l = both(t).sort(near(at)).slice(0, a.n); return { farm: l.filter((d) => !d.foe), foe: l.includes(FOE) }; // 가까운 몇만
    }
    const around = (c, r) => ({ farm: crowd.all().filter((d) => crowd.standing(d) && far(d, c) <= r + 0.3), foe: foeUp() && far(FOE, c) <= r + 0.3 });
    const nearAny = (cs, r) => ({ farm: crowd.all().filter((d) => crowd.standing(d) && cs.some((c) => far(d, c) <= r + 0.3)), foe: foeUp() && cs.some((c) => far(FOE, c) <= r + 0.3) });
    // 가리킨 곳: 시선에 가장 가까운 허수아비. 없으면 바라보는 땅
    function pointed(a) {
      const at = snap(), t = both({ farm: crowd.pick(a, at), foe: foeUp() && L.inArea(a, at, 0, 0) }), off = (d) => { const [f, s] = local(at, d.x, d.z); return abs(atan2(s, f)) * 6 + far(d, at) * 0.12; };
      if (t.length) return t.reduce((b, d) => (off(d) < off(b) ? d : b)); const { d } = player.ray(), r = min(a.r, d.y < -0.05 ? (player.EYE / -d.y) * hypot(d.x, d.z) : a.r); return { ...ahead(at, max(2.5, r)), empty: true };
    }

    // ── 언제 맞는가 ──
    const cue = (h, t, fn) => h.on.push([t, fn]); // 휘두르기 시작하고 t초 뒤에. 공격 속도를 따른다
    function later(h, t, fn) { h.open++; after(t * h.k, () => { h.open--; fn(); }); } // 지금부터 t초 뒤에. h.open이 남아 있는 동안은 도전용이 회복하지 않는다
    const whoosh = (h, t, kind = h.sound) => cue(h, max(0, t), () => Snd.swing(kind || h.id)); // 휘두르는 소리. 칼빛은 main.js가 칼날이 지나간 자리에 그린다
    // 칼날보다 멀리 닿는 검의 휩쓴 자리. 칼이 앞을 지나는 순간(t)에 가운데를 지나도록 칼과 함께 돈다. D: 칼이 훑는 시간(초)
    const sweep = (h, t, D, s, deg = h.mv.area.deg) => cue(h, max(0, t - D / 2), () => spells.arc(heart(snap(), h.mv.area), h.mv.area.r, deg, h.color, { dir: s, swing: D * h.k }));
    // 찌르기: 칼끝에서 앞으로 곧게 뻗는 빛줄기
    const stab = (h, w = 0.9) => spells.lunge(snap(), h.mv.area.r, w, h.color); // 찌른 자리에 이는 바람
    // 범위 안의 모두를 i번째 데미지로 벤다. 맞은 것을 돌려준다
    function blow(h, i, o, area = h.mv.area, at = h.at) { const t = targets(area, at); if (t.farm.length || t.foe) return { ...t, r: deal(h, i, t, o) }; return t; }
    const first = (h, fn) => cue(h, h.mv.hit, () => { h.at = snap(); fn(h.at); });
    const single = (h, o) => { const t = blow(h, h.turn || 0, o); if (!t.farm.length && !t.foe) miss(); return t; };
    // 앞으로 나아가며 닿는 것을 한 번씩 벤다. inside(x, z, k): 지금 닿는 자리인가, again: 닿은 뒤에 더 베는 횟수
    function carry(h, i, dur, inside, { again = 0, gap = 0.15, step, kind, end, o } = {}) {
      const seen = new Set(); let foe = false, holding = true; h.open++; const free = () => { if (holding) { holding = false; h.open--; } };
      const body = (k, m, dt, t) => {
        step?.(k, m, dt, t); const farm = crowd.all().filter((d) => crowd.standing(d) && !seen.has(d) && inside(d.x, d.z, k)), hit = !foe && foeUp() && inside(0, 0, k); if (!farm.length && !hit) return;
        farm.forEach((d) => seen.add(d)); foe ||= hit; deal(h, i, { farm, foe: hit }, o); for (let n = 1; n <= again; n++) later(h, gap * n, () => deal(h, i, { farm: alive(farm), foe: hit && foeUp() }, o)); if (hit) free();
      };
      return spells.show(kind || 'none', dur, body, () => { free(); end?.(); }, kind ? undefined : () => new T.Object3D());
    }
    const heavy = (at, k, r = 0) => { fx.shake(k); Snd.boom(k * 1.6); fx.smoke(V(at.x, 0.1, at.z), touchy ? 8 : 16, '#d9bd92', 2 + r * 0.5, 0.5 + r * 0.05); };
    // 손에서 검을 놓고, 새 검을 꺼내 든다
    const letGo = (h) => { const s = held(); if (s) s.visible = false; h.gone = true; };
    // 던진 검이 b에 꽂힌다
    const toss = (h, id, b, speed, scale, end, o) => { const a = muzzle(0.02, 0.24, 0.6), dur = max(0.06, a.distanceTo(b) / speed); h.open++; spells.missile(id, a, b, dur, scale, o, () => { h.open--; end(); }); };

    // ── 여러 검이 함께 쓰는 공격 ──
    // 옆으로 한 번 크게 벤다. 휩쓴 자리에 이 검의 범위가 그대로 보인다. plain: 칼날이 지나간 자취만 남는다
    const cleave = (h, o = {}) => { const s = h.back ? -1 : 1; whoosh(h, h.mv.hit - 0.07, o.sound); if (!o.plain) sweep(h, h.mv.hit, min(0.3, h.mv.hit * 0.9), s); first(h, (at) => { h.got = single(h, o); o.then?.(at, h.got); }); };
    // 여러 번 이어 벤다. D: 한 번 훑는 시간. 주면 휩쓴 자리가 보인다. same: 좌우로 오가지 않고 같은 쪽으로 돈다
    const flurry = (h, { sound, each, D = 0, same, cut } = {}) => { const n = h.beats; for (let i = 0; i < n; i++) { const t = h.mv.hit + i * h.mv.step, s = i % 2 && !same ? -1 : 1; whoosh(h, t - 0.06, sound); if (D) sweep(h, t, D, s); cue(h, t, () => { if (!i) h.at = snap(); const g = h.mv.hits.length > 1 ? i : 0, a = h.mv.area; h.way = s; each?.(i, h.at, s); const t = blow(h, g, { way: s, cut }); if (!i && !t.farm.length && !t.foe) miss(); }); } };

    // 전기 한 줄기
    const zap = (h, a, b) => { spells.bolt(a, b, h.color, { wide: 0.1, jag: 0.28 }); fx.sparks(b, 5, '#cfeaff', 3); };
    // 이리저리 옮겨 다니는 공격에서 다음에 갈 곳: 아직 가지 않은 것, 없으면 방금 있던 것이 아닌 것, 그것도 없으면 그 자리
    const hop = (from, seen, r) => { const l = crowd.list.filter((d) => crowd.standing(d) && far(d, from) <= r + 0.3).sort(near(from)); return l.find((d) => d !== from && !seen.has(d)) || l.find((d) => d !== from) || (crowd.standing(from) ? from : null); };

    let petals = null; const scars = []; // 지금 도는 꽃잎, 나아가고 있는 검흔들
    // ── 검마다 ── move: 손의 움직임(main.js의 MOVE), cut: 썰리는 모양(crowd.js의 CUTS), hue: 칼빛, sound: 휘두르는 소리, weigh: 화면이 울리는 정도, run: 공격
    const PLAN = {
      wood: { move: 'chop', cut: 'split', hue: '#ffe2ae', sound: 'long', weigh: 0.7, run(h) { whoosh(h, h.mv.hit - 0.07); first(h, () => single(h)); } },
      dagger: { move: 'slash', weigh: 0.6, run(h) { whoosh(h, h.mv.hit - 0.06); first(h, () => single(h)); } },
      // 공격할 때마다 찌르기와 베기를 번갈아 한다. h.turn: 몇 번째 차례인가
      gladius: { move: 'jab', moves: ['jab', 'wide'], cut: 'flat', hue: '#ffd9a0', run(h) {
        if (h.turn) { whoosh(h, h.mv.hit - 0.06, 'long'); return first(h, () => single(h)); }
        whoosh(h, h.mv.hit - 0.07, 'rapier'); first(h, () => { stab(h, 0.7); const t = single(h); if (t.farm[0] || t.foe) fx.pierce(chest(t.farm[0] || FOE), 0.9); }); } },
      long: { move: 'slash', run(h) { whoosh(h, h.mv.hit - 0.06); first(h, () => single(h)); } },
      throwing: { move: 'throw', cut: 'flat', hue: '#ffb0a0', weigh: 0.6, run(h) {
        cue(h, h.mv.hit, () => {
          h.at = snap(); letGo(h); Snd.fling(); const { d } = player.ray(), from = muzzle(-0.02, 0.08, 0.7); let out = h.mv.area.n, hits = 0;
          for (let i = 0; i < h.mv.area.n; i++) dart(h, from, atan2(-d.x, -d.z) - (i - 1) * 0.17, Math.asin(d.y), (o) => { if (o) hits++; if (!--out && !hits) miss(); });
        }); } },
      ring: { move: 'chop', cut: 'split', sound: 'saber', run(h) { whoosh(h, h.mv.hit - 0.08); first(h, (at) => { const { r } = h.mv.area; spells.slit(at, r, 0.62, h.color); fx.shake(0.12); single(h); for (let i = 0; i < 7; i++) after(i * 0.022, () => { for (const s of [-1, 1]) { const c = ahead(at, 1.2 + (i / 6) * (r - 1.4), s * rnd(0.12, 0.4)); fx.smoke(V(c.x, 0.06, c.z), 1, '#d9bd92', 0.9, 0.26); fx.sparks(V(c.x, 0.06, c.z), 2, '#ffe6b8', 1.6, { up: 1.2, size: 0.7, life: 0.7 }); } }); }); } }, // 칼끝이 그은 금이 앞으로 달려 나가고 양옆으로 흙먼지가 인다
      rapier: { move: 'thrust', cut: 'flat', weigh: 0.75, run(h) { whoosh(h, h.mv.hit - 0.07); first(h, () => { stab(h); for (const d of both(single(h)).slice(0, 1)) fx.pierce(mark(d), 1.3); }); } },
      twin: { move: 'cross', hue: '#ffe9c4', sound: 'dagger', cut: 'level', run(h) { flurry(h, { cut: h.back ? 'rise' : 'level' }); } },
      scimitar: { move: 'wide', cut: 'flat', hue: '#ffd76a', sound: 'saber', run(h) { cleave(h, { plain: true }); } },
      saw: { move: 'saw', cut: 'flat', hue: '#ffc08a', run(h) {
        const n = h.mv.hits[0].n; let got = false; whoosh(h, h.mv.hit - 0.06, 'long'); for (let i = 0; i < n; i++) cue(h, h.mv.hit + i * h.mv.step, () => { h.at = snap(); stab(h, i ? 0.9 : 1.3); Snd.grind(); const t = blow(h, 0, { way: i % 2 ? -1 : 1 }); for (const d of both(t).slice(0, 6)) fx.sparks(chest(d), 9, '#ffb35c', 4); got ||= t.farm.length > 0 || t.foe; if (i === n - 1 && !got) miss(); }); } }, // 밀어 넣을 때마다 그때 서서 보는 쪽으로 새로 잰다
      shotel: { move: 'wide', cut: 'flat', sound: 'long', run(h) { cleave(h, { plain: true }); } },
      great: { move: 'slam', cut: 'split', sound: 'great', weigh: 1.7, run(h) { cue(h, h.mv.hit - 0.27, () => Snd.swing('great')); first(h, (at) => { const c = ahead(at, h.mv.area.at); heavy(c, 0.4); spells.wave(c, h.mv.area.r, h.color, 0.45); single(h, { leg: { from: c, direct: (d) => { const [f, s] = local(at, d.x, d.z); return f > 0 && f < 3.4 && abs(s) < 0.6; } } }); }); } }, // 칼날에 바로 맞은 것은 세로로 갈라지고, 충격파에 맞은 것은 다리가 썰려 넘어진다
      saber: { move: 'saber', cut: 'cross' }, // 연속 베기는 main.js의 saberCut이 맡는다
      gale: { move: 'thrust', cut: 'flat', sound: 'rapier', hue: '#9ff0dc', run(h) { // 순식간에 앞으로 빠져나간다. 빠져나간 직후, 떠난 자리와 닿은 자리 사이에 있던 것이 가까운 것부터 하나씩 맞는다. 앞이 막히면 한 걸음 앞에서 멈춘다
        whoosh(h, h.mv.hit - 0.07); first(h, (at) => {
          const { r, w } = h.mv.area, y = P.y, dx = -sin(at.yaw) * 0.25, dz = -cos(at.yaw) * 0.25; let gone = 0; for (let i = 0; i < r * 4; i++) gone += player.slide(dx, dz);
          const back = gone < r - 0.3 ? min(gone, 1.1) : 0, to = { x: P.x - dx * 4 * back, z: P.z - dz * 4 * back }; Object.assign(P, { x: at.x, z: at.z, y }); Snd.wind(); Snd.blink(); // 어디까지 가는지 먼저 재고, 떠나기 전에 누가 맞는지 정한다
          spells.lunge(at, r + 1, w, h.color, { dur: 0.45 }); spells.lunge(at, r + 1, w * 0.5, '#e8fff9', { dur: 0.35 }); for (let i = 0; i < 12; i++) fx.sparks(ahead3(at, rnd(0.5, gone + 0.5), rnd(-1, 1), rnd(0.6, 1.8)), 3, '#aef5e4', 1.5);
          const l = both(targets({ ...h.mv.area, r: min(r, gone + 1) }, at)).sort(near(at)), gap = min(0.06, 0.6 / l.length); if (!l.length) miss();
          const was = touchy && settle(); player.stop(); player.warp(to.x, to.z); blend(0.14);
          l.forEach((d, i) => later(h, 0.1 + i * gap, () => {
            if (d.foe ? !foeUp() : !crowd.standing(d)) return; const me = snap(), behind = local(me, d.x, d.z)[0] < 0.6, s = i % 2 ? 1 : -1; // 등 뒤에서 썰리는 것은 숫자를 눈앞에 띄우고, 부스러기와 동전이 양옆으로 스쳐 날아온다
            const spot = behind && ((u, y) => ahead3(me, 2.6, s * (0.55 + 0.4 * (i % 3)) + u * 0.8, y - 0.1 + 0.12 * (i % 4)));
            deal(h, 0, { farm: d.foe ? [] : [d], foe: !!d.foe }, { way: s, up: i, spot }); if (behind) { const v = ahead3(me, 0.9, s * 1.1, 1.3); fx.chip(v, 12, crowd.kind.chip, 2.4, { x: 0, y: 0.6 }); fx.coin(v, 4, 1); }
          })); if (was) after(0.35, was); }); } },
      wave: { move: 'spin', cut: 'flat', sound: 'long', run(h) { whoosh(h, h.mv.hit - 0.1); sweep(h, h.mv.hit, 0.24, 1); first(h, () => single(h)); } },
      rings: { move: 'wides', cut: 'flat', hue: '#ffd98a', sound: 'great', weigh: 1.3, run(h) { flurry(h, { D: 0.22, each: () => Snd.rattle() }); } },
      axe: { move: 'slam', cut: 'split', sound: 'great', weigh: 1.6, big: 1.2, hue: '#ffc9a0', run(h) { cue(h, h.mv.hit - 0.27, () => Snd.swing('great')); first(h, (at) => { heavy(ahead(at, 2), 0.42); spells.crack(at, h.mv.area.r, h.mv.area.w, '#6a4a30'); spells.slit(at, h.mv.area.r, 0.9, h.color); for (let i = 1; i < 6; i++) after(i * 0.03, () => { const c = ahead(at, i * 1.3); fx.smoke(V(c.x, 0.1, c.z), 3, '#d9bd92', 1.4, 0.5); fx.chip(V(c.x, 0.2, c.z), 6, '#8a6a48', 2, { x: 0, y: 1 }); }); single(h); }); } },
      glaive: { move: 'wide', cut: 'flat', sound: 'great', weigh: 1.2, run(h) { cleave(h); } },
      whip: { move: 'wides', cut: 'flat', hue: '#b9c8ff', sound: 'saber', run(h) {
        const R = h.mv.area.r, H = (h.mv.area.deg * PI) / 360; cue(h, h.mv.hit - 0.14, () => { const at = (h.at = snap()), F = h.mv.area.at; letGo(h);
          spells.show('whip', h.mv.step + 0.36, (k, o, dt, t) => { const u = t / (h.mv.step + 0.36), out = smooth(unit(u * 4)) * smooth(unit((1 - u) * 5)), N = o.children.length; o.children.forEach((m, i) => { const s = (i + 1) / N, w = unit(u * 1.12 - 0.16 * s), a = (w < 0.5 ? 1 - smooth(unit(w * 2.3)) * 2 : -1 + smooth(unit((w - 0.5) * 2.2)) * 2) * H, r = 0.7 + (R - 0.7) * s * out, a2 = a + 0.05; const c = ahead(P, F * unit(r / 2)); m.position.set(c.x + sin(a - at.yaw) * r, 1.15 + sin(s * 7 + t * 24) * 0.07 * s, c.z - cos(a - at.yaw) * r); m.rotation.y = -(a2 - at.yaw) + PI * 0.12; m.scale.setScalar(1.35 - 0.5 * s); }); }, () => { const s = held(); if (s) s.visible = true; }); });
        flurry(h, { D: 0.24 }); } },
      kunai: { move: 'throw', cut: 'flat', hue: '#7fffd4', sound: 'saber', run(h) {
        cue(h, h.mv.hit, () => {
          h.at = snap(); const d = pointed(h.mv.area), at = h.at, to = d.empty ? chest(d, 0.15) : mark(d); letGo(h); Snd.fling(); h.stuck = true; player.stop();
          toss(h, 'kunai', to, 42, 1.5, () => {
            Snd.stick(); if (!d.empty && (d.foe ? foeUp() : crowd.standing(d))) deal(h, 0, { farm: d.foe ? [] : [d], foe: !!d.foe }, { at: to });
            later(h, 0.13, () => { const was = touchy && settle(), from = V(P.x, 1.1, P.z), yaw = atan2(at.x - d.x, at.z - d.z), c = far(at, d) < 0.5 ? at : { x: d.x + sin(yaw) * 0.95, z: d.z + cos(yaw) * 0.95 }; Snd.blink(); fx.sparks(from, 40, h.color, 3.4); player.warp(c.x, c.z); blend(0.13); h.stuck = false; h.at = snap(); fx.sparks(V(P.x, 1.1, P.z), 40, h.color, 3.4); spells.streak(from, V(P.x, 1.1, P.z), 0.14, h.color, { wide: 0.22, tail: 9 });
              spells.arc(h.at, h.mv.area.blast, 360, h.color, { dur: 0.32 }); spells.wave(h.at, h.mv.area.blast, h.color, 0.4); Snd.swing('saber'); const t = around(d, h.mv.area.blast); if (t.farm.length || t.foe) deal(h, 1, t); if (was) after(0.35, was); });
          }, { spin: 14 });
        }); } },
      cleaver: { move: 'wide', cut: 'flat', sound: 'great', weigh: 1.7, run(h) { cleave(h, { then: (at) => heavy(ahead(at, 1.5), 0.18) }); } },
      arc: { move: 'wide', cut: 'flat', hue: '#8fd0ff', sound: 'saber', run(h) { cleave(h, { then(at, t) {
        let from = t.farm[0]; if (!from && !t.foe) return; const seen = new Set([from]); Snd.zap();
        for (let i = 0; i < h.mv.hits[1].n; i++) later(h, h.mv.step * (i + 1), () => { // 도전용이 처음 벤 것에 들었으면 전기가 거기에도 모두 흐른다
          const foe = t.foe && foeUp(), to = from && hop(from, seen, h.mv.far); if (!to && !foe) return; if (to) { if (seen.size > crowd.alive) seen.clear(); zap(h, chest(from), to === from ? chest(to, 0.4) : chest(to)); seen.add(to); from = to; }
          if (foe) zap(h, to ? chest(to) : muzzle(-0.1, 0.1, 1), chest(FOE, rnd(0.7, 1.6))); if (i % 2 === 0) Snd.zap(0.5); deal(h, 1, { farm: to ? [to] : [], foe }, { light: true }); }); } }); } },
      double: { move: 'mill', cut: 'flat', sound: 'saber', run(h) { flurry(h, { D: h.mv.step * 0.8, same: true }); } },
      fan: { move: 'wide', cut: 'flat', hue: '#dff3ff', sound: 'great', run(h) { cleave(h, { then(me) { const a = h.mv.area, at = heart(me, a); Snd.wind(); spells.wind(at, a.r, a.deg, '#cfeadf', 0.5); later(h, 0.08, () => carry(h, 1, 0.3, (x, z, k) => { const [f, s] = local(at, x, z); return hypot(f, s) <= a.r * k + 0.3 && L.inArea(a, me, x, z); }, { step: (k) => { const q = ahead(at, a.r * k * rnd(0.6, 1), a.r * k * rnd(-0.7, 0.7)); fx.smoke(V(q.x, 0.2, q.z), 1, '#e6e0c4', 1.2, 0.4); } })); } }); } },
      seven: { move: 'thrust', cut: 'flat', hue: '#ffd45a', sound: 'rapier', run(h) { whoosh(h, h.mv.hit - 0.07); first(h, (me) => {
        const a = h.mv.area, at = heart(me, a), w = (a.deg * PI) / 180 / (a.rays - 1); Snd.chime(3); for (let i = 0; i < a.rays; i++) { const r = { ...at, yaw: at.yaw + (i - (a.rays - 1) / 2) * w }; spells.slit(r, a.r, 0.4, h.color, 0.42); blade(r, a.r, 1.05, 0.34, h.color); }
        carry(h, 0, 0.24, (x, z, k) => { const [f, s] = local(at, x, z), r = hypot(f, s), an = atan2(s, f), n = Math.round(an / w); return r <= a.r * k + 0.5 && r <= a.r + 0.3 && abs(n) <= (a.rays - 1) / 2 && (r < 1.2 + a.at ? f > -a.at && abs(s) < 1.2 || abs(an) <= (a.deg * PI) / 360 && r < 1.2 : abs(sin(an - n * w)) * r <= 1.15); }); }); } },
      curse: { move: 'wide', cut: 'flat', hue: '#4dff9a', sound: 'long', run(h) { cleave(h, { then(at, t) {
        if (!t.r) return; let left = h.mv.hits[1].n; const aimed = new Set(), S = t.r.hits.map((x, i) => ({ d: t.farm[i], over: x.kill ? x.over : 0 })).filter((x) => x.over > 0).sort((a, b) => b.over - a.over);
        const fly = (from, over) => { if (left <= 0 || over <= 0) return; const to = crowd.list.filter((d) => crowd.standing(d) && !aimed.has(d) && far(d, from) <= h.mv.far + 0.3).sort(near(from))[0], a = chest(from, 1.4); if (!to) { spells.show('ghost', 0.5, (k, o) => { o.position.set(from.x, 1.4 + k * 1.6, from.z); o.scale.setScalar(1 - k); }); return; }
          left--; aimed.add(to); const b = chest(to, 1.4), mid = a.clone().add(b).multiplyScalar(0.5).setY(2.3 + rnd(0, 0.5)), yaw = atan2(a.x - b.x, a.z - b.z); h.open++; Snd.ghost();
          spells.show('ghost', 0.2 + far(from, to) * 0.022, (k, o, dt) => { o.position.set(0, 0, 0).addScaledVector(a, (1 - k) ** 2).addScaledVector(mid, 2 * k * (1 - k)).addScaledVector(b, k * k); o.rotation.set((0.5 - k) * 0.9, yaw, 0); o.scale.setScalar(1.15 + 0.25 * sin(k * 9)); if (dt) fx.sparks(o.position, 1, '#5dffa8', 0.6, { g: -1, size: 1.4 }); }, () => { h.open--; aimed.delete(to); if (!crowd.standing(to)) return fly(to, over); const r = deal(h, 1, { farm: [to], foe: false }, { raw: over, light: true }); fx.sparks(b, 14, '#5dffa8', 2.4); if (r.hits[0].kill) fly(to, r.hits[0].over); }); };
        S.slice(0, left).forEach((x, i) => later(h, 0.08 + i * 0.03, () => fly(x.d, x.over))); } }); } },
      ice: { move: 'wide', cut: 'flat', hue: '#a9ecff', sound: 'saber', run(h) { cleave(h, { then(at, t) {
        const got = both(t).map((d) => ({ x: d.x, z: d.z })); if (!got.length) return; Snd.freeze(); got.slice(0, FEW).forEach((d) => { spells.burst(d.x, d.z, 7, { h: 1.7, r: 0.24, color: Spells.pick(['#bff2ff', '#8fdcff', '#e6fbff']), spread: 0.34, leans: [0.05, 0.4], rise: 0.12, life: h.mv.step * h.k }); });
        later(h, h.mv.step, () => { Snd.shatter(); fx.shake(0.3); got.slice(0, FEW).forEach((d) => { spells.wave(d, h.mv.far, '#9fe8ff', 0.35); fx.chip(V(d.x, 1, d.z), touchy ? 5 : 12, '#c9f4ff', 3.2, { x: 0, y: 0.8 }); fx.sparks(V(d.x, 1.1, d.z), 8, '#bff2ff', 4); }); const u = nearAny(got, h.mv.far); if (u.farm.length || u.foe) deal(h, 1, u, { cut: 'cross' }); }); } }); } },
      feather: { move: 'wide', cut: 'flat', hue: '#ffffff', sound: 'dagger', run(h) { cleave(h, { then(at, t) {
        const n = h.mv.hits[1].n, from = muzzle(0, 0, 1.2); Snd.flutter();
        later(h, 0.12, () => { const l = around(h.at, h.mv.far).farm.sort(near(h.at)), foe = t.foe && foeUp(); for (let i = 0; i < n; i++) { const d = l[i % (l.length || 1)]; if (d) quill(h, from, d, i, () => crowd.standing(d) && deal(h, 1, { farm: [d], foe: false }, { light: true })); if (foe) quill(h, from, FOE, i, () => deal(h, 1, { farm: [], foe: foeUp() }, { light: true })); if (!d && !foe) quill(h, from, ahead(at, rnd(3, 9), rnd(-6, 6)), i, null); } }); } }); } },
      crystal: { move: 'wide', cut: 'flat', hue: '#d6b8ff', sound: 'saber', run(h) { cleave(h, { then(at, t) {
        const got = both(t).map((d) => ({ x: d.x, z: d.z })); if (!got.length) return; Snd.chime(5);
        later(h, 0.14, () => { Snd.shatter(0.6); got.slice(0, FEW).forEach((d) => { spells.burst(d.x, d.z, 9, { y: 1.1, h: h.mv.far * 0.8, r: 0.1, color: Spells.pick(['#e3c8ff', '#b98cff', '#8fe0ff']), spread: 0.1, leans: [1.1, 1.9], rise: 0.07, life: 0.22 }); fx.sparks(V(d.x, 1.2, d.z), 8, '#dcc2ff', 4.5); }); const u = nearAny(got, h.mv.far); if (u.farm.length || u.foe) deal(h, 1, u); }); } }); } },
      lava: { move: 'scoop', cut: 'split', hue: '#ff8a3a', sound: 'great', weigh: 1.3, run(h) { whoosh(h, h.mv.hit - 0.1); first(h, (at) => {
        const a = h.mv.area; single(h, {}); fx.shake(0.25); Snd.fire(); spells.crack(at, a.r, 1.6, '#ff6a1f', 1.1); let row = 0;
        later(h, 0.05, () => carry(h, 1, 0.42, (x, z, k) => { const [f, s] = local(at, x, z); return f > 0 && f <= a.r * k + 0.4 && f <= a.r + 0.3 && abs(s) <= a.w / 2 + 0.3; }, { again: 1, gap: 0.17, o: { cut: 'cross' }, step(k) { while (row < 7 && k * 7 >= row) { row++; if (row > 1) for (const s of [-2, 0, 2]) { const c = ahead(at, row * (a.r / 7) - 0.8, s + rnd(-0.2, 0.2)); spells.pillar(c.x, c.z, 0.8, rnd(3.4, 4.8), '#ff4a12', 0.62); fx.sparks(V(c.x, 0.3, c.z), touchy ? 3 : 7, '#ff9a3a', 3.5, { up: 3 }); } } } })); }); } },
      broken: { move: 'wide', cut: 'flat', hue: '#6fe0d2', sound: 'long', run(h) { const s = h.back ? -1 : 1; cleave(h, { then(at) {
        const a = h.mv.area, H = (a.deg * PI) / 360; later(h, 0.05, () => { Snd.swing('great'); Snd.ghost(); }); spells.show('phantom', 0.34, (k, o) => { const u = smooth(unit(k * 1.15)); const c = heart(P, a); o.position.set(c.x, 1.05, c.z); o.rotation.y = at.yaw - (1 - 2 * u) * H * s; const len = a.r / 1.05; o.scale.set(len * 1.1, len, len); o.material.opacity = 0.75 * smooth(unit(k * 6)) * (1 - unit((k - 0.8) / 0.2)); });
        later(h, 0.17, () => { spells.arc(heart(h.at, a), a.r, a.deg, '#8ff7ea', { dir: s, y: 1.2, dur: 0.3, inner: 0.1 }); fx.shake(0.25); blow(h, 1, { way: s }); }); } }); } },
      flower: { move: 'spin', cut: 'flat', hue: '#ff9ac4', sound: 'long', run(h) { whoosh(h, h.mv.hit - 0.1); sweep(h, h.mv.hit, 0.28, 1); first(h, () => { Snd.flutter(); single(h); bloom(h); }); } },
      bone: { move: 'thrust', cut: 'split', hue: '#ffb27a', sound: 'great', weigh: 1.3, run(h) { cue(h, h.mv.hit - 0.18, () => Snd.roar()); first(h, (at) => {
        const a = h.mv.area; single(h); fx.shake(0.3); carry(h, 1, 0.6, (x, z, k) => { const [f, s] = local(at, x, z); return f > 0 && f <= a.r * k + 1.2 && f <= a.r + 0.3 && abs(s) <= a.w / 2 + 0.3; }, { kind: 'dragon', again: 1, gap: 0.14, o: { cut: 'cross' }, step(k, o, dt) {
          const way = (u) => { const c = ahead(at, 1.6 + (a.r - 1) * u, 1.5 * sin(u * 7 + 2.6) * unit(u * 5 + 0.25)); return V(c.x, 1.5 + 0.55 * sin(u * 8 + 0.6), c.z); }, { head, jaw, neck } = o.userData, p = way(k), q = way(k + 0.03), g = min(1, 0.45 + k * 4) * (1 - unit((k - 0.9) / 0.1));
          head.position.copy(p); head.rotation.set(-atan2(q.y - p.y, hypot(q.x - p.x, q.z - p.z)), atan2(p.x - q.x, p.z - q.z), sin(k * 9) * 0.2, 'YXZ'); head.scale.setScalar(max(0.01, g * 1.25)); jaw.rotation.x = -0.7 * abs(cos(k * PI * 4));
          neck.forEach((m, i) => { const u = k - 0.05 - i * 0.034; m.visible = u > 0.02; if (!m.visible) return; const e = way(u), f = way(u + 0.03); m.position.copy(e); m.rotation.set(0, atan2(e.x - f.x, e.z - f.z), 0); m.scale.setScalar(max(0.01, 1.35 * (1 - unit((k - 0.9) / 0.1)))); });
          if (dt) { fx.smoke(V(p.x + rnd(-1.5, 1.5), 0.2, p.z), 1, '#d9bd92', 2, 0.6); fx.sparks(V(p.x + rnd(-0.8, 0.8), p.y, p.z + rnd(-0.8, 0.8)), 4, '#ff7a2a', 2.5); } } }); later(h, 0.14, () => Snd.bite()); later(h, 0.4, () => Snd.bite()); }); } },
      thunder: { move: 'throw', cut: 'cross', hue: '#a9c8ff', sound: 'saber', run(h) {
        cue(h, h.mv.hit, () => { h.at = snap(); const d = pointed(h.mv.area), a = h.mv.area, to = d.empty ? chest(d, 0.15) : mark(d); letGo(h); Snd.fling(); toss(h, 'thunder', to, 46, 1.5, () => {
          Snd.stick(); if (!d.empty && (d.foe ? foeUp() : crowd.standing(d))) deal(h, 0, { farm: d.foe ? [] : [d], foe: !!d.foe }, { at: to });
          for (let i = 0; i < h.mv.hits[1].n; i++) later(h, 0.08 + i * h.mv.step, () => { Snd.thunder(); fx.shake(0.35); const top = V(d.x + rnd(-2, 2), 16, d.z + rnd(-2, 2)); spells.bolt(top, V(d.x, 0, d.z), '#cfe0ff', { wide: 0.5, jag: 1.1, dur: 0.22 }); spells.beam(d.x, d.z, 0.7, 14, '#8fb8ff', 0.18); spells.wave(d, a.blast, h.color, 0.4); const t = around(d, a.blast), l = both(t); l.slice(0, FEW).forEach((o) => spells.bolt(V(d.x, 0.5, d.z), chest(o, rnd(0.6, 1.5)), '#a9ccff', { wide: 0.1, jag: 0.4 })); for (let j = l.length; j < 7; j++) { const w = rnd(0, 6.28); spells.bolt(V(d.x, 0.2, d.z), V(d.x + cos(w) * a.blast, 0.05, d.z + sin(w) * a.blast), '#a9ccff', { wide: 0.08, jag: 0.4 }); } if (l.length) deal(h, 1, t); }); }, { spin: 14 }); }); } },
      blood: { move: 'wide', cut: 'flat', hue: '#ff4256', sound: 'saber', run(h) { cleave(h, { then(at, t) {
        const got = both(t).map((d) => ({ x: d.x, z: d.z })); got.slice(0, FEW).forEach((d) => fx.sparks(V(d.x, 1.2, d.z), 12, '#ff1f38', 3.6, { size: 1.5 })); if (!got.length) return;
        for (let i = 0; i < h.mv.hits[1].n; i++) later(h, 0.1 + i * h.mv.step, () => { Snd.spike(); got.slice(0, FEW).forEach((d) => spells.burst(d.x, d.z, touchy ? 3 : 6, { h: 2.1, r: 0.13, color: Spells.pick(['#c1121f', '#8a0a18', '#e8283a']), spread: h.mv.far * (0.3 + 0.35 * i), leans: [0.05, 0.6], rise: 0.07, life: 0.2 })); const u = nearAny(got, h.mv.far); if (u.farm.length || u.foe) deal(h, 1, u, { cut: 'cross' }); }); } }); } },
      flying: { move: 'cast', cut: 'flat', hue: '#aef0d0', sound: 'dagger', run(h) { cue(h, h.mv.hit - 0.08, () => { Snd.fling(); hideFloats(true); }); first(h, (at) => {
        const a = h.mv.area, foe0 = foeUp() && L.inArea(a, at, 0, 0), pool = () => crowd.list.filter((d) => crowd.standing(d) && far(d, heart(at, a)) <= a.r + 0.3), aimed = new Set(), N = 6, J = h.mv.hits[0].n / N; if (!both(targets(a, at)).length) miss();
        let home = N; const done = () => { if (!--home) hideFloats(false); };
        const fly = (i, j, from, last) => { const l = pool().filter((d) => !aimed.has(d)).sort(near(from)), first1 = j || crowd.pick(a, at).filter((d) => !aimed.has(d)), to = j >= J ? null : (j ? l.find((d) => d !== last) || l[0] : first1[0]) || (foe0 && foeUp() ? FOE : pool().sort(near(from))[0] || null), b = to ? chest(to, 1.3) : muzzle(0, (i - 2.5) * 0.1, 0.8), f = V(from.x, from.y, from.z), end = to ? b.clone().addScaledVector(b.clone().sub(f).normalize(), 0.7) : b, dur = max(0.05, min(0.12, f.distanceTo(end) / 55)); if (to && !to.foe) aimed.add(to); h.open++; const turn = new T.Quaternion().setFromUnitVectors(V(0, 1, 0), end.clone().sub(f).normalize());
          spells.streak(f, end, dur * 1.6, h.color, { wide: 0.05, tail: 3 }); spells.show('knife', dur, (k, o) => { o.position.lerpVectors(f, end, k); o.quaternion.copy(turn); o.scale.setScalar(1.25); }, () => {
            h.open--; aimed.delete(to); if (!to) return done(); const w = end.clone().sub(f), len2 = w.x * w.x + w.z * w.z || 1, farm = pool().filter((d) => { const u = unit(((d.x - f.x) * w.x + (d.z - f.z) * w.z) / len2); return d !== last && hypot(d.x - f.x - w.x * u, d.z - f.z - w.z * u) < 0.5; }), foe = foe0 && foeUp(); if (farm.length || foe) { if (i % 3 === 0) Snd.stick(0.6); deal(h, 0, { farm, foe }, { light: true, way: j % 2 ? 1 : -1 }); if (foe && !to.foe) fx.sparks(chest(FOE, rnd(0.8, 1.6)), 8, '#c9fff0', 3); } later(h, 0.028, () => fly(i, j + 1, end, to)); }); };
        for (let i = 0; i < N; i++) later(h, i * 0.05, () => fly(i, 0, muzzle(0.05, (i - 2.5) * 0.12, 0.7), null)); }); } },
      moon: { move: 'wide', cut: 'flat', hue: '#c4d0ff', sound: 'saber', run(h) { const s = h.back ? -1 : 1; cleave(h, { then(at) {
        const R = h.mv.far, W = 2.6, c = { x: at.x, z: at.z }; Snd.hum(); // 나갔다가, 돌아올 때는 지금 선 곳으로 온다
        carry(h, 1, 1.15, (x, z) => hypot(x - c.x, z - c.z) <= W + 0.3, { kind: 'crescent', step(k, o, dt) { const u = sin(k * PI), q = ahead(at, 1 + R * u - W * 0.4 * u, s * 2.6 * sin(k * 2 * PI)), b = smooth(unit((k - 0.5) * 2)); c.x = q.x + (P.x - at.x) * b; c.z = q.z + (P.z - at.z) * b; o.position.set(c.x, 1.2, c.z); o.rotation.set(0.42, P.yaw, 0.1 * s); o.rotateY(s * k * 15); o.scale.setScalar(W * (0.4 + 0.6 * unit(k * 6)) * (0.35 + 0.65 * unit((1 - k) * 6))); spells.paint(o, k, '#a9bcff').on.value = 1; if (dt) fx.sparks(V(c.x + rnd(-1.5, 1.5), 1.1, c.z + rnd(-1.5, 1.5)), 2, '#cdd8ff', 1, { g: 0.5 }); }, end: () => Snd.blink(0.4) }); } }); } },
      sun: { move: 'raise', cut: 'cross', hue: '#ffc23a', sound: 'long', weigh: 1.4, run(h) { const R = h.mv.area.r;
        cue(h, 0.12, () => { Snd.rise(); spells.show('sun', (h.mv.hit - 0.12) * h.k, (k, o) => { const c = ahead(P, 3.4); o.position.set(c.x, 2.2 + 0.75 * k, c.z); o.scale.setScalar(0.12 + 0.62 * smooth(k)); o.userData.s.material.uniforms.c.value.set('#ff8a12'); o.userData.h.material.uniforms.c.value.set('#ffb52e'); o.userData.h.quaternion.copy(camera.quaternion); }); });
        first(h, (at) => { const c = ahead(at, 3.4); Snd.boom(1); spells.flash(V(c.x, 2.8, c.z), 7, '#ffb52e', 0.3); spells.dome(c.x, 2.6, c.z, 5, '#ff7a12', 0.4); fx.shake(0.6); spells.dome(c.x, 2, c.z, R, '#ff9a1f', 0.6); spells.wave(heart(at, h.mv.area), R, '#ffb03a', 0.6); spells.arc(heart(at, h.mv.area), R, 360, '#ffd76a', { dur: 0.35 }); single(h); for (let i = 0; i < h.mv.hits[1].n; i++) later(h, (i + 1) * h.mv.step, () => { spells.wave(heart(at, h.mv.area), R, i ? '#ff5a1f' : '#ff8a1f', 0.5); Snd.fire(); fx.shake(0.3); for (let j = 0; j < (touchy ? 6 : 12); j++) { const w = rnd(0, 6.28), r = R * Math.sqrt(rnd(0.05, 1)); spells.pillar(at.x + cos(w) * r, at.z + sin(w) * r, 0.7, rnd(2, 3.6), '#ff5a12', 0.5); } blow(h, 1); }); }); } },
      meteor: { move: 'wide', cut: 'cross', hue: '#c98aff', sound: 'great', weigh: 1.4, run(h) { whoosh(h, h.mv.hit - 0.07); first(h, (at) => {
        const a = h.mv.area, c = ahead(at, a.at), n = h.mv.hits[0].n; for (let i = 0; i < n; i++) { const t = i * h.mv.step, spot = (j) => { const w = rnd(0, 6.28), r = a.r * Math.sqrt(rnd(0, 0.8)); return i || j ? { x: c.x + cos(w) * r, z: c.z + sin(w) * r } : c; };
          for (let j = 0; j < (touchy ? 2 : 4); j++) later(h, t + j * 0.02, () => { const s = spot(j), b = V(s.x, 0.2, s.z), from = V(s.x + rnd(3, 6), 15, s.z + rnd(-3, 3)), size = rnd(0.35, 0.75); spells.streak(from, b, 0.2 * h.k, '#c98aff', { wide: size * 0.7, tail: 6 }); spells.show('rock', 0.2 * h.k, (k, o) => { o.position.lerpVectors(from, b, k); o.rotation.set(k * 9, k * 5, 0); o.scale.setScalar(size); }, () => { fx.smoke(b, 4, '#a58fc0', 2.4, 0.7); fx.sparks(b, 10, '#ffb06a', 4.5); fx.chip(b, 6, '#4a4058', 3.4, { x: 0, y: 1.2 }); spells.wave(s, 2.6, '#c98aff', 0.35); }); });
          later(h, t + 0.2, () => { Snd.boom(0.7); fx.shake(0.32); const u = blow(h, 0, { cut: i % 2 ? 'cross' : 'split' }, a, at); if (!i && !u.farm.length && !u.foe) miss(); }); } }); } },
      light: { move: 'wide', cut: 'flat', hue: '#9ff4ff', sound: 'hum', run(h) { const s = h.back ? -1 : 1; cleave(h, { sound: 'light', then(at) {
        const R = 5, D = 27; while (scars.length >= h.mv.max) spells.drop(scars.shift()); let front = 0; Snd.hum(0.6); // 27m를 3초에 간다
        const one = carry(h, 1, 3, (x, z) => { const [f, u] = local(at, x, z); return abs(u) <= R + 0.2 && abs(f - (front - R + Math.sqrt(max(0, R * R - u * u)))) <= 0.7; }, { kind: 'scar', step(k, o) { front = 2.1 + D * k; const c = ahead(at, front - R); o.position.set(c.x, 1.25, c.z); o.rotation.y = at.yaw; o.rotation.z = 0.16 * s; o.scale.setScalar(R / 0.93); spells.paint(o, k, h.color).on.value = min(unit(k * 14), unit((1 - k) * 8)); }, end: () => { const i = scars.indexOf(one); if (i >= 0) scars.splice(i, 1); } }); scars.push(one); } }); } },
      heaven: { move: 'point', cut: 'split', hue: '#ffe9ac', sound: 'long', weigh: 2, run(h) { cue(h, 0.14, () => {
        const a = h.mv.area, d = pointed(a), c = { x: d.x, z: d.z }; h.at = snap(); Snd.rise(); const fall = (h.mv.hit - 0.14) * h.k; h.open++;
        for (let i = 0; i < 3; i++) after(i * fall * 0.28, () => spells.wave(c, 3.4 - i * 0.8, '#ffe9ac', 0.4)); spells.beam(c.x, c.z, 1.6, 24, '#fff0b8', fall * 1.3);
        spells.giant('heaven', c.x, c.z, h.at.yaw, fall, 4.2, () => { h.open--; Snd.boom(1.3); Snd.shing(); fx.shake(0.9); spells.wave(c, a.blast, '#ffe9ac', 0.6); spells.wave(c, a.blast * 0.7, '#ffffff', 0.4); spells.dome(c.x, 0, c.z, a.blast * 0.6, '#ffe08a', 0.4); for (let i = 0; i < 7; i++) spells.crack({ ...c, yaw: i * 0.9 + 0.3 }, a.blast * rnd(0.6, 0.95), 1.7, '#ffcf6a', 1.7); for (let i = 0; i < 12; i++) { const w = i * 0.52; fx.smoke(V(c.x + cos(w) * 2.5, 0.2, c.z + sin(w) * 2.5), 3, '#d9bd92', 4, 0.9); } fx.sparks(V(c.x, 0.6, c.z), 70, '#fff0b8', 7, { up: 2 }); const t = around(c, a.blast); if (t.farm.length || t.foe) deal(h, 0, t); else miss(); }); }); } },
      star: { move: 'trace', cut: 'cross', hue: '#ffe9a0', sound: 'dagger', run(h) { const N = 7, pts = []; // 휘두르는 칼끝을 따라 별자리가 그려진다
        for (let i = 0; i < N; i++) cue(h, 0.08 + i * ((h.mv.hit - 0.14) / N), () => { const p = V([-0.62, -0.3, -0.02, 0.12, 0.5, 0.62, 0.24][i], [0.36, 0.42, 0.3, 0.08, 0.02, 0.26, 0.3][i], -1.9).applyMatrix4(camera.matrixWorld); pts.push(p); Snd.star(i); spells.flash(p, 0.16, '#fff0b8', 0.7); fx.sparks(p, 5, '#fff0b8', 0.8, { g: 0 }); if (i) spells.bolt(pts[i - 1], p, '#ffe9a0', { wide: 0.014, jag: 0, dur: 0.75 }); });
        first(h, (at) => { const a = h.mv.area, c = ahead(at, a.at), n = h.mv.hits[0].n; for (let i = 0; i < n; i++) { const t = i * h.mv.step; for (let j = 0; j < (touchy ? 2 : 4); j++) later(h, t + j * 0.02, () => { const w = rnd(0, 6.28), r = a.r * Math.sqrt(rnd(0, 0.9)), b = V(c.x + cos(w) * r, 0.1, c.z + sin(w) * r), from = b.clone().add(V(rnd(-5, -2), 14, rnd(-2, 2))), hue = Spells.pick(['#fff0a8', '#9fd0ff', '#ffc2e0']); spells.streak(from, b, 0.16 * h.k, hue, { wide: 0.22, tail: 5 }, () => { spells.flash(b.clone().setY(0.5), 1.3, hue, 0.28); fx.sparks(b, 8, hue, 4); spells.wave({ x: b.x, z: b.z }, 1.9, hue, 0.3); }); });
          later(h, t + 0.16, () => { Snd.star(6 + (i % 4)); fx.shake(0.16); const u = blow(h, 0, { cut: i % 2 ? 'cross' : 'slash' }, a, at); if (!i && !u.farm.length && !u.foe) miss(); }); } }); } },
      void: { move: 'rend', cut: 'cross', hue: '#b07aff', sound: 'long', weigh: 1.4, run(h) { whoosh(h, h.mv.hit - 0.22); first(h, (at) => {
        const a = h.mv.area, n = h.mv.hits[0].n, S = h.mv.step, c = ahead(at, 5.4), dur = n * S * h.k + 0.12; h.open++; Snd.hole();
        spells.show('hole', dur, (k, o, dt, t) => { const g = smooth(unit(t / 0.12)) * (1 - smooth(unit((k - 0.86) / 0.14))) * (1 + 0.06 * sin(t * 30)); o.position.set(c.x, 2.7, c.z); o.scale.setScalar(max(0.01, g * 1.15)); const { d, h: halo } = o.userData; d.material.uniforms.c.value.set('#a45cff'); halo.material.uniforms.c.value.set('#7a2cff'); d.rotation.set(0.32, 0, 0.12); halo.quaternion.copy(camera.quaternion); if (dt) { crowd.pull(at, a.r, c, dt); const w = rnd(0, 6.28), r = rnd(3, 8); spells.streak(V(c.x + cos(w) * r, rnd(0.2, 3), c.z + sin(w) * r), V(c.x, 2.7, c.z), 0.24, '#b98aff', { wide: 0.04, tail: 1.6 }); } }, () => { h.open--; crowd.walls(); });
        for (let i = 0; i < n; i++) later(h, i * S, () => { fx.shake(0.14); const t = blow(h, 0, { light: true }, a, at); if (!i && !t.farm.length && !t.foe) miss(); });
        later(h, n * S, () => { Snd.boom(1.1); fx.shake(0.6); spells.dome(c.x, 2.4, c.z, 6, '#a45cff', 0.4); spells.wave(heart(at, a), a.r, '#8a4cff', 0.55); spells.flash(V(c.x, 2.7, c.z), 6, '#d7b5ff', 0.3); blow(h, 1, { cut: 'cross' }, a, at); }); }); } },
    };
    const ahead3 = (at, d, side, y) => { const c = ahead(at, d, side); return V(c.x, y, c.z); };
    // 던진 칼 한 자루: 앞으로 던져져 완만하게 휘며 떨어지고, 처음 닿은 허수아비나 땅에 꽂힌다. 저절로 쫓아가지 않는다. end(꽂힌 것)
    const SPEED = 18, LOB = 1.8, DROP = 14; // 던지는 빠르기, 살짝 위로 띄우는 만큼, 떨어지는 빠르기
    function dart(h, from, yaw, pitch, end) {
      const p = from.clone(), was = p.clone(), v = V(-sin(yaw) * cos(pitch) * SPEED, sin(pitch) * SPEED + LOB, -cos(yaw) * cos(pitch) * SPEED), dir = V(); let stuck = false, me = null; h.open++; const done = (o) => { stuck = true; h.open--; end(o); };
      const at = () => { for (const d of [...crowd.all().filter(crowd.standing), ...(foeUp() ? [FOE] : [])]) { const k = d.foe ? 1.2 : 1, r = p.y > 1.15 * k && p.y < 1.6 * k ? 0.55 : 0.36; if (p.y > 0 && p.y < 2 * k && hypot(p.x - d.x, p.z - d.z) < r * k) return d; } return null; }; // 팔이 있는 높이에서는 조금 넓다
      me = spells.show('knife', 3, (k, o, dt) => {
        if (!stuck) for (let n = 0, N = max(1, Math.ceil((v.length() * dt) / 0.12)), s = dt / N; n < N && dt; n++) {
          v.y -= DROP * s; p.addScaledVector(v, s); const d = at();
          if (d) { Snd.stick(); fx.pierce(p.clone(), 0.7); const farm = d.foe ? [] : [d], foe = !!d.foe && !h.pinned; h.pinned ||= foe; if (farm.length || foe) deal(h, 0, { farm, foe }, { at: p.clone() }); done(d); return spells.drop(me); } // 도전용에게는 한 번에 한 자루만 데미지가 들어간다
          if (p.y <= 0.04) { p.y = 0.04; Snd.stick(0.4); fx.smoke(p, 2, '#d9bd92', 0.8, 0.25); done(null); after(0.5, () => spells.drop(me)); break; }
        }
        o.position.copy(p); o.quaternion.setFromUnitVectors(UP, dir.copy(v).normalize()); o.scale.setScalar(1.35); if (!stuck && dt && was.distanceTo(p) > 0.05) { spells.streak(was, p, 0.12, h.color, { wide: 0.02, tail: 1 }); was.copy(p); }
      });
    }
    // 깃털 한 장: 흩날려 올랐다가 d에게 꽂힌다
    function quill(h, from, d, i, end) {
      const a = from.clone(), m = ahead3(h.at, rnd(1.5, 4), (i % 2 ? 1 : -1) * rnd(0.5, 3), rnd(2.1, 3.2)), b = V(d.x, d.foe ? rnd(0.9, 1.9) : d.up === undefined ? 0.1 : rnd(0.9, 1.6), d.z), dir = V(), was = a.clone(); h.open++;
      spells.show('feather', 0.24 + i * 0.022, (k, o) => { o.position.set(0, 0, 0).addScaledVector(a, (1 - k) ** 2).addScaledVector(m, 2 * k * (1 - k)).addScaledVector(b, k * k); dir.subVectors(o.position, was); if (dir.lengthSq() > 1e-6) o.quaternion.setFromUnitVectors(UP, dir.normalize()); o.rotateY(k * 9 + i); o.scale.setScalar(1.25); was.copy(o.position); }, () => { h.open--; if (end) { if (i % 3 === 0) Snd.stick(0.4); fx.sparks(b, 4, '#ffffff', 2); end(); } });
    }
    const UP = V(0, 1, 0);
    // 앞으로 눕혀 날리는 초승달 검기 하나. w: 반폭
    const blade = (at, r, w, dur, color, y = 1.15) => spells.show('crescent', dur, (k, o) => { const c = ahead(at, 1 + (r - 1) * k); o.position.set(c.x, y, c.z); o.rotation.set(0.62, at.yaw, 0); o.scale.setScalar(w * (0.5 + 0.5 * unit(k * 5))); spells.paint(o, k, color).on.value = unit((1 - k) * 5); });
    function hideFloats(on) { const s = held(); if (s) for (const m of s.userData.floats) m.visible = !on; }
    // 꽃잎: 다시 휘두르면 처음 길이로 돌아간다. 몸을 따라다닌다
    function bloom(h) {
      const a = h.mv.area, last = h.mv.last, gap = last / h.mv.hits[1].n; if (petals) { petals.left = last; petals.h = h; return; }
      const s = (petals = { left: last, next: gap, gust: 0, h }), m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), v = V(), sc = V(); let spin = 0;
      s.show = spells.show('petals', 1e9, (k, o, dt, t) => {
        s.left -= dt; const g = min(1, t * 2.5) * unit(s.left / 0.5); spin += dt * 1.9; const c = heart(P, a); o.userData.p.forEach(([w, r, y, sp, f], i) => { const b = w + spin * sp * (1.25 - 0.5 * r), R = r * a.r * g; m4.compose(v.set(c.x + cos(b) * R, y * (0.6 + 0.4 * sin(t * 2 + f)) + 0.1, c.z + sin(b) * R), q.setFromEuler(e.set(t * 3 + f, -b, t * 2 + f)), sc.setScalar(g * 2.2)); o.setMatrixAt(i, m4); }); o.instanceMatrix.needsUpdate = true;
        if ((s.gust -= dt) <= 0) { s.gust = 0.3; spells.arc({ x: c.x, z: c.z, yaw: rnd(0, 6.28) }, a.r * rnd(0.45, 1), 170, '#ff9ac4', { dur: 0.7, y: rnd(0.4, 1.5), inner: 0.72 }); }
        if ((s.next -= dt) <= 0) { s.next += gap; const u = around(c, a.r); Snd.flutter(0.6); spells.wave(c, a.r, '#ff9ac4', 0.5); if (u.farm.length || u.foe) deal({ ...s.h, at: snap() }, 1, u, { alone: true, light: true }); }
        if (s.left <= 0) { spells.drop(s.show); petals = null; } });
    }
    function clear() { petals = null; scars.length = 0; hideFloats(false); }
    // 이 검이 지금 노리는 것이 있는가 (조준점의 색, 모바일이 멈춰 서는 때)
    const reaches = (id) => { const t = targets(L.SWORD[id].move.area); return t.foe || t.farm.length > 0; };
    return { PLAN, targets, reaches, clear, get petals() { return petals; }, scars };
  }
  return { create };
})();
