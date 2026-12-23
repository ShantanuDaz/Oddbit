interface OccupiedCircle {
  x: number;
  z: number;
  radius: number;
}

interface OccupiedRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * 2D Spatial Occupancy & Clearance Registry.
 * Registers footprints of paths, canals, bridges, raised terraces, and props
 * with clearance padding so no spawned tree, bush, rock, or prop overlaps.
 */
export class PlacementGrid {
  private readonly circles: OccupiedCircle[] = [];
  private readonly rects: OccupiedRect[] = [];

  public addCircle(x: number, z: number, radius: number, padding = 0.7): void {
    this.circles.push({ x, z, radius: radius + padding });
  }

  public addRect(
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    padding = 0.7
  ): void {
    this.rects.push({
      minX: minX - padding,
      maxX: maxX + padding,
      minZ: minZ - padding,
      maxZ: maxZ + padding,
    });
  }

  public canPlaceCircle(x: number, z: number, radius: number): boolean {
    for (let i = 0; i < this.circles.length; i++) {
      const c = this.circles[i];
      const dx = x - c.x;
      const dz = z - c.z;
      const minDist = radius + c.radius;
      if (dx * dx + dz * dz < minDist * minDist) return false;
    }

    for (let i = 0; i < this.rects.length; i++) {
      const r = this.rects[i];
      const closestX = Math.max(r.minX, Math.min(x, r.maxX));
      const closestZ = Math.max(r.minZ, Math.min(z, r.maxZ));
      const dx = x - closestX;
      const dz = z - closestZ;
      if (dx * dx + dz * dz < radius * radius) return false;
    }

    return true;
  }

  public tryPlaceCircle(x: number, z: number, radius: number, padding = 0.7): boolean {
    if (!this.canPlaceCircle(x, z, radius)) return false;
    this.addCircle(x, z, radius, padding);
    return true;
  }

  public findClearSpot(
    x: number,
    z: number,
    radius: number,
    maxOffset = 2.4
  ): { x: number; z: number } | null {
    if (this.canPlaceCircle(x, z, radius)) return { x, z };
    for (let dist = 0.6; dist <= maxOffset; dist += 0.6) {
      for (let a = 0; a < 8; a++) {
        const angle = (a / 8) * Math.PI * 2;
        const cx = x + Math.cos(angle) * dist;
        const cz = z + Math.sin(angle) * dist;
        if (this.canPlaceCircle(cx, cz, radius)) {
          return { x: cx, z: cz };
        }
      }
    }
    return null;
  }
}
