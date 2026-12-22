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
  async anvil() { const a = Game.world.anvil; await this.stand(a.x, a.z + 1.4, a.x, a.y, a.z); await this.wait(() => Game.aim.use === 'anvil', 1000); this.key('KeyE'); return this.wait(() => Game.bench, 1500); },
  slot(i) { const p = Game.world.slots[i].plank.getWorldPosition(new THREE.Vector3()); return this.stand(-4.95, p.z + 0.35, p.x, p.y, p.z); },
  // 모루에서 남은 타격을 완벽하게 친다
  async forge() {
    while (Game.craft?.phase === 'beat' && Game.craft.scores.length < 5) {
      const n = Game.craft.scores.length;
      if (!(await this.wait(() => !Game.craft || (Game.craft.t > 0.5 && Game.craft.down <= 0 && Math.abs(Game.craft.pos - Game.craft.target) < 0.03)))) break;
      this.key('KeyF');
      await this.wait(() => !Game.craft || Game.craft.scores.length > n, 1000);
      await this.sleep(260);
    }
    return Game.craft?.scores;
  },
  async cut() {
    await this.wait(() => Game.act === 'idle' && Game.dummy);
    Game.press();
    const z = Game.zone();
    await this.wait(() => Game.charge >= (z[0] + z[1]) / 2 - 0.02);
    Game.release();
  },
  // 창이 가려지면 브라우저가 화면 갱신을 초당 한 번으로 줄인다. 그때 타이머로 대신 돌린다
  awake() { const c = new MessageChannel(), q = []; let due = 0; c.port1.onmessage = () => { const t = performance.now(); if (t < due) return c.port2.postMessage(0); due = t + 15; for (const f of q.splice(0)) f(t); if (q.length) c.port2.postMessage(0); }; window.requestAnimationFrame = (f) => { if (q.push(f) === 1) c.port2.postMessage(0); return 0; }; },
  // 손동작을 여러 순간으로 나눠 한 장에 모은다: bot.sheet((t) => Game.swingPose(t, 0.52), [0, 0.05, 0.1])
  sheet(poseAt, times, cols = 4) {
    const { renderer: r, scene, camera } = Game.world, w = r.domElement.width, h = r.domElement.height, c = document.createElement('canvas'), k = 1000 / cols / w; c.width = 1000; c.height = Math.ceil(times.length / cols) * h * k;
    const x = c.getContext('2d'); x.font = '16px sans-serif'; x.fillStyle = '#fff';
    times.forEach((t, i) => { poseAt(t); r.render(scene, camera); const px = (i % cols) * w * k, py = Math.floor(i / cols) * h * k; x.drawImage(r.domElement, px, py, w * k, h * k); x.fillText(t.toFixed(2), px + 8, py + 20); });
    document.querySelector('#sheetImg')?.remove(); const m = new Image(); m.id = 'sheetImg'; m.src = c.toDataURL('image/jpeg'); m.style.cssText = 'position:fixed;left:0;top:0;width:100%;z-index:99;background:#000'; m.onclick = () => m.remove(); document.body.append(m);
  },
  // 특정 단계와 검으로 바로 이동 (연출 확인용)
  scene(stage, sw, rack = []) {
    const S = Game.S, full = (w, i) => (w ? { id: i + 1, name: '', grade: '명품', q: 1.5, ...w } : null);
    Object.assign(S, { stage, offer: null, first: true, hand: full(sw, 0), rack: Array.from({ length: 5 }, (_, i) => full(rack[i], i + 1)), nextId: 9 });
    Game.begin();
  },
  // 처음부터 단축키로 플레이한다 (모양만 버튼을 누른다). bot.log에 단계별 기록이 남는다
  async play(speed = 3) {
    this.running = true; this.log = []; const $ = (q) => document.querySelector(q), t0 = performance.now(), L = Logic;
    let last = 0;
    while (this.running) {
      const S = Game.S; Game.speed = speed;
      if (S.stage !== last) { last = S.stage; this.log.push([S.stage, Math.round((performance.now() - t0) / 1000), S.stats.swings, L.swords(S).map((w) => w.mat + w.shape[0] + '+' + w.lv).join(' '), 'Lv' + L.levelOf(S.spent), '파괴' + S.stats.breaks].join(' | ')); }
      if (!$('#modal').hidden) { await this.sleep(150); const i = $('#swordName'); if (i) i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); else this.key($('.cards') ? 'Digit' + (1 + Math.floor(Math.random() * 3)) : 'Enter'); await this.sleep(150); continue; }
      if (Game.craft) { Game.speed = 1; await this.forge(); await this.wait(() => !$('#modal').hidden, 5000); continue; }
      if (Game.act !== 'idle' || Game.player.moving) { await this.sleep(16); continue; }
      const m = L.mods(S.perks), own = Math.max(-1, ...L.swords(S).map((w) => w.mat)), cap = 11 + Math.round(Math.min(own, 16) * 3 / 16); let top = 0; while (L.matCost(top + 1) <= S.gold) top++;
      if (top > own) {
        if (!L.hasRoom(S)) { if (Game.bench) this.key('KeyE'); const f = Game.world.furnace; await this.stand(f.x, f.z + 1.35, f.x, f.y, f.z); await this.wait(() => Game.aim.use === 'furnace' && Game.act === 'idle', 2000); this.key('KeyE'); await this.sleep(60); this.key('KeyE'); await this.wait(() => !S.hand, 2000); continue; }
        if (!Game.bench) { await this.anvil(); await this.wait(() => Game.act === 'idle'); }
        this.key('Digit2'); const forms = [...document.querySelectorAll('[data-do=shape]:not([disabled])')].filter((b) => b.dataset.v !== 'dagger'); forms[Math.floor(Math.random() * forms.length)].click();
        this.key('KeyF'); await this.sleep(100); continue;
      }
      if (!S.hand) { await this.slot(S.rack.findIndex(Boolean)); this.key('KeyE'); await this.wait(() => S.hand, 1000); continue; }
      const c = S.hand.lv < L.MAX_LV ? L.enhCost(S.hand, m) : Infinity;
      if (S.hand.lv < cap && S.gold >= c * (Game.bench ? 1 : 1.5)) {
        if (!Game.bench) { await this.anvil(); await this.wait(() => Game.act === 'idle'); }
        this.key('Digit1'); this.key(L.enhOdds(S.hand, m).brk >= 0.03 && S.gold >= c * L.safeRate(S.hand.lv) * 1.5 ? 'KeyG' : 'KeyF'); await this.sleep(60); continue;
      }
      if (Game.bench) { this.key('KeyE'); await this.sleep(60); }
      if (Math.hypot(Game.player.P.x, Game.player.P.z - 3) > 0.1) await this.foe();
      await this.cut(); await this.sleep(60);
    }
  },
};
