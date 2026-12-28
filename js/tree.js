// 스킬트리 그림: 가운데서 네 갈래로 뻗는 마디와 선, 고른 스킬의 말풍선, 끌어서 옮겨 보기. 규칙은 logic.js, 창을 여닫고 배우는 일은 ui.js가 맡는다
window.Tree = (function () {
  'use strict';
  const L = Logic, pct = (p) => (p > 0 ? '+' : '') + +(p * 100).toFixed(1) + '%';
  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const RING = 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z';
  const ART = {
    up: svg('M12 20V9M7 13l5-5 5 5M7 7l5-5 5 5'),
    bolt: svg('M13 2 5 13h6l-1 9 9-12h-6z'),
    first: svg('M4 20 20 4M20 4v6M20 4h-6M4 12v8h8'),
    coin: svg(RING + 'M12 7v10M9.500 9.500 12 7l2.500 2.500'),
    bag: svg('M8 3h8l-2 5h-4zM10 8c-4 3-6 6-6 9a4 4 0 0 0 4 4h8a4 4 0 0 0 4-4c0-3-2-6-6-9'),
    ore: svg('M4 15 8 6l8-2 5 7-3 8-10 1zM8 6l4 6 9-1M12 12l-4 8'),
    gem: svg('M7 4h10l4 6-9 11L3 10zM3 10h18M9 10l3 11 3-11'),
    minus: svg(RING + 'M8 12h8'),
    scale: svg('M12 4v16M7 20h10M4 7h16M4 7l-2 6h5zM20 7l-3 6h5z'),
    plus: svg(RING + 'M12 8v8M8 12h8'),
    fist: svg('M6 12V8a1.500 1.500 0 0 1 3 0V6.500a1.500 1.500 0 0 1 3 0 1.500 1.500 0 0 1 3 0V8a1.500 1.500 0 0 1 3 0v6c0 4-2 6-6 6s-6-2-6-5zM9 8v3M12 6.500V11M15 8v3'),
    star: svg('M12 3l2.700 5.800 6.300.800-4.600 4.300 1.200 6.200-5.600-3.100-5.600 3.100 1.200-6.200L3 9.600l6.300-.800z'),
    arm: svg('M4 6h5l2 6c2-3 9-2 9 3 0 3-3 5-7 5H6zM4 6v14'),
    peak: svg('M2 20 9 7l4 7 3-4 6 10zM7 11l2 2 2-2'),
    crown: svg('M4 18h16M4 18 3 7l5 4 4-7 4 7 5-4-1 11'),
    foot: svg('M7 4v9l-3 3v3h15c0-3-2-4-4-4l-3-3V4zM9 7h3'),
    coins: svg('M9 5c3.300 0 6 1.100 6 2.500S12.300 10 9 10 3 8.900 3 7.500 5.700 5 9 5zM3 7.500v9C3 17.900 5.700 19 9 19M15 7.500V10M15 11c3.300 0 6 1.100 6 2.500S18.300 16 15 16s-6-1.100-6-2.500S11.700 11 15 11zM9 13.500v4c0 1.400 2.700 2.500 6 2.500s6-1.100 6-2.500v-4'),
    medal: svg('M12 9a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM8 10 5 3h5l2 4 2-4h5l-3 7M12 13v4'),
    chest: svg('M4 11V9a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2zM4 11v8h16v-8M10 11v3h4v-3'),
    wide: svg('M3 12h18M6 9l-3 3 3 3M18 9l3 3-3 3M9 6v12M15 6v12'),
    deep: svg('M12 3v18M9 6l3-3 3 3M9 18l3 3 3-3M6 9h12M6 15h12'),
    again: svg('M20 12a8 8 0 1 1-2.500-5.800M20 3v5h-5'),
    wave: svg('M2 9c3-4 5-4 7 0s4 4 6 0 4-4 7 0M2 17c3-4 5-4 7 0s4 4 6 0 4-4 7 0'),
    sword: svg('M19 3l2 2-10 11-3-3zM6 11l7 7M8 15l-5 5'),
  };
  const ICON = { power: 'up', power2: 'fist', power3: 'arm', power4: 'star', power5: 'peak', power6: 'crown', speed: 'bolt', duel: 'first', walk: 'foot', gold: 'coin', gold2: 'coins', gold3: 'medal', gold4: 'crown', loot: 'bag', vein: 'ore', bonus: 'gem',
    wide: 'wide', deep: 'deep', again: 'again', flood: 'wave', haggle: 'minus', bargain: 'scale', straw: 'plus', seed: 'bag', seed2: 'coins', seed3: 'chest', keep: 'sword' };
  const say = (k, n) => { const v = L.gainOf(k, n); return k.show === undefined ? (v ? pct(v) : '0%') : k.show === 'n' ? '+' + L.fmt(v) : k.show === 'x' ? `x${1 + v < 1000 ? +(1 + v).toFixed(1) : L.fmt(1 + v)}` : `${v ? '+' : ''}${v}${k.show}`; }; // n레벨일 때 올려 주는 값

  // ── 자리: 가운데가 (0, 0)이고, 갈래마다 정해진 방향으로 뻗는다 ──
  const U = 108, R = 30, EDGE = 90, spot = (id, [u, v]) => { const a = (L.BRANCHES.find((b) => b.id === id).dir * Math.PI) / 180; return [U * (u * Math.cos(a) - v * Math.sin(a)), U * (u * Math.sin(a) + v * Math.cos(a))]; };
  const AT = Object.fromEntries(L.SKILLS.map((k) => [k.id, spot(k.branch, k.at)])), xs = Object.values(AT).map((p) => p[0]), ys = Object.values(AT).map((p) => p[1]);
  const X0 = Math.min(...xs) - EDGE, Y0 = Math.min(...ys) - EDGE, WIDE = Math.max(...xs) + EDGE - X0, TALL = Math.max(...ys) + EDGE - Y0;
  const at = (id) => (id ? [AT[id][0] - X0, AT[id][1] - Y0] : [-X0, -Y0]); // 그림 안의 자리. id가 없으면 가운데

  function canvas(S) {
    let lines = '', body = '';
    const wire = ([x0, y0], [x1, y1], b, on) => { lines += `<path class="b-${b} ${on ? 'on' : ''}" d="M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}"/>`; };
    for (const b of L.BRANCHES) { const [x, y] = spot(b.id, [b.dir < 0 ? 0.8 : 0.92, 0]); body += `<b class="chip b-${b.id}" style="left:${x - X0}px;top:${y - Y0}px">${b.name}</b>`; }
    for (const k of L.SKILLS) {
      const [x, y] = at(k.id), n = L.rankOf(S, k.id), open = L.reached(S, k); wire(at(k.from?.[0]), [x, y], k.branch, open);
      body += `<button type="button" class="node b-${k.branch} ${n ? 'got' : ''} ${open ? '' : 'lock'} ${L.canLearn(S, k) ? 'can' : ''}" data-v="${k.id}" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px"><i class="disc">${ART[ICON[k.id]]}</i><span>${k.name}</span><small>${n} / ${k.max}</small></button>`;
    }
    const [cx, cy] = at();
    return `<svg class="wires" width="${WIDE}" height="${TALL}" aria-hidden="true">${lines}</svg><i class="hub" style="left:${cx}px;top:${cy}px"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M38 6l4 4-22 24-7-7z"/><path d="M9 25l14 14M14 34l-8 8"/></svg></i>${body}`;
  }

  // 말풍선: 고른 스킬이 하는 일과 배우기 버튼
  function bubble(S, id, { btn }) {
    const k = L.SKILL[id], n = L.rankOf(S, id), full = n >= k.max, open = L.reached(S, k), cost = L.dpCost(k, n), what = `<p>${k.stat} <b>${say(k, 1)}</b></p>${n ? `<p class="now">지금 ${say(k, n)}${full ? '' : ` → <b>${say(k, n + 1)}</b>`}</p>` : ''}${k.note ? `<p class="now">${k.note}</p>` : ''}`;
    const why = !open ? `${L.SKILL[k.from[0]].name}${L.SKILL[k.from[0]].max > 1 ? ` ${k.from[1]}레벨` : ''} 필요` : S.dp < cost ? `DP 부족 (${L.fmt(cost)} 필요)` : `DP ${L.fmt(cost)}`;
    return `<h3>${k.name}<small>${n} / ${k.max}</small></h3>${what}${full ? `<p class="done">최대 레벨</p>` : btn('KeyF', '배우기', `class="go" data-v="learn" ${L.canLearn(S, k) ? '' : 'disabled'}`, `<small>${why}</small>`)}`;
  }

  // ── 화면에 붙이고 끌어서 옮기기 ──
  // box: 스킬트리가 놓일 칸. pos는 그림의 왼쪽 위가 칸 안에서 놓이는 자리로, 다시 열어도 보던 곳이 그대로다
  let pos = null, box = null, land = null, drag = null, slid = false, sel = null;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  function move(x, y) {
    const w = box.clientWidth, h = box.clientHeight; pos = [clamp(x, w / 2 - WIDE + EDGE, w / 2 - EDGE), clamp(y, h / 2 - TALL + EDGE, h / 2 - EDGE)]; // 끝의 마디가 칸 가운데에 올 때까지만 옮겨진다
    land.style.transform = `translate(${pos[0]}px, ${pos[1]}px)`;
  }
  // 말풍선은 화면을 옮기지 않고 놓을 자리가 있는 쪽에 놓는다: 위, 아래, 옆 순서. 칸 밖으로 나가지 않게 밀고, 꼬리는 마디를 가리킨다
  function show(tip) {
    const [ax, ay] = at(sel), x = ax + pos[0], y = ay + pos[1], w = box.clientWidth, h = box.clientHeight, tw = tip.offsetWidth, th = tip.offsetHeight, gap = R + 16, low = R + 48; // low: 아래에 놓을 때는 이름까지 비켜 준다
    const side = y - gap - th >= 8 ? 'over' : y + low + th <= h - 8 ? 'under' : x < w / 2 ? 'right' : 'left', upright = side === 'over' || side === 'under';
    const left = upright ? clamp(x - tw / 2, 8, Math.max(8, w - tw - 8)) : side === 'right' ? x + 68 : x - 68 - tw, top = side === 'over' ? y - gap - th : side === 'under' ? y + low : clamp(y - th / 2, 8, Math.max(8, h - th - 8));
    tip.className = `tip b-${L.SKILL[sel].branch} ${side}`; tip.style.left = left - pos[0] + 'px'; tip.style.top = top - pos[1] + 'px'; tip.style.setProperty('--tail', (upright ? clamp(x - left, 24, tw - 24) : clamp(y - top, 24, th - 24)) + 'px');
  }
  // 이 화면 자리가 말풍선이나 그 마디에서 조금 떨어진 곳까지의 안인가
  const MARGIN = 28, near = (x, y) => [land.querySelector('.tip'), land.querySelector('.node[aria-pressed=true]')].some((e) => { const r = e?.getBoundingClientRect(); return r && x > r.left - MARGIN && x < r.right + MARGIN && y > r.top - MARGIN && y < r.bottom + MARGIN; });
  function mount(el) {
    box = el; el.innerHTML = '<div class="canvas"></div>'; land = el.firstChild; land.style.width = WIDE + 'px'; land.style.height = TALL + 'px';
    el.addEventListener('pointerdown', (e) => { slid = false; if (!e.button) drag = { id: e.pointerId, x: e.clientX, y: e.clientY, from: pos }; });
  }
  function draw(S, id, o) {
    land.innerHTML = canvas(S);
    if (!pos) { const [x, y] = at(), w = box.clientWidth, h = box.clientHeight, fit = (a, b, room, c) => (b - a <= room ? (a + b) / 2 : c); move(w / 2 - fit(EDGE - 60, WIDE - EDGE + 60, w, x), h / 2 - fit(EDGE - 40, TALL - EDGE + 62, h, y)); } // 처음에는 나무 전체가 들어가면 전체를, 아니면 가운데를 보여 준다
    else move(...pos);
    pick(S, id, o);
  }
  // 고른 마디와 말풍선만 바꾼다
  function pick(S, id, o) {
    sel = id; land.querySelector('.tip')?.remove(); for (const b of land.querySelectorAll('.node')) b.setAttribute('aria-pressed', b.dataset.v === id);
    if (id) { land.insertAdjacentHTML('beforeend', `<div class="tip" role="status">${bubble(S, id, o)}</div>`); show(land.lastChild); }
  }
  addEventListener('pointermove', (e) => { if (!drag || e.pointerId !== drag.id || !box.isConnected) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.hypot(dx, dy) > 6) slid = true; if (slid) { box.classList.add('held'); move(drag.from[0] + dx, drag.from[1] + dy); } });
  for (const end of ['pointerup', 'pointercancel']) addEventListener(end, (e) => { if (drag?.id === e.pointerId) { drag = null; box.classList.remove('held'); if (slid && sel && box.isConnected) show(land.querySelector('.tip')); setTimeout(() => (slid = false)); } // 끌고 나서 이어지는 click 하나만 거른다
  });
  // 이 스킬이 칸 가운데에 오게 한다. id가 없으면 나무의 가운데
  function center(id) { const [x, y] = at(id); move(box.clientWidth / 2 - x, box.clientHeight / 2 - y); }
  return { mount, draw, pick, near, center, say, slid: () => slid, held: () => !!drag && slid, forget: () => { pos = null; } };
})();
