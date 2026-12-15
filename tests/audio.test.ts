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

it('preserves tails, coalesces simultaneous shots and bounds the active pistol mix', () => {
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
    const mixer = new SoundMixer({558:channel()},vi.fn());
    mixer.playFrame([558,558,558,558]);
    expect(pool.length).toBe(1);
    pool[0].currentTime = .32;
    for (let i=0;i<12;i++) mixer.play(558);
    expect(pool).toHaveLength(8);
    expect(pool[1].volume).toBeGreaterThan(pool[0].volume);
    expect(pool[0].currentTime).toBeCloseTo(.32);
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
