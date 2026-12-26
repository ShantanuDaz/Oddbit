import type { DoodleKind } from '../../game/world/BlueprintTypes';

/**
 * Cute, chunky 2.5D canvas vector doodle drawers for continent landmarks.
 * Each icon renders centered around (x, y) with a soft drop shadow underneath.
 */
export function drawAtlasDoodle(
  ctx: CanvasRenderingContext2D,
  kind: DoodleKind,
  x: number,
  y: number,
  scale = 1,
  time = 0,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Soft shared ground shadow
  ctx.fillStyle = 'rgba(18, 52, 74, 0.22)';
  ctx.beginPath();
  ctx.ellipse(2, 10, 14, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  switch (kind) {
    case 'mountain':
      drawMountain(ctx);
      break;
    case 'penguin':
      drawPenguin(ctx, time);
      break;
    case 'pagoda':
      drawPagoda(ctx);
      break;
    case 'ghat':
      drawGhat(ctx);
      break;
    case 'tree-cluster':
      drawTreeCluster(ctx);
      break;
    case 'waterfall':
      drawWaterfall(ctx, time);
      break;
    case 'ferris':
      drawFerris(ctx, time);
      break;
    case 'rocket':
      drawRocket(ctx, time);
      break;
    case 'townhouse':
      drawTownhouse(ctx);
      break;
    case 'acacia':
      drawAcacia(ctx);
      break;
    case 'sailboat':
      drawSailboat(ctx, time);
      break;
  }

  ctx.restore();
}

function drawMountain(ctx: CanvasRenderingContext2D): void {
  // Back peak
  ctx.fillStyle = '#8FAAC2';
  ctx.beginPath();
  ctx.moveTo(-14, 9);
  ctx.quadraticCurveTo(-5, -14, 2, -11);
  ctx.lineTo(12, 9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(-7, -3);
  ctx.quadraticCurveTo(-3, -12, 2, -11);
  ctx.lineTo(5, -2);
  ctx.quadraticCurveTo(0, 1, -7, -3);
  ctx.fill();

  // Front rounded peak
  ctx.fillStyle = '#6C8FA9';
  ctx.beginPath();
  ctx.moveTo(-2, 10);
  ctx.quadraticCurveTo(6, -16, 10, -14);
  ctx.lineTo(18, 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#F7FCFF';
  ctx.beginPath();
  ctx.moveTo(4, -3);
  ctx.quadraticCurveTo(8, -14, 10, -14);
  ctx.lineTo(13, -3);
  ctx.quadraticCurveTo(8, 1, 4, -3);
  ctx.fill();
}

function drawPenguin(ctx: CanvasRenderingContext2D, time: number): void {
  const wobble = Math.sin(time * 3.2) * 0.08;
  ctx.rotate(wobble);
  // Flippers
  ctx.fillStyle = '#243447';
  ctx.beginPath();
  ctx.ellipse(-9, 1, 3.2, 6, 0.35, 0, Math.PI * 2);
  ctx.ellipse(9, 1, 3.2, 6, -0.35, 0, Math.PI * 2);
  ctx.fill();
  // Body
  ctx.fillStyle = '#243447';
  ctx.beginPath();
  ctx.ellipse(0, -1, 8.5, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  // Belly
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.ellipse(0, 1.5, 5.5, 7.2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Eyes
  ctx.fillStyle = '#182430';
  ctx.beginPath();
  ctx.arc(-3, -6, 1.4, 0, Math.PI * 2);
  ctx.arc(3, -6, 1.4, 0, Math.PI * 2);
  ctx.fill();
  // Beak & feet
  ctx.fillStyle = '#FF9F43';
  ctx.beginPath();
  ctx.moveTo(-2.5, -3.5);
  ctx.lineTo(2.5, -3.5);
  ctx.lineTo(0, -0.8);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-3.5, 9.5, 3, 1.7, 0, 0, Math.PI * 2);
  ctx.ellipse(3.5, 9.5, 3, 1.7, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawPagoda(ctx: CanvasRenderingContext2D): void {
  const tiers = [
    { y: 5, w: 15, h: 6 },
    { y: -2, w: 12, h: 5 },
    { y: -8, w: 9, h: 4.5 },
  ];
  for (const t of tiers) {
    ctx.fillStyle = '#FFF3DC';
    ctx.fillRect(-t.w * 0.55, t.y - t.h, t.w * 1.1, t.h);
    ctx.fillStyle = '#E85D5B';
    ctx.beginPath();
    ctx.moveTo(-t.w, t.y - t.h + 1);
    ctx.quadraticCurveTo(0, t.y - t.h - 4, t.w, t.y - t.h + 1);
    ctx.lineTo(t.w * 0.72, t.y - t.h + 3);
    ctx.lineTo(-t.w * 0.72, t.y - t.h + 3);
    ctx.closePath();
    ctx.fill();
  }
  // Golden spire
  ctx.strokeStyle = '#FFD166';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.lineTo(0, -21);
  ctx.stroke();
  // Tiny torii gate beside it
  ctx.strokeStyle = '#D94848';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-16, 9);
  ctx.lineTo(-16, 1);
  ctx.moveTo(-10, 9);
  ctx.lineTo(-10, 1);
  ctx.moveTo(-18, 1);
  ctx.lineTo(-8, 1);
  ctx.stroke();
}

function drawGhat(ctx: CanvasRenderingContext2D): void {
  // Stepped sandstone base
  ctx.fillStyle = '#E6B97A';
  ctx.fillRect(-14, 4, 28, 5);
  ctx.fillStyle = '#D6A15E';
  ctx.fillRect(-11, -1, 22, 5);
  // Warm arched hall
  ctx.fillStyle = '#FFF1D4';
  ctx.fillRect(-9, -9, 18, 8);
  ctx.fillStyle = '#8F5632';
  ctx.beginPath();
  ctx.arc(0, -1, 3.5, Math.PI, 0);
  ctx.lineTo(3.5, 1);
  ctx.lineTo(-3.5, 1);
  ctx.closePath();
  ctx.fill();
  // Golden onion dome
  ctx.fillStyle = '#F6AE55';
  ctx.beginPath();
  ctx.arc(0, -10, 7.5, Math.PI, 0);
  ctx.quadraticCurveTo(7.5, -16, 0, -20);
  ctx.quadraticCurveTo(-7.5, -16, -7.5, -10);
  ctx.fill();
  ctx.fillStyle = '#FFE28A';
  ctx.beginPath();
  ctx.arc(0, -20, 2, 0, Math.PI * 2);
  ctx.fill();
}

function drawTreeCluster(ctx: CanvasRenderingContext2D): void {
  const puffs = [
    { dx: -8, dy: 0, r: 7.5, c: '#34A873' },
    { dx: 8, dy: 1, r: 6.5, c: '#2D9468' },
    { dx: 0, dy: -6, r: 8.5, c: '#4CCF8A' },
  ];
  ctx.fillStyle = '#8A5A3C';
  ctx.fillRect(-9, 3, 2.5, 6);
  ctx.fillRect(-1, 2, 3, 7);
  ctx.fillRect(6.5, 4, 2.5, 5);
  for (const p of puffs) {
    ctx.fillStyle = p.c;
    ctx.beginPath();
    ctx.arc(p.dx, p.dy, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.arc(p.dx - p.r * 0.28, p.dy - p.r * 0.28, p.r * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWaterfall(ctx: CanvasRenderingContext2D, time: number): void {
  // Cliff shoulder
  ctx.fillStyle = '#538E6B';
  ctx.beginPath();
  ctx.roundRect(-13, -10, 26, 18, 6);
  ctx.fill();
  // Sparkling cyan cascade
  const grad = ctx.createLinearGradient(0, -8, 0, 10);
  grad.addColorStop(0, '#90F1EF');
  grad.addColorStop(1, '#30B6E8');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(-6, -8, 12, 18, 4);
  ctx.fill();
  // Animated foam lines
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.6;
  const shift = (time * 18) % 6;
  for (let y = -6 + shift; y < 8; y += 6) {
    ctx.beginPath();
    ctx.moveTo(-3.5, y);
    ctx.lineTo(-3.5, y + 3);
    ctx.moveTo(2.5, y - 1);
    ctx.lineTo(2.5, y + 2);
    ctx.stroke();
  }
  // Splash foam
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.ellipse(0, 9.5, 9, 3, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawFerris(ctx: CanvasRenderingContext2D, time: number): void {
  // A-frame stand
  ctx.strokeStyle = '#FFF5E4';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-8, 10);
  ctx.lineTo(0, -3);
  ctx.lineTo(8, 10);
  ctx.stroke();
  // Rotating wheel
  ctx.save();
  ctx.translate(0, -4);
  ctx.rotate(time * 0.45);
  ctx.strokeStyle = '#FF7D85';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
  ctx.stroke();
  const colors = ['#FFD166', '#72EFDD', '#FF9F68', '#98DFB8', '#A0C4FF', '#FFADAD'];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const gx = Math.cos(a) * 10.5;
    const gy = Math.sin(a) * 10.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(gx, gy);
    ctx.stroke();
    ctx.fillStyle = colors[i];
    ctx.beginPath();
    ctx.arc(gx, gy, 2.7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = '#FFF5E4';
  ctx.beginPath();
  ctx.arc(0, -4, 2.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawRocket(ctx: CanvasRenderingContext2D, time: number): void {
  // Launch ring
  ctx.fillStyle = '#D9F0EE';
  ctx.strokeStyle = '#4BA3A8';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 8, 12, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Cute bobbing exhaust puff
  const pulse = 1 + Math.sin(time * 6) * 0.2;
  ctx.fillStyle = '#FFB703';
  ctx.beginPath();
  ctx.ellipse(0, 6.5, 3.2 * pulse, 2.2 * pulse, 0, 0, Math.PI * 2);
  ctx.fill();
  // Fins
  ctx.fillStyle = '#FF6B57';
  ctx.beginPath();
  ctx.moveTo(-6, 1);
  ctx.lineTo(-10, 7);
  ctx.lineTo(-4, 5);
  ctx.closePath();
  ctx.moveTo(6, 1);
  ctx.lineTo(10, 7);
  ctx.lineTo(4, 5);
  ctx.closePath();
  ctx.fill();
  // Body
  ctx.fillStyle = '#FFF7EA';
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.quadraticCurveTo(7.5, -8, 6.5, 5);
  ctx.lineTo(-6.5, 5);
  ctx.quadraticCurveTo(-7.5, -8, 0, -18);
  ctx.fill();
  // Nose cone
  ctx.fillStyle = '#FF6B57';
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.quadraticCurveTo(4.5, -13, 4.8, -9);
  ctx.lineTo(-4.8, -9);
  ctx.quadraticCurveTo(-4.5, -13, 0, -18);
  ctx.fill();
  // Porthole
  ctx.fillStyle = '#4CC9F0';
  ctx.strokeStyle = '#335C67';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, -3, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawTownhouse(ctx: CanvasRenderingContext2D): void {
  // Left pastel gable
  ctx.fillStyle = '#FFF3DC';
  ctx.fillRect(-13, -3, 12, 12);
  ctx.fillStyle = '#F48C72';
  ctx.beginPath();
  ctx.moveTo(-14.5, -3);
  ctx.lineTo(-7, -11);
  ctx.lineTo(0.5, -3);
  ctx.closePath();
  ctx.fill();
  // Right taller clocktower gable
  ctx.fillStyle = '#FFF7EB';
  ctx.fillRect(-1, -10, 13, 19);
  ctx.fillStyle = '#48BFE3';
  ctx.beginPath();
  ctx.moveTo(-2.5, -10);
  ctx.lineTo(5.5, -19);
  ctx.lineTo(13.5, -10);
  ctx.closePath();
  ctx.fill();
  // Clock face
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#E09F3E';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(5.5, -4, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Tiny windows
  ctx.fillStyle = '#7AA7C7';
  ctx.fillRect(-9.5, 0, 3, 3.5);
  ctx.fillRect(2, 2, 3, 3.5);
  ctx.fillRect(7, 2, 3, 3.5);
}

function drawAcacia(ctx: CanvasRenderingContext2D): void {
  ctx.strokeStyle = '#8B5A2B';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 9);
  ctx.quadraticCurveTo(1, 0, -4, -6);
  ctx.moveTo(0, 1);
  ctx.lineTo(6, -5);
  ctx.stroke();
  ctx.fillStyle = '#6FA855';
  ctx.beginPath();
  ctx.ellipse(0, -7, 15, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#92C964';
  ctx.beginPath();
  ctx.ellipse(-2, -9, 10, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawSailboat(ctx: CanvasRenderingContext2D, time: number): void {
  const bob = Math.sin(time * 2.4) * 1.4;
  ctx.translate(0, bob);
  // Water ripple
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(0, 8, 11, 2.5, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Hull
  ctx.fillStyle = '#D96B43';
  ctx.beginPath();
  ctx.moveTo(-10, 4);
  ctx.lineTo(10, 4);
  ctx.lineTo(7, 8.5);
  ctx.lineTo(-7, 8.5);
  ctx.closePath();
  ctx.fill();
  // Crisp white sail
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(0, 3);
  ctx.lineTo(0, -13);
  ctx.lineTo(9, 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#FFE28A';
  ctx.beginPath();
  ctx.moveTo(-1.2, 3);
  ctx.lineTo(-1.2, -9);
  ctx.lineTo(-7.5, 2.5);
  ctx.closePath();
  ctx.fill();
}
