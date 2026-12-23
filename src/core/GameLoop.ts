import { EventBus } from './EventBus';

export class GameLoop {
  private rafId = 0;
  private lastTime = 0;
  private accumulator = 0;
  private fpsFrames = 0;
  private fpsTimer = 0;
  private running = false;

  private readonly fixedDt = 1 / 60;
  private readonly maxDt = 0.05;
  private readonly onFixedUpdate: (dt: number) => void;
  private readonly onRender: () => void;

  constructor(onFixedUpdate: (dt: number) => void, onRender: () => void) {
    this.onFixedUpdate = onFixedUpdate;
    this.onRender = onRender;
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.accumulator = 0;
    this.rafId = requestAnimationFrame(this.tick);
  }

  public stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  private readonly tick = (now: number): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.tick);

    const rawDt = (now - this.lastTime) / 1000;
    const clampedDt = Math.min(Math.max(rawDt, 0), this.maxDt);
    this.lastTime = now;
    this.accumulator += clampedDt;

    this.fpsFrames += 1;
    this.fpsTimer += clampedDt;
    if (this.fpsTimer >= 0.5) {
      EventBus.emit('FPS_UPDATE', {
        fps: Math.round(this.fpsFrames / this.fpsTimer),
      });
      this.fpsFrames = 0;
      this.fpsTimer = 0;
    }

    while (this.accumulator >= this.fixedDt) {
      this.onFixedUpdate(this.fixedDt);
      this.accumulator -= this.fixedDt;
    }

    this.onRender();
  };
}
