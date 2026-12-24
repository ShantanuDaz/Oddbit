import * as THREE from 'three';
import type { PlatformDef, WalkableZone } from './types';
import type { InteractiveToysSystem } from '../game/world/InteractiveToys';

export interface PlatformRuntime extends PlatformDef {
  currentY: number;
  baseY: number;
  phase: number;
}

/**
 * Reusable solid-world collider for buildings, props, tree trunks, rocks, and rails.
 * Supports cylinders (radial props/towers/trunks) and rotated/axis-aligned boxes (crates/walls/pods).
 */
export type SolidCollider =
  | {
      kind: 'cylinder';
      x: number;
      z: number;
      radius: number;
      minY?: number;
      maxY?: number;
    }
  | {
      kind: 'box';
      x: number;
      z: number;
      halfW: number;
      halfD: number;
      rotY?: number;
      minY?: number;
      maxY?: number;
    };

/**
 * Returns the exact top surface Y of the highest walkable platform/terrace
 * at world (x, z), or 0 on the base clearing.
 */
export function getTerrainHeightAt(
  x: number,
  z: number,
  platforms: PlatformRuntime[]
): number {
  let bestY = 0;
  let found = false;
  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i];
    if (
      Math.abs(x - p.x) <= p.width * 0.5 &&
      Math.abs(z - p.z) <= p.depth * 0.5
    ) {
      if (!found || p.currentY > bestY) {
        bestY = p.currentY;
        found = true;
      }
    }
  }
  return found ? bestY : 0;
}

/**
 * Finds the highest walkable platform surface under cylinder (x, z)
 * that is at or below (feetY + stepUpTolerance).
 */
export function resolveGroundSupport(
  x: number,
  feetY: number,
  z: number,
  radius: number,
  platforms: PlatformRuntime[],
  stepUpTolerance = 0.45
): PlatformRuntime | null {
  let best: PlatformRuntime | null = null;
  let bestY = -Infinity;

  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i];
    const halfW = p.width * 0.5 + radius * 0.55;
    const halfD = p.depth * 0.5 + radius * 0.55;
    if (Math.abs(x - p.x) <= halfW && Math.abs(z - p.z) <= halfD) {
      if (p.currentY <= feetY + stepUpTolerance && p.currentY > bestY) {
        bestY = p.currentY;
        best = p;
      }
    }
  }
  return best;
}

/**
 * Resolves horizontal cylinder-vs-AABB collisions against platform walls
 * that rise above the entity's feet.
 */
export function resolveHorizontalPlatformCollisions(
  pos: { x: number; y: number; z: number },
  radius: number,
  platforms: PlatformRuntime[]
): void {
  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i];
    const top = p.currentY;
    const bottom = p.currentY - p.height;

    if (pos.y >= top - 0.35 || pos.y + 1.4 <= bottom) {
      continue;
    }

    const minX = p.x - p.width * 0.5;
    const maxX = p.x + p.width * 0.5;
    const minZ = p.z - p.depth * 0.5;
    const maxZ = p.z + p.depth * 0.5;

    const closestX = Math.max(minX, Math.min(pos.x, maxX));
    const closestZ = Math.max(minZ, Math.min(pos.z, maxZ));
    const dx = pos.x - closestX;
    const dz = pos.z - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      const dist = Math.sqrt(distSq);
      if (dist > 0.0001) {
        const push = radius - dist;
        pos.x += (dx / dist) * push;
        pos.z += (dz / dist) * push;
      } else {
        const penLeft = Math.abs(pos.x - minX);
        const penRight = Math.abs(maxX - pos.x);
        const penTop = Math.abs(pos.z - minZ);
        const penBottom = Math.abs(maxZ - pos.z);
        const minPen = Math.min(penLeft, penRight, penTop, penBottom);
        if (minPen === penLeft) pos.x = minX - radius;
        else if (minPen === penRight) pos.x = maxX + radius;
        else if (minPen === penTop) pos.z = minZ - radius;
        else pos.z = maxZ + radius;
      }
    }
  }
}

export function distSqXZ(ax: number, az: number, bx: number, bz: number): number {
  const dx = ax - bx;
  const dz = az - bz;
  return dx * dx + dz * dz;
}

/**
 * Smooth wall-sliding boundary constraint against a union of walkable rectangles/circles.
 * Keeps Hero and NPCs strictly inside playable clearings, trails, and bridges.
 */
export function constrainToWalkableZones(
  pos: { x: number; z: number },
  radius: number,
  zones: WalkableZone[]
): void {
  if (zones.length === 0) return;

  let bestX = pos.x;
  let bestZ = pos.z;
  let bestDistSq = Infinity;

  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    if (z.kind === 'rect') {
      const minX = z.minX + radius;
      const maxX = z.maxX - radius;
      const minZ = z.minZ + radius;
      const maxZ = z.maxZ - radius;
      const cx = minX <= maxX ? Math.max(minX, Math.min(pos.x, maxX)) : (z.minX + z.maxX) * 0.5;
      const cz = minZ <= maxZ ? Math.max(minZ, Math.min(pos.z, maxZ)) : (z.minZ + z.maxZ) * 0.5;
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const dSq = dx * dx + dz * dz;
      if (dSq === 0) return; // Already strictly inside this walkable zone
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestX = cx;
        bestZ = cz;
      }
    } else {
      const effR = Math.max(0.05, z.radius - radius);
      const dx = pos.x - z.x;
      const dz = pos.z - z.z;
      const dSq = dx * dx + dz * dz;
      if (dSq <= effR * effR) return; // Already strictly inside this circle zone
      const dist = Math.sqrt(dSq);
      const cx = z.x + (dx / dist) * effR;
      const cz = z.z + (dz / dist) * effR;
      const clampDx = pos.x - cx;
      const clampDz = pos.z - cz;
      const clampDistSq = clampDx * clampDx + clampDz * clampDz;
      if (clampDistSq < bestDistSq) {
        bestDistSq = clampDistSq;
        bestX = cx;
        bestZ = cz;
      }
    }
  }

  pos.x = bestX;
  pos.z = bestZ;
}

/**
 * Smooth cylinder-vs-SolidCollider pushout (supports both cylinders and rotated boxes).
 * Respects optional vertical bounds (`minY`, `maxY`) so players can walk under arches
 * or stand on top of shorter props/platforms.
 */
export function resolveSolidColliders(
  pos: { x: number; y: number; z: number },
  entityRadius: number,
  entityHeight: number,
  colliders: readonly SolidCollider[]
): void {
  if (colliders.length === 0) return;

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.minY !== undefined && pos.y + entityHeight <= c.minY) continue;
    if (c.maxY !== undefined && pos.y >= c.maxY - 0.25) continue;

    if (c.kind === 'cylinder') {
      const minDist = entityRadius + c.radius;
      const dx = pos.x - c.x;
      const dz = pos.z - c.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDist * minDist) {
        const d = Math.sqrt(dSq);
        if (d > 0.0001) {
          const push = minDist - d;
          pos.x += (dx / d) * push;
          pos.z += (dz / d) * push;
        } else {
          pos.x += minDist;
        }
      }
    } else {
      // Transform entity center into the box's local space (handles any rotY cleanly)
      const rot = c.rotY ?? 0;
      const cos = Math.cos(-rot);
      const sin = Math.sin(-rot);
      const wx = pos.x - c.x;
      const wz = pos.z - c.z;
      const lx = wx * cos - wz * sin;
      const lz = wx * sin + wz * cos;

      const closestX = Math.max(-c.halfW, Math.min(lx, c.halfW));
      const closestZ = Math.max(-c.halfD, Math.min(lz, c.halfD));
      const dx = lx - closestX;
      const dz = lz - closestZ;
      const dSq = dx * dx + dz * dz;

      if (dSq < entityRadius * entityRadius) {
        let pushLX = 0;
        let pushLZ = 0;
        const d = Math.sqrt(dSq);
        if (d > 0.0001) {
          const push = entityRadius - d;
          pushLX = (dx / d) * push;
          pushLZ = (dz / d) * push;
        } else {
          // Inside the box: push out through the closest face
          const penX = c.halfW - Math.abs(lx) + entityRadius;
          const penZ = c.halfD - Math.abs(lz) + entityRadius;
          if (penX < penZ) {
            pushLX = lx >= 0 ? penX : -penX;
          } else {
            pushLZ = lz >= 0 ? penZ : -penZ;
          }
        }
        // Transform push vector back to world space
        const rcos = Math.cos(rot);
        const rsin = Math.sin(rot);
        pos.x += pushLX * rcos - pushLZ * rsin;
        pos.z += pushLX * rsin + pushLZ * rcos;
      }
    }
  }
}

/**
 * Prevents entities from walking into deep water while still allowing shallow ankle-deep wading.
 * Uses axis-sliding fallback so walking diagonally along a coastline feels smooth, never sticky.
 */
export function resolveWaterBoundary(
  pos: { x: number; z: number },
  prevX: number,
  prevZ: number,
  waterY: number,
  maxWadeDepth: number,
  terrainHeightFn: (x: number, z: number) => number
): void {
  const minAllowedY = waterY - maxWadeDepth;
  const targetH = terrainHeightFn(pos.x, pos.z);
  if (targetH >= minAllowedY) return;

  // Try sliding smoothly along X only or Z only before reverting completely
  const tryXH = terrainHeightFn(pos.x, prevZ);
  if (tryXH >= minAllowedY) {
    pos.z = prevZ;
    return;
  }
  const tryZH = terrainHeightFn(prevX, pos.z);
  if (tryZH >= minAllowedY) {
    pos.x = prevX;
    return;
  }
  // Only revert if the previous position was actually dry/wadeable (prevents trapping)
  if (terrainHeightFn(prevX, prevZ) >= minAllowedY) {
    pos.x = prevX;
    pos.z = prevZ;
  }
}

/**
 * Prevents walking straight up sheer vertical cliff faces while keeping hills & ramps smooth.
 */
export function resolveSlopeLimit(
  pos: { x: number; y: number; z: number },
  prevX: number,
  prevZ: number,
  terrainHeightFn: (x: number, z: number) => number,
  maxRisePerMeter = 1.45,
  stepTolerance = 0.42
): void {
  const moveDist = Math.hypot(pos.x - prevX, pos.z - prevZ);
  if (moveDist < 0.001) return;

  const prevH = terrainHeightFn(prevX, prevZ);
  const nextH = terrainHeightFn(pos.x, pos.z);
  const rise = nextH - Math.max(prevH, pos.y);
  if (rise <= stepTolerance || rise / moveDist <= maxRisePerMeter) return;

  // Slide along X or Z if gentler
  const tryXH = terrainHeightFn(pos.x, prevZ);
  if (tryXH - Math.max(prevH, pos.y) <= Math.max(stepTolerance, Math.abs(pos.x - prevX) * maxRisePerMeter)) {
    pos.z = prevZ;
    return;
  }
  const tryZH = terrainHeightFn(prevX, pos.z);
  if (tryZH - Math.max(prevH, pos.y) <= Math.max(stepTolerance, Math.abs(pos.z - prevZ) * maxRisePerMeter)) {
    pos.x = prevX;
    return;
  }
  pos.x = prevX;
  pos.z = prevZ;
}

/**
 * Builds a lightweight dev debug wireframe group displaying all active
 * `SolidCollider` bounds (green) plus optional `InteractiveToysSystem` triggers (cyan).
 */
export function createColliderDebugGroup(
  colliders: readonly SolidCollider[],
  toys?: InteractiveToysSystem
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ColliderDebugWireframes';

  const solidMat = new THREE.MeshBasicMaterial({
    color: 0x22c55e,
    wireframe: true,
    transparent: true,
    opacity: 0.7,
    depthTest: false,
  });
  const triggerMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    wireframe: true,
    transparent: true,
    opacity: 0.8,
    depthTest: false,
  });

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    const minY = c.minY ?? 0;
    const maxY = c.maxY ?? minY + 3;
    const h = Math.max(0.4, maxY - minY);
    const cy = (minY + maxY) * 0.5;
    if (c.kind === 'cylinder') {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(c.radius, c.radius, h, 10, 1), solidMat);
      m.position.set(c.x, cy, c.z);
      m.renderOrder = 999;
      group.add(m);
    } else {
      const m = new THREE.Mesh(new THREE.BoxGeometry(c.halfW * 2, h, c.halfD * 2), solidMat);
      m.position.set(c.x, cy, c.z);
      m.rotation.y = c.rotY ?? 0;
      m.renderOrder = 999;
      group.add(m);
    }
  }

  if (toys) {
    for (const jp of toys.jumpPads) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(jp.radius, jp.radius, 0.9, 12, 1), triggerMat);
      m.position.set(jp.position.x, jp.position.y + 0.45, jp.position.z);
      m.renderOrder = 999;
      group.add(m);
    }
    for (const mb of toys.magBoosts) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(mb.halfW * 2, 0.35, mb.halfD * 2), triggerMat);
      m.position.set(mb.position.x, mb.position.y + 0.2, mb.position.z);
      m.rotation.y = mb.rotY;
      m.renderOrder = 999;
      group.add(m);
    }
  }

  return group;
}
