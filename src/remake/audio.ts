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
  private lastGameTime?: number;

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

  play(gameTime: number | undefined, mixed: boolean) {
    if (!this.buffer || this.ctx.state !== 'running') return false;
    const now = this.ctx.currentTime;
    // Space bunched snapshots without accumulating a delayed burst after a stall.
    // Use simulation time to absorb early arrivals. Never hold a fresh attack for more
    // than 25 ms to match the previous interval, or extrapolate through a long gap.
    const interval = gameTime !== undefined && this.lastGameTime !== undefined
      ? gameTime - this.lastGameTime : 0;
    const expected = interval > 0 && interval <= .2 ? this.previous + interval : now;
    const when = Math.max(now, this.previous + .035, Math.min(expected, now + .025));
    if (when - now > .15 || this.active.size >= 12) return true;
    const source = this.ctx.createBufferSource();
    source.buffer = this.buffer;
    // Only reduce this onset, never turn down the whole mix or a tail in progress.
    const dense = when - this.previous < .055;
    const trim = mixed || dense ? this.ctx.createGain() : undefined;
    if (trim) {
      trim.gain.value = mixed ? .6 : .8;
      trim.connect(this.output);
    }
    source.connect(trim ?? this.output);
    source.onended = () => {
      source.disconnect();
      trim?.disconnect();
      this.active.delete(source);
    };
    source.start(when);
    this.previous = when;
    this.lastGameTime = gameTime;
    this.active.add(source);
    return true;
  }

  stop() {
    this.previous = -Infinity;
    this.lastGameTime = undefined;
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
  private probes = new Map<HTMLAudioElement, ReturnType<typeof setTimeout>>();
  private stalled = new WeakSet<HTMLAudioElement>();
  private mixedUzi = new WeakSet<HTMLAudioElement>();
  private busy = new Set<HTMLAudioElement>();
  private voice?: HTMLAudioElement;
  private level = 100;
  private muted = false;

  constructor(
    private clips: Record<number, HTMLAudioElement>,
    private onError: () => void,
  ) {}

  private loadClip(id: number) {
    const clip = this.clips[id];
    if (clip.dataset.pendingSrc) {
      clip.src = clip.dataset.pendingSrc;
      delete clip.dataset.pendingSrc;
    }
    return clip;
  }

  async warmup(online = false) {
    if (typeof AudioContext !== 'undefined' || this.muted || !this.level) return;
    // Independent seats can contribute a different onset on each 40 ms tick.
    this.primeFallback(online ? 9 : 6);
    // A cold decoder can hold the first several plays and then release them together.
    // Wait only during initial loading, never during an active match or a resume.
    await Promise.race([
      Promise.all([...this.uzi,...this.pistol].map(c => new Promise<void>(resolve => {
        if (c.readyState >= 2 || c.error) return resolve();
        c.addEventListener('loadeddata', () => resolve(), {once:true});
        c.addEventListener('error', () => resolve(), {once:true});
      }))),
      new Promise(resolve => setTimeout(resolve,1800)),
    ]);
  }

  private primeFallback(count = 6) {
    if (typeof AudioContext !== 'undefined' || this.muted || !this.level) return;
    if (this.clips[564]) {
      this.clips[564].preload = 'auto';
      this.loadClip(564);
    }
    for (const [id,pool,capacity] of [[562,this.uzi,count],[558,this.pistol,3]] as const) {
      if (!this.clips[id]) continue;
      this.clips[id].preload = 'auto';
      this.loadClip(id);
      while (pool.length < capacity) this.addChannel(id,pool);
    }
  }

  prepare() {
    if (this.muted || !this.level || !this.clips[562]) return;
    if (typeof AudioContext === 'undefined') {
      this.primeFallback();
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
    for (const timer of this.probes.values()) clearTimeout(timer);
    this.probes.clear();
    this.busy.clear();
    for (const clip of Object.values(this.clips)) clip.pause();
    for (const channel of this.pistol) if (channel !== this.clips[558]) channel.pause();
    for (const channel of this.uzi) if (channel !== this.clips[562]) channel.pause();
    this.voice = undefined;
  }

  playFrame(ids: readonly number[], gameTime?: number) {
    // Simultaneous identical transients would sum in phase.
    let pistol = false, uzi = false;
    for (const id of ids) {
      if ((id === 558 && pistol) || (id === 562 && uzi)) continue;
      if (id === 558) pistol = true;
      if (id === 562) uzi = true;
      const mixed = id === 562 && ids.some(other => other >= 558 && other <= 561);
      this.play(id, gameTime, mixed);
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
      channel.volume = gain * weight(channel) * (this.mixedUzi.has(channel) ? .6 : 1);
      channel.muted = this.muted;
    }
  }

  private addChannel(id: number, pool: HTMLAudioElement[]) {
    const channel = pool.length ? new Audio(this.clips[id].src) : this.clips[id];
    if (typeof AudioContext === 'undefined') {
      channel.preload = 'auto';
      channel.hidden = true;
      document.body.appendChild(channel);
    }
    channel.addEventListener('ended', () => {
      // Windows WebKit can leave a warmed cursor at EOF. Seek while idle so the
      // following play does not race an asynchronous seek.
      if (id === 562 && typeof AudioContext === 'undefined' && channel.currentTime > 0) {
        channel.pause();
        channel.currentTime = 0;
      }
      clearTimeout(this.probes.get(channel));
      this.probes.delete(channel);
      if (this.busy.delete(channel)) this.stalled.delete(channel);
      this.balance(pool);
    });
    pool.push(channel);
    return channel;
  }

  private acquire(id: number, pool: HTMLAudioElement[], mixed: boolean, readyOnly = false) {
    // A pending play can still report paused. Wait for ended before reusing the cursor.
    const free = (c: HTMLAudioElement) => !this.busy.has(c);
    const ready = (c: HTMLAudioElement) => free(c) && c.readyState >= 2 && !c.seeking && !c.error;
    // A cursor that stalled before is a last resort, never a recovery target.
    let channel = pool.find(c => ready(c) && !this.stalled.has(c))
      ?? (readyOnly ? undefined : pool.find(ready) ?? pool.find(free));
    if (!channel) {
      // At most one distinct onset per tick, plus room for delayed ended events.
      if (readyOnly || pool.length >= (pool === this.uzi ? 12 : 8)) return;
      channel = this.addChannel(id,pool);
    }
    if (mixed) this.mixedUzi.add(channel);
    else this.mixedUzi.delete(channel);
    // Cycle through warmed cursors so a just-ended element can finish seeking.
    if (typeof AudioContext === 'undefined') {
      pool.splice(pool.indexOf(channel),1);
      pool.push(channel);
    }
    this.busy.add(channel);
    this.balance(pool, channel);
    return channel;
  }

  play(id: number, gameTime?: number, mixed = false) {
    if (this.muted || !this.level || !this.clips[id]) return;
    if (id === 562 && this.rapid?.play(gameTime, mixed)) return;
    this.loadClip(id);
    const pool = id === 558 ? this.pistol : id === 562 ? this.uzi : undefined;
    const sound = pool ? this.acquire(id, pool, mixed) : this.clips[id];
    if (!sound) return;
    if (id >= 542 && id <= 545) {
      this.voice?.pause();
      this.voice = sound;
    }
    // Explicitly rewind a completed fallback cursor. Never seek an active or unloaded one.
    if (!pool || (sound.currentTime > 0 && (!sound.ended || typeof AudioContext === 'undefined'))) {
      sound.currentTime = 0;
    }
    if (id === 562 && typeof AudioContext === 'undefined') {
      this.watchStart(sound);
    }
    this.startChannel(sound);
  }

  private watchStart(sound: HTMLAudioElement) {
    // Windows WebKit may park a playing cursor near zero. Sample twice so
    // a slowly advancing channel keeps its original playback and tail.
    clearTimeout(this.probes.get(sound));
    this.probes.set(sound, setTimeout(() => {
      const position = sound.currentTime;
      this.probes.delete(sound);
      if (position >= .02 || sound.paused || sound.ended) return;
      this.probes.set(sound, setTimeout(() => {
        this.probes.delete(sound);
        if (sound.paused || sound.ended || sound.currentTime !== position) return;
        // Transfer at most once. Opening another decoder under load can stall
        // the whole pool. Keep the original if no warm spare is ready.
        this.stalled.add(sound);
        const next = !sound.seeking && sound.readyState >= 2
          ? this.acquire(562, this.uzi, this.mixedUzi.has(sound), true) : undefined;
        if (next) {
          sound.pause();
          this.busy.delete(sound);
          if (next.currentTime !== position) next.currentTime = position;
          this.balance(this.uzi, next);
          this.startChannel(next);
        }
        this.releaseStalled(next ?? sound, position);
      }, 55));
    }, 60));
  }

  private releaseStalled(sound: HTMLAudioElement, position: number) {
    // Do not leak a permanently wedged decoder or replay a stale onset later.
    this.probes.set(sound, setTimeout(() => {
      this.probes.delete(sound);
      if (sound.ended || sound.currentTime > position) return;
      this.stalled.add(sound);
      sound.pause();
      this.busy.delete(sound);
      this.balance(this.uzi);
    }, 400));
  }

  private startChannel(sound: HTMLAudioElement) {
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
