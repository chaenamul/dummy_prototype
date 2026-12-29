// 화면 글자와 버튼. 상태를 바꾸는 일은 act(…)로 main.js에 맡긴다.
window.UI = (function () {
  'use strict';
  const L = Logic, f = L.fmt, $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const pct = (p) => (+(p * 100).toFixed(1)).toLocaleString('en-US') + '%';

  // ── 단축키 아이콘 ──
  const mouse = (half, name) => `<svg viewBox="0 0 20 26" width="16" height="21" role="img" aria-label="${name}"><rect x="1.5" y="1.5" width="17" height="23" rx="8.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="${half}" fill="currentColor"/></svg>`;
  const LABEL = { Num: '0~9', Escape: 'Esc', Delete: 'Del', Mouse: mouse('M10 2v9H2v-1.5A7.5 7.5 0 0 1 10 2z', '좌클릭') };
  const kbd = (code) => `<kbd>${LABEL[code] || code.replace(/^(Key|Digit)/, '')}</kbd>`;
  // 단축키가 붙은 버튼. 누르면 main.js가 data-key로 이 버튼을 찾는다
  const btn = (key, label, o = '', after = '') => `<button type="button" data-key="${key}" ${o}><span>${label}${/disabled/.test(o) ? '' : kbd(key)}</span>${after}</button>`;
  const row = (keys, what) => `<li><span>${keys.map(kbd).join('')}</span>${what}</li>`;
  const CONTROLS = [['훈련장', row(['KeyW', 'KeyA', 'KeyS', 'KeyD'], '이동') + row(['Space'], '점프') + row(['Mouse'], '공격 (꾹 누르면 계속)') + row(['KeyF'], '모루, 상점, 제단 쓰기') + row(['KeyT'], '모루로 가기') + row(['KeyB'], '환생') + row(['Mouse', 'Num'], '슬롯머신 키패드 누르기') + row(['KeyG'], '검 목록') + row(['KeyR'], '무기 살펴보기')],
    ['모루', row(['KeyA', 'KeyD'], '검 넘기기') + row(['KeyF'], '강화, 제작 (꾹 누르면 계속)') + row(['KeyG'], '여러 번 강화') + row(['KeyR'], '손에 들기') + row(['Escape'], '닫기')],
    ['메뉴', row(['Tab'], '메뉴 열기, 닫기') + row(['KeyG'], '검 목록') + row(['KeyK'], '스킬트리') + row(['KeyQ', 'KeyE'], '탭 넘기기') + row(['Escape'], '뒤로, 닫기')]].map(([t, l]) => `<section><h3>${t}</h3><ul class="keys">${l}</ul></section>`).join('');

  function create(world, act) {
    let S = null, tab = 'anvil', pick = 0, lastBody = ''; // pick: 모루 메뉴에서 가운데 놓인 검
    const mods = () => L.modsOf(S);
    // 검의 그림. 다 그리려면 1초쯤 걸리므로 한 프레임에 하나씩, 지금 보는 검에서 가까운 것부터 채운다
    const pics = {}, thumb = (id) => `data-pic="${id}"`; let blank = true;
    function fill() {
      const l = [...document.querySelectorAll('img[data-pic]:not([src])')].filter((e) => { const u = pics[e.dataset.pic]; if (u) e.src = u; return !u; }); if (!l.length) { blank = false; return; } blank = true;
      const c = L.SWORD[$('panel').hidden || isOpen() ? S.held || L.SWORDS[0].id : at().id].i, far = (e) => Math.abs(L.SWORD[e.dataset.pic].i - c), id = l.reduce((a, b) => (far(b) < far(a) ? b : a)).dataset.pic; pics[id] = Sword.thumb(world, id); for (const e of l) if (e.dataset.pic === id) e.src = pics[id];
    }
    const refill = () => { blank = true; for (const e of document.querySelectorAll('img[data-pic]:not([src])')) if (pics[e.dataset.pic]) e.src = pics[e.dataset.pic]; };
    const seen = new Map(), put = (el, html) => { if (seen.get(el) !== html) { seen.set(el, html); el.innerHTML = html; } };
    const hide = (id, h) => { const e = $(id); if (e.hidden !== h) e.hidden = h; };

    // ── 골드와 DP ──
    let shownGold = 0;
    function tickGold(dt) {
      if (!S) return;
      const g = S.gold, k = 1 - Math.exp(-dt * 12);
      shownGold = Math.abs(g - shownGold) <= g * 0.002 + 0.5 ? g : shownGold + (g - shownGold) * k;
      const t = f(shownGold); if ($('gold').textContent !== t) $('gold').textContent = t;
    }
    const touch = () => document.body.classList.contains('touch');
    const newSword = () => { const m = mods(); return L.SWORDS.find((w) => L.ready(S, w.id) && L.craftCost(w.id, m) <= S.gold)?.id ?? null; }; // 지금 제작할 수 있는 새 검
    function purse() {
      const wait = L.pending(S); put($('dp'), `${L.fmt(S.dp)}${wait ? ` <i>(+${L.fmt(wait)})</i>` : ''}`); // 괄호: 지금 환생하면 받을 DP
      for (const [id, on] of [['anvil', !!newSword()], ['skill', L.SKILLS.some((k) => L.canLearn(S, k))]]) nav[id].classList.toggle('lit', on);
    }

    // ── 바라보는 허수아비의 이름과 체력 ── who: 지금 띄운 것. 'duel'은 도전용이고, 연습용과 상인, 슬롯머신은 그 물건(crowd.js, folk.js)이다
    let who = null, foeMax = 1, leftHp = 0, healOff = 0;
    const hpText = (now, max) => { $('hpText').textContent = `${f(now)} / ${f(max)}`; };
    const full = (cls = '') => { const a = $('hpFill'), b = $('hpLag'); a.className = cls; b.className = ''; a.style.transform = b.style.transform = 'scaleX(1)'; };
    // 막대를 was에서 now로 줄인다 (0~1). 잃은 만큼은 밝게 남았다가 뒤따라 줄어든다
    function drain(now, was) { const a = $('hpFill'), b = $('hpLag'); a.className = b.className = ''; a.style.transform = `scaleX(${now})`; b.style.transform = `scaleX(${was})`; void b.offsetWidth; b.className = 'drain'; b.style.transform = `scaleX(${now})`; }
    function foe() { foeMax = L.duelHp(S.stage); if (who !== 'duel') return; $('foeName').textContent = `도전 ${S.stage} · ${L.duelName(S.stage)}`; hpHeal(); }
    // dmg: 이번 공격에서 지금까지 도전용에 들어간 데미지, before: 바로 앞 타까지의 데미지
    function hpHit(dmg, hp, before = 0) { if (who !== 'duel') return; drain(Math.max(0, 1 - dmg / hp), Math.max(0, 1 - before / hp)); hpText(Math.max(0, hp - dmg), hp); }
    function hpHeal() { if (who !== 'duel') return; full('heal'); hpText(foeMax, foeMax); clearTimeout(healOff); healOff = setTimeout(() => { if ($('hpFill').className === 'heal') $('hpFill').className = ''; }, 300); }
    function watch(o) {
      $('foe').classList.toggle('on', !!o); if (!o) return; const fresh = o !== who; who = o;
      if (o === 'duel') { if (fresh) { $('hp').className = ''; foe(); } return; }
      if (o.npc) { const gone = !o.up, open = gone || (o.npc === 'slot' && S.slot.win > 0 && !o.busy), t = gone ? '0 / 1' : open ? '1 / 1' : '무적'; if (fresh) { full(); $('foeName').textContent = o.npc === 'slot' ? '슬롯머신 허수아비' : '상인 허수아비'; } if (fresh || $('hpText').textContent !== t) { $('hp').className = open ? '' : 'safe'; $('hpText').textContent = t; } const x = `scaleX(${+!gone})`; if ($('hpFill').style.transform !== x) $('hpFill').style.transform = $('hpLag').style.transform = x; return; }
      const hp = Math.max(0, o.hp), name = o.rich ? '보물 허수아비' : L.farmName(S.farm.p); if ($('foeName').textContent !== name) $('foeName').textContent = name;
      if (fresh) { $('hp').className = ''; full(); $('hpFill').style.transform = $('hpLag').style.transform = `scaleX(${hp / o.max})`; } else if (hp < leftHp) drain(hp / o.max, leftHp / o.max); else if (hp > leftHp) full();
      if (fresh || hp !== leftHp) hpText(hp, o.max); leftHp = hp;
    }

    let callT = 0;
    function call(big, small = '', ms = 1500) {
      const c = $('call'); clearTimeout(callT); c.innerHTML = `<span>${esc(big)}${small ? `<small>${esc(small)}</small>` : ''}</span>`;
      callT = setTimeout(() => c.replaceChildren(), ms);
    }
    let toastT = 0;
    function toast(text) { const e = $('toast'); clearTimeout(toastT); e.textContent = text; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); toastT = setTimeout(() => e.classList.remove('on'), 2200); }
    // 허수아비 곁의 한 점(v)에 매달린 숫자. 화면 자리는 매 프레임 place가 다시 잡는다
    const floats = [], MANY = touch() ? 40 : 90; // MANY: 한꺼번에 떠 있을 수 있는 수. 넘치면 오래된 것부터 지운다
    const SIZE = { crit: 56, big: 48, small: 26, weak: 30, heal: 24 };
    function number(text, tag, cls, v) {
      const d = document.createElement('div'), b = document.createElement('b'); b.className = cls;
      if (tag) { const s = document.createElement('small'); s.textContent = tag; b.append(s); }
      b.append(text); d.append(b); $('nums').append(d); if (floats.length > MANY) floats[0].off(); const px = SIZE[cls.split(' ').pop()] || 38, n = { d, v, half: (Math.max(text.length * px, tag.length * 22) * 0.62) / 2 + 4 }; // 폭은 어림한다. 재려면 숫자마다 화면을 다시 짜야 해서 느리다
      n.off = () => { const i = floats.indexOf(n); if (i >= 0) { d.remove(); floats.splice(i, 1); } }; floats.push(n); setTimeout(n.off, 1100);
    }
    function place(toScreen) { for (const { d, v, half } of floats) { const p = toScreen(v), w = innerWidth; d.style.visibility = p ? '' : 'hidden'; if (p) d.style.transform = `translate(${(p[0] > 0 && p[0] < w ? Math.max(half, Math.min(w - half, p[0])) : p[0]).toFixed(1)}px, ${p[1].toFixed(1)}px)`; } }

    // ── 매 프레임: 무엇을 보고 있는가에 따라 띄울 것 ──
    let comboN = 0;
    function comboTick({ n, left }, off) {
      const e = $('combo'), on = n > 1 && !off; if (e.hidden === on) e.hidden = !on; if (!on) { comboN = 0; return; }
      if (n !== comboN) { comboN = n; const [b, s] = e.children, full = n >= L.perk(S, 'cap'); b.textContent = `${n} 콤보`; s.textContent = `골드 +${pct(L.comboBonus(S))}${full ? ' 최대' : ''}`; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; }
      e.lastElementChild.style.transform = `scaleX(${Math.max(0, left / L.perk(S, 'time')).toFixed(3)})`;
    }
    function tick({ aim, auto, bench, craft, combo, inspect, attack, way, place }) {
      if (blank) fill();
      const walk = !bench && !craft, ask = walk && !touch() && !inspect, menu = bench || craft || isOpen();
      comboTick(combo, menu || inspect); watch(walk ? aim.look : null);
      $('cross').hidden = !walk; $('cross').className = aim.foe ? 'foe' : aim.use !== null ? 'use' : '';
      document.body.classList.toggle('look', !!inspect);
      hide('auto', !touch() || menu || !S.held); for (const id in nav) nav[id].setAttribute('aria-current', id === place);
      hide('look', menu || !S.held); $('look').setAttribute('aria-pressed', !!inspect);
      hide('bHit', menu || !S.held); $('bHit').classList.toggle('on', attack);
      hide('way', menu || !way || touch()); $('way').classList.toggle('right', way < 0);
      hide('info', !inspect); if (inspect) put($('info'), infoHTML());
      const what = ask ? { anvil: '모루 쓰기', shop: '허수아비 강화', altar: '환생' }[aim.use] : '', h = what ? `<div class="acts">${btn('KeyF', what, 'data-do="use"')}</div>` : '';
      put($('prompt'), h); hide('prompt', !h);
    }
    $('info').addEventListener('click', (e) => { if (e.target.closest('button')) act.inspect(); });
    $('prompt').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; FX.Sound.wake(); act[b.dataset.do](); b.blur(); });

    const spec = (id) => [['데미지', L.hitText(id)], ['공격 속도', L.speedOf(id, mods()).toFixed(2)]];
    // 강화 수치는 이름의 일부로 붙여 쓰고(줄이 나뉘어도 떨어지지 않는다), 오른쪽 끝에 그 검의 공격력을 적는다
    const nameOf = (w, lv) => `${w.name}\u00a0+${lv}`;
    const title = (w, lv, own = true) => `<h2><span>${own ? nameOf(w, lv) : w.name}</span><strong><i>공격력</i> ${f(L.atkOf(w.id, lv))}</strong></h2>`;
    const dl = (rows) => `<dl>${rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;

    // ── 무기 정보창 (살펴보기) ──
    function infoHTML() {
      const id = S.held, w = L.SWORD[id];
      return `${title(w, L.lvOf(S, id))}<p class="muted">${w.move.desc}</p>${dl([['전체 공격력', f(L.attack(S))], ...spec(id)])}
        <button type="button" class="close">${kbd('KeyR')}닫기</button>`;
    }

    // ── 모루 메뉴: 왼쪽부터 검을 넘기는 줄, 고른 검의 수치, 동작 버튼 ──
    // 옆으로 넘기는 한 줄(캐러셀)에서 가운데 온 검을 제작하고 강화한다. 가진 검과 그 다음 검 하나만 놓인다
    const last = () => L.SWORDS.filter((w) => L.shown(S, w.id)).length - 1, at = () => L.SWORDS[pick];
    const card = (w, i) => {
      const own = L.owned(S, w.id), open = own || L.known(S, w.id), c = L.craftCost(w.id, mods());
      return `<button type="button" data-do="pick" data-v="${i}" class="${open ? '' : 'lock'}"><img ${thumb(w.id)} alt="" draggable="false"><span>${own ? nameOf(w, L.lvOf(S, w.id)) : open ? w.name : '???'}</span>${own ? (S.held === w.id ? '<small>손에 든 검</small>' : '') : L.ready(S, w.id) ? `<em>${f(c)} 골드</em><small>제작 가능</small>` : ''}</button>`;
    };
    function swordHTML() {
      const w = at(), own = L.owned(S, w.id), m = mods(), lv = L.lvOf(S, w.id), power = (n) => L.atkOf(w.id, n); let info, acts = '';
      if (own) {
        const more = L.toMax(lv), nx = L.SWORDS[w.i + 1], c1 = L.enhCost(w.id, lv, m), cn = L.enhSum(w.id, lv, more, m);
        info = `${title(w, lv)}${dl(spec(w.id))}
          <div class="track ten"><i class="gold" style="width:${(1 - more / L.MAX) * 100}%"></i></div><p class="muted duel">${more ? `+${L.MAX}에 공격력 2배<b>${more}번 남음</b>` : '최대 강화'}</p>
          ${S.held === w.id ? '' : `<div class="acts">${btn('KeyR', '손에 들기', 'data-do="hold"')}</div>`}`;
        acts = !more ? (nx ? btn('KeyF', '다음 검', `class="go" data-do="pick" data-v="${nx.i}"`) : '<button type="button" disabled>최대 강화</button>') : btn('KeyF', '강화', `class="go" data-do="enh" data-v="1" data-hold ${S.gold < c1 ? 'disabled' : ''}`, `<small>${f(c1)} 골드</small><small>공격력 +${f(power(lv + 1) - power(lv))}</small>`)
          + btn('KeyG', `${more}번 강화`, `data-do="enh" data-v="${more}" data-hold ${S.gold < cn ? 'disabled' : ''}`, `<small>${f(cn)} 골드</small><small>공격력 +${f(power(lv + more) - power(lv))}</small>`);
      } else if (L.ready(S, w.id)) {
        const c = L.craftCost(w.id, m);
        info = `${title(w, 0, false)}${dl(spec(w.id))}`;
        acts = btn('KeyF', '제작', `class="go" data-do="craft" ${S.gold < c ? 'disabled' : ''}`, `<small>${f(c)} 골드</small>${S.gold < c ? '<small>골드 부족</small>' : ''}`);
      } else info = `<h2><span>${L.known(S, w.id) ? w.name : '???'}</span></h2><p class="muted">${L.SWORDS[w.i - 1].name} +${L.MAX}부터 제작할 수 있습니다.</p>`;
      return [info, acts];
    }
    // 줄은 한 번 만든 뒤 그대로 두고 달라진 칸만 바꾼다. 통째로 다시 그리면 줄이 처음 자리에서 다시 밀려온다
    function anvil() {
      const b = $('body'); if (!b.querySelector('.belt')) b.innerHTML = `<section class="rack"><div class="reel"><div class="belt" style="--i:${pick}"></div></div><p class="muted keyline pc">${kbd('KeyA')}${kbd('KeyD')}검 넘기기</p></section><section class="mine"></section><div class="do"></div>`;
      const belt = b.querySelector('.belt'), [info, acts] = swordHTML();
      L.SWORDS.slice(0, last() + 1).forEach((w, i) => {
        const h = card(w, i), old = belt.children[i]; if (old?.html === h) return;
        const box = document.createElement('div'); box.innerHTML = h; const nu = box.firstChild; nu.html = h; if (old) { nu.querySelector('img').replaceWith(old.querySelector('img')); old.replaceWith(nu); } else belt.append(nu);
      });
      while (belt.children.length > last() + 1) belt.lastChild.remove();
      put(b.querySelector('.mine'), info); put(b.querySelector('.do'), acts); refill(); center();
    }
    // 상점: 골드로 사는 업그레이드를 상품처럼 늘어놓는다. 이름과 레벨, 지금 값 → 산 뒤의 값, 그 아래 값이 적힌 구매 버튼. 마우스를 올리면(모바일은 누르면) 설명이 뜬다
    const art = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`, MAN = 'M12 3a2.6 2.6 0 1 0 0 5.200 2.600 2.600 0 0 0 0-5.200zM12 8.200V21M8 21h8', gold = (x, m) => f(x * L.yieldOf(S, S.farm.p) * m); // gold: 지금 등급에서 실제로 받는 골드
    const rich = () => L.perk(S, 'rich'), GOODS = { // [이름, 그림, 설명, 값을 읽는 법]
      grade: ['재질 업그레이드', art(MAN + 'M5 12h14M3 8l2-3 2 3M5 5v5M17 8l2-3 2 3M19 5v5'), () => `연습용 허수아비를 더 단단한 것으로 모두 바꿉니다. 레벨이 오를 때마다 체력이 2배가 되고, 맞힐 때와 처치할 때 받는 골드도 ${S.farm.p < L.backOf(S) ? '늘어납니다. 환생 배율로 이미 많이 벌고 있어서, 지난 생의 재질에 닿기 전까지는 조금씩만 늘어납니다.' : '2배가 됩니다.'} 일격에 썰 수 있을 만큼 강해졌을 때 올리는 것이 좋습니다.`],
      hit: ['타격당 골드', art('M4 20 13 11M11 9l4 4M14 10l6-7M4 5v4M2 7h4M18 15v4M16 17h4'), () => '연습용 허수아비를 한 번 맞힐 때마다 받는 골드가 늘어납니다. 썰지 못해도 받고, 여러 번 때리는 검은 때린 횟수만큼 받습니다.', (x) => gold(x, mods().gold)],
      kill: ['처치 골드', art('M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM9 9l6 6M15 9l-6 6'), () => '연습용 허수아비를 썰었을 때 받는 골드가 늘어납니다. 마지막 타격의 골드에 더해서 받습니다.', (x) => gold(x, mods().gold * mods().loot)],
      odds: ['보물 허수아비', art('M12 9a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM12 12.500v5M10.500 14l1.500-1.500M12 2v3M5 4.500l1.800 2.200M19 4.500l-1.800 2.200'), () => `연습용 허수아비가 새로 설 때 황금빛 보물 허수아비가 나올 확률이 올라갑니다. 보물 허수아비는 체력이 같고 골드를 ${rich()}배로 줍니다.`, pct],
      rich: ['보물 주머니', art('M8 3h8l-2 5h-4zM10 8c-4 3-6 6-6 9a4 4 0 0 0 4 4h8a4 4 0 0 0 4-4c0-3-2-6-6-9M12 12.500v5'), () => '보물 허수아비를 맞히거나 썰었을 때 받는 골드의 배율이 올라갑니다.', (x) => `x${x}`],
      combo: ['콤보 골드', art('M4 19 14 5M9 20 19 6M3 9l4-4M17 21l4-4'), () => `온전한 연습용 허수아비를 일격에 이어서 썰면 콤보가 쌓입니다. 콤보 하나마다 더 받는 골드가 늘어납니다. 지금은 ${L.perk(S, 'cap')}콤보에서 골드를 ${pct(L.perk(S, 'combo') * L.perk(S, 'cap'))} 더 받습니다.`, (x) => `+${pct(x)}`],
      cap: ['콤보 한도', art('M4 20h4v-5h4v-5h4V5h4M15 3h5v5'), () => '골드를 더 받을 수 있는 콤보의 한도가 올라갑니다. 한도를 넘겨도 콤보는 이어지지만 골드는 더 늘지 않습니다.', (x) => `${x}콤보`],
      time: ['콤보 시간', art('M12 5a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 9v4l3 2M9 2h6'), () => '일격에 썬 뒤 이 시간 안에 다음 허수아비를 일격에 썰어야 콤보가 이어집니다. 그 시간이 길어집니다. 허수아비가 다시 서기를 기다리는 동안에는 시간이 흐르지 않습니다.', (x) => `${x}초`],
    };
    const bare = (p) => L.farmName(p).replace(' 허수아비', '');
    function shopHTML() {
      const { p } = S.farm;
      return `<div class="shop">${L.WARES.map(({ id }) => {
        const [name, pic, , say] = GOODS[id], { cost, full, shut, lv } = L.ware(S, id);
        const now = id === 'grade' ? bare(p) : say(L.perk(S, id)), next = id === 'grade' ? (shut ? '???' : bare(p + 1)) : say(L.perk(S, id, lv));
        const label = full ? '최대' : shut ? '도전 필요' : `${f(cost)} 골드`;
        return `<article data-id="${id}" class="${full || shut ? 'shut' : ''}">${pic}<h3>${name}</h3><small>레벨 ${lv}</small><p class="step">${full ? `<b>${now}</b>` : `<span>${now}</span><b>${next}</b>`}</p><button type="button" class="go" data-do="buy" data-v="${id}" data-hold aria-label="${name} ${label}" ${L.canBuy(S, id) ? '' : 'disabled'}>${label}</button></article>`;
      }).join('')}</div>`;
    }
    // 상품의 설명. 그 상품 위에 띄운다
    let told = null; // 설명이 떠 있는 상품
    function tell(id = told) {
      told = id; const e = $('hint'), a = id && tab === 'shop' && !$('panel').hidden && $('body').querySelector(`[data-id=${id}]`); if (!a) { told = null; hide('hint', true); return; }
      const { shut, full } = L.ware(S, id); put(e, `<h3>${GOODS[id][0]}</h3><p>${GOODS[id][2]()}</p>${shut ? '<p class="need">지금 재질로는 여기까지입니다. 도전용 허수아비를 썰면 다음 재질을 살 수 있습니다.</p>' : full ? '<p class="need">최대 레벨입니다.</p>' : ''}`); hide('hint', false);
      const r = a.getBoundingClientRect(), w = e.offsetWidth, x = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)); e.style.left = x + 'px'; e.style.top = Math.max(8, r.top - e.offsetHeight - 14) + 'px'; e.style.setProperty('--tail', r.left + r.width / 2 - x + 'px');
    }
    $('body').addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') tell(e.target.closest('article')?.dataset.id || null); });
    $('body').addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') tell(null); });
    $('body').addEventListener('scroll', () => tell(null));
    $('body').addEventListener('click', (e) => { const a = e.target.closest('article'); if (touch() && a && !e.target.closest('button:not(:disabled)')) tell(told === a.dataset.id ? null : a.dataset.id); });
    // 고른 것을 가운데로 민다
    function center() {
      const belt = $('body').querySelector('.belt'); if (!belt) return;
      belt.style.setProperty('--i', pick); belt.style.setProperty('--d', '0px');
      for (const b of belt.querySelectorAll('button')) b.setAttribute('aria-pressed', +b.dataset.v === pick);
    }
    function choose(t) { t = Math.max(0, Math.min(last(), t)); if (t === pick) return center(); pick = t; FX.Sound.click(); panel(); act.peek(); }
    const slide = (code) => { const n = { KeyA: -1, KeyD: 1 }[code]; if (!n || !$('body').querySelector('.reel')) return false; choose(pick + n); return true; };
    // 끌어서 넘기기와 휠
    let drag = null, slid = false, wheelT = 0;
    $('body').addEventListener('pointerdown', (e) => { slid = false; const r = e.target.closest('.reel'); if (r && !e.button) drag = { id: e.pointerId, x: e.clientX, d: 0, belt: r.firstElementChild }; });
    addEventListener('pointermove', (e) => { if (!drag || e.pointerId !== drag.id) return; drag.d = e.clientX - drag.x; if (Math.abs(drag.d) > 6) slid = true; if (slid) { drag.belt.classList.add('held'); drag.belt.style.setProperty('--d', drag.d + 'px'); } });
    for (const end of ['pointerup', 'pointercancel']) addEventListener(end, (e) => {
      if (!drag || e.pointerId !== drag.id) return; const { d, belt } = drag; drag = null; if (!slid) return;
      const [a, b] = belt.querySelectorAll('button'), n = d / (b.offsetLeft - a.offsetLeft); void belt.offsetWidth; belt.classList.remove('held');
      choose(pick - (Math.round(n) || (Math.abs(d) > 30 ? Math.sign(d) : 0)));
    });
    $('body').addEventListener('wheel', (e) => { if (!e.target.closest('.reel')) return; e.preventDefault(); const d = e.deltaX || e.deltaY, t = performance.now(); if (Math.abs(d) < 4 || t - wheelT < 110) return; wheelT = t; choose(pick + Math.sign(d)); }, { passive: false });

    function panel() {
      if (!S || $('panel').hidden) return tell(null);
      $('panelName').textContent = tab === 'shop' ? '허수아비 강화' : '모루'; $('panel').setAttribute('aria-label', $('panelName').textContent); $('panel').dataset.tab = tab;
      if (tab === 'anvil') return anvil();
      const h = shopHTML(); if (h !== lastBody) { lastBody = h; const b = $('body'), y = b.scrollTop; b.innerHTML = h; b.scrollTop = y; } tell();
    }
    // t: 'anvil' 모루, 'shop' 상점. 모루는 제작할 수 있는 새 검이 있으면 그 검을, 없으면 손에 든 검을 가운데 놓는다
    function show(t) { tab = t; lastBody = ''; told = null; $('body').replaceChildren(); if (tab === 'anvil') pick = L.SWORD[newSword() || S.held].i; panel(); $('body').scrollTop = 0; }
    function doIt(b) {
      const d = b.dataset.do, v = b.dataset.v;
      if (d === 'leave') return act.leave();
      if (d === 'enh') return act.enhance(at().id, +v);
      if (d === 'craft') return act.craft(at().id);
      if (d === 'hold') return act.hold(at().id);
      if (d === 'buy') return act.buy(v);
      if (d === 'pick') return choose(+v);
    }
    // 누르고 있으면 이어서 하는 버튼(data-hold). 값이 바뀌면 버튼이 새로 그려지므로 단축키로 다시 찾는다
    let holding = 0, held = false; const holdOff = () => { clearInterval(holding); holding = 0; };
    $('body').addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-hold]'); held = false; if (!b || e.button) return; const q = b.dataset.key ? `[data-key=${b.dataset.key}]` : `[data-v=${b.dataset.v}]`, t0 = performance.now(); holdOff(); holding = setInterval(() => { if (performance.now() - t0 < 380) return; held = true; const x = $('body').querySelector(q); if (x && !x.disabled) doIt(x); }, 80); });
    for (const end of ['pointerup', 'pointercancel', 'blur']) addEventListener(end, holdOff);
    $('panel').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || b.disabled || (slid && b.closest('.reel')) || (held && e.detail)) return;
      FX.Sound.wake(); doIt(b);
    });

    // ── 늘 떠 있는 버튼 ──
    function auto(on) { $('auto').setAttribute('aria-pressed', on); put($('auto'), `자동 베기 ${on ? '끄기' : '켜기'}`); }
    put($('tabs'), '메뉴' + kbd('Tab')); put($('toSkill'), '스킬' + kbd('KeyK')); put($('grab'), `${kbd('Mouse')}시점 조작`); put($('bHit'), '공격' + kbd('Mouse')); put($('look'), '무기 살펴보기' + kbd('KeyR'));
    put($('leave'), '닫기' + kbd('Escape'));
    if (!touch()) document.body.insertBefore($('purse'), $('nav')); // PC에서는 골드와 DP 창이 메뉴에 가리지 않고 늘 왼쪽 아래에 있다. 모루나 상점을 열면 그 위로 올라간다
    for (const [id, run] of [['auto', act.auto], ['toSkill', () => act.skills()], ['tReborn', act.altar], ['tMenu', act.pause], ['tabs', () => act.menu()], ['look', act.inspect]]) $(id).onclick = (e) => { FX.Sound.wake(); e.currentTarget.blur(); run(); };

    // ── 모바일 내비게이션 바. 가운데는 연습 공간, 나머지는 그것을 쓰는 자리로 가거나 창을 연다 ──
    const icon = (d, box = 24) => `<svg viewBox="0 0 ${box} ${box}" aria-hidden="true"><path d="${d}"/></svg>`;
    const NAV = [['anvil', '모루', icon('M3 7h13c0 3 2 4 5 4-1 3-5 4-7 4v2l3 3H7l3-3v-2C6 15 3 12 3 7z')], ['shop', '상점', icon('M4 10v10h16V10M3 10l2-6h14l2 6zM9 20v-6h6v6')], ['slot', '슬롯', icon('M3 6h15v12H3zM8 6v12M13 6v12M18 12h3V6')], ['yard', '', '<svg viewBox="0 0 48 48" aria-hidden="true"><path class="blade" d="M39 6l1 7-20 20-5-5z"/><path d="M11 25l12 12M15 33l-7 7M5 22C7 13 13 7 22 5M28 43c8-2 14-8 16-17"/></svg>'], ['duel', '도전', icon('M5 21V4l13 4-13 5')], ['list', '검', icon('M13 4l7 7-3 3-7-7zM11.500 8.500 3.500 16.500l4 4 8-8')], ['skill', '스킬', icon('M12 3.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM5.500 16a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM18.500 16a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM12 8.500v4M5.500 16v-3.500h13V16')]];
    $('nav').innerHTML = NAV.map(([id, name, pic]) => `<button type="button" data-v="${id}" ${name ? '' : 'aria-label="연습 공간으로"'}>${pic}${name ? `<span>${name}</span>` : ''}</button>`).join('');
    const nav = Object.fromEntries([...$('nav').children].map((b) => [b.dataset.v, b]));
    $('nav').onclick = (e) => { const b = e.target.closest('button'); if (b) { FX.Sound.wake(); b.blur(); act.go(b.dataset.v); } };

    // ── 창 ──
    // out: 창 밖을 눌러도 Esc를 누른 것처럼 닫힌다. 때리던 중에 뜬 창이 바로 닫히지 않게 잠깐은 듣지 않는다
    let onEsc = null, out = false, born = 0, onBack = false, leaf = null; // leaf: 모바일 내비게이션 바가 함께 보이는 창('list' 검 목록, 'skill' 스킬트리), onEsc: Esc를 누르면 할 일
    $('modal').addEventListener('pointerdown', (e) => { onBack = e.target === e.currentTarget; });
    $('modal').addEventListener('click', (e) => { if (out && onBack && e.target === e.currentTarget && performance.now() - born > 700) { FX.Sound.click(); escape(); } });
    function modal(html, opt = {}) {
      $('modal').hidden = false; leaf = opt.leaf || null; $('modal').className = opt.cls || ''; $('sheet').innerHTML = html; refill(); onEsc = opt.esc || null; out = !!opt.out; born = performance.now();
      $('sheet').onclick = (e) => { const b = e.target.closest('button'); if (b && !b.disabled) opt.pick?.(b.dataset.v, b); };
    }
    const escape = () => onEsc?.();
    const close = () => { $('modal').hidden = true; leaf = null; $('sheet').innerHTML = ''; };
    const isOpen = () => !$('modal').hidden;

    // ── 스킬트리. PC에서는 메뉴의 탭으로, 모바일에서는 창 하나로 나온다 ──
    // 마우스는 마디에 올리기만 해도 말풍선이 뜬다. 마디와 말풍선 둘레를 벗어나면 닫히고, 그 안에서도 다른 마디에 올라가면 그리로 바뀐다. 터치는 눌러서 연다
    let sel = null, redraw = null, sure = false; // sel: 말풍선이 떠 있는 스킬, sure: 초기화를 한 번 눌렀다
    const dpText = () => `<b class="dp">DP ${f(S.dp)}</b>`;
    const LOCK = `<div class="shutwood"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4M12 15v2.500"/></svg><p>최초 환생 이후부터 활성화됩니다</p></div>`;
    function woods(id) { // id: 이 스킬을 골라 둔 채로 연다
      if (!L.opened(S)) { $('sheet').querySelector('.woods').innerHTML = LOCK; redraw = () => {}; return; }
      sel = id || null; sure = false; const el = $('sheet').querySelector('.woods'), o = { btn }; Tree.mount(el);
      let inside = false; // 마우스가 말풍선의 영역에 들어온 적이 있는가. 밖에서 열린 말풍선은 한 번 들어왔다 나가야 닫힌다
      const pick = (v) => { inside = !!v; if (v === sel) return; sel = v; Tree.pick(S, sel, o); };
      redraw = () => {
        Tree.draw(S, sel, o); for (const b of $('sheet').querySelectorAll('.dp')) b.outerHTML = dpText();
        const n = L.wipeGain(S), c = L.wipeCost(S); el.querySelector('.wipe')?.remove(); if (n) el.insertAdjacentHTML('beforeend', btn('KeyR', sure ? '정말 초기화' : '스킬 초기화', `class="wipe" data-v="wipe" ${S.gold < c ? 'disabled' : ''}`, `<small>DP +${n}, ${f(c)} 골드 사용</small>`));
      };
      if (id) Tree.center(id); redraw();
      el.onpointermove = (e) => {
        if (e.pointerType !== 'mouse' || Tree.held()) return; const b = e.target.closest('.node');
        if (b) pick(b.dataset.v); else if (sel && Tree.near(e.clientX, e.clientY)) inside = true; else if (inside) pick(null);
      };
      el.onpointerleave = (e) => { if (e.pointerType === 'mouse' && inside && !Tree.held()) pick(null); };
      el.onclick = (e) => {
        if (Tree.slid()) return e.stopPropagation(); if (e.target.closest('.tip, .wipe')) return;
        const b = e.target.closest('.node'); if (!b && !sel) return; e.stopPropagation(); if (e.pointerType === 'mouse') { if (b) pick(b.dataset.v); return; }
        FX.Sound.click(); pick(!b || b.dataset.v === sel ? null : b.dataset.v);
      };
    }
    function wipe() { FX.Sound.click(); if (sure) act.wipe(); sure = !sure; redraw(); }
    const learn = () => { sure = false; act.learn(sel); redraw(); };
    function skillModal(done, id) {
      const shut = () => { redraw = null; close(); done(); };
      modal(`<header><h2 id="modalTitle">스킬트리</h2>${L.opened(S) ? dpText() : ''}${btn('KeyK', '닫기', 'data-v="x"')}</header><div class="woods"></div>`, { cls: 'tree', leaf: 'skill', out: true, esc: shut, pick: (v) => { if (v === 'x') shut(); else if (v === 'learn') learn(); else if (v === 'wipe') wipe(); } });
      woods(id);
    }
    addEventListener('resize', () => redraw?.());

    // ── 검 목록: 가진 검을 한눈에 보고, 눌러서 바꿔 든다. 다음에 만들 검은 모루와 같이 검은 윤곽(아는 검이면 생김새와 이름)으로, 그 뒤의 검은 빈칸에 ???만 적는다 ──
    const seek = () => { const p = $('sheet').querySelector('.page'), b = p.querySelector('.swords [aria-pressed]'); if (b) p.scrollTop += b.getBoundingClientRect().top - p.getBoundingClientRect().top - (p.clientHeight - b.offsetHeight) / 2; }; // 손에 든 검이 보이게 넘긴다
    function swordsHTML() {
      const own = L.SWORDS.filter((w) => L.owned(S, w.id)).length;
      return `<div class="total"><p class="atk"><small>전체 공격력</small>${f(L.attack(S))}</p><p class="muted">${f(L.swordAtk(S))}(무기 공격력) + ${f(mods().atk)}(스킬)</p><b>${own} / ${L.SWORDS.length}</b></div><div class="swords">${L.SWORDS.map((w) => {
        if (!L.owned(S, w.id)) { const open = L.known(S, w.id); if (w.i < Math.max(S.seen, S.met)) return `<div class="past"><img ${thumb(w.id)} alt="">${title(w, 0, false).replace(/h2/g, 'h3')}${dl(spec(w.id))}<b>지난 생에 본 검</b></div>`; if (!L.shown(S, w.id)) return '<div class="none">???</div>'; return `<div class="none next${open ? '' : ' lock'}"><img ${thumb(w.id)} alt=""><span>${open ? w.name : '???'}</span></div>`; }
        const on = S.held === w.id; return `<button type="button" data-v="hold:${w.id}" ${on ? 'aria-pressed="true" disabled' : ''}><img ${thumb(w.id)} alt="">${title(w, L.lvOf(S, w.id)).replace(/h2/g, 'h3')}${dl(spec(w.id))}<b>${on ? '손에 든 검' : '눌러서 들기'}</b></button>`;
      }).join('')}</div>`;
    }
    const take = (v) => { act.hold(v.slice(5)); };

    // ── PC의 메뉴: 검 목록, 스킬트리, 옵션을 탭으로 오간다. 조작법과 기록은 옵션 안에서 한 단계 더 들어간다 ──
    const PAGES = [['swords', '검 목록'], ['skill', '스킬트리'], ['opts', '옵션']], INNER = { keys: '조작법', stats: '기록', debug: '디버그' }; let page = 'swords', turnPage = null;
    const inner = (p, body) => `<div class="inner">${btn('Escape', '뒤로', 'data-v="back"')}<h3>${INNER[p]}</h3></div>${body}`, arrow = (n) => `<button type="button" class="turn" data-v="turn:${n}" aria-label="${n < 0 ? '이전' : '다음'} 탭">${n < 0 ? '<i class="l"></i>' + kbd('KeyQ') : kbd('KeyE') + '<i class="r"></i>'}</button>`;
    function menuModal(resume, reset, want, id) {
      const shut = () => { redraw = turnPage = null; close(); resume(); };
      const open = (p, at) => {
        page = p; redraw = null; const tab = INNER[p] ? 'opts' : p; onEsc = INNER[p] ? () => { FX.Sound.click(); open('opts'); } : shut;
        $('sheet').innerHTML = `<header><nav role="tablist">${PAGES.map(([v, n]) => { const on = v === tab; return `${on ? arrow(-1) : ''}<button type="button" role="tab" data-v="tab:${v}" aria-selected="${on}" ${on ? 'id="modalTitle"' : ''}>${n}${v === 'skill' && L.opened(S) ? dpText() : ''}</button>${on ? arrow(1) : ''}`; }).join('')}</nav>${btn(INNER[p] ? 'Tab' : 'Escape', '닫기', 'data-v="x"')}</header>${p === 'skill' ? '<div class="woods"></div>' : `<div class="page ${p === 'swords' ? 'wide' : ''}">${{ swords: swordsHTML, stats: () => inner(p, statRows() + learned()), keys: () => inner(p, `<div class="howto">${CONTROLS}</div>`), debug: () => inner(p, debugHTML()), opts: optsHTML }[p]()}</div>`}`;
        if (p === 'swords') { refill(); seek(); } if (p === 'skill') woods(at); if (p === 'opts') optsWire(); if (p === 'debug') debugWire();
      };
      modal('', { cls: 'tree book', out: true, esc: shut, pick: (v, b) => {
        if (v === 'x') shut(); else if (v === 'back') escape(); else if (v.startsWith('turn:')) turnPage(+v.slice(5)); else if (v === 'learn') learn(); else if (v === 'wipe') wipe(); else if (v.startsWith('tab:')) { FX.Sound.click(); open(v.slice(4)); } else if (v === 'mute') { act.mute(); open('opts'); } else if (v.startsWith('give:')) give(v.slice(5)); else if (v === 'arm') { act.arm(); open('debug'); } else if (v.startsWith('hold:')) { take(v); const y = $('sheet').querySelector('.page').scrollTop; open('swords'); $('sheet').querySelector('.page').scrollTop = y; }
        else if (v === 'reset') { if (b.dataset.sure) { redraw = turnPage = null; close(); reset(); } else { b.dataset.sure = 1; b.innerHTML = `<span>정말 전부 지우기${kbd('Delete')}</span>`; } }
      } });
      turnPage = (n) => { FX.Sound.click(); const i = PAGES.findIndex(([v]) => v === (INNER[page] ? 'opts' : page)); open(PAGES[(i + n + PAGES.length) % PAGES.length][0]); };
      open(want || (INNER[page] ? 'opts' : page), id);
    }
    const toPage = (to) => (page === to ? escape() : turnPage(PAGES.findIndex(([v]) => v === to) - PAGES.findIndex(([v]) => v === (INNER[page] ? 'opts' : page)))); // K, G: 스킬트리와 검 목록 탭으로, 이미 거기면 닫는다
    // 옵션
    const SLIDES = [['vol', '소리 크기', 0, 1, 0.05], ['sens', '시점 감도', 0.2, 3, 0.01, true]], cent = (v) => Math.round(v * 100); // 마지막 true: 숫자를 직접 적는 칸이 붙는다
    const optsHTML = () => `<div class="opts">${btn('KeyM', S.opts.mute ? '소리 꺼짐' : '소리 켜짐', 'data-v="mute"')}${SLIDES.map(([k, n, lo, hi, step, typed]) => `<label><span>${n}</span><input type="range" min="${lo}" max="${hi}" step="${step}" value="${S.opts[k]}" data-o="${k}" aria-label="${n}">${typed ? `<b><input type="number" inputmode="numeric" min="${cent(lo)}" max="${cent(hi)}" step="1" value="${cent(S.opts[k])}" aria-label="${n} 숫자 입력">%</b>` : `<b>${cent(S.opts[k])}%</b>`}</label>`).join('')}<div class="pair"><button type="button" data-v="tab:keys">조작법</button><button type="button" data-v="tab:stats">기록</button></div><button type="button" data-v="tab:debug">디버그</button><hr>${btn('Delete', '처음부터 다시', 'data-v="reset"')}<p class="muted">진행 상황은 이 브라우저에만 저장됩니다.</p></div>`;
    function optsWire() {
      for (const i of $('sheet').querySelectorAll('[data-o]')) {
        const out = i.nextElementSibling, box = out.querySelector('input'), k = i.dataset.o;
        i.oninput = () => { if (box) box.value = cent(i.value); else out.textContent = cent(i.value) + '%'; act.option(k, +i.value); };
        i.onchange = () => { i.blur(); FX.Sound.click(); };
        if (!box) continue;
        // 적는 동안에는 범위 안의 수만 바로 적용하고, 다 적으면 범위에 맞춰 고친다. 비워 두면 쓰던 값으로 돌아간다
        const set = (n) => { i.value = n / 100; act.option(k, n / 100); };
        box.onfocus = () => box.select();
        box.oninput = () => { const n = Math.round(box.value); if (box.value !== '' && n >= +box.min && n <= +box.max) set(n); };
        box.onchange = () => { if (box.value !== '') set(Math.min(+box.max, Math.max(+box.min, Math.round(box.value)))); };
        box.onblur = () => { box.value = cent(S.opts[k]); };
        box.onkeydown = (e) => { if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); box.blur(); } };
      }
    }
    // 디버그: 적은 만큼 골드와 DP를 받고, 모든 검을 얻거나 되돌린다. 1.5M, 3aa처럼 단위를 붙여 적어도 된다
    const debugHTML = () => `<div class="opts debug">${[['gold', '골드', '예: 1.5M, 3aa'], ['dp', 'DP', '예: 100']].map(([k, n, eg]) => `<label><span>${n}</span><input type="text" autocomplete="off" spellcheck="false" maxlength="24" data-d="${k}" placeholder="${eg}" aria-label="받을 ${n}"><button type="button" data-v="give:${k}">받기</button><small>지금 ${f(S[k])}</small></label>`).join('')}<hr><button type="button" data-v="arm">${S.loan ? '무기 되돌리기' : '모든 무기 획득'}</button><p class="muted">${S.loan ? '모든 무기를 얻기 전의 검으로 돌아갑니다. 그동안 강화한 것은 사라집니다.' : '없는 검을 모두 +0으로 얻습니다. 언제든 되돌릴 수 있습니다.'}</p></div>`;
    function give(k) {
      const box = $('sheet').querySelector(`[data-d=${k}]`), x = L.parse(box.value); box.classList.toggle('bad', x === null || (k === 'dp' && x < 1)); if (box.classList.contains('bad')) return;
      act.give(k, x); box.parentElement.querySelector('small').textContent = `지금 ${f(S[k])}`;
    }
    function debugWire() { for (const box of $('sheet').querySelectorAll('[data-d]')) { box.oninput = () => box.classList.remove('bad'); box.onkeydown = (e) => { if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); give(box.dataset.d); } else if (e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); box.blur(); } }; } }
    // Q, E: 앞에 나온 메뉴의 탭을 옆으로 넘긴다
    function turn(n) {
      if (!turnPage) return false; turnPage(n); return true;
    }
    const span = (s) => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + '시간 ' : '') + m + '분 ' + Math.floor(s % 60) + '초'; };
    const num = (n) => n.toLocaleString('en-US');
    const statRows = () => { const t = S.stats; return `<dl><dt>성공한 도전</dt><dd>${num(t.duel)}</dd>${S.births ? `<dt>환생</dt><dd>${num(S.births)}번</dd>` : ''}<dt>썬 연습용 허수아비</dt><dd>${num(t.cut)}</dd><dt>썬 보물 허수아비</dt><dd>${num(t.rich)}</dd><dt>최고 콤보</dt><dd>${num(t.combo)}</dd><dt>가장 센 한 방</dt><dd>${f(t.top)}</dd><dt>공격한 횟수</dt><dd>${num(t.swings)}</dd>${t.spins ? `<dt>슬롯머신</dt><dd>${num(t.spins)}번</dd><dt>받은 당첨금</dt><dd>${f(t.won)}</dd>` : ''}<dt>제작한 검</dt><dd>${t.crafted}</dd><dt>강화</dt><dd>${num(t.enh)}</dd><dt>얻은 DP</dt><dd>${num(t.dp)}</dd><dt>사용한 골드</dt><dd>${f(S.spent)}</dd><dt>훈련한 시간</dt><dd>${span(t.time)}</dd></dl>`; };
    // 배운 스킬 가운데 값을 올려 주는 것들
    const learned = () => { const l = L.SKILLS.filter((k) => S.skills[k.id] && k.stat).map((k) => `<li><b>${k.name} ${S.skills[k.id]}레벨</b>${k.stat} ${Tree.say(k, S.skills[k.id])}</li>`).join(''); return l ? `<h3>배운 스킬</h3><ul class="perks">${l}</ul>` : ''; };
    // 모바일의 일시정지 메뉴. 옵션 안에 소리와 기록이 있다
    function pauseModal(resume, reset) {
      const back = () => { close(); resume(); }, again = () => pauseModal(resume, reset);
      modal(`<h2 id="modalTitle">메뉴</h2><div class="list">${btn('Escape', '계속하기', 'class="go" data-v="resume"')}${btn('KeyG', '검 목록', 'data-v="swords"')}${btn('KeyK', '스킬트리', 'data-v="skill"')}${btn('Tab', '옵션', 'data-v="opts"')}</div>`, {
        out: true, esc: back, pick: (v) => { if (v === 'resume') back(); else if (v === 'swords') listModal(back, again); else if (v === 'skill') { back(); act.skills(); } else optsModal(back, reset, again); } });
    }
    function optsModal(resume, reset, back) {
      const mute = () => `<span>${S.opts.mute ? '소리 꺼짐' : '소리 켜짐'}${kbd('KeyM')}</span>`;
      modal(`<h2 id="modalTitle">옵션</h2><div class="list">${btn('KeyM', '', 'data-v="mute"')}<button type="button" data-v="stats">기록</button><button type="button" data-v="debug">디버그</button>${btn('Tab', '뒤로', 'class="go" data-v="x"')}</div>`, {
        out: true, esc: resume, pick: (v, b) => { if (v === 'x') back(); else if (v === 'debug') debugModal(resume, () => optsModal(resume, reset, back)); else if (v === 'stats') statsModal(resume, reset, () => optsModal(resume, reset, back)); else { act.mute(); b.innerHTML = mute(); } } });
      $('sheet').querySelector('[data-v=mute]').innerHTML = mute();
    }
    function debugModal(resume, back) {
      modal(`<h2 id="modalTitle">디버그</h2>${debugHTML()}<div class="list">${btn('Tab', '뒤로', 'class="go" data-v="x"')}</div>`, { out: true, esc: resume, pick: (v) => { if (v === 'x') back(); else if (v === 'arm') { act.arm(); debugModal(resume, back); } else if (v?.startsWith('give:')) give(v.slice(5)); } }); debugWire();
    }
    function listModal(resume, back) {
      const was = $('sheet').querySelector('.swords'), y = $('sheet').querySelector('.page')?.scrollTop || 0;
      modal(`<header><h2 id="modalTitle">검 목록</h2>${btn('Tab', '뒤로', 'data-v="x"')}</header><div class="page wide">${swordsHTML()}</div>`, { cls: 'tree', leaf: 'list', out: true, esc: resume, pick: (v) => { if (v === 'x') return back(); take(v); listModal(resume, back); } }); if (was) $('sheet').querySelector('.page').scrollTop = y; else seek();
    }
    const bag = (resume) => { const back = () => { close(); resume(); }; listModal(back, back); }; // 모바일 내비게이션 바에서 바로 여는 검 목록
    function statsModal(resume, reset, back) {
      modal(`<h2 id="modalTitle">기록</h2>${statRows()}${learned()}
        <p class="muted">진행 상황은 이 브라우저에만 저장됩니다.</p><div class="row">${btn('Delete', '처음부터 다시', 'data-v="reset"')}${btn('Tab', '뒤로', 'class="go" data-v="x"')}</div>`, {
        out: true, esc: resume, pick: (v, b) => { if (v !== 'reset') return back(); if (b.dataset.sure) { close(); reset(); } else { b.dataset.sure = 1; b.innerHTML = `<span>정말 전부 지우기${kbd('Delete')}</span>`; } } });
    }
    // 환생: 받을 DP와 무엇을 내려놓는지 보여 주고 묻는다
    const times = (x) => (x < 1000 ? +x.toFixed(1) : f(x));
    function rebirthModal(done) {
      const shut = () => { close(); done(); };
      modal(`<h2 id="modalTitle">환생</h2><p class="gain"><small>받을 DP</small>+${f(L.pending(S))}</p><dl class="keep"><dt>골드 배율</dt><dd>x${times(L.riseTo(S))}</dd><dt>처음으로</dt><dd>검, 골드, 허수아비 재질, 도전</dd><dt>그대로</dt><dd>나머지 상점 레벨, 스킬, DP</dd></dl>
        <div class="row">${btn('Escape', '아직', 'data-v="x"')}${btn('KeyF', '환생하기', 'class="go" data-v="go"')}</div>`, { out: true, esc: shut, pick: (v) => { if (v === 'go') { close(); act.rebirth(); } else shut(); } });
    }
    const veil = (on) => $('veil').classList.toggle('on', on);
    function endModal(done) {
      modal(`<h2 id="modalTitle">태양 허수아비를 한칼에 썰었습니다</h2><p>이 너머에는 공허 허수아비가 끝없이 서 있습니다.</p>${statRows()}<div class="row">${btn('Enter', '공허로 나아가기', 'class="go"')}</div>`, { pick: () => { close(); done(); }, esc: () => { close(); done(); } });
    }

    // 지금 앞에 나온 화면에서 이 단축키가 붙은 버튼
    function hotkey(code) {
      const at = isOpen() ? ['#sheet'] : !$('panel').hidden ? ['#panel', '#purse'] : ['#hud', '#purse'];
      for (const q of at) for (const b of document.querySelectorAll(`${q} [data-key="${code}"]`)) if (!b.disabled && b.getClientRects().length) return b;
      return null;
    }

    return {
      kbd, set(s) { S = s; shownGold = s.gold; lastBody = ''; tab = 'anvil'; pick = 0; sel = redraw = turnPage = null; Tree.forget(); close(); },
      refresh() { purse(); panel(); }, foe, hpHit, hpHeal, call, toast, number, place, tick, panel, show, slide, tickGold, newSword, sword: () => (tab === 'anvil' ? at().id : S.held),
      auto, skillModal, menuModal, toPage, turn, leafOpen: () => (isOpen() ? leaf : null), menuOpen: () => !!turnPage, pauseModal, bag, rebirthModal, veil, endModal, isOpen, escape, hotkey,
    };
  }
  return { create };
})();
