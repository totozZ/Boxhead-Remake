const key = 'boxhead-remake.audio.v1';

export function clipVolume(id: number, level: number) {
  const gain = id >= 542 && id <= 545 ? 0.8 : id === 540 ? 0.7 : 1;
  return gain * (level / 100);
}

// Keep fast overlapping sounds off the browser's finite media-element decoders.
// A decoded sample is shared, but each onset has its own playback cursor.
class RapidAudio {
  private readonly ctx = new AudioContext();
  private readonly output = this.ctx.createGain();
  private readonly active = new Set<AudioBufferSourceNode>();
  private buffer?: AudioBuffer;
  private previous = -Infinity;

  constructor(url: string) {
    this.output.connect(this.ctx.destination);
    fetch(url).then(response => response.arrayBuffer())
      .then(data => this.ctx.decodeAudioData(data))
      .then(buffer => { this.buffer = buffer; })
      .catch(() => { /* Keep the HTML audio fallback available. */ });
  }

  resume() {
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
  }

  volume(level: number) {
    this.output.gain.value = .62 * level / 100;
  }

  play() {
    if (!this.buffer || this.ctx.state !== 'running') return false;
    const now = this.ctx.currentTime;
    // Space bunched snapshots without accumulating a delayed burst after a stall.
    const when = Math.max(now, this.previous + .035);
    if (when - now > .15 || this.active.size >= 12) return true;
    const source = this.ctx.createBufferSource();
    source.buffer = this.buffer;
    source.connect(this.output);
    source.onended = () => {
      source.disconnect();
      this.active.delete(source);
    };
    source.start(when);
    this.previous = when;
    this.active.add(source);
    return true;
  }

  stop() {
    this.previous = -Infinity;
    for (const source of this.active) source.stop();
    this.active.clear();
  }
}

export class SoundMixer {
  // At 25 Hz the 616 ms clip overlaps two 320 ms cycles per player.
  private pistol: HTMLAudioElement[] = [];
  // Independent from the pistol. 303 ms of audio overlaps four rapid 80 ms cycles.
  private uzi: HTMLAudioElement[] = [];
  private rapid?: RapidAudio;
  private busy = new Set<HTMLAudioElement>();
  private voice?: HTMLAudioElement;
  private level = 100;
  private muted = false;

  constructor(
    private clips: Record<number, HTMLAudioElement>,
    private onError: () => void,
  ) {}

  prepare() {
    if (this.muted || !this.level || !this.clips[562]) return;
    if (typeof AudioContext === 'undefined') {
      // Prime enough elements for a full 25 Hz group burst before any playback deadline.
      this.clips[562].preload = 'auto';
      while (this.uzi.length < 8) this.addChannel(562, this.uzi);
      return;
    }
    try {
      this.rapid ??= new RapidAudio(this.clips[562].src);
      this.rapid.volume(this.level);
      this.rapid.resume();
    } catch { /* Browser may limit audio contexts. Use the element pool instead. */ }
  }

  setVolume(level: number, muted: boolean) {
    this.level = Math.max(0, Math.min(100, level));
    this.muted = muted;
    this.rapid?.volume(muted ? 0 : this.level);
    for (const [id, clip] of Object.entries(this.clips)) {
      // Retain the requested death voice level; player scream follows CSound.
      clip.volume = clipVolume(+id, this.level);
      clip.muted = muted;
    }
    this.balance(this.pistol);
    this.balance(this.uzi);
    if (muted || !this.level) this.stop();
  }

  stop() {
    this.rapid?.stop();
    this.busy.clear();
    for (const clip of Object.values(this.clips)) clip.pause();
    for (const pool of [this.pistol, this.uzi]) {
      for (const extra of pool.slice(1)) extra.pause();
    }
    this.voice = undefined;
  }

  playFrame(ids: readonly number[]) {
    // Simultaneous identical transients would sum in phase.
    let pistol = false, uzi = false;
    for (const id of ids) {
      if ((id === 558 && pistol) || (id === 562 && uzi)) continue;
      if (id === 558) pistol = true;
      if (id === 562) uzi = true;
      this.play(id);
    }
  }

  private balance(pool: HTMLAudioElement[], starting?: HTMLAudioElement) {
    const active = pool.filter(c => c === starting || (!c.paused && !c.ended));
    // UZI has a short attack. Keep headroom for its tails without halving every new note.
    const rapid = pool === this.uzi;
    const attack = rapid ? .04 : .2;
    const weight = (c: HTMLAudioElement) => c === starting || c.currentTime < attack ? 1 : .15;
    const total = active.reduce((sum,c) => sum + weight(c), 0);
    const gain = this.level / 100 / Math.max(rapid ? 1.4 : 1, total);
    for (const channel of pool) {
      channel.volume = gain * weight(channel);
      channel.muted = this.muted;
    }
  }

  private addChannel(id: number, pool: HTMLAudioElement[]) {
    const channel = pool.length ? new Audio(this.clips[id].src) : this.clips[id];
    channel.addEventListener('ended', () => {
      this.busy.delete(channel);
      this.balance(pool);
    });
    pool.push(channel);
    return channel;
  }

  private acquire(id: number, pool: HTMLAudioElement[]) {
    // A pending play can still report paused. Wait for ended before reusing the cursor.
    let channel = pool.find(c => !this.busy.has(c));
    if (!channel) {
      // At most one distinct onset per tick, plus room for delayed ended events.
      if (pool.length >= (pool === this.uzi ? 12 : 8)) return;
      channel = this.addChannel(id,pool);
    }
    this.busy.add(channel);
    this.balance(pool, channel);
    return channel;
  }

  play(id: number) {
    if (this.muted || !this.level || !this.clips[id]) return;
    if (id === 562 && this.rapid?.play()) return;
    const pool = id === 558 ? this.pistol : id === 562 ? this.uzi : undefined;
    const sound = pool ? this.acquire(id, pool) : this.clips[id];
    if (!sound) return;
    if (id >= 542 && id <= 545) {
      this.voice?.pause();
      this.voice = sound;
    }
    // Ended elements restart from the beginning on play().
    if (!pool || (!sound.ended && sound.currentTime > 0)) sound.currentTime = 0;
    sound.play().catch((error) => {
      // Interruptions are expected on pause, restart and voice replacement.
      if (sound.paused) this.busy.delete(sound);
      if (error.name !== 'AbortError') this.onError();
    });
  }
}

export function bindAudio(mixer: SoundMixer) {
  const volume = document.querySelector<HTMLInputElement>('#volume')!;
  const mute = document.querySelector<HTMLInputElement>('#mute')!;
  const value = document.querySelector('#volume-value')!;
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (Number.isFinite(saved?.level)) volume.value = String(saved.level);
    mute.checked = saved?.muted === true;
  } catch {
    // Storage may be unavailable in private browsing.
  }
  function apply() {
    mixer.setVolume(volume.valueAsNumber, mute.checked);
    value.textContent = volume.value + '%';
  }
  function save() {
    apply();
    try {
      localStorage.setItem(key, JSON.stringify({ level: volume.valueAsNumber, muted: mute.checked }));
    } catch {
      // The current session still uses these settings.
    }
    mixer.play(564);
  }
  volume.oninput = apply;
  volume.onchange = mute.onchange = save;
  apply();
}
