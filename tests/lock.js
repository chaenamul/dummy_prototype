// 마우스 고정과 Esc 흐름 검사. 고정을 거부하는 창에서도 돌도록 크롬의 규칙을 흉내 낸다:
// 고정 중의 Esc는 브라우저가 삼키고 풀기만 하며, 그 뒤 1.25초 동안 다시 묶어 주지 않는다.
//   await import('/tests/bot.js'); await import('/tests/lock.js'); await lockTest()
window.lockTest = async function () {
  const view = document.querySelector('#view'), log = []; let el = null, cool = 0; const ev = () => document.dispatchEvent(new Event('pointerlockchange'));
  Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => el });
  view.requestPointerLock = () => { if (performance.now() < cool) { setTimeout(() => document.dispatchEvent(new Event('pointerlockerror')), 5); return Promise.reject(new Error('cooldown')); } return new Promise((r) => setTimeout(() => { el = view; ev(); r(); }, 10)); };
  document.hasFocus = () => true;
  document.exitPointerLock = () => { setTimeout(() => { if (el) { el = null; ev(); } }, 10); };
  const key = (type) => dispatchEvent(new KeyboardEvent(type, { code: 'Escape', bubbles: true }));
  const esc = async () => { await bot.sleep(200); if (el) { cool = performance.now() + 1250; el = null; ev(); } else key('keydown'); await bot.sleep(60); key('keyup'); await bot.sleep(80); };
  const title = () => document.querySelector('#modalTitle')?.innerText;
  const turns = async () => { const y = Game.player.P.yaw; dispatchEvent(new PointerEvent('pointermove', { movementX: 80, clientX: 500, clientY: 400, pointerType: 'mouse' })); await bot.sleep(40); return Math.abs(Game.player.P.yaw - y) > 0.05; };
  const ok = (name, want, got) => { const w = JSON.stringify(want), g = JSON.stringify(got); log.push(`${w === g ? '통과' : '실패'} ${name}${w === g ? '' : ` 기대 ${w} 결과 ${g}`}`); };
  const state = () => [title() || (Game.bench ? '모루' : '걷기'), Game.paused, !!el];
  const click = async () => { view.dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true, pointerType: 'mouse' })); dispatchEvent(new PointerEvent('pointerup', { pointerType: 'mouse' })); await bot.sleep(80); };

  bot.scene(5, { mat: 1, shape: 'long', lv: 6 }); await bot.sleep(600);
  await click(); ok('첫 클릭으로 고정', ['걷기', false, true], state());
  await esc(); ok('걷다가 Esc: 일시정지', ['일시정지', true, false], state());
  await bot.sleep(300); await esc(); ok('일시정지에서 Esc: 닫힘', ['걷기', false, false], state()); ok('  고정 전에도 시점이 돈다', true, await turns()); ok('  커서 숨김', 'none', getComputedStyle(view).cursor);
  await bot.sleep(1400); bot.key('KeyW'); await bot.sleep(80); ok('다음 입력에 다시 고정', ['걷기', false, true], state());
  await bot.anvil(); await bot.sleep(100); ok('모루 E: 커서 나옴', ['모루', false, false], state());
  await esc(); ok('모루 메뉴에서 Esc: 닫히고 바로 고정', ['걷기', false, true], state()); ok('  시점이 돈다', true, await turns());
  await bot.wait(() => Game.act === 'idle'); bot.key('KeyR'); await bot.sleep(400); ok('살펴보기', 'inspect', Game.act);
  await esc(); ok('살펴보기에서 Esc: 정보창만 닫힘', ['걷기', false, false, true], [...state(), Game.act !== 'inspect']); ok('  시점이 돈다', true, await turns());
  await bot.sleep(1400); bot.key('KeyW'); await bot.wait(() => Game.act === 'idle'); bot.key('KeyQ'); await bot.sleep(1000); ok('자동 베기 켜짐', true, Game.auto);
  await esc(); ok('자동 베기 중 Esc: 일시정지', ['일시정지', true, false, true], [...state(), Game.auto]);
  await bot.sleep(300); document.querySelector('[data-v=resume]')?.click(); await bot.sleep(100); ok('계속하기: 자동 이어짐', [false, true], [Game.paused, Game.auto]);
  bot.key('KeyQ'); await bot.sleep(1400); bot.key('KeyW'); await bot.sleep(250); el = null; ev(); await bot.sleep(80); ok('창을 벗어남: 일시정지', ['일시정지', true, false], state());
  await bot.sleep(300); await esc();
  // Tab: 초점을 내보내지 않고 기록 창을 여닫는다
  const tab = async (at = document.body) => { const e = new KeyboardEvent('keydown', { code: 'Tab', key: 'Tab', bubbles: true, cancelable: true }); at.dispatchEvent(e); await bot.sleep(120); return e.defaultPrevented; };
  await bot.sleep(1400); bot.key('KeyW'); await bot.sleep(100);
  ok('걷다가 Tab: 기록', [true, '기록', true, false], [await tab(), ...state()]);
  ok('다시 Tab: 닫히고 바로 고정', [true, '걷기', false, true], [await tab(), ...state()]);
  await tab(); await esc(); ok('기록에서 Esc: 닫힘', ['걷기', false], state().slice(0, 2));
  await bot.sleep(300); await esc(); if (!title()) await esc(); await tab(); ok('일시정지에서 Tab: 기록', '기록', title()); await tab(); ok('  다시 Tab: 일시정지로', '일시정지', title()); await bot.sleep(300); await esc();
  await bot.wait(() => Game.act === 'idle'); await bot.anvil(); await tab(); ok('모루에서 Tab: 기록', '기록', title()); await tab(); ok('  다시 Tab: 모루로', '모루', state()[0]); bot.key('KeyE'); await bot.sleep(300);
  Game.S.offer = null; Game.S.spent = Math.max(Game.S.spent, Logic.needOf(Game.S.taken + 2)); Game.refresh(); bot.key('KeyK'); await bot.sleep(200); const t = title(); ok('비급 창에서 Tab: 그대로', [true, t], [await tab(), title()]);
  return log;
};
