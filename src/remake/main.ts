/// <reference types="vite/client" />
import { draftPanel } from './draft';
import { growthLevel, names } from './growth';
import { connectRoom, roomURL } from './online';
import { bindFeedback } from './feedback';
import { MovementPreview, MotionStats, SceneMotion } from './prediction';
import { FrameMeter } from './frame-meter';
import { inviteCode, roomPrefix, validRoom } from './invite';
import { baseCharacters, captions, isCharacter } from './characters';
import { applySnapshot } from './snapshot';
import { bindTouch } from './browser-touch';
import { bindControls, keyName } from './controls';
import { bindAudio, SoundMixer } from './audio';
import { Game, readAmmo, difficulties, type PlayerState, type Slot, type GameOptions } from './core';
import { browserSurface, characters, load, Renderer } from './render';

const panel = document.querySelector<HTMLElement>('#panel')!;
const title = document.querySelector('strong')!;
const button = document.querySelector('button')!;
const spread = document.querySelector<HTMLInputElement>('#spread')!;
const equalSpeed = document.querySelector<HTMLInputElement>('#equal-speed')!;
const hp = document.querySelector('span')!;
const secondHud = document.querySelector<HTMLElement>('#second')!;
const controls = document.querySelector<HTMLElement>('#controls')!;

const left = document.querySelector<HTMLSelectElement>('#left')!;
const target = document.querySelector<HTMLSelectElement>('#target')!;
const mode = document.querySelector<HTMLSelectElement>('#mode')!;
const skin2 = document.querySelector<HTMLSelectElement>('#skin2')!;
const partnerChoice = document.querySelector<HTMLElement>('#partner')!;
const summary = document.querySelector('#summary')!;
const timer = document.querySelector<HTMLElement>('#timer')!;
const score = document.querySelector('#score')!;
const multiple = document.querySelector('#multiple')!;
const next = document.querySelector('#next')!;
const kills = document.querySelector('#kills')!;
const status = document.querySelector('output')!;
const canvas = document.querySelector('canvas')!;

function mainMenu() {
  document.title = 'Boxhead Remake · 主菜单';
  document.querySelector('main')!.hidden = true;
  const home = document.querySelector<HTMLElement>('#home')!;
  home.hidden = false;
  for (const image of home.querySelectorAll('img')) {
    image.onerror = () => { home.querySelector<HTMLElement>('.missing')!.hidden = false; };
    image.src = '/remake-assets/menu-' + image.dataset.symbol + '.png';
  }
  const help = home.querySelector('details')!;
  const links = home.querySelectorAll('a');
  help.ontoggle = () => {
    for (const link of links) link.inert = help.open;
  };
  window.onkeydown = (e) => {
    if (e.key === 'Escape') help.open = false;
  };
}

async function boot() {
  if (!location.search) return mainMenu();
  const levels = new Map([
    [1, 'Boxy'],
    [2, 'Buttons'],
    [3, 'Mazey'],
    [4, 'Gladiator'],
    [5, 'Strip'],
    [6, 'Tight'],
    [7, 'Columns'],
    [8, 'Castle'],
    [9, 'Big Boxy'],
    [10, 'Recty'],
    [11, 'Patchy'],
    [12, 'Forest Box'],
    [13, 'Tight 2'],
    [14, 'Massive'],
    [15, 'Thin Line'],
    [16, '4 Castles'],
    [17, 'The Strips'],
    [18, 'Big One'],
  ]);
  const params = new URLSearchParams(location.search);
  const requestedCapacity = Number(params.get('capacity'));
  const onlineCode = params.get('online') ?? '';
  const online = roomPrefix(onlineCode) || validRoom(onlineCode);
  if (online) {
    for (const key of [...params.keys()]) params.delete(key);
    params.set('mode', 'coop');
    params.set('room', String(Number(onlineCode.slice(0, 2))));
    params.set('difficulty', onlineCode[2]);
    document.body.classList.add('online');
  }
  let net: ReturnType<typeof connectRoom> | undefined;
  const meter = new FrameMeter();
  const frameInfo = document.querySelector<HTMLElement>('#frameinfo')!;
  function resetMeter() {
    meter.reset(game.ticks);
    frameInfo.textContent = '';
  }
  function drawScene(scene = game, refresh = true) {
    meter.draw(game.ticks, () => {
      renderer.draw(scene);
      if (refresh) drawHud();
    });
    if (frameInfo.textContent !== meter.label) frameInfo.textContent = meter.label;
  }
  const network = document.querySelector<HTMLElement>('#network')!;
  const code = document.querySelector<HTMLInputElement>('#code')!;
  function join() {
    const target = inviteCode(code.value);
    if (target) {
      if (net?.ended) location.replace(roomURL(target));
      else location.assign(roomURL(target));
    }
    else { code.setCustomValidity('请输入 9 位房间号或粘贴邀请链接'); code.reportValidity(); }
  }
  code.oninput = () => {
    code.setCustomValidity('');
    const target = inviteCode(code.value);
    if (target && target !== code.value) code.value = target;
  };
  document.querySelector<HTMLInputElement>('#join')!.onclick = join;
  const preferenceKey = 'boxhead-remake.selection.v1';
  function savedSelection(): Record<string, string> {
    try {
      const saved = JSON.parse(localStorage.getItem(preferenceKey) ?? '{}');
      if (saved && typeof saved === 'object' && !Array.isArray(saved))
        return Object.fromEntries(Object.entries(saved).filter(([, v]) => typeof v === 'string')) as Record<string, string>;
    } catch { /* Private browsing or invalid data. */ }
    return {};
  }
  // Only plain mode entries resume previous selections. Shared links stay reproducible.
  const entry = params.get('mode');
  const saved = savedSelection();
  if (params.size === 1 && entry && ['solo', 'coop', 'duel'].includes(entry)) {
    for (const key of ['character', 'skin2', 'difficulty', 'speed', 'devils', 'collisions', 'damage', 'target', 'left'])
      if (saved[key]) params.set(key, saved[key]);
    const last = saved['room-' + entry];
    params.set('room', levels.has(Number(last)) ? last : entry === 'solo' ? '9' : '1');
    if (!params.has('character')) params.set('character', 'Bambo');
    if (!params.has('skin2')) params.set('skin2', 'Swat');
  }
  const requested = Number(params.get('room'));
  const number = levels.has(requested) ? requested : 12;
  const name = levels.get(number)!;
  document.title = 'Boxhead Remake · ' + name;
  canvas.setAttribute('aria-label', name + ' 游戏场景');
  const rules = document.querySelector<HTMLElement>('#rules')!;
  const difficulty = document.querySelector<HTMLSelectElement>('#difficulty')!;
  const speed = document.querySelector<HTMLSelectElement>('#speed')!;
  const devils = document.querySelector<HTMLInputElement>('#devils')!;
  const collisions = document.querySelector<HTMLInputElement>('#collisions')!;
  const damage = document.querySelector<HTMLInputElement>('#damage')!;
  const flags = [devils, collisions, damage];
  const replay = import.meta.env.DEV && number === 12 && Number(params.get('replay')) > 0;
  difficulties.forEach(({ label, wave }, index) => {
    difficulty.add(new Option(label + ' · 第 ' + wave + ' 波', String(index)));
  });
  for (const name of characters) skin2.add(new Option(captions[name], name));
  skin2.value = 'Bond';
  if (!replay) {
    for (const select of [difficulty, speed, mode, skin2, target, left]) {
      const value = params.get(select.id);
      if (value && Array.from(select.options).some((o) => o.value === value))
        select.value = value;
    }
    for (const flag of flags) flag.checked = params.get(flag.id) !== '0';
  }
  function settings(): GameOptions {
    return {
      coop: mode.value === 'coop',
      duel: mode.value === 'duel' ? ([5, 10, 20, 50] as const)[target.selectedIndex] : undefined,
      difficulty: difficulty.selectedIndex,
      speed: speed.value === '2' ? 2 : speed.value === '0.5' ? 0.5 : 1,
      devils: devils.checked,
      collisions: collisions.checked,
      damage: damage.checked,
    };
  }
  function setRules(url: URL) {
    for (const select of [difficulty, speed]) {
      if (select.value === (select === speed ? '1' : '0')) url.searchParams.delete(select.id);
      else url.searchParams.set(select.id, select.value);
    }
    if (mode.value === 'duel' && left.value === 'p2') url.searchParams.set('left', 'p2');
    else url.searchParams.delete('left');
    if (mode.value === 'duel') url.searchParams.set('target', target.value);
    else url.searchParams.delete('target');
    if (mode.value !== 'solo') {
      url.searchParams.set('mode', mode.value);
      url.searchParams.set('skin2', skin2.value);
    } else {
      if (url.searchParams.has('room')) url.searchParams.delete('mode');
      else url.searchParams.set('mode', 'solo');
      url.searchParams.delete('skin2');
    }
    for (const flag of flags) {
      if (flag.checked) url.searchParams.delete(flag.id);
      else url.searchParams.set(flag.id, '0');
    }
  }
  const slow = window.setTimeout(() => {
    summary.textContent = '正在加载地图和角色，网络较慢时可以重新加载';
    retryLoad();
  }, 8000);
  const assets = await load(number, online).finally(() => {
    clearTimeout(slow);
    summary.textContent = '';
    button.hidden = true;
    button.onclick = null;
  });
  if (!assets.room.partners?.length) throw Error('Re-extract player starts');
  const mixer = new SoundMixer(assets.audio, () => {
    status.title = '音频播放被阻止';
  });
  bindAudio(mixer);
  await mixer.warmup(online);
  equalSpeed.onchange = spread.onchange = () => mixer.play(564);
  const nav = document.querySelector('nav')!;
  for (const [id, label] of levels) {
    const link = document.createElement('a');
    const preview = new Image();
    preview.alt = '';
    if (!online) preview.src = '/remake-assets/preview-' + id + '.png';
    preview.onerror = () => preview.remove();
    link.append(preview, id + ' ' + label.toUpperCase());
    link.onclick = () => remember(id);
    link.href = '?room=' + id;
    link.title = '切换地图并新开一局';
    if (id === number) link.setAttribute('aria-current', 'page');
    nav.append(link);
  }
  const currentMap = nav.querySelector<HTMLElement>('a[aria-current]')!;
  new ResizeObserver(() => {
    if (nav.clientWidth && nav.scrollWidth > nav.clientWidth) {
      const map = currentMap.getBoundingClientRect();
      nav.scrollLeft += map.left - nav.getBoundingClientRect().left + (map.width-nav.clientWidth)/2;
    }
  }).observe(nav);
  const newGame = () =>
    new Game(assets.room, 12, crypto.getRandomValues(new Uint32Array(1))[0], settings());
  let game = newGame();
  const renderer = new Renderer(canvas.getContext('2d')!, assets, game.best, browserSurface);
  const selected = params.get('character');
  renderer.character = characters.find((name) => name === selected) ?? 'Swat';
  function remember(room: number) {
    if (replay || online) return;
    const data = savedSelection();
    data['room-' + mode.value] = String(room);
    data.character = renderer.character;
    data.speed = speed.value;
    data.collisions = collisions.checked ? '1' : '0';
    if (mode.value !== 'solo') data.skin2 = skin2.value;
    if (mode.value === 'duel') {
      data.target = target.value;
      data.left = left.value;
    } else {
      data.difficulty = difficulty.value;
      data.devils = devils.checked ? '1' : '0';
      data.damage = damage.checked ? '1' : '0';
    }
    try { localStorage.setItem(preferenceKey, JSON.stringify(data)); } catch { /* Optional. */ }
  }
  function setPortrait(card: HTMLElement, index: number) {
    const character = characters[index];
    const custom = index >= baseCharacters.length;
    card.classList.toggle('costume', custom);
    card.style.backgroundImage = custom
      ? 'url(' + renderer.portrait(character).toDataURL() + ')'
      : 'url(/remake-assets/portrait-' + (index + 1) + '.png)';
  }
  function portrait(index: number) {
    const card = document.createElement('div');
    card.className = 'portrait';
    setPortrait(card,index);
    return card;
  }
  const capacity = document.querySelector<HTMLSelectElement>('#capacity')!;
  if (document.querySelector('meta[name="playtest"]')) capacity.value = '4';
  capacity.onchange = () => updateLinks();
  const partnerCard = portrait(skin2.selectedIndex);
  partnerChoice.prepend(partnerCard);
  function updateLinks() {
    setPortrait(partnerCard,skin2.selectedIndex);
    document.querySelector<HTMLElement>('#growth-hint')!.hidden=mode.value==='duel' || difficulty.value!=='6';
    const classic=mode.value==='duel' || !('mutants' in difficulties[difficulty.selectedIndex]);
    document.querySelector<HTMLElement>('#mutants')!.hidden=classic;
    document.querySelector<HTMLElement>('#field-order')!.hidden=classic;
    if (!game.ticks && !replay && !online) button.textContent = mode.value === 'coop' ? '开始本地合作' : '开始游戏';
    network.hidden = online || mode.value !== 'coop' || (!!game.ticks && !game.result);
    document.querySelector<HTMLAnchorElement>('#host')!.href = roomURL(String(number).padStart(2, '0') + difficulty.value) + '&capacity=' + capacity.value;
    partnerChoice.hidden = mode.value === 'solo';
    renderer.swapped = mode.value === 'duel' && left.value === 'p2';
    left.closest('label')!.hidden = target.closest('label')!.hidden = mode.value !== 'duel';
    damage.closest('label')!.hidden = mode.value === 'duel';
    difficulty.closest('label')!.hidden = devils.closest('label')!.hidden = mode.value === 'duel';
    renderer.partnerCharacter = characters[skin2.selectedIndex];
    for (const link of nav.querySelectorAll('a')) {
      const url = new URL(link.href);
      url.searchParams.set('character', renderer.character);
      setRules(url);
      link.href = url.href;
    }
  }
  updateLinks();
  document.querySelector<HTMLInputElement>('#reset-rules')!.onclick = () => {
    difficulty.value = '0';
    speed.value = '1';
    target.value = '10';
    for (const flag of flags) flag.checked = true;
    // ResetOptions also resets groups hidden in the current mode.
    try {
      localStorage.setItem(preferenceKey, JSON.stringify({
        ...savedSelection(), difficulty: '0', devils: '1', damage: '1', target: '10',
      }));
    } catch { /* The current session still uses the reset values. */ }
    speed.dispatchEvent(new Event('change'));
  };
  for (const field of [left, target, mode, skin2, difficulty, speed, ...flags])
    field.onchange = applyRules;
  function applyRules(event: Event) {
    mixer.play(564);
    const url = new URL(location.href);
    const lastRoom = Number(savedSelection()['room-' + mode.value]);
    const destination = event.target === mode && levels.has(lastRoom) ? lastRoom : number;
    url.searchParams.set('room', String(destination));
    url.searchParams.set('character', renderer.character);
    setRules(url);
    remember(destination);
    if (destination !== number) {
      location.assign(url);
      return;
    }
    history.replaceState(null, '', url);
    updateLinks();
    if (!game.ticks) {
      game = newGame();
      updateLegend();
      renderer.resetFloor(game.best);
      draw();
    }
  }
  const choices = document.querySelector('#characters')!;
  for (const character of characters) {
    const label = document.createElement('label');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'character';
    radio.value = character;
    radio.checked = renderer.character === character;
    radio.onchange = () => {
      mixer.play(564);
      renderer.character = character;
      const url = new URL(location.href);
      url.searchParams.set('character', character);
      url.searchParams.set('room', String(number));
      setRules(url);
      remember(number);
      history.replaceState(null, '', url);
      updateLinks();
      draw();
    };
    label.append(radio, portrait(characters.indexOf(character)), captions[character]);
    choices.append(label);
  }
  let running = false,
    fire = false,
    previous = 0,
    elapsed = 0;
  const { bindings: [p1, p2], dialog } = bindControls(() => {
    clear();
    updateLegend();
    draw();
  });
  const touch = bindTouch(() => {
    if (running || net) pauseGame();
  });
  const keys = new Set<string>();
  const pressed = new Set<string>();
  let weapon: Slot | undefined;
  let weapon2: Slot | undefined;
  const preview = new MovementPreview();
  const motionStats = new MotionStats();
  const motion = new SceneMotion();
  let wasMoving = false;
  let needsDraw = false;
  function clear() {
    wasMoving = false;
    preview.clear();
    motion.clear();
    needsDraw = false;
    touch.clear();
    for (const s of game.team) s.charging = 0;
    keys.clear();
    pressed.clear();
    fire = false;
    weapon = weapon2 = undefined;
  }
  function pick(index:number,card:number) {
    if (!running || !game.draft) return;
    if (net) net.pickCard(game.wave,card);
    else game.choose(index,game.wave,card);
  }
  const showDraft=draftPanel(pick,pauseGame);
  function transition() {
    clear();
    net?.resetInput();
    elapsed=0;
  }
  function pauseGame() {
    if (net) {
      running = false;
      clear();
      mixer.stop();
      net.pause();
    }
    else show('PAUSED', '继续游戏');
  }
  const coarse = matchMedia('(any-pointer: coarse)');
  function fitScene() {
    const wide = panel.hidden && coarse.matches && innerWidth > innerHeight && (!game.partner || renderer.viewer !== undefined);
    const ratio = innerWidth / innerHeight;
    // Preserve desktop world area where possible. Limit ultra-wide views to 25 tiles.
    const width = wide ? Math.min(
      (assets.room.size[0] - 2) * 32, 800,
      Math.round(Math.sqrt(640 * 480 * ratio)), Math.round(480 * ratio),
    ) : 640;
    const height = wide ? Math.round(width / ratio) : 480;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      draw();
    }
  }
  // WebKit may update layout and orientation in separate phases of a rotation.
  window.addEventListener('resize', () => requestAnimationFrame(fitScene));
  window.visualViewport?.addEventListener('resize', () => requestAnimationFrame(fitScene));
  function show(label: string, action: string) {
    running = false;
    mixer.stop();
    if (label && label === game.result) mixer.play(563);
    clear();
    panel.classList.toggle('replay', !label && game.ticks > 0);
    rules.hidden = !!game.ticks && !game.result;
    network.hidden = online || mode.value !== 'coop' || rules.hidden;
    panel.hidden = false;
    fitScene();
    if (net) draw();
    panel.scrollTop = 0;
    title.textContent = label;
    summary.textContent = label && (game.ticks || game.target)
      ? game.target ? 'P1  ' + game.duelScore + '  P2' : '得分 ' + game.score + '　最高 ×' + game.best + '　击杀 ' + game.kills +
        '\n第 ' + game.wave + ' 波　生存 ' + (game.ticks / game.rate).toFixed(1) + ' 秒'
      : '';
    button.hidden = false;
    button.textContent = !online && !label && mode.value === 'coop' ? '开始本地合作' : action;
  }
  function start(reset = false) {
    mixer.prepare();
    remember(number);
    if (reset || game.result) {
      mixer.stop();
      game = newGame();
      updateLegend();
      renderer.resetFloor(game.best);
      draw();
    }
    mixer.play(564);
    resetMeter();
    previous = performance.now();
    elapsed = 0;
    running = true;
    panel.hidden = true;
    fitScene();
  }
  button.onclick = () => {
    if (!net) return start();
    mixer.prepare();
    if (game.ticks === 0 && button.textContent === '准备' && !document.querySelector<HTMLInputElement>('#mute')!.checked) {
      // Reserve decoder capacity for the two starting sounds. Other clips load on demand.
      assets.audio[558].preload = 'auto';
      assets.audio[564].preload = 'auto';
    }
    net.ready();
  };
  window.onblur = () => {
    if (running) pauseGame();
  };
  window.onkeyup = (e) => keys.delete(e.code);
  window.onkeydown = (e) => {
    if (dialog.open || e.defaultPrevented) return;
    if (!running && e.target === code) {
      if (e.code === 'Enter') join();
      return;
    }
    if (online && (!running || e.code === 'KeyR')) return;
    if (!running && e.target instanceof HTMLInputElement && e.target.type === 'button' &&
        (e.code === 'Space' || e.code === 'Enter')) return;
    if (!running && e.target instanceof HTMLSelectElement &&
        !['KeyR', 'KeyP'].includes(e.code)) return;
    if (!running && e.target instanceof HTMLInputElement && e.target.type === 'checkbox' && e.code === 'Space') return;
    if (!running && e.target instanceof HTMLInputElement &&
        (e.target.id === 'volume' || e.target.id === 'mute') &&
        (e.code.startsWith('Arrow') || e.code === 'Space')) return;
    if (!running && e.target instanceof HTMLInputElement &&
        e.target.name === 'character' && (e.code.startsWith('Arrow') || e.code === 'Space'))
      return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.code;
    if (!running && e.target instanceof HTMLAnchorElement && k === 'Enter')
      return;
    if (
      !running &&
      (e.target === equalSpeed || e.target === spread) &&
      k === 'Space'
    )
      return;
    if (k.startsWith('Arrow') || k === 'Space' || k === 'Slash' || (running && keyName(k)))
      e.preventDefault();
    if (e.repeat) return;
    if (k === 'KeyR') {
      clear();
      start(true);
      return;
    }
    if (k === 'KeyP' && running) {
      pauseGame();
      return;
    }
    if (!running) {
      if (k === 'Enter' || k === 'KeyP' || k === 'Space') start();
      return;
    }
    if (game.draft) {
      e.preventDefault();
      if (/^Digit[123]$/.test(k)) pick(net?.index??0,Number(k[5])-1);
      if (!net && game.partner && ['KeyA','KeyS','KeyD'].includes(k)) pick(1,['KeyA','KeyS','KeyD'].indexOf(k));
      return;
    }
    keys.add(k);
    pressed.add(k);
    if (/^Digit[0-9]$/.test(k)) weapon = game.order[(Number(k[5]) || 10)-1];
    if (k === p1.next_weapon) weapon = game.cycle(1, game.team[net?.index ?? 0]);
    if (k === p1.prev_weapon) weapon = game.cycle(-1, game.team[net?.index ?? 0]);
    if (k === p2.next_weapon || k === p2.prev_weapon) {
      const direction = k === p2.next_weapon ? 1 : -1;
      if (net) weapon = game.cycle(direction, game.team[net.index]);
      else if (game.partner) weapon2 = game.cycle(direction, game.partner);
      else weapon = game.cycle(direction);
    }
    if (((net || !game.partner) && k === p2.shoot) || k === p1.shoot) fire = true;
  };
  const down = (a: string, b: string) =>
    keys.has(a) || keys.has(b) || pressed.has(a) || pressed.has(b);
  function readout(state: PlayerState) {
    if (!state.actor.hp) return !game.result && state.respawn
      ? '复活 ' + Math.max(0, state.respawn / game.rate).toFixed(1) + 's' : '倒地';
    return readAmmo(state);
  }
  function updateLegend() {
    const legend = (b: typeof p1) =>
      [b.up, b.left, b.down, b.right].map(keyName).join('') + ' ' + keyName(b.shoot) +
      ' 射击 ' + keyName(b.prev_weapon) + ' ' + keyName(b.next_weapon) + ' 切换';
    controls.textContent = (game.partner ? 'P1 ' : '') + legend(p1) +
      (game.partner ? '　P2 ' : '　或 ') + legend(p2) + (game.partner ? '' : '　1–9/0 选槽') + '　P 暂停 R 重开';
  }
  function draw() {
    renderer.draw(game);
    drawHud();
  }
  function drawHud() {
    document.querySelector('header b')!.textContent =
      number + ' / ' + name.toUpperCase() + ' · ' + game.difficulty.label +
      ' ×' + game.rate / 25 + (game.devilsEnabled ? ' · 恶魔开启' : ' · 恶魔关闭');
    const viewer = renderer.viewer;
    const mine = game.team[viewer ?? 0] ?? game.team[0];
    hp.style.width = mine.actor.hp * 100 / mine.maxHealth + '%';
    secondHud.hidden = viewer !== undefined || !game.partner;
    document.body.classList.toggle('duel', !!game.target);
    document.body.classList.toggle('swapped', renderer.swapped);
    document.body.classList.toggle('coop', !!game.partner);
    if (game.partner) {
      secondHud.querySelector('span')!.style.width = game.partner.actor.hp * 100 / game.partner.maxHealth + '%';
      document.querySelector('#gun2')!.textContent = 'P2 ' + readout(game.partner);
    }
    document.querySelector('#gun')!.textContent = viewer !== undefined ? 'P' + (viewer+1) + ' ' + readout(mine) : game.partner ? 'P1 ' + readout(game.team[0]) :
      game.weapon !== 1
        ? readAmmo(game.team[0])
        : 'PISTOL ' +
          (game.best >= 3 ? 'AUTO ' : '') +
          '∞' +
          (game.fieldMode
            ? (game.unlocked(6)?'   [2] WALL':'')+(game.unlocked(2)?'   [3] UZI':'')
            : (game.best >= 5 ? '   [2] UZI' : '')+(game.best >= 10 ? '   [3] SG' : ''));
    if (game.target) {
      document.querySelector('header b')!.textContent = number + ' / ' + name.toUpperCase() + ' · 本地对战';
      score.textContent = '先得 ' + game.target + ' 分';
      multiple.textContent = next.textContent = kills.textContent = '';
      timer.style.transform = 'scaleX(0)';
      status.textContent = game.pickupMessage || (game.ticks / game.rate).toFixed(1) + ' s';
      return;
    }
    score.textContent = String(game.score).padStart(12, '0');
    multiple.textContent = '×' + game.multiplier;
    timer.style.transform = 'scaleX(' + game.comboRatio + ')';
    const upgrade = game.milestones.find(([level]) => game.best < level);
    next.textContent = upgrade ? '×' + upgrade[0] + ' ' + upgrade[1] : '最高 ×' + game.best;
    kills.textContent = game.waveKills + ' / ' + game.waveTotal;
    status.textContent =
      'WAVE ' +
      String(game.wave).padStart(2, '0') +
      '  ·  ' +
      (game.waveKills === game.waveTotal ? '清场' : '累计 ' + game.kills) +
      '  ·  ' +
      (game.ticks / game.rate).toFixed(1) +
      ' s' +
      (game.superMode ? ' · LV '+growthLevel(game.wave,!!game.draft) : '') +
      (game.superMode ? game.team.map((s,i)=>s.lastAuto && !s.departed && (viewer===undefined || viewer===i)
        ? ' · P'+(i+1)+' 自动选择 '+names[s.lastAuto] : '').join('') : '') +
      (game.pickupMessage ? '  ·  ' + game.pickupMessage : '');
  }
  let ending = 0;
  function frame(now: number) {
    if (running) {
      if (game.ticks === 0) ending = 0;
      elapsed += Math.max(0, Math.min(200, now - previous));
      previous = now;
      // Sample starts and stops on the next paint. Rephase the normal input
      // clock instead of adding a second predicted step for a held direction.
      if (net && !game.draft) {
        const moving = touch.moving || down(p1.left,p2.left) || down(p1.right,p2.right)
          || down(p1.up,p2.up) || down(p1.down,p2.down);
        if (moving !== wasMoving || elapsed >= 200) elapsed = 1000 / game.rate;
        wasMoving = moving;
      }
      if (game.draft) {
        if (net) elapsed=0;
        while (elapsed>=40 && game.draft) {
          elapsed-=40;
          game.step({x:0,y:0,fire:false});
          if (!game.draft) { transition(); drawScene(); }
        }
      } else if (elapsed >= 1000 / game.rate) {
        while (elapsed >= 1000 / game.rate) {
          elapsed -= 1000 / game.rate;
          const coop = !!game.partner && !net;
          const held = (code: string) => keys.has(code) || pressed.has(code);
          const finger = touch.sample();
          if (finger.cycle) weapon = game.cycle(1, game.team[net?.index ?? 0]);
          const moving = finger.x || finger.y;
          const input = {
            x: moving ? finger.x : coop ? +held(p1.right) - +held(p1.left) : down(p1.left, p2.left) ? -1 : +down(p1.right, p2.right),
            y: moving ? finger.y : coop ? +held(p1.down) - +held(p1.up) : down(p1.up, p2.up) ? -1 : +down(p1.down, p2.down),
            equalSpeed: equalSpeed.checked,
            spread: spread.checked,
            cancel: finger.cancel,
            fire: fire || finger.fire,
            held: finger.held || (coop ? held(p1.shoot) : down(p2.shoot, p1.shoot)),
            weapon,
          };
          if (net) {
            const sequence = net.input(input);
            if (renderer.viewer !== undefined && game.ticks > 0 && sequence) {
              preview.record(sequence, input, now);
              if (input.x || input.y) needsDraw = true;
            }
          }
          else meter.update(() => game.step(input, coop ? {
            x: +held(p2.right) - +held(p2.left),
            y: +held(p2.down) - +held(p2.up),
            fire: pressed.has(p2.shoot),
            held: held(p2.shoot),
            weapon: weapon2,
            equalSpeed: equalSpeed.checked,
            spread: spread.checked,
          } : undefined));
          if (!net) renderer.stamp(game);
          if (game.draft) transition();
          weapon = weapon2 = undefined;
          pressed.clear();
          if (!net && game.result) ending++;
          fire = false;
          if (!net) mixer.playFrame(game.sounds, game.ticks / game.rate);
        }
        if (!net) drawScene();
        if (ending >= 16) show(game.result, '重新开始');
      }
      if (net && !document.hidden && (needsDraw || (renderer.viewer !== undefined && game.ticks))) {
        const viewer = renderer.viewer;
        if (viewer === undefined) drawScene();
        else preview.draw(game, viewer, now, () => {
          motionStats.predicted(game.team[viewer].actor);
          drawScene(motion.sample(game, viewer, now), needsDraw);
        });
        needsDraw = false;
      }
    }
    showDraft(game,running,net?.index);
    requestAnimationFrame(frame);
  }
  if (!online && import.meta.env.DEV && number === 12) {
    const tick = Number(new URLSearchParams(location.search).get('replay'));
    if (Number.isInteger(tick) && tick > 0 && tick <= 4000) {
      const replaySpread =
        new URLSearchParams(location.search).get('spread') === '1';
      if (replaySpread) game = new Game(assets.room, 12, 0);
      const { forestInput } = await import('../../tests/forest-input');
      for (let i = 0; i < tick; i++) {
        game.step({ ...forestInput(i), spread: replaySpread });
        renderer.stamp(game);
        if (i % 10 === 0) renderer.draw(game);
      }
    }
  }
  updateLegend();
  draw();
  if (online) {
    const roster = document.querySelector<HTMLElement>('#roster')!;
    const mine = document.querySelector<HTMLSelectElement>('#my-character')!;
    const teammate = document.querySelector<HTMLElement>('#teammate')!;
    let pending = '';
    for (const name of characters) mine.add(new Option(captions[name],name));
    mine.onchange = () => {
      if (isCharacter(mine.value)) {
        pending = mine.value;
        net?.choose(mine.value);
      }
    };
    const preferred = savedSelection().onlineCharacter;
    title.textContent = '正在连接';
    controls.textContent = '方向键或 WASD 移动　空格或斜杠射击　P 全员暂停';
    let population = 0;
    const closeFeedback = bindFeedback(() => [
      number + ' / ' + name + ' · ' + game.difficulty.label +
        (population ? ' · ' + population + ' 人 · P' + (net!.index + 1) : ' · 未入房'),
      '第 ' + game.wave + ' 波 · ' + game.ticks + ' 帧 · 得分 ' + game.score,
      meter.label,
      location.hostname === '127.0.0.1' ? '本机回环' : location.protocol === 'https:' ? '同源 WSS' : '同源 WS',
      motionStats.label,
      document.querySelector('#netinfo')!.textContent ?? '',
    ]);
    net = connectRoom(onlineCode, {
      acknowledged: seq => preview.acknowledge(seq),
      capacity: [3,4].includes(requestedCapacity) ? requestedCapacity : 2,
      preferred: isCharacter(preferred) ? preferred : undefined,
      roster(players, canChoose, seats, limit) {
        const index = net!.index;
        const other = players[1-index];
        population = seats.filter(status => status !== 'left').length;
        renderer.roster = players;
        renderer.viewer = limit > 2 ? index : undefined;
        renderer.character = players[0];
        renderer.partnerCharacter = players[1] ?? 'Bond';
        mine.value = players[index];
        mine.disabled = !canChoose;
        teammate.textContent = limit > 2 && players.length > 1
          ? players.map((name,i) => i === index ? '' : seats[i] === 'left' ? 'P' + (i+1) + ' 已离开' :
              'P' + (i+1) + ' ' + captions[name] + ' ' +
              (seats[i] === 'ready' ? '已准备' : seats[i] === 'offline' ? '离线' : '等待')).filter(Boolean).join('\n')
          : '队友 ' + (other ? captions[other] : '—');
        roster.hidden = false;
        if (pending === mine.value) {
          pending = '';
          try { localStorage.setItem(preferenceKey, JSON.stringify({...savedSelection(),onlineCharacter:mine.value})); }
          catch { /* Optional. */ }
        }
        draw();
      },
      lobby(label, message, action) {
        if (!label.startsWith('房间 ') && !label.startsWith('GAME OVER')) roster.hidden = true;
        show(label, action);
        if (net?.ended) {
          network.hidden = false;
          capacity.hidden = true;
          document.querySelector<HTMLAnchorElement>('#host')!.hidden = true;
          document.querySelector<HTMLInputElement>('#join')!.value = '换房';
        }
        summary.textContent = message;
        button.hidden = !action;
      },
      start(reset) {
        closeFeedback?.();
        clear();
        if (reset) {
          game = newGame();
          renderer.resetFloor(game.best);
        }
        if (document.hidden) { net?.pause(); return; }
        motionStats.reset();
        resetMeter();
        running = true;
        panel.hidden = true;
        fitScene();
        elapsed = 0;
        previous = performance.now();
      },
      state(state) {
        const changed=!!game.draft!==!!state.draft;
        applySnapshot(game, state);
        if (changed) transition();
        const viewer = renderer.viewer;
        if (running && viewer !== undefined && game.team[viewer]) {
          const now = performance.now();
          preview.draw(game, viewer, now, () => motionStats.received(game.team[viewer].actor, now));
        }
        renderer.stamp(game, state.floorHistory);
        // Multiple packets delivered together only need one canvas paint.
        if (running && !document.hidden) needsDraw = true;
        else draw();
        if (running && !document.hidden) mixer.playFrame(game.sounds, game.ticks / game.rate);
      },
    });
  } else show('', game.ticks ? '继续回放后的游戏' : '开始游戏');
  requestAnimationFrame(frame);
}
function retryLoad() {
  button.hidden = false;
  button.textContent = '重新加载';
  button.onclick = () => location.reload();
}
boot().catch((error) => {
  title.textContent = '资源加载失败';
  summary.textContent = '请检查网络后重试。若仍失败，请房主检查资源和服务。';
  retryLoad();
  console.error(error);
});
