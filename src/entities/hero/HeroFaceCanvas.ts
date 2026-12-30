import * as THREE from 'three';
import type { BodyStyle, EyeStyle } from './HeroAppearance';

export type FaceExpression = 'idle' | 'blink' | 'happy' | 'focused' | 'hurt';

export interface FaceParams {
  skinColor: string;
  hairColor: string;
  eyeStyle: EyeStyle;
  eyeColor: string;
  bodyStyle: BodyStyle;
  blush: boolean;
  freckles: boolean;
}

/**
 * Lightweight 256×256 animated 2D Canvas face texture for the stylized Hero.
 * Dirty-flagged so zero canvas redraws happen while expression & appearance are unchanged.
 */
export class HeroFaceCanvas {
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;

  private params: FaceParams;
  private expression: FaceExpression = 'idle';
  private dirty = true;

  private blinkTimer = 3.4;
  private blinkDuration = 0;

  constructor(initial: FaceParams) {
    this.params = { ...initial };
    this.canvas = document.createElement('canvas');
    this.canvas.width = 256;
    this.canvas.height = 256;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Could not initialize 2D context for HeroFaceCanvas');
    this.ctx = ctx;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.texture.needsUpdate = true;
    this.redraw();
  }

  public setParams(next: FaceParams): void {
    const p = this.params;
    if (
      p.skinColor === next.skinColor &&
      p.hairColor === next.hairColor &&
      p.eyeStyle === next.eyeStyle &&
      p.eyeColor === next.eyeColor &&
      p.bodyStyle === next.bodyStyle &&
      p.blush === next.blush &&
      p.freckles === next.freckles
    ) {
      return;
    }
    this.params = { ...next };
    this.dirty = true;
  }

  public setExpression(expr: FaceExpression): void {
    if (this.expression !== expr) {
      this.expression = expr;
      this.dirty = true;
    }
  }

  /** Call once per frame. Redraws only when blinking or dirty. Zero allocations. */
  public update(dt: number, overrideExpression?: FaceExpression): void {
    if (overrideExpression && overrideExpression !== 'idle') {
      this.setExpression(overrideExpression);
    } else {
      if (this.blinkDuration > 0) {
        this.blinkDuration -= dt;
        if (this.blinkDuration <= 0) {
          this.setExpression('idle');
          this.blinkTimer = 3.0 + Math.random() * 2.1;
        }
      } else {
        this.blinkTimer -= dt;
        if (this.blinkTimer <= 0) {
          this.blinkDuration = 0.13;
          this.setExpression('blink');
        } else if (this.expression !== 'idle') {
          this.setExpression('idle');
        }
      }
    }

    if (this.dirty) {
      this.redraw();
      this.dirty = false;
    }
  }

  private redraw(): void {
    const ctx = this.ctx;
    const { hairColor, eyeStyle, eyeColor, bodyStyle, blush, freckles } = this.params;
    const expr = this.expression;

    // Transparent background so the curved face shell blends seamlessly onto the satin skin sphere
    ctx.clearRect(0, 0, 256, 256);

    const eyeY = 142; // ~55% down the face canvas, clearly BELOW forehead bangs
    const leftX = 78;
    const rightX = 178;
    const showLashes = bodyStyle === 'feminine';

    // === Eyebrows ===
    ctx.save();
    ctx.strokeStyle = this.darkenHex(hairColor, 0.28);
    ctx.lineWidth = 8.5;
    ctx.lineCap = 'round';
    const browLift = expr === 'happy' ? -6 : expr === 'focused' ? 8 : expr === 'hurt' ? 5 : 0;
    const browTilt = expr === 'focused' ? 8 : expr === 'hurt' ? -6 : eyeStyle === 'determined' ? 6 : 0;

    // Left brow
    ctx.beginPath();
    ctx.moveTo(leftX - 24, eyeY - 38 + browLift - browTilt * 0.4);
    ctx.quadraticCurveTo(leftX, eyeY - 46 + browLift, leftX + 22, eyeY - 37 + browLift + browTilt);
    ctx.stroke();

    // Right brow
    ctx.beginPath();
    ctx.moveTo(rightX + 24, eyeY - 38 + browLift - browTilt * 0.4);
    ctx.quadraticCurveTo(rightX, eyeY - 46 + browLift, rightX - 22, eyeY - 37 + browLift + browTilt);
    ctx.stroke();
    ctx.restore();

    // === Blush cheeks ===
    if (blush) {
      ctx.save();
      ctx.fillStyle = 'rgba(244, 122, 118, 0.42)';
      ctx.beginPath();
      ctx.ellipse(48, 178, 25, 13, 0, 0, Math.PI * 2);
      ctx.ellipse(208, 178, 25, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // === Freckles ===
    if (freckles) {
      ctx.save();
      ctx.fillStyle = 'rgba(130, 74, 46, 0.52)';
      const dots = [
        [44, 168], [56, 174], [66, 167],
        [212, 168], [200, 174], [190, 167],
      ];
      for (let i = 0; i < dots.length; i++) {
        ctx.beginPath();
        ctx.arc(dots[i][0], dots[i][1], 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // === Eyes ===
    const isBlinking = expr === 'blink';
    const isHappy = expr === 'happy' || eyeStyle === 'cheerful';
    const isHurt = expr === 'hurt';

    if (isBlinking) {
      this.drawClosedEye(leftX, eyeY + 5, 22, false);
      this.drawClosedEye(rightX, eyeY + 5, 22, false);
    } else if (isHurt) {
      this.drawHurtEye(leftX, eyeY + 2, -1);
      this.drawHurtEye(rightX, eyeY + 2, 1);
    } else if (isHappy && expr !== 'focused') {
      this.drawClosedEye(leftX, eyeY + 6, 22, true);
      this.drawClosedEye(rightX, eyeY + 6, 22, true);
    } else {
      const rx = eyeStyle === 'gentle' ? 21 : 22;
      const ry = eyeStyle === 'determined' ? 23 : eyeStyle === 'gentle' ? 25 : 29;
      this.drawOpenEye(leftX, eyeY, rx, ry, eyeColor, showLashes, -1);
      this.drawOpenEye(rightX, eyeY, rx, ry, eyeColor, showLashes, 1);
    }

    // === Mouth (~74% down) ===
    ctx.save();
    ctx.strokeStyle = '#6B3B2E';
    ctx.lineWidth = 6.8;
    ctx.lineCap = 'round';
    if (expr === 'happy') {
      ctx.fillStyle = '#E06D68';
      ctx.beginPath();
      ctx.arc(128, 189, 19, 0.08 * Math.PI, 0.92 * Math.PI, false);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (expr === 'focused') {
      ctx.beginPath();
      ctx.moveTo(114, 195);
      ctx.quadraticCurveTo(128, 192, 142, 195);
      ctx.stroke();
    } else if (expr === 'hurt') {
      ctx.beginPath();
      ctx.arc(128, 206, 12, 1.15 * Math.PI, 1.85 * Math.PI, false);
      ctx.stroke();
    } else {
      // Warm gentle storybook smile
      ctx.beginPath();
      ctx.moveTo(110, 191);
      ctx.quadraticCurveTo(128, 207, 146, 191);
      ctx.stroke();
    }
    ctx.restore();

    this.texture.needsUpdate = true;
  }

  private drawOpenEye(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    eyeColor: string,
    showLashes: boolean,
    side: -1 | 1,
  ): void {
    const ctx = this.ctx;
    ctx.save();

    // Soft dark outer ring / upper lid
    ctx.fillStyle = '#1E1615';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx + 3, ry + 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rich vertical iris gradient fill
    const grad = ctx.createLinearGradient(cx, cy - ry, cx, cy + ry);
    grad.addColorStop(0, this.darkenHex(eyeColor, 0.28));
    grad.addColorStop(0.55, eyeColor);
    grad.addColorStop(1, this.lightenHex(eyeColor, 0.32));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, rx - 1.5, ry - 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Dark glossy pupil center
    ctx.fillStyle = '#161113';
    ctx.beginPath();
    ctx.ellipse(cx, cy - 1, rx * 0.54, ry * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();

    // Twin crisp bright white specular catchlights (signature Zelda / toy diorama sparkle)
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(cx - 6.5, cy - 10, 7.2, 8.2, -0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx + 7.5, cy + 8.5, 4.2, 0, Math.PI * 2);
    ctx.fill();

    // Crisp dark upper lash arc
    ctx.strokeStyle = '#1E1615';
    ctx.lineWidth = showLashes ? 6.5 : 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy + 2, rx + 2, Math.PI * 1.12, Math.PI * 1.88, false);
    ctx.stroke();

    if (showLashes) {
      const lashX = cx + side * (rx + 1);
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(lashX - side * 2, cy - ry * 0.48);
      ctx.lineTo(lashX + side * 6, cy - ry * 0.72);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawClosedEye(cx: number, cy: number, halfW: number, upward: boolean): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = '#231C1B';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - halfW, cy);
    ctx.quadraticCurveTo(cx, upward ? cy - 15 : cy + 12, cx + halfW, cy);
    ctx.stroke();
    ctx.restore();
  }

  private drawHurtEye(cx: number, cy: number, side: -1 | 1): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = '#231C1B';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - side * 14, cy - 10);
    ctx.lineTo(cx + side * 10, cy);
    ctx.lineTo(cx - side * 14, cy + 10);
    ctx.stroke();
    ctx.restore();
  }

  private darkenHex(hex: string, factor: number): string {
    const c = new THREE.Color(hex);
    c.multiplyScalar(1 - factor);
    return `#${c.getHexString()}`;
  }

  private lightenHex(hex: string, factor: number): string {
    const c = new THREE.Color(hex);
    c.lerp(new THREE.Color(0xffffff), factor);
    return `#${c.getHexString()}`;
  }

  public dispose(): void {
    this.texture.dispose();
  }
}
