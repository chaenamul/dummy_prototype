// 브라우저 콘솔용 자동 조작 도우미. 게임에는 포함되지 않는다.
//   await import('/tests/bot.js')  →  await bot.cut()
window.bot = {
  log: [], running: false,
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  wait: (f, ms = 9000) => new Promise((r) => { const t = performance.now(); (function k() { if (f()) return r(true); if (performance.now() - t > ms) return r(false); setTimeout(k, 4); })(); }),
  key(code, up = true) { dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true })); if (up) dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true })); },
  // 그 자리로 옮겨 서서 한 점을 바라본다
  stand(x, z, tx, ty, tz) { const d = Math.hypot(tx - x, tz - z); Game.player.place({ x, z, yaw: Math.atan2(-(tx - x), -(tz - z)), pitch: Math.atan2(ty - 1.62, d) }); return this.sleep(120); },
  foe() { return this.stand(0, 3, 0, 1.3, 0); },
  // 대장간 안쪽 좌표 (x, z)만큼 떨어진 곳에 서서 그 점을 바라본다
  near(v, x, z) { const t = Game.world.turn, c = Math.cos(t), s = Math.sin(t); return this.stand(v.x + x * c + z * s, v.z + z * c - x * s, v.x, v.y, v.z); },
  async anvil() { await this.near(Game.world.anvil, 0, 1.4); await this.wait(() => Game.aim.use === 'anvil', 1000); this.key('KeyF'); return this.wait(() => Game.bench, 1500); },
  tab(t) { if (document.querySelector('#tab-' + t).getAttribute('aria-selected') !== 'true') this.key('KeyE'); },
  slot(i) { const p = Game.world.slots[i].plank.getWorldPosition(new THREE.Vector3()); return this.near(p, 1.32, 0.35); },
  // 모루에서 남은 타격을 완벽하게 친다
  async forge() {
    while (Game.craft?.phase === 'beat' && Game.craft.scores.length < 5) {
      const n = Game.craft.scores.length;
      if (!(await this.wait(() => !Game.craft || (Game.craft.t > 0.5 && Game.craft.down <= 0 && Math.abs(Game.craft.pos - Game.craft.target) < 0.05 * Game.craft.zone)))) break;
      this.key('KeyF');
      await this.wait(() => !Game.craft || Game.craft.scores.length > n, 1000);
      await this.sleep(260);
    }
    return Game.craft?.scores;
  },
  // 한 번 때리고 동작이 끝날 때까지 기다린다.
  async cut() {
    await this.wait(() => Game.act === 'idle' && Game.dummy);
    Game.press(); Game.release();
    await this.wait(() => Game.act === 'swing', 500); await this.wait(() => Game.act !== 'swing');
  },
  // 창이 가려지면 브라우저가 화면 갱신을 초당 한 번으로 줄인다. 그때 타이머로 대신 돌린다
  awake() { const c = new MessageChannel(), q = []; let due = 0; c.port1.onmessage = () => { const t = performance.now(); if (t < due) return c.port2.postMessage(0); due = t + 15; for (const f of q.splice(0)) f(t); if (q.length) c.port2.postMessage(0); }; window.requestAnimationFrame = (f) => { if (q.push(f) === 1) c.port2.postMessage(0); return 0; }; },
  // 손동작을 여러 순간으로 나눠 한 장에 모은다: bot.sheet((t) => Game.pose('saber', t), [0, 0.1, 0.3])
  sheet(poseAt, times, cols = 4) {
    const { renderer: r, scene, camera } = Game.world, w = r.domElement.width, h = r.domElement.height, c = document.createElement('canvas'), k = 1000 / cols / w; c.width = 1000; c.height = Math.ceil(times.length / cols) * h * k;
    const x = c.getContext('2d'); x.font = '16px sans-serif'; x.fillStyle = '#fff';
    times.forEach((t, i) => { poseAt(t); r.render(scene, camera); const px = (i % cols) * w * k, py = Math.floor(i / cols) * h * k; x.drawImage(r.domElement, px, py, w * k, h * k); x.fillText(t.toFixed(2), px + 8, py + 20); });
    document.querySelector('#sheetImg')?.remove(); const m = new Image(); m.id = 'sheetImg'; m.src = c.toDataURL('image/jpeg'); m.style.cssText = 'position:fixed;left:0;top:0;width:100%;z-index:99;background:#000'; m.onclick = () => m.remove(); document.body.append(m);
  },
  // 특정 단계와 검으로 바로 이동 (연출 확인용)
  scene(stage, sw, rack = []) {
    const S = Game.S, full = (w, i) => (w ? { id: i + 1, name: '', grade: '명품', q: 1.5, ...w } : null);
    Object.assign(S, { stage, first: true, hand: full(sw, 0), rack: Array.from({ length: 5 }, (_, i) => full(rack[i], i + 1)), nextId: 9 }); S.known = Math.max(-1, ...Logic.swords(S).map((w) => w.mat)); S.dp = 0; S.seed = 0; S.skills = {}; // 씨앗이 0이면 특성이 없다
   
    const have = (id) => { const k = Logic.SKILL[id]; if (k.free) return; if (k.from) have(k.from[0]); S.skills[id] ||= 1; }; for (let t = 1; t <= S.known; t++) have(Logic.matSkill(t).id); for (const w of Logic.swords(S)) have(w.shape);
    Game.begin();
  },
  // 처음부터 단축키로 플레이한다 (형태만 버튼을 누른다). bot.log에 단계별 기록이 남는다
  async play(speed = 3) {
    this.running = true; this.log = []; const $ = (q) => document.querySelector(q), t0 = performance.now(), L = Logic;
    let last = 0;
    while (this.running) {
      const S = Game.S; Game.speed = speed;
      if (S.stage !== last) { last = S.stage; this.log.push([S.stage, Math.round((performance.now() - t0) / 1000), S.stats.swings, L.swords(S).map((w) => w.mat + w.shape[0] + '+' + w.lv).join(' '), 'DP' + S.stats.dp, '파괴' + S.stats.breaks].join(' | ')); }
      if (!$('#modal').hidden) { await this.sleep(150); const i = $('#swordName'); if (i) i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); else this.key('Enter'); await this.sleep(150); continue; }
      if (Game.craft) { Game.speed = 1; await this.forge(); await this.wait(() => !$('#modal').hidden, 5000); continue; }
      if (Game.act !== 'idle' || Game.player.moving) { await this.sleep(16); continue; }
      { const mk = L.matSkill(S.known + 1), ok = mk && !L.rankOf(S, mk.id) ? [mk] : L.SKILLS.filter((k) => !k.mats); const k = ok.filter((k) => L.canLearn(S, k)).sort(() => Math.random() - 0.5)[0]; if (k) { this.key('KeyK'); await this.sleep(60); $(`.node[data-v=${k.id}]`).click(); this.key('KeyF'); await this.sleep(60); this.key('KeyK'); await this.sleep(60); continue; } }
      const m = L.mods(S.skills), own = S.known, cap = [3, 3, 6, 6, 9, 9][own] ?? 10;
      if (L.matOpen(S, own + 1) && L.matCost(own + 1, m) <= S.gold) {
        if (!L.hasRoom(S)) { if (Game.bench) this.key('Escape'); await this.near(Game.world.furnace, 0, 1.35); await this.wait(() => Game.aim.use === 'furnace' && Game.act === 'idle', 2000); this.key('KeyF'); await this.sleep(60); this.key('KeyF'); await this.wait(() => !S.hand, 2000); continue; }
        if (!Game.bench) { await this.anvil(); await this.wait(() => Game.act === 'idle'); }
        this.tab('make'); this.key('KeyF'); const forms = [...document.querySelectorAll('[data-do=shape]:not(.shut)')].filter((b) => b.dataset.v !== '1'); forms[Math.floor(Math.random() * forms.length)].click();
        this.key('KeyF'); await this.sleep(100); continue;
      }
      if (!S.hand) { await this.slot(S.rack.findIndex(Boolean)); this.key('KeyF'); await this.wait(() => S.hand, 1000); continue; }
      const c = S.hand.lv < L.MAX_LV ? L.enhCost(S.hand, m) : Infinity;
      if (S.hand.lv < cap && S.gold >= c * (Game.bench ? 1 : 1.5)) {
        if (!Game.bench) { await this.anvil(); await this.wait(() => Game.act === 'idle'); }
        this.tab('up'); this.key(L.enhOdds(S.hand, m).brk >= 0.03 && S.gold >= c * L.safeRate(S.hand.lv) * 1.5 ? 'KeyG' : 'KeyF'); await this.sleep(60); continue;
      }
      if (Game.bench) { this.key('Escape'); await this.sleep(60); }
      if (Math.hypot(Game.player.P.x, Game.player.P.z - 3) > 0.1) await this.foe();
      const n = S.stats.swings; Game.press(); await this.wait(() => S.stats.swings >= n + 3, 3000); Game.release(); await this.wait(() => Game.act !== 'swing', 2000); await this.sleep(16);
    }
  },
};
