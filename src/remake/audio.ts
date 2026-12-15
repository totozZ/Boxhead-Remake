const key = 'boxhead-remake.audio.v1';

export function clipVolume(id: number, level: number) {
  const gain = id >= 542 && id <= 545 ? 0.8 : id === 540 ? 0.7 : 1;
  return gain * (level / 100);
}

export class SoundMixer {
  // At 25 Hz the 616 ms clip overlaps two 320 ms cycles per player.
  private pistol: HTMLAudioElement[] = [];
  private voice?: HTMLAudioElement;
  private level = 100;
  private muted = false;

  constructor(
    private clips: Record<number, HTMLAudioElement>,
    private onError: () => void,
  ) {}

  setVolume(level: number, muted: boolean) {
    this.level = Math.max(0, Math.min(100, level));
    this.muted = muted;
    for (const [id, clip] of Object.entries(this.clips)) {
      // Retain the requested death voice level; player scream follows CSound.
      clip.volume = clipVolume(+id, this.level);
      clip.muted = muted;
    }
    this.balancePistol();
    if (muted || !this.level) this.stop();
  }

  stop() {
    for (const clip of Object.values(this.clips)) clip.pause();
    for (const channel of this.pistol) channel.pause();
    this.voice = undefined;
  }

  playFrame(ids: readonly number[]) {
    // Simultaneous identical transients would sum in phase.
    let fired = false;
    for (const id of ids) {
      if (id === 558 && fired) continue;
      if (id === 558) fired = true;
      this.play(id);
    }
  }

  private balancePistol(starting?: HTMLAudioElement) {
    const active = this.pistol.filter(c => c === starting || (!c.paused && !c.ended));
    // The sample decays rapidly after 200 ms. Give the next attack more of the budget.
    const weight = (c: HTMLAudioElement) => c === starting || c.currentTime < .2 ? 1 : .15;
    const total = active.reduce((sum,c) => sum + weight(c), 0);
    const gain = this.level / 100 / Math.max(1, total);
    for (const channel of this.pistol) {
      channel.volume = gain * weight(channel);
      channel.muted = this.muted;
    }
  }

  private nextPistol() {
    const free = this.pistol.find(c => c.ended || c.paused);
    if (free) return free;
    if (this.pistol.length >= 8) return;
    const channel = this.pistol.length ? new Audio(this.clips[558].src) : this.clips[558];
    channel.addEventListener('ended', () => this.balancePistol());
    this.pistol.push(channel);
    return channel;
  }

  play(id: number) {
    if (this.muted || !this.level) return;
    const sound = id === 558 ? this.nextPistol() : this.clips[id];
    if (!sound) return;
    if (id === 558) this.balancePistol(sound);
    if (id >= 542 && id <= 545) {
      this.voice?.pause();
      this.voice = sound;
    }
    sound.currentTime = 0;
    sound.play().catch((error) => {
      // Interruptions are expected on pause, restart and voice replacement.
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
