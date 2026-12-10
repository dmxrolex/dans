// A 2.5D world: a flat ground layer, a depth-sorted layer (furniture + people) and
// layers on top (light beams, lasers, labels). Builders draw with the iso.js helpers
// and register colliders / zones / seats for main.js the same way props.js did.
//
// Sorting: every drawn piece gets zIndex = depth of its centre. Boxes are split on a
// CHUNK-metre world grid, so a person standing next to a long counter is
// still drawn on the right side of each piece of it.

import { Container, Graphics } from '../../vendor/pixi.min.js';
import { box as isoBox, depth } from './iso.js';
import { box as cbox, circle as ccircle, grid } from '../collide.js';

const CHUNK = 1.2;

export class World {
  constructor() {
    this.root = new Container();
    this.ground = new Container();               // floors, rugs, glows on the floor
    this.layer = new Container();                // sorted: furniture + people
    this.layer.sortableChildren = true;
    this.over = new Container();                 // beams, lasers, sparks (above everything)
    this.labels = new Container();               // names and chat bubbles
    this.root.addChild(this.ground, this.layer, this.over, this.labels);
    this.colliders = []; this.zones = []; this.seats = [];
    this.grid = null;
  }

  // a Graphics on the ground (drawn in the order made)
  flat() { const g = new Graphics(); this.ground.addChild(g); return g; }
  // a Graphics in the sorted layer standing at (x, z)
  obj(x, z, y = 0) { const g = new Graphics(); g.zIndex = depth(x, z, y); this.layer.addChild(g); return g; }
  // a box split into sortable chunks; o.solid adds a collider (top = height for planes)
  box(x0, y0, z0, x1, y1, z1, color, o = {}) {
    if (x0 > x1) [x0, x1] = [x1, x0];
    if (z0 > z1) [z0, z1] = [z1, z0];
    // split on a world grid, so boxes stacked on each other are cut at the same lines
    const cuts = (lo, hi) => { const out = [lo]; for (let k = Math.floor(lo / CHUNK) + 1; k * CHUNK < hi - 0.05; k++) if (k * CHUNK > lo + 0.05) out.push(k * CHUNK); out.push(hi); return out; };
    const xs = cuts(x0, x1), zs = cuts(z0, z1);
    const gs = [];
    for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) {
      const a0 = xs[i], a1 = xs[i + 1], b0 = zs[j], b1 = zs[j + 1];
      const g = this.obj((a0 + a1) / 2, (b0 + b1) / 2, y0);
      isoBox(g, a0, y0, b0, a1, y1, b1, color, o);
      gs.push(g);
    }
    if (o.solid) this.solidBox(x0, z0, x1, z1, y1);
    return gs;
  }
  // centre + size version
  cbox(x, y, z, w, h, d, color, o) { return this.box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, color, o); }

  solidBox(x0, z0, x1, z1, top = 1) { this.colliders.push({ ...cbox(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)), top }); }
  solidCircle(x, z, r, top = 1) { this.colliders.push({ ...ccircle(x, z, r), top }); }
  finish() { this.grid = grid(this.colliders); }
}

// Local furniture frame: (lx, lz) relative to (cx, cz) turned by ry (three.js rotation.y,
// so local +z faces (sin ry, cos ry)). Only quarter turns are used, so boxes stay axis-aligned.
export function frame(cx, cz, ry) {
  const c = Math.round(Math.cos(ry)), s = Math.round(Math.sin(ry));
  const pt = (lx, lz) => [cx + lx * c + lz * s, cz - lx * s + lz * c];
  return {
    pt,
    // local box (centre lx, lz; size w x d) -> world x0, z0, x1, z1
    rect(lx, lz, w, d) {
      const [ax, az] = pt(lx - w / 2, lz - d / 2), [bx, bz] = pt(lx + w / 2, lz + d / 2);
      return [Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz)];
    },
  };
}
