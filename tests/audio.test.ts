import { expect, it, vi } from 'vitest';
import { SoundMixer } from '../src/remake/audio';
import { Game } from '../src/remake/core';

function clip() {
  return Object.assign(document.createElement('audio'), {
    play: vi.fn().mockResolvedValue(undefined),
    pause: vi.fn(),
  });
}

it('retains the mix and single voice channel across volume changes', () => {
  const sounds = { 540: clip(), 542: clip(), 545: clip(), 564: clip() };
  const mixer = new SoundMixer(sounds, vi.fn());
  mixer.setVolume(50, false);
  expect(sounds[540].volume).toBeCloseTo(0.35);
  expect(sounds[542].volume).toBeCloseTo(0.4);
  expect(sounds[564].volume).toBeCloseTo(0.5);
  mixer.play(542);
  mixer.play(545);
  expect(sounds[542].pause).toHaveBeenCalledOnce();
  expect(sounds[545].pause).not.toHaveBeenCalled();
  mixer.setVolume(50, true);
  expect(sounds[545].pause).toHaveBeenCalledOnce();
  mixer.play(564);
  mixer.setVolume(0, false);
  mixer.play(564);
  expect(sounds[564].play).not.toHaveBeenCalled();
  mixer.setVolume(100, false);
  mixer.play(564);
  expect(sounds[564].play).toHaveBeenCalledOnce();
  mixer.stop();
  expect(sounds[564].pause).toHaveBeenCalledTimes(3);
});

it('selects all three wall sounds reproducibly without consuming spawn randomness', () => {
  function run(fire: boolean) {
    const game = new Game({
      size: [30, 30], start: [10.5, 10.5],
      spawn: [[0, 0], [0, 15], [0, 25]], solids: [[11, 9, 12, 12]],
    });
    const ids = [];
    for (let i = 0; i < 160; i++) {
      game.step({ x: 0, y: 0, fire, spread: false });
      ids.push(...game.sounds.filter((id) => id >= 553 && id <= 555));
    }
    return { ids, enemies: game.enemies };
  }
  const first = run(true);
  expect(new Set(first.ids)).toEqual(new Set([553, 554, 555]));
  expect(run(true).ids).toEqual(first.ids);
  expect(run(false).enemies).toEqual(first.enemies);
});

it.each([[558,8],[562,12]])('preserves tails and bounds the independent pool for %i', (id,limit) => {
  const pool: ReturnType<typeof clip>[] = [];
  function channel() {
    const audio = clip();
    const played = audio.play;
    Object.defineProperty(audio,'paused',{get:()=>!played.mock.calls.length});
    pool.push(audio);
    return audio;
  }
  vi.stubGlobal('Audio', function() { return channel(); });
  try {
    const mixer = new SoundMixer({[id]:channel()},vi.fn());
    mixer.playFrame([id,id,id,id]);
    expect(pool.length).toBe(1);
    pool[0].currentTime = id === 558 ? .32 : .08;
    for (let i=0;i<limit+2;i++) mixer.play(id);
    expect(pool).toHaveLength(limit);
    expect(pool[1].volume).toBeGreaterThan(pool[0].volume);
    expect(pool[0].currentTime).toBeCloseTo(id === 558 ? .32 : .08);
    mixer.setVolume(60,false);
    expect(pool.reduce((v,c)=>v+c.volume,0)).toBeCloseTo(.6);
    mixer.setVolume(60,true);
    for (const c of pool) {
      expect(c.play).toHaveBeenCalledOnce();
      expect(c.pause).toHaveBeenCalled();
      expect(c.muted).toBe(true);
    }
  } finally { vi.unstubAllGlobals(); }
});

it('keeps pistol, UZI and other effects separate in a shared snapshot', () => {
  const sounds = {558:clip(),562:clip(),553:clip()};
  const mixer = new SoundMixer(sounds, vi.fn());
  mixer.playFrame([558,562,553,558,562,553]);
  expect(sounds[558].play).toHaveBeenCalledOnce();
  expect(sounds[562].play).toHaveBeenCalledOnce();
  expect(sounds[553].play).toHaveBeenCalledTimes(2);
  expect(sounds[558].volume).toBe(1);
  expect(sounds[562].volume).toBeCloseTo(.6/1.4);
  mixer.setVolume(40,false);
  expect(sounds[558].volume).toBeCloseTo(.4);
  expect(sounds[562].volume).toBeCloseTo(.4*.6/1.4);
});

it('reuses one decoded UZI sample and cancels scheduled starts on pause', async () => {
  const times: number[] = [];
  const stop = vi.fn();
  const gains: {value:number}[] = [];
  const decode = vi.fn(async () => ({}));
  const context = {
    state:'running', currentTime:0, decodeAudioData:decode,
    createGain:()=>{
      const gain = {value:0};
      gains.push(gain);
      return {gain,connect:vi.fn(),disconnect:vi.fn()};
    },
    createBufferSource:()=>({connect:vi.fn(),stop,start:(t:number)=>times.push(t)}),
  };
  vi.stubGlobal('AudioContext',function() { return context; });
  vi.stubGlobal('fetch',vi.fn(async()=>({arrayBuffer:async()=>new ArrayBuffer(1)})));
  try {
    const sound = clip();
    const mixer = new SoundMixer({562:sound}, vi.fn());
    mixer.prepare();
    mixer.prepare();
    await new Promise(resolve=>setTimeout(resolve,0));
    expect(decode).toHaveBeenCalledOnce();
    mixer.setVolume(50,false);
    expect(gains[0].value).toBeCloseTo(.31);
    for (let i=0;i<10;i++) mixer.playFrame([562,562]);
    expect(times.map(t=>Math.round(t*1000))).toEqual([0,35,70,105,140]);
    context.currentTime = .24;
    mixer.play(562);
    expect(times.at(-1)).toBe(.24);
    mixer.stop();
    expect(stop).toHaveBeenCalledTimes(6);
    expect(gains[1].value).toBe(.8);
    context.currentTime = 1;
    mixer.playFrame([562],4);
    context.currentTime = 1.06;
    mixer.playFrame([562,558],4.08);
    expect(times.at(-1)).toBeCloseTo(1.08);
    expect(gains.at(-1)?.value).toBe(.6);
    expect(gains[0].value).toBeCloseTo(.31);
    mixer.setVolume(50,true);
    mixer.play(562);
    expect(times).toHaveLength(8);
    expect(sound.play).not.toHaveBeenCalled();
  } finally { vi.unstubAllGlobals(); }
});

it('warms only fallback burst channels, skips muted loads and bounds decoder waits', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('AudioContext',undefined);
  const extra: HTMLAudioElement[] = [];
  vi.stubGlobal('Audio',function() {
    const c = clip();
    extra.push(c);
    return c;
  });
  const sounds = {558:clip(),562:clip(),553:clip()};
  try {
    for (const [id,c] of Object.entries(sounds)) c.dataset.pendingSrc = '/' + id + '.wav';
    const mixer = new SoundMixer(sounds,vi.fn());
    mixer.setVolume(100,true);
    await mixer.warmup();
    expect(extra).toHaveLength(0);
    mixer.setVolume(100,false);
    const loaded = vi.fn();
    const warm = mixer.warmup().then(loaded);
    expect(extra).toHaveLength(7);
    expect(sounds[553].dataset.pendingSrc).toBe('/553.wav');
    expect(sounds[562].dataset.pendingSrc).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1800);
    await warm;
    expect(loaded).toHaveBeenCalledOnce();
    mixer.prepare();
    expect(extra).toHaveLength(7);
    sounds[562].currentTime = .303;
    sounds[562].dispatchEvent(new Event('ended'));
    expect(sounds[562].currentTime).toBe(0);
    mixer.play(553);
    expect(sounds[553].dataset.pendingSrc).toBeUndefined();
    expect(sounds[553].play).toHaveBeenCalledOnce();
  } finally {
    for (const c of [...extra,...Object.values(sounds)]) c.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it('transfers only a stalled fallback cursor and cancels checks on stop', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('AudioContext',undefined);
  const channels = Array.from({length:6},clip);
  const [first, backup] = channels;
  let index = 1;
  vi.stubGlobal('Audio', function() { return channels[index++]; });
  for (const c of channels) Object.defineProperties(c, {
    paused:{value:false}, ended:{value:false}, seeking:{value:false}, readyState:{value:2},
  });
  try {
    const mixer = new SoundMixer({562:first},vi.fn());
    mixer.prepare();
    mixer.play(562);
    first.currentTime = .01;
    await vi.advanceTimersByTimeAsync(300);
    expect(first.play).toHaveBeenCalledOnce();
    expect(first.pause).toHaveBeenCalledOnce();
    expect(backup.play).toHaveBeenCalledOnce();
    expect(backup.currentTime).toBe(.01);
    await vi.advanceTimersByTimeAsync(250);
    expect(backup.pause).toHaveBeenCalledOnce();
    mixer.play(562);
    await vi.advanceTimersByTimeAsync(65);
    channels[2].currentTime = .012;
    await vi.advanceTimersByTimeAsync(60);
    expect(channels[2].pause).not.toHaveBeenCalled();
    expect(channels[3].play).not.toHaveBeenCalled();
    mixer.play(562);
    await vi.advanceTimersByTimeAsync(65);
    mixer.stop();
    await vi.advanceTimersByTimeAsync(550);
    expect(channels[3].play).toHaveBeenCalledOnce();
    expect(channels[4].play).not.toHaveBeenCalled();
    // Pass both stalled cursors in the rotation before selecting a healthy one.
    for (let i = 0; i < 3; i++) mixer.play(562);
    expect(first.play).toHaveBeenCalledOnce();
    expect(backup.play).toHaveBeenCalledOnce();
    expect(channels[2].play).toHaveBeenCalledTimes(2);
    mixer.stop();
  } finally {
    for (const c of channels) c.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
