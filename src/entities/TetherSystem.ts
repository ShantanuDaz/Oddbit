import * as THREE from 'three';
import { PALETTE } from '../core/Palette';

const _anchorA = new THREE.Vector3();
const _anchorB = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _side = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

const RIBBON_STEPS = 12;
const RIBBON_HALF_WIDTH = 0.042;
const TRIS_PER_SEGMENT = RIBBON_STEPS * 2;
const VERTS_PER_SEGMENT = TRIS_PER_SEGMENT * 3;

/**
 * Dynamic 2-5 Player Resonance Web (or 1 Player + Echo).
 * Renders a smooth, glowing cyan energy ribbon (#2EE6D6) with gentle downward catenary sag,
 * updating a pre-allocated BufferGeometry vertex array in-place (zero per-frame allocations).
 */
export class TetherSystem {
  public readonly line: THREE.Mesh;
  private readonly posAttr: THREE.BufferAttribute;
  private readonly maxSegments: number;
  private readonly anchors: THREE.Object3D[] = [];

  constructor(maxSegments = 10) {
    this.maxSegments = maxSegments;
    const positions = new Float32Array(maxSegments * VERTS_PER_SEGMENT * 3);
    const geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(positions, 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.posAttr);

    const mat = new THREE.MeshStandardMaterial({
      color: PALETTE.RESONANCE_CYAN,
      emissive: PALETTE.RESONANCE_CYAN,
      emissiveIntensity: 1.15,
      roughness: 0.2,
      metalness: 0.0,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    this.line = new THREE.Mesh(geo, mat);
    this.line.frustumCulled = false;
  }

  public setAnchors(anchors: THREE.Object3D[]): void {
    this.anchors.length = 0;
    for (let i = 0; i < anchors.length; i++) {
      this.anchors.push(anchors[i]);
    }
  }

  public update(): void {
    const count = this.anchors.length;
    if (count < 2) {
      this.line.visible = false;
      return;
    }
    this.line.visible = true;

    const arr = this.posAttr.array as Float32Array;
    let segIndex = 0;

    // Link each hero to next neighbor in ring (forms single ribbon for 2, web for 3-5)
    for (let i = 0; i < count && segIndex < this.maxSegments; i++) {
      const next = (i + 1) % count;
      if (count === 2 && i === 1) break;

      this.anchors[i].getWorldPosition(_anchorA);
      this.anchors[next].getWorldPosition(_anchorB);

      _dir.subVectors(_anchorB, _anchorA);
      const dist = _dir.length();
      if (dist < 0.001) continue;
      _dir.multiplyScalar(1 / dist);

      _side.crossVectors(_dir, _up);
      if (_side.lengthSq() < 0.0001) {
        _side.set(1, 0, 0);
      } else {
        _side.normalize();
      }
      const sx = _side.x * RIBBON_HALF_WIDTH;
      const sy = _side.y * RIBBON_HALF_WIDTH;
      const sz = _side.z * RIBBON_HALF_WIDTH;

      const sagAmount = Math.min(0.32, dist * 0.14);
      let cursor = segIndex * VERTS_PER_SEGMENT * 3;

      for (let s = 0; s < RIBBON_STEPS; s++) {
        const t0 = s / RIBBON_STEPS;
        const t1 = (s + 1) / RIBBON_STEPS;

        const sag0 = Math.sin(t0 * Math.PI) * sagAmount;
        const sag1 = Math.sin(t1 * Math.PI) * sagAmount;

        const p0x = _anchorA.x + (_anchorB.x - _anchorA.x) * t0;
        const p0y = _anchorA.y + (_anchorB.y - _anchorA.y) * t0 - sag0;
        const p0z = _anchorA.z + (_anchorB.z - _anchorA.z) * t0;

        const p1x = _anchorA.x + (_anchorB.x - _anchorA.x) * t1;
        const p1y = _anchorA.y + (_anchorB.y - _anchorA.y) * t1 - sag1;
        const p1z = _anchorA.z + (_anchorB.z - _anchorA.z) * t1;

        // Triangle 1: (p0 - side, p0 + side, p1 + side)
        arr[cursor++] = p0x - sx;
        arr[cursor++] = p0y - sy;
        arr[cursor++] = p0z - sz;

        arr[cursor++] = p0x + sx;
        arr[cursor++] = p0y + sy;
        arr[cursor++] = p0z + sz;

        arr[cursor++] = p1x + sx;
        arr[cursor++] = p1y + sy;
        arr[cursor++] = p1z + sz;

        // Triangle 2: (p0 - side, p1 + side, p1 - side)
        arr[cursor++] = p0x - sx;
        arr[cursor++] = p0y - sy;
        arr[cursor++] = p0z - sz;

        arr[cursor++] = p1x + sx;
        arr[cursor++] = p1y + sy;
        arr[cursor++] = p1z + sz;

        arr[cursor++] = p1x - sx;
        arr[cursor++] = p1y - sy;
        arr[cursor++] = p1z - sz;
      }

      segIndex += 1;
    }

    this.line.geometry.setDrawRange(0, segIndex * VERTS_PER_SEGMENT);
    this.posAttr.needsUpdate = true;
  }
}
