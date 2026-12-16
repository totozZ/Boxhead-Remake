import { TouchInput } from './touch';

export function bindTouch(pause: () => void) {
  const input = new TouchInput();
  const pad = document.querySelector<HTMLElement>('#pad')!;
  const knob = pad.querySelector<HTMLElement>('#knob')!;
  function clear() {
    input.clear();
    knob.style.transform = '';
  }
  for (const action of ['stick', 'shoot', 'cycle'] as const) {
    const zone = pad.querySelector<HTMLElement>('#' + action)!;
    function move(e: PointerEvent) {
      if (action !== 'stick') return;
      const r = zone.getBoundingClientRect();
      const pos = input.move(e.pointerId, 2 * (e.clientX - r.left) / r.width - 1,
        2 * (e.clientY - r.top) / r.height - 1);
      if (pos) knob.style.transform = 'translate(' + pos.x * 66 + '%, ' + pos.y * 66 + '%)';
    }
    // Cancel WebKit's synthesized double-tap gesture only inside gameplay controls.
    zone.addEventListener('touchend', e => {
      if (e.cancelable) e.preventDefault();
    }, {passive:false});
    zone.ondblclick = e => e.preventDefault();
    zone.onpointerdown = e => {
      e.preventDefault();
      zone.setPointerCapture(e.pointerId);
      input.begin(e.pointerId, action);
      move(e);
    };
    zone.onpointermove = move;
    zone.onpointerup = zone.onpointercancel = zone.onlostpointercapture = e => {
      if (action === 'stick' && input.move(e.pointerId, 0, 0)) knob.style.transform = '';
      input.end(e.pointerId, e.type !== 'pointerup');
    };
    zone.oncontextmenu = e => e.preventDefault();
  }
  document.querySelector<HTMLElement>('#pause-touch')!.onclick = pause;
  window.addEventListener('resize', clear);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
  });
  return { clear, get moving() { return input.moving; }, sample: () => input.sample() };
}
