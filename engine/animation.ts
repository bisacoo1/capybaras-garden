// Sprite clip animator: given a clip (N frames at F fps), tell the renderer
// which frame to draw. Renderers map the frame index to whatever they draw —
// Skia sub-rects of a spritesheet, RN <Image> sources, or a bob offset — so
// this stays inside the pure core and is unit-testable.

export type LoopMode = 'loop' | 'once' | 'pingpong';

export type AnimationClip = {
  id: string;
  /** Number of frames in the clip. */
  frames: number;
  /** Frames per second. */
  fps: number;
  loop?: LoopMode;
};

export type AnimatorOptions = {
  clips: AnimationClip[];
  /** Clip playing at construction. Defaults to the first clip. */
  initialClip?: string;
};

/**
 * Usage inside a scene update:
 *   animator.update(dt);
 *   const frame = animator.frame; // index into the clip's frames
 * The renderer turns `frame` into pixels; gameplay code can poll
 * `animator.finished` for one-shot clips (e.g. a harvest pop).
 */
export class Animator {
  private readonly clips = new Map<string, AnimationClip>();
  private timeInClip = 0;
  private direction = 1;
  private current: AnimationClip;

  /** True once a 'once' clip has reached its last frame. */
  finished = false;

  constructor(options: AnimatorOptions) {
    for (const clip of options.clips) this.clips.set(clip.id, clip);
    const initial =
      (options.initialClip ? this.clips.get(options.initialClip) : undefined) ??
      options.clips[0];
    if (!initial) throw new Error('Animator needs at least one clip');
    this.current = initial;
  }

  get clipId(): string {
    return this.current.id;
  }

  get clip(): AnimationClip {
    return this.current;
  }

  /** Switch clips. Re-playing the same clip restarts it unless `restart:false`. */
  play(clipId: string, restart = true): void {
    const next = this.clips.get(clipId);
    if (!next) throw new Error(`Unknown animation clip: ${clipId}`);
    if (next.id === this.current.id && !restart) return;
    this.current = next;
    this.timeInClip = 0;
    this.direction = 1;
    this.finished = false;
  }

  update(dt: number): void {
    const { frames, fps, loop = 'loop' } = this.current;
    if (frames <= 1 || fps <= 0) {
      this.finished = loop === 'once';
      return;
    }
    this.timeInClip += Math.max(0, dt);
    const clipDuration = frames / fps;

    if (loop === 'loop') {
      this.timeInClip %= clipDuration;
      this.finished = false;
    } else if (loop === 'once') {
      if (this.timeInClip >= clipDuration) {
        this.timeInClip = clipDuration - 1 / fps;
        this.finished = true;
      }
    } else {
      // pingpong: fold time back and forth over the clip duration.
      const period = clipDuration * 2;
      const wrapped = this.timeInClip % period;
      this.direction = wrapped < clipDuration ? 1 : -1;
      this.finished = false;
    }
  }

  /** Current frame index, 0-based, within the active clip. */
  get frame(): number {
    const { frames, fps, loop = 'loop' } = this.current;
    if (frames <= 1 || fps <= 0) return 0;
    // Epsilon: accumulated 0.1s steps land a hair below exact frame
    // boundaries (0.30000000000000004 vs 0.3), which would flicker a frame.
    const raw = Math.floor(this.timeInClip * fps + 1e-9);
    if (loop === 'pingpong') {
      const periodFrames = frames * 2 - 2;
      const folded = raw % periodFrames;
      return folded < frames ? folded : periodFrames - folded;
    }
    return Math.min(raw, frames - 1);
  }

  /** 0..1 progress through the active clip (pingpong reports the fold). */
  get progress(): number {
    const { frames, fps } = this.current;
    if (frames <= 1 || fps <= 0) return 1;
    return Math.min(1, this.timeInClip * fps / frames);
  }
}
