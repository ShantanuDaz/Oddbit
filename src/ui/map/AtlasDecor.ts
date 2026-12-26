/**
 * Small decorative cartography overlays for the Cute 2.5D Interactive World Atlas:
 * golden Compass Rose, dynamic zoom-aware Scale Bar, and animated Waypoint Flag Pin.
 */

export function drawCompassRose(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);

  // Frosted circular backing
  ctx.fillStyle = 'rgba(255, 250, 240, 0.9)';
  ctx.strokeStyle = 'rgba(232, 185, 102, 0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Subtle cross ticks
  ctx.strokeStyle = 'rgba(130, 152, 170, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-14, 0);
  ctx.lineTo(14, 0);
  ctx.moveTo(0, -14);
  ctx.lineTo(0, 14);
  ctx.stroke();

  // North golden-coral needle
  ctx.fillStyle = '#FF6B57';
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.lineTo(4.5, 0);
  ctx.lineTo(-4.5, 0);
  ctx.closePath();
  ctx.fill();

  // South cream needle
  ctx.fillStyle = '#8FAAC2';
  ctx.beginPath();
  ctx.moveTo(0, 14);
  ctx.lineTo(4.5, 0);
  ctx.lineTo(-4.5, 0);
  ctx.closePath();
  ctx.fill();

  // Center brass pin
  ctx.fillStyle = '#FFD166';
  ctx.strokeStyle = '#9C6A16';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // N label
  ctx.font = '800 8px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#C94D3B';
  ctx.fillText('N', 0, -15.5);

  ctx.restore();
}

const SCALE_STEPS = [500, 200, 100, 50, 20];

export function drawScaleBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  pixelsPerMeter: number,
): void {
  // Pick the largest nice meter step that fits comfortably between 48px and 130px
  let chosen = 20;
  for (const step of SCALE_STEPS) {
    const px = step * pixelsPerMeter;
    if (px <= 130 && px >= 42) {
      chosen = step;
      break;
    }
    if (px > 130) chosen = step;
  }
  const barPx = Math.max(44, Math.min(132, chosen * pixelsPerMeter));

  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(255, 250, 240, 0.9)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(0, -18, barPx + 20, 28, 12);
  ctx.fill();
  ctx.stroke();

  // Ruler line with end caps
  ctx.strokeStyle = '#244156';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(10, -2);
  ctx.lineTo(10 + barPx, -2);
  ctx.moveTo(10, -6);
  ctx.lineTo(10, 2);
  ctx.moveTo(10 + barPx, -6);
  ctx.lineTo(10 + barPx, 2);
  ctx.stroke();

  ctx.font = '800 10px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#244156';
  ctx.fillText(`${chosen} m`, 10 + barPx * 0.5, -7);

  ctx.restore();
}

export function drawWaypointPin(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  time: number,
): void {
  const pulse = 1 + Math.sin(time * 5) * 0.32;
  const bob = Math.sin(time * 4.2) * 2.5;

  ctx.save();
  ctx.translate(x, y);

  // Expanding pulsing ring on map
  ctx.strokeStyle = `rgba(255, 117, 87, ${0.75 - (pulse - 1) * 1.1})`;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(0, 2, 11 * pulse, 6.5 * pulse, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Ground shadow
  ctx.fillStyle = 'rgba(20, 44, 62, 0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 6, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(0, bob);
  // Flag pole
  ctx.strokeStyle = '#6B4200';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -24);
  ctx.stroke();

  // Cute coral-gold pennant flag
  ctx.fillStyle = '#FF6B57';
  ctx.strokeStyle = '#FFFDF5';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -23);
  ctx.lineTo(18, -17);
  ctx.lineTo(0, -11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Gold finial ball
  ctx.fillStyle = '#FFD166';
  ctx.beginPath();
  ctx.arc(0, -25, 3, 0, Math.PI * 2);
  ctx.fill();

  // Label pill
  ctx.font = '800 9.5px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  const tw = ctx.measureText(label).width + 10;
  ctx.fillStyle = 'rgba(255, 250, 238, 0.94)';
  ctx.strokeStyle = '#FF6B57';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(-tw * 0.5, -42, tw, 15, 7);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#B8402C';
  ctx.fillText(label, 0, -31.5);

  ctx.restore();
}
