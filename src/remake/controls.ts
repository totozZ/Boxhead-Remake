import { ARROWS_BINDINGS, WASD_BINDINGS } from '../controls/KeyMapping';
import type { KeyBindings, PlayerAction } from '../types';

const defaults = [ARROWS_BINDINGS, WASD_BINDINGS];
const actions = Object.keys(ARROWS_BINDINGS) as PlayerAction[];
const labels: Record<PlayerAction, string> = {
  up: '向上', down: '向下', left: '向左', right: '向右', shoot: '射击',
  next_weapon: '下一件', prev_weapon: '上一件',
};
const names: Record<string, string> = {
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  Space: '空格', Slash: '/', Comma: ',', Period: '.', Backslash: '\\',
  Minus: '-', Equal: '=', Delete: 'Del', Insert: 'Ins', Home: 'Home', End: 'End',
  PageUp: 'PgUp', PageDown: 'PgDn', NumpadAdd: 'Num+', NumpadSubtract: 'Num-',
  NumpadMultiply: 'Num*', NumpadDivide: 'Num/', NumpadDecimal: 'Num.',
};
export function keyName(code: string) {
  if (/^Key[A-OQS-Z]$/.test(code)) return code.slice(3);
  if (/^Numpad[0-9]$/.test(code)) return 'Num' + code.slice(-1);
  return Object.hasOwn(names, code) ? names[code] : '';
}
const storageKey = 'boxhead-remake.controls.v1';
export function parseBindings(raw: string | null): KeyBindings[] {
  try {
    const data = JSON.parse(raw ?? 'null');
    const codes = defaults.flatMap((_, i) => actions.map(action => data[i][action]));
    if (codes.every(c => typeof c === 'string' && keyName(c)) && new Set(codes).size === codes.length)
      return data.slice(0, 2);
  } catch { /* Missing or invalid bindings. */ }
  return defaults.map(b => ({ ...b }));
}

export function bindControls(onChange: () => void) {
  let raw = null;
  try { raw = localStorage.getItem(storageKey); } catch { /* Session only. */ }
  const bindings = parseBindings(raw);
  const dialog = document.querySelector<HTMLDialogElement>('#bindings')!;
  const grid = dialog.querySelector('.key-grid')!;
  const hint = dialog.querySelector('p')!;
  const buttons = new Map<HTMLInputElement, { index: number; action: PlayerAction }>();
  let pending: HTMLInputElement | undefined;
  function refresh() {
    for (const [button, { index, action }] of buttons) {
      button.value = button === pending ? '…' : keyName(bindings[index][action]);
      button.classList.toggle('waiting', button === pending);
    }
    hint.textContent = pending ? '请按新键，Esc 取消' : '选择动作后按新键。P、R 和数字键保留。';
  }
  function save() {
    pending = undefined;
    refresh();
    try { localStorage.setItem(storageKey, JSON.stringify(bindings)); }
    catch { hint.textContent = '无法写入浏览器存储，改键仅本页有效。'; }
    onChange();
  }
  for (const action of actions) {
    const label = document.createElement('div');
    label.textContent = labels[action];
    grid.append(label);
    bindings.forEach((_, index) => {
      const button = document.createElement('input');
      button.type = 'button';
      button.setAttribute('aria-label', 'P' + (index + 1) + ' ' + labels[action]);
      button.onclick = () => { pending = button; refresh(); };
      buttons.set(button, { index, action });
      grid.append(button);
    });
  }
  const edit = document.querySelector<HTMLInputElement>('#edit-keys')!;
  edit.disabled = false;
  edit.onclick = () => {
    pending = undefined;
    refresh();
    dialog.showModal();
  };
  dialog.querySelector<HTMLInputElement>('#reset-keys')!.onclick = () => {
    defaults.forEach((b, i) => Object.assign(bindings[i], b));
    save();
  };
  dialog.querySelector<HTMLInputElement>('#done-keys')!.onclick = () => dialog.close();
  dialog.onkeydown = e => {
    if (!pending || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'Escape') {
      pending = undefined;
      refresh();
      return;
    }
    if (!keyName(e.code)) {
      hint.textContent = '该键不可用，请换一个键。';
      return;
    }
    for (const [button, { index, action }] of buttons) {
      if (button !== pending && bindings[index][action] === e.code) {
        hint.textContent = '该键已用于 P' + (index + 1) + ' ' + labels[action] + '，请换一个键。';
        return;
      }
    }
    const { index, action } = buttons.get(pending)!;
    bindings[index][action] = e.code;
    save();
  };
  return { bindings, dialog };
}
