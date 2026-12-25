// 스킬트리 그림: 가운데서 다섯 갈래로 뻗는 마디와 선, 고른 스킬의 말풍선, 끌어서 옮겨 보기. 규칙은 logic.js, 창을 여닫고 배우는 일은 ui.js가 맡는다
window.Tree = (function () {
  'use strict';
  const L = Logic, pct = (p) => (p > 0 ? '+' : '') + +(p * 100).toFixed(1) + '%';
  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const RING = 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z';
  const ART = {
    up: svg('M12 20V9M7 13l5-5 5 5M7 7l5-5 5 5'), aim: svg('M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 1v6M12 17v6M1 12h6M17 12h6'), burst: svg('M12 2l2.6 6.6L21 7l-3.6 5L21 17l-6.4-1.6L12 22l-2.6-6.6L3 17l3.6-5L3 7l6.4 1.6z'),
    bolt: svg('M13 2 5 13h6l-1 9 9-12h-6z'), ten: svg('M5 5v14M10 19V9a4.5 4.5 0 0 1 9 0v6a4.5 4.5 0 0 1-9 0'), flame: svg('M12 2c1 5 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 2 3 4 1-2 1-5 1-9z'), first: svg('M4 20 20 4M20 4v6M20 4h-6M4 12v8h8'),
    minus: svg(RING + 'M8 12h8'), plus: svg(RING + 'M12 8v8M8 12h8'), star: svg('M12 2l3 6.5 7 .8-5.200 4.800 1.400 7L12 17.600 5.800 21.100l1.400-7L2 9.300l7-.8z'), dice: svg('M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8.500 8.500v.1M15.500 15.500v.1M15.500 8.500v.1M8.500 15.500v.1'),
    bag: svg('M8 3h8l-2 5h-4zM10 8c-4 3-6 6-6 9a4 4 0 0 0 4 4h8a4 4 0 0 0 4-4c0-3-2-6-6-9'),
    slash: svg('M4 20C8 11 13 7 20 4M9 20c3-5 6-8 11-10'), dash: svg('M3 7h9M3 12h13M3 17h9M15 6l6 6-6 6'), three: svg('M4 20 9 4M10 20l5-16M16 20l5-16'), eye: svg('M2 12c5-8 15-8 20 0-5 8-15 8-20 0zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'),
    drop: svg('M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z'), quake: svg('M2 19h6l2-5 3 7 2-5h7M12 2v7M8 6l4 4 4-4'), fist: svg('M5 11V8a2 2 0 0 1 4 0V6a2 2 0 0 1 4 0v1a2 2 0 0 1 4 0v2a2 2 0 0 1 3 2v4a6 6 0 0 1-6 6h-3a6 6 0 0 1-6-6zM9 8v4M13 7v5M17 9v3'),
    skull: svg('M12 3a8 8 0 0 0-5 14v4h10v-4a8 8 0 0 0-5-14zM9 11v.5M15 11v.5M10.500 21v-3M13.500 21v-3'), coin: svg(RING + 'M12 7v10M9.500 9.500 12 7l2.500 2.500'), gem: svg('M7 4h10l4 6-9 11L3 10zM3 10h18M9 10l3 11 3-11'), scale: svg('M12 4v16M7 20h10M4 7h16M4 7l-2 6h5zM20 7l-3 6h5z'),
    cycle: svg('M20 7v5h-5M4 17v-5h5M19 12a7 7 0 0 0-13-3M5 12a7 7 0 0 0 13 3'), ore: svg('M4 15 8 6l8-2 5 7-3 8-10 1zM8 6l4 6 9-1M12 12l-4 8'), anvil: svg('M3 7h18v3c-4 0-6 2-6 4l2 5H8l2-5c0-3-3-4-7-4z'), shield: svg('M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z'),
    prop: svg('M4 4h16M12 4v16M6 20h12M8 9l4-5 4 5'), hammer: svg('M4 8V4h12v4zM16 5l4 1M10 8v13'), wide: svg('M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4M12 6v12'), heat: svg('M7 21c-3-4 3-6 0-10M12 21c-3-5 3-7 0-13M17 21c-3-4 3-6 0-10'),
  };
  const ICON = {
    bargain: 'scale', salvage: 'cycle', iron: 'ore', gem: 'gem', star: 'star', long2: 'slash', long3: 'bolt', long4: 'three', long5: 'eye', dagger2: 'dash', dagger3: 'aim', dagger4: 'bolt', dagger5: 'bag', saber2: 'plus', saber3: 'slash', saber4: 'drop', saber5: 'burst', great2: 'up', great3: 'bolt', great4: 'burst', great5: 'quake', rapier2: 'dash', rapier3: 'burst', rapier4: 'bolt', rapier5: 'first',
    power: 'up', crit: 'aim', critx: 'burst', plain: 'slash', speed: 'bolt', grudge: 'ten', grit: 'fist', brave: 'flame', first: 'first', hunt: 'skull', gold: 'coin', loot: 'bag', critgold: 'gem', vein: 'ore', bounty: 'skull', spare: 'plus', hazard: 'flame', trophy: 'star',
    haggle: 'minus', safe: 'anvil', refund: 'heat', smith: 'dice', guard: 'shield', brace: 'prop', twice: 'up', quality: 'star', pace: 'hammer', zone: 'wide', head: 'plus', master: 'burst',
  };
  const say = (k, n) => { const v = L.gainOf(k, n); return k.unit === undefined ? (v ? pct(v) : '0%') : `${v ? '+' : ''}${v}${k.unit}`; }; // n레벨일 때 올려 주는 값
  const matsOf = (k) => { const out = []; for (let t = k.mats[0]; t <= Math.min(k.mats[1], k.mats[0] + 2, L.KINDS); t++) out.push(t); return out; };
  const dots = (S, k) => `<i class="dots">${matsOf(k).map((t) => { const m = L.material(t); return L.matOpen(S, t) ? `<b style="background:${m.glow && m.metal < 0.5 ? m.glow : m.color}"></b>` : '<b>?</b>'; }).join('')}</i>`;

  // ── 자리: 가운데가 (0, 0)이고, 갈래마다 정해진 방향으로 뻗는다 ──
  const U = 116, R = 30, EDGE = 90, spot = (id, [u, v]) => { const a = (L.BRANCHES.find((b) => b.id === id).dir * Math.PI) / 180; return [U * (u * Math.cos(a) - v * Math.sin(a)), U * (u * Math.sin(a) + v * Math.cos(a))]; };
  const AT = Object.fromEntries(L.SKILLS.map((k) => [k.id, spot(k.branch, k.at)])), xs = Object.values(AT).map((p) => p[0]), ys = Object.values(AT).map((p) => p[1]);
  const X0 = Math.min(...xs) - EDGE, Y0 = Math.min(...ys) - EDGE, WIDE = Math.max(...xs) + EDGE - X0, TALL = Math.max(...ys) + EDGE - Y0;
  const at = (id) => (id ? [AT[id][0] - X0, AT[id][1] - Y0] : [-X0, -Y0]); // 그림 안의 자리. id가 없으면 가운데

  function canvas(S, thumb) {
    let lines = '', body = '';
    const wire = ([x0, y0], [x1, y1], b, on) => { lines += `<path class="b-${b} ${on ? 'on' : ''}" d="M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}"/>`; };
    for (const b of L.BRANCHES) { const [x, y] = spot(b.id, [0.92, 0]); body += `<b class="chip b-${b.id}" style="left:${x - X0}px;top:${y - Y0}px">${b.name}</b>`; }
    for (const k of L.SKILLS) {
      const [x, y] = at(k.id), n = L.rankOf(S, k.id), open = L.reached(S, k); wire(at(k.from?.[0]), [x, y], k.branch, open);
      const pic = k.mats ? dots(S, k) : k.shape ? `<img src="${thumb({ mat: 6, shape: k.shape })}" alt="" draggable="false">` : ART[ICON[k.id]];
      body += `<button type="button" class="node b-${k.branch} ${k.mats || k.shape ? 'square' : ''} ${n ? 'got' : ''} ${open ? '' : 'lock'} ${L.canLearn(S, k) ? 'can' : ''}" data-v="${k.id}" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px"><i class="disc">${pic}</i><span>${k.name}</span><small>${k.free ? '처음부터' : `${n} / ${k.max}`}</small></button>`;
    }
    const [cx, cy] = at();
    return `<svg class="wires" width="${WIDE}" height="${TALL}" aria-hidden="true">${lines}</svg><i class="hub" style="left:${cx}px;top:${cy}px"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M38 6l4 4-22 24-7-7z"/><path d="M9 25l14 14M14 34l-8 8"/></svg></i>${body}`;
  }

  // 말풍선: 고른 스킬이 하는 일과 배우기 버튼
  function bubble(S, id, { thumb, btn, form }) {
    const k = L.SKILL[id], n = L.rankOf(S, id), full = n >= k.max, open = L.reached(S, k); let what;
    if (k.mats) {
      const ts = matsOf(k), names = ts.map((t) => (n ? L.material(t).name : '???'));
      what = `<p>${names.join(', ')}${k.mats[1] > L.KINDS ? '…' : ''} 해금</p>${n ? '' : '<p class="muted">배우면 드러난다.</p>'}`;
    } else if (k.shape) what = `<img src="${thumb({ mat: 6, shape: k.shape })}" alt="">${form(L.SHAPE[k.shape])}`;
    else what = `<p>${k.stat} <b>${say(k, 1)}</b></p>${k.max > 1 && n ? `<p class="now">지금 ${say(k, n)}${full ? '' : ` → <b>${say(k, n + 1)}</b>`}</p>` : ''}`;
    const why = !open ? `${L.SKILL[k.from[0]].name}${L.SKILL[k.from[0]].max > 1 ? ` ${k.from[1]}레벨` : ''} 필요` : S.dp < k.cost ? `DP 부족 (${k.cost} 필요)` : `DP ${k.cost}`;
    return `<h3>${k.name}<small>${k.free ? '' : `${n} / ${k.max}`}</small></h3>${what}${full ? `<p class="done">${k.free ? '처음부터 쓸 수 있다' : '모두 배웠다'}</p>` : btn('KeyF', '배우기', `class="go" data-v="learn" ${L.canLearn(S, k) ? '' : 'disabled'}`, `<small>${why}</small>`)}`;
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
    land.innerHTML = canvas(S, o.thumb);
    if (!pos) { const [x, y] = at(); move(box.clientWidth / 2 - x, box.clientHeight / 2 - y); } else move(...pos);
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
