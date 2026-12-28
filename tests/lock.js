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
  const title = () => (document.querySelector('#modal.book:not([hidden])') ? '메뉴' : document.querySelector('#modalTitle')?.innerText);
  const turns = async () => { const y = Game.player.P.yaw; dispatchEvent(new PointerEvent('pointermove', { movementX: 80, clientX: 500, clientY: 400, pointerType: 'mouse' })); await bot.sleep(40); return Math.abs(Game.player.P.yaw - y) > 0.05; };
  const ok = (name, want, got) => { const w = JSON.stringify(want), g = JSON.stringify(got); log.push(`${w === g ? '통과' : '실패'} ${name}${w === g ? '' : ` 기대 ${w} 결과 ${g}`}`); };
  const state = () => [title() || (Game.bench ? '모루' : '걷기'), Game.paused, !!el];
  const click = async () => { view.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true, cancelable: true })); dispatchEvent(new MouseEvent('mouseup', { button: 0 })); await bot.sleep(80); };

  await bot.scene({ stage: 3, swords: { wood: 12, dagger: 6 } }); await bot.sleep(600);
  await click(); ok('첫 클릭으로 고정', ['걷기', false, true], state());
  await esc(); ok('걷다가 Esc: 메뉴', ['메뉴', true, false], state());
  await bot.sleep(300); await esc(); ok('메뉴에서 Esc: 닫힘', ['걷기', false, false], state()); ok('  고정 전에도 시점이 돈다', true, await turns()); ok('  커서 숨김', 'none', getComputedStyle(view).cursor);
  await bot.sleep(1400); bot.key('KeyW'); await bot.sleep(80); ok('다음 입력에 다시 고정', ['걷기', false, true], state());
  await bot.anvil(); await bot.sleep(100); ok('모루 F: 커서 나옴', ['모루', false, false], state());
  await esc(); ok('모루 메뉴에서 Esc: 닫히고 바로 고정', ['걷기', false, true], state()); ok('  시점이 돈다', true, await turns());
  await bot.wait(() => Game.act === 'idle'); bot.key('KeyR'); await bot.sleep(400); ok('살펴보기', 'inspect', Game.act);
  await esc(); ok('살펴보기에서 Esc: 정보창만 닫힘', ['걷기', false, false, true], [...state(), Game.act !== 'inspect']); ok('  시점이 돈다', true, await turns());
  await bot.sleep(1400); bot.key('KeyW'); await bot.sleep(250); el = null; ev(); await bot.sleep(80); ok('창을 벗어남: 메뉴', ['메뉴', true, false], state());
  await bot.sleep(300); await esc();
  // Tab: 초점을 내보내지 않고 메뉴를 여닫는다. 메뉴 안에서는 Q, E로 탭을 넘긴다
  const tab = async (at = document.body) => { const e = new KeyboardEvent('keydown', { code: 'Tab', key: 'Tab', bubbles: true, cancelable: true }); at.dispatchEvent(e); await bot.sleep(120); return e.defaultPrevented; };
  const page = () => document.querySelector('#sheet [aria-selected=true]')?.dataset.v.slice(4), press = async (code) => { bot.key(code); await bot.sleep(80); return page(); };
  await bot.sleep(1400); bot.key('KeyW'); await bot.sleep(100);
  ok('걷다가 Tab: 메뉴', [true, '메뉴', true, false], [await tab(), ...state()]);
  await press('KeyK'); if (!page()) await press('KeyK'); ok('E로 한 바퀴', ['keys', 'opts', 'swords', 'stats', 'skill'], [await press('KeyE'), await press('KeyE'), await press('KeyE'), await press('KeyE'), await press('KeyE')]); ok('Q로 앞 탭', 'stats', await press('KeyQ')); ok('K: 스킬트리 탭', 'skill', await press('KeyK')); ok('G: 검 목록 탭', 'swords', await press('KeyG'));
  await press('KeyE'); ok('다시 Tab: 닫히고 바로 고정', [true, '걷기', false, true], [await tab(), ...state()]);
  await tab(); ok('다시 열면 보던 탭', 'stats', page()); await esc(); ok('메뉴에서 Esc: 닫힘', ['걷기', false], state().slice(0, 2));
  await bot.wait(() => Game.act === 'idle'); await bot.anvil(); await tab(); ok('모루에서 Tab: 메뉴', '메뉴', title()); await tab(); ok('  다시 Tab: 모루로', '모루', state()[0]); await bot.sleep(300); await esc(); ok('  Esc: 모루 메뉴 닫힘', '걷기', state()[0]);
  return log;
};
