// 화면별 상태를 한 번에 만든다: await import('/tests/bot.js'); await import('/tests/view.js'); await view.bench()
window.view = {
  async scene(stage = 14, hand = { mat: 6, shape: 'long', lv: 11 }) {
    if (!document.querySelector('#modal').hidden) bot.key('Escape'); if (Game.bench) bot.key('Escape');
    bot.scene(stage, hand, [{ mat: 3, shape: 'saber', lv: 3 }, { mat: 5, shape: 'great', lv: 7 }, null, { mat: 5, shape: 'dagger', lv: 12 }]);
    Object.assign(Game.S, { gold: 90000, spent: 41000, dp: 2 }); Object.assign(Game.S.skills, { power: 3, crit: 2, brave: 2, gold: 1 }); Game.refresh(); await bot.sleep(600);
  },
  async foe() { await this.scene(); Game.player.place({ x: 0.5, z: 2.9, yaw: 0.17, pitch: -0.06 }); await bot.sleep(500); },
  async bench(tab) { await this.scene(); await bot.anvil(); await bot.wait(() => Game.bench); if (tab) bot.tab(tab); await bot.sleep(900); },
  async rack() { await this.scene(); await bot.slot(1); await bot.sleep(500); },
  async furnace() { await this.scene(); await bot.near(Game.world.furnace, 0, 1.35); await bot.sleep(500); },
  async inspect() { await this.foe(); bot.key('KeyR'); await bot.sleep(1100); },
  async menu(page = 'stats') { await this.foe(); bot.key('Tab'); document.querySelector(`[data-v="tab:${page}"]`).click(); await bot.sleep(300); }, // PC 화면에서만
  async forge() { await this.bench('make'); bot.key('KeyF'); bot.key('KeyF'); await bot.wait(() => Game.craft?.phase === 'beat' && Game.craft.t > 0.6); await bot.wait(() => Game.craft.scores.length || (bot.forge(), true)); await bot.wait(() => Game.craft.scores.length >= 2); },
  async tree() { await this.scene(); bot.key('KeyK'); await bot.sleep(300); },
  async bag() { await this.scene(); Game.go('bag'); await bot.sleep(900); }, // 모바일 화면에서만
  // README 그림용 번호표. [선택자 또는 세계 좌표, 가로 비율, 세로 비율] 순서대로 1, 2, 3…
  tag(list) {
    this.untag(); const box = document.createElement('div'); box.id = 'tags'; document.body.append(box);
    list.forEach(([at, fx = 0, fy = 0], i) => {
      let x, y; if (typeof at === 'string') { const r = document.querySelector(at).getBoundingClientRect(); x = r.left + r.width * fx; y = r.top + r.height * fy; }
      else { const v = new THREE.Vector3(...at).project(Game.world.camera); x = (v.x + 1) / 2 * innerWidth; y = (1 - v.y) / 2 * innerHeight; }
      const b = document.createElement('b'); b.textContent = i + 1; box.append(b);
      b.style.cssText = `position:fixed;z-index:99;left:${Math.min(innerWidth - 16, Math.max(16, x))}px;top:${Math.min(innerHeight - 16, Math.max(16, y))}px;width:28px;height:28px;margin:-14px;border-radius:50%;background:#fff;color:#0a2c2e;border:3px solid #ec4c2c;font:700 15px/22px sans-serif;text-align:center;box-sizing:border-box`;
    });
  },
  untag() { document.querySelector('#tags')?.remove(); },
};
