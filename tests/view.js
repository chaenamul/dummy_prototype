// 화면별 상태를 한 번에 만든다: await import('/tests/bot.js'); await import('/tests/view.js'); await view.bench()
window.view = {
  async scene(o = {}) {
    if (!document.querySelector('#modal').hidden) bot.key('Escape'); if (Game.bench) bot.key('Escape');
    await bot.scene({ stage: 4, swords: { wood: 24, dagger: 20, gladius: 13 }, p: 9, gold: 4e6, dp: 2, births: 1, skills: { power: 2, gold: 1, haggle: 1, wide: 1 }, ...o }); Object.assign(Game.S.stats, { cut: 214, swings: 903, crafted: 2, enh: 37, dp: 6, time: 1260, top: 5200 }); Game.S.spent = 41000; Game.refresh(); await bot.sleep(600);
  },
  async yard(o) { await this.scene(o); await bot.sleep(500); }, // 시작 자리에서 본 연습 공간
  async duel(o) { await this.scene(o); Game.player.place({ x: 0.5, z: 2.9, yaw: 0.17, pitch: -0.02 }); await bot.sleep(500); },
  async bench(place = 'anvil', o) { await this.scene(o); await bot[place](); await bot.sleep(900); }, // 'anvil' 또는 'shop'
  async slot(o) { await this.scene(o); const { x, z, yaw } = Game.world.slot, f = 2.9, u = -0.35; Game.player.place({ x: x + Math.sin(yaw) * f + Math.cos(yaw) * u, z: z + Math.cos(yaw) * f - Math.sin(yaw) * u, yaw, pitch: -0.08 }); await bot.sleep(500); },
  async altar(o) { await this.scene(o); const [x, z] = Game.world.altar; await bot.stand(x + 1.5, z + 1.5, x, 1.3, z); await bot.sleep(1500); },
  async inspect(o) { await this.scene(o); bot.key('KeyR'); await bot.sleep(1100); },
  async menu(page = 'swords', o) { await this.scene(o); bot.key('Tab'); document.querySelector(`[data-v="tab:${page}"]`).click(); await bot.sleep(500); }, // PC 화면에서만
  async craft(t = 1.2, o) { await this.bench('anvil', { gold: 5e7, ...o }); bot.key('KeyF'); await bot.wait(() => Game.craft && Game.actT >= t, 4000); },
  async tree(o) { await this.scene(o); bot.key('KeyK'); await bot.sleep(300); },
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
